// Procedural athlete sculpt: the body (and its apparel) is a smooth union of
// anatomical primitives defined in the rest pose. The mesher turns this signed
// distance field into a single continuous skinned mesh — no segmented mannequin.
import { buildRig, palmNormal, thumbDir, SIDES, type BodyParams, type Rig, type V3 } from './skeleton';

export type Attire = 'gi' | 'nogi';
export interface OutfitParams {
  attire: Attire;
  /** no-gi top sleeve length */
  sleeves: 'short' | 'long' | 'none';
  /** no-gi bottoms */
  bottoms: 'shorts' | 'spats';
  hair: 'none' | 'short' | 'bun';
}
export const DEFAULT_OUTFIT: OutfitParams = { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'none' };

export interface Prim {
  bone: string;
  /** smooth-union radius */
  k: number;
  /** contributes to skin weights */
  skin: boolean;
  /** bounding sphere */
  c: V3;
  br: number;
  /** representative radius used to normalise skin-weight falloff */
  r: number;
  d(x: number, y: number, z: number): number;
}

type M3 = [V3, V3, V3]; // orthonormal basis vectors (columns)

function roundCone(a: V3, b: V3, r1: number, r2: number): (x: number, y: number, z: number) => number {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (px, py, pz) => {
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    const y = pax * bax + pay * bay + paz * baz;
    const z = y - l2;
    const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
}

function ellipsoid(c: V3, r: V3, m?: M3): (x: number, y: number, z: number) => number {
  const ix = 1 / r[0], iy = 1 / r[1], iz = 1 / r[2];
  const ix2 = ix * ix, iy2 = iy * iy, iz2 = iz * iz;
  return (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (m) {
      const lx = x * m[0][0] + y * m[0][1] + z * m[0][2];
      const ly = x * m[1][0] + y * m[1][1] + z * m[1][2];
      const lz = x * m[2][0] + y * m[2][1] + z * m[2][2];
      x = lx; y = ly; z = lz;
    }
    const k0 = Math.sqrt(x * x * ix2 + y * y * iy2 + z * z * iz2);
    const k1 = Math.sqrt(x * x * ix2 * ix2 + y * y * iy2 * iy2 + z * z * iz2 * iz2);
    if (k1 < 1e-9) return -Math.min(r[0], r[1], r[2]);
    return (k0 * (k0 - 1)) / k1;
  };
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mid = (a: V3, b: V3, t = 0.5): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const len = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export interface BodyModel {
  rig: Rig;
  outfit: OutfitParams;
  prims: Prim[];
  /** garment fields in rest space: [top, bottom, rankBand, trim, hair, rankBar]; positive = inside. rankBar is 0..1 along the belt's rank bar, -1 elsewhere */
  fields(x: number, y: number, z: number, out: Float32Array | number[]): void;
  bounds: { min: V3; max: V3 };
}

/** Assemble all primitives for a body + outfit. Reference numbers are for a 1.80 m male, scaled by rig.s. */
/** Belt geometry (reference units). Tail 0 is the athlete's left tail and carries the rank bar. */
export const BELT = {
  y: 1.036, zc: -0.004, rx: 0.171, rz: 0.127, h: 0.021,
  knot: [0, 1.034, 0.137] as V3,
  tails: [
    [[0.012, 1.03, 0.142], [0.078, 0.885, 0.158]],
    [[-0.012, 1.03, 0.142], [-0.064, 0.9, 0.158]],
  ] as [V3, V3][],
};

function segParam(x: number, y: number, z: number, a: V3, b: V3): [number, number] {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return [Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t), t];
}

export function buildBody(params: BodyParams, outfit: OutfitParams): BodyModel {
  const rig = buildRig(params);
  const s = rig.s;
  const f = rig.dims.female;
  const b = params.build;
  const g = (1 + 0.13 * b) * (1 - 0.1 * f); // limb girth
  const gt = 1 + 0.1 * b; // torso girth
  const gi = outfit.attire === 'gi';
  const prims: Prim[] = [];
  const S = (v: V3): V3 => [v[0] * s, v[1] * s, v[2] * s];

  const rc = (bone: string, a: V3, bb: V3, r1: number, r2: number, k = 0.02, skin = true, cut?: { p: V3; n: V3 }) => {
    const A = S(a), B = S(bb);
    const base = roundCone(A, B, r1 * s, r2 * s);
    let d = base;
    if (cut) {
      const P = S(cut.p), n = cut.n;
      d = (x, y, z) => Math.max(base(x, y, z), (x - P[0]) * n[0] + (y - P[1]) * n[1] + (z - P[2]) * n[2]);
    }
    prims.push({ bone, k: k * s, skin, c: mid(A, B), br: len(A, B) / 2 + Math.max(r1, r2) * s, r: Math.min(r1, r2) * s, d });
  };
  const el = (bone: string, c: V3, r: V3, k = 0.03, skin = false, m?: M3, cut?: { p: V3; n: V3 }) => {
    const C = S(c), R = S(r);
    const base = ellipsoid(C, R, m);
    let d = base;
    if (cut) {
      const P = S(cut.p), n = cut.n;
      d = (x, y, z) => Math.max(base(x, y, z), (x - P[0]) * n[0] + (y - P[1]) * n[1] + (z - P[2]) * n[2]);
    }
    prims.push({ bone, k: k * s, skin, c: C, br: Math.max(R[0], R[1], R[2]), r: Math.min(R[0], R[1], R[2]), d });
  };

  const cloth = gi ? 0.013 : 0;
  const sh = rig.dims.shoulderHalf;

  // ---- torso -------------------------------------------------------------
  el('pelvis', [0, 0.975, -0.005], [(0.156 + 0.01 * f) * gt + cloth, 0.105, 0.106 * gt + cloth], 0.04, true);
  el('pelvis', [0.08, 0.925, -0.068], [0.088 * gt, 0.094, 0.084 * gt], 0.035);
  el('pelvis', [-0.08, 0.925, -0.068], [0.088 * gt, 0.094, 0.084 * gt], 0.035);
  el('spine1', [0, 1.075, 0.01], [(0.136 - 0.012 * f) * gt + cloth, 0.1, (0.09 + 0.02 * Math.max(b, 0)) * gt + cloth], 0.04, true);
  el('spine1', [0, 1.175, 0.01], [(0.138 - 0.022 * f) * gt + cloth, 0.11, (0.092 + 0.015 * Math.max(b, 0)) * gt + cloth], 0.04, true);
  el('spine2', [0, 1.3, -0.012], [(0.156 - 0.016 * f) * gt + cloth, 0.15, 0.11 * gt + cloth], 0.04, true);
  el('spine2', [0, 1.425, -0.022], [sh - 0.022 + cloth, 0.074, 0.096 + cloth], 0.035, true);
  if (f) {
    el('spine2', [0.072, 1.335, 0.07], [0.062, 0.058, 0.05], 0.03);
    el('spine2', [-0.072, 1.335, 0.07], [0.062, 0.058, 0.05], 0.03);
  } else {
    el('spine2', [0.082, 1.362, 0.066], [0.086 * gt, 0.062, 0.046], 0.03);
    el('spine2', [-0.082, 1.362, 0.066], [0.086 * gt, 0.062, 0.046], 0.03);
  }
  for (const sg of [1, -1]) {
    el('spine2', [sg * (0.124 - 0.012 * f), 1.28, -0.05], [0.058 * gt, 0.13, 0.064], 0.035); // lats
    rc('spine2', [0, 1.52, -0.036], [sg * (sh - 0.06), 1.468, -0.03], 0.047 - 0.008 * f, 0.036, 0.035, false); // traps
  }
  rc('neck', [0, 1.455, -0.016], [0, 1.605, 0.004], 0.056 - 0.008 * f + 0.004 * b, 0.05 - 0.007 * f, 0.03, true);
  // ---- head (faceless: a clean cranium, jaw line and the hint of a brow / nose plane) ----
  el('head', [0, 1.7, 0.008], [0.076, 0.102, 0.094], 0.03, true);
  el('head', [0, 1.642, 0.036], [0.057 - 0.004 * f, 0.064, 0.064], 0.03);
  el('head', [0, 1.668, 0.09], [0.017, 0.04, 0.018], 0.022);
  el('head', [0.076, 1.672, 0.0], [0.011, 0.028, 0.018], 0.008);
  el('head', [-0.076, 1.672, 0.0], [0.011, 0.028, 0.018], 0.008);
  if (outfit.hair === 'short') el('head', [0, 1.722, -0.012], [0.083, 0.092, 0.096], 0.012);
  if (outfit.hair === 'bun') {
    el('head', [0, 1.722, -0.012], [0.082, 0.09, 0.095], 0.012);
    el('head', [0, 1.74, -0.115], [0.04, 0.04, 0.036], 0.012);
  }

  // ---- limbs ---------------------------------------------------------------
  for (const side of SIDES) {
    const sg = side === 'L' ? 1 : -1;
    const u = (v: V3): V3 => [v[0] / s, v[1] / s, v[2] / s]; // rig rest (scaled) -> reference units
    const a = rig.armDir[side];
    const n = palmNormal(side);
    const zf: V3 = [0, 0, 1];
    const armM: M3 = [a, n, zf];
    const Sh = u(rig.rest['upperArm' + side]);
    const E = u(rig.rest['forearm' + side]);
    const W = u(rig.rest['hand' + side]);
    // shoulder + arm
    el('upperArm' + side, add(Sh, [sg * 0.008, -0.022, 0]), [0.066 * g + cloth, 0.08 * g + cloth, 0.067 * g + cloth], 0.035);
    rc('upperArm' + side, Sh, E, 0.053 * g, 0.043 * g, 0.03, true);
    el('upperArm' + side, add(add(Sh, a, 0.155), zf, 0.02), [0.088, 0.04 * g, 0.04 * g], 0.025, false, armM);
    el('upperArm' + side, add(add(Sh, a, 0.145), zf, -0.022), [0.095, 0.04 * g, 0.038 * g], 0.025, false, armM);
    rc('forearm' + side, E, W, 0.044 * g, 0.03 * g, 0.025, true);
    el('forearm' + side, add(add(E, a, 0.078), zf, 0.008), [0.078, 0.044 * g, 0.042 * g], 0.025, false, armM);
    // hand
    rc('hand' + side, add(W, a, -0.012), add(W, a, 0.02), 0.029 * g, 0.027, 0.012, true);
    el('hand' + side, add(W, a, 0.052), [0.05, 0.0135, 0.043], 0.012, true, armM);
    el('hand' + side, add(add(add(W, a, 0.036), zf, 0.022), n, 0.006), [0.03, 0.016, 0.02], 0.01, false, armM);
    const fz = [0.0315, 0.0105, -0.0105, -0.0315];
    const fl = [0.074, 0.083, 0.076, 0.06];
    const fan = [0.1, 0.035, -0.035, -0.1];
    for (let i = 0; i < 4; i++) {
      const dir: V3 = [a[0] * Math.cos(fan[i]), a[1] * Math.cos(fan[i]), Math.sin(fan[i])];
      const base = add(add(W, a, 0.094), zf, fz[i]);
      const cuts = [0, 0.45, 0.75, 1];
      const rad = (i === 3 ? 0.9 : 1) * 0.0088;
      const bones = ['fingerA', 'fingerB', 'fingerC'];
      for (let j = 0; j < 3; j++) {
        rc(bones[j] + side, add(base, dir, fl[i] * cuts[j]), add(base, dir, fl[i] * cuts[j + 1]), rad * (1 - 0.07 * j), rad * (1 - 0.07 * (j + 1)), 0.0035, true);
      }
    }
    const td = thumbDir(side);
    const thA = u(rig.rest['thumbA' + side]);
    rc('thumbA' + side, add(thA, td, -0.014), add(thA, td, 0.04), 0.0128, 0.0108, 0.006, true);
    rc('thumbB' + side, add(thA, td, 0.04), add(thA, td, 0.072), 0.0106, 0.009, 0.004, true);

    // leg
    const H = u(rig.rest['thigh' + side]);
    const K = u(rig.rest['shin' + side]);
    const A = u(rig.rest['foot' + side]);
    rc('thigh' + side, add(H, [sg * 0.012, -0.012, 0]), K, (0.086 + 0.004 * f) * g, 0.056 * g, 0.035, true);
    el('thigh' + side, add(mid(H, K), [sg * 0.008, 0.02, 0.028]), [0.06 * g, 0.17, 0.055 * g], 0.03);
    el('thigh' + side, add(mid(H, K), [0, 0.03, -0.03]), [0.056 * g, 0.16, 0.05 * g], 0.03);
    el('shin' + side, add(K, [0, 0, 0.012]), [0.049 * g, 0.055, 0.05 * g], 0.025);
    rc('shin' + side, K, A, 0.05 * g, 0.034, 0.025, true);
    el('shin' + side, [A[0], 0.37, -0.034], [0.046 * g, 0.105, 0.046 * g], 0.025);
    // foot
    el('foot' + side, add(A, [0, -0.047, -0.03]), [0.03, 0.038, 0.045], 0.015, true);
    rc('foot' + side, [A[0], 0.046, -0.004], [A[0] + sg * 0.003, 0.026, 0.104], 0.034, 0.024, 0.02, true);
    el('foot' + side, [A[0] + sg * 0.002, 0.02, 0.1], [0.045, 0.02, 0.03], 0.012, true);
    const tx = [-0.03, -0.012, 0.004, 0.018, 0.03];
    const tl = [0.05, 0.048, 0.042, 0.036, 0.03];
    const tr = [0.014, 0.0105, 0.01, 0.0095, 0.009];
    for (let i = 0; i < 5; i++) {
      const x = A[0] + sg * tx[i];
      rc('toe' + side, [x, tr[i] + 0.002, 0.108], [x, tr[i] * 0.9 + 0.001, 0.108 + tl[i]], tr[i], tr[i] * 0.85, 0.004, true);
    }

    if (gi) {
      // sleeves: wide, ending in a flat cuff short of the wrist
      const cuffA = add(E, a, 0.2);
      rc('upperArm' + side, Sh, E, 0.07, 0.064, 0.03, true);
      rc('forearm' + side, E, add(E, a, 0.24), 0.064, 0.062, 0.02, true, { p: cuffA, n: a });
      // trousers: loose, flat cuff above the ankle
      const cuffL = mid(K, A, 0.8);
      rc('thigh' + side, add(H, [sg * 0.012, -0.012, 0]), K, 0.099, 0.08, 0.035, true);
      rc('shin' + side, K, mid(K, A, 0.9), 0.079, 0.072, 0.025, true, { p: cuffL, n: [0, -1, 0] });
    }
  }

  if (gi) {
    // jacket skirt below the belt
    el('pelvis', [0, 0.95, -0.006], [0.198 * gt, 0.15, 0.146 * gt], 0.02, true, undefined, { p: [0, 0.845, 0], n: [0, -1, 0] });
    // collar / lapels — left side crosses over the right
    const lap = (pts: V3[], bones: string[]) => {
      for (let i = 0; i < pts.length - 1; i++) rc(bones[i], pts[i], pts[i + 1], 0.0135, 0.0135, 0.008, false);
    };
    const zc = 0.012;
    lap([[0, 1.525, -0.07], [0.062, 1.52, -0.03], [0.078, 1.475, 0.045], [0.05, 1.36, 0.108 + zc], [-0.03, 1.2, 0.106 + zc + 0.004], [-0.085, 1.06, 0.1 + zc]], ['spine2', 'spine2', 'spine2', 'spine2', 'spine1']);
    lap([[0, 1.525, -0.07], [-0.062, 1.52, -0.03], [-0.078, 1.475, 0.045], [-0.05, 1.36, 0.108 + zc], [-0.005, 1.27, 0.104 + zc]], ['spine2', 'spine2', 'spine2', 'spine2']);
    // belt: a band cinched around the waist, a knot and two hanging tails
    const brx = BELT.rx * gt * s, brz = BELT.rz * gt * s, by = BELT.y * s, bzc = BELT.zc * s, bh = BELT.h * s;
    const rm = Math.min(brx, brz);
    prims.push({
      bone: 'pelvis', k: 0.004 * s, skin: false, c: [0, by, bzc], br: Math.max(brx, brz) + 0.04 * s, r: 0.02 * s,
      d: (x, y, z) => {
        const l = Math.hypot(x / brx, (z - bzc) / brz);
        const dr = Math.abs((l - 1.0) * rm) - 0.011 * s;
        const dy = Math.abs(y - by) - bh;
        return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) - 0.003 * s;
      },
    });
    el('pelvis', BELT.knot, [0.03, 0.024, 0.02], 0.004);
    for (const t of BELT.tails) rc('pelvis', t[0], t[1], 0.0135, 0.0125, 0.004, false);
  }

  // ---- garment fields (rest space, reference units) --------------------------
  const sleeveCut = outfit.sleeves === 'long' ? 0.535 : outfit.sleeves === 'short' ? 0.17 : -0.05;
  const hem = outfit.bottoms === 'spats' ? 0.125 : 0.63;
  const shL = [rig.rest.upperArmL[0] / s, rig.rest.upperArmL[1] / s, rig.rest.upperArmL[2] / s];
  const c = Math.SQRT1_2;
  const fields = (X: number, Y: number, Z: number, out: Float32Array | number[]) => {
    const x = X / s, y = Y / s, z = Z / s;
    const ax = Math.abs(x);
    // distance along the arm from the shoulder (both sides via |x|)
    const along = (ax - shL[0]) * c + (y - shL[1]) * -c;
    let top: number, bottom: number, rank = -1, trim = -1, bar = -1;
    if (gi) {
      const v = Math.min(z, (y - 1.215) * 0.36 - Math.abs(x + 0.012)); // V-neck opening
      const neck = Math.max(1.5 - y + Math.max(0, -z) * 0.3, Math.hypot(x, z + 0.012) - 0.098);
      top = Math.min(y - 0.85, 0.458 - along, neck, -v);
      bottom = Math.min(1.0 - y, y - 0.168, 0.3 - ax);
      trim = -1;
      const [d0, t0] = segParam(x, y, z, BELT.tails[0][0], BELT.tails[0][1]);
      const [d1] = segParam(x, y, z, BELT.tails[1][0], BELT.tails[1][1]);
      const knot = 0.03 - Math.hypot(x - BELT.knot[0], y - BELT.knot[1], (z - BELT.knot[2]) * 1.2);
      rank = Math.max(Math.min(BELT.h + 0.004 - Math.abs(y - BELT.y), 0.3 - ax), 0.0162 - d0, 0.0162 - d1, knot);
      bar = d0 < 0.02 && t0 > 0.5 && t0 < 0.93 ? (t0 - 0.5) / 0.43 : -1;
    } else {
      const neckR = Math.hypot(x, y - 1.515, z + 0.005) - 0.092;
      top = Math.min(y - 1.02, sleeveCut - along, neckR);
      if (outfit.sleeves === 'none') top = Math.min(top, 0.235 - Math.hypot(ax, (y - 1.28) * 0.45) + 0.02);
      bottom = Math.min(1.048 - y, y - hem, 0.3 - ax);
      rank = Math.min(1.048 - y, y - 1.012, 0.3 - ax);
      // trim: shoulder/side panel and a slim stripe down the outside of the shorts
      const sidePanel = Math.min(ax - 0.118 + (1.42 - y) * 0.05, 1.4 - y, y - 1.02, sleeveCut - along);
      const cuff = outfit.sleeves === 'none' ? -1 : Math.min(0.014 - Math.abs(sleeveCut - 0.014 - along), 0.6 - along);
      const stripe = Math.min(1.012 - y, y - hem, 0.012 - Math.abs(Math.abs(z) - 0.0) + (ax > 0.13 ? 0 : -1), 0.3 - ax);
      trim = Math.max(sidePanel, cuff, stripe);
    }
    let hair = -1;
    if (outfit.hair !== 'none') {
      // hairline: above a plane tilted from the forehead back to the nape
      hair = Math.min(y - 1.685 + z * 0.75 + 0.02, 2 - y);
      if (z < -0.02) hair = Math.min(Math.max(hair, y - 1.63), 2 - y);
    }
    out[0] = top * s; out[1] = bottom * s; out[2] = rank * s; out[3] = trim * s; out[4] = hair * s; out[5] = bar;
  };

  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], p.c[i] - p.br);
    max[i] = Math.max(max[i], p.c[i] + p.br);
  }
  return { rig, outfit, prims, fields, bounds: { min, max } };
}

export function bodyKey(params: BodyParams, outfit: OutfitParams, voxel: number): string {
  return [params.sex, params.height.toFixed(3), params.build.toFixed(2), outfit.attire, outfit.sleeves, outfit.bottoms, outfit.hair, voxel.toFixed(4)].join('|');
}
