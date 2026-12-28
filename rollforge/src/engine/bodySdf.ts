// Procedural athlete sculpt: the body (and its apparel) is a smooth union of
// anatomical primitives defined in the rest pose. The mesher turns this signed
// distance field into a single continuous skinned mesh — no segmented mannequin.
//
// Forms big enough to survive the voxel size live here (skull, jaw, nose, brow, ears, lips volume, hair masses,
// fingers, lapels, cuffs). Small features (eyes, brows, mouth line, stitching, weave) are drawn in the fragment
// shader from the rest-space position — see athlete.ts.
import { buildRig, palmNormal, thumbDir, SIDES, type BodyParams, type Rig, type V3 } from './skeleton';

export type Attire = 'gi' | 'nogi';
export type HairStyle = 'none' | 'buzz' | 'short' | 'textured' | 'bun' | 'ponytail' | 'braids';
export const HAIR_STYLES: HairStyle[] = ['none', 'buzz', 'short', 'textured', 'bun', 'ponytail', 'braids'];
export interface OutfitParams {
  attire: Attire;
  /** no-gi top sleeve length */
  sleeves: 'short' | 'long' | 'none';
  /** no-gi bottoms */
  bottoms: 'shorts' | 'spats';
  hair: HairStyle;
}
export const DEFAULT_OUTFIT: OutfitParams = { attire: 'gi', sleeves: 'short', bottoms: 'shorts', hair: 'short' };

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
  /** carve this primitive out of everything listed before it (smooth subtraction) */
  sub?: boolean;
  /** tighter axis-aligned bounds [min, max] used to size the sampling grid */
  bb?: [V3, V3];
}

/**
 * Local refinement of the sampling grid (see mesher.ts). axis 1: everything above t0 on Y (the head);
 * axis 0: everything beyond t0 on |X| (the hands in the rest A-pose). t0 / t1 are unwarped coordinates,
 * m is the linear scale reached at t1 and c the centre line of the two other axes.
 */
export interface Lens {
  axis: 0 | 1;
  t0: number;
  t1: number;
  m: number;
  c: [number, number];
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
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** orthonormal frame whose first axis is n and whose second is as close to up as possible */
function frame(n: V3, up: V3): M3 {
  const a = norm(n);
  const d = a[0] * up[0] + a[1] * up[1] + a[2] * up[2];
  const b = norm([up[0] - a[0] * d, up[1] - a[1] * d, up[2] - a[2] * d]);
  return [a, b, cross(a, b)];
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface BodyModel {
  rig: Rig;
  outfit: OutfitParams;
  prims: Prim[];
  /**
   * garment fields in rest space: [top, bottom, rankBand, trim, hair, rankBar, edge]; positive = inside.
   * rankBar runs 0..1 along the belt's rank bar (continuing below 0 and above 1 on the rest of that tail), -1 off the
   * tail. edge is the distance across the gi lapel /
   * front edge band (metres, 1 elsewhere).
   */
  fields(x: number, y: number, z: number, out: Float32Array | number[]): void;
  /**
   * How far loose cloth stands off the body at a surface point (metres, along the normal). Applied to the drawn mesh only:
   * the planner reads the body through `prims`, so grips and contacts do not move.
   */
  drape?(x: number, y: number, z: number): number;
  bounds: { min: V3; max: V3 };
  lenses: Lens[];
}

/** Belt geometry (reference units). Tail 0 is the athlete's left tail and carries the rank bar. */
export const BELT = {
  y: 1.036, zc: -0.004, rx: 0.171, rz: 0.127, h: 0.021,
  knot: [0, 1.034, 0.137] as V3,
  tails: [
    [[0.012, 1.03, 0.142], [0.078, 0.885, 0.158]],
    [[-0.012, 1.03, 0.142], [-0.064, 0.9, 0.158]],
  ] as [V3, V3][],
};

/**
 * Fingers (reference units), index to little finger, shared by the sculpt and the shader (nails, joint creases):
 * z across the hand (+ toward the thumb), how far past the wrist the knuckle sits, length, sideways lean, radius.
 */
export const HAND = {
  z: [0.0312, 0.0101, -0.0108, -0.0308],
  base: [0.093, 0.096, 0.092, 0.084],
  len: [0.072, 0.08, 0.075, 0.061],
  fan: [0.028, 0.004, -0.022, -0.06],
  r: [0.0099, 0.0102, 0.0097, 0.0088],
  /** joints along each finger, 0 at the knuckle, 1 at the tip */
  joint: [0.45, 0.74],
};
/** Toes (reference units), big toe first: x from the ankle toward the outer side, length past the ball, radius. */
export const TOES = {
  x: [-0.0262, -0.0047, 0.0119, 0.0264, 0.0392],
  len: [0.05, 0.045, 0.039, 0.032, 0.025],
  r: [0.0142, 0.0096, 0.009, 0.0084, 0.0078],
  z: 0.11,
};

/** Facial landmarks (reference units, 1.80 m figure) shared by the sculpt and the face shader. */
export const FACE = {
  eyeX: 0.0306, eyeY: 1.6885, eyeHalfW: 0.0168,
  browY: 1.7062,
  mouthY: 1.6168, mouthHalfW: 0.0245,
  noseTipY: 1.6515,
};

function segParam(x: number, y: number, z: number, a: V3, b: V3): [number, number] {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return [Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t), t];
}

/**
 * Hairline (reference units): positive on the scalp, negative on the face, the neck and around the ears.
 * `high` raises the forehead line a little (tied-back styles), `low` lowers it (fringe).
 */
function hlMin(a: number, b: number): number {
  const h = Math.max(0.014 - Math.abs(a - b), 0) / 0.014;
  return Math.min(a, b) - h * h * 0.0035;
}
export function hairline(x: number, y: number, z: number, lift = 0): number {
  const ax = Math.abs(x);
  // front: a plane tilted from the forehead back to the sideburn, bowed so the corners at the temples recede
  const front = (y - 1.759 - lift) * 0.508 - (z - 0.0775) * 0.861 - 0.01 * sstep(0.03, 0.058, ax) * sstep(1.7, 1.74, y);
  // nape: one soft curve, lowest in the middle of the neck and rising toward the ears
  const nape = y - 1.616 - 6.5 * ax * ax + Math.max(0, z + 0.02) * 0.9;
  // keep clear of the ear
  const ear = ax > 0.05 ? Math.hypot((y - 1.672) * 0.82, z + 0.012) - 0.0315 : 1;
  // rounded where the three meet, so the line has no steps or points
  return hlMin(front, hlMin(nape, ear));
}

/** Assemble all primitives for a body + outfit. Reference numbers are for a 1.80 m male, scaled by rig.s. */
export function buildBody(params: BodyParams, outfit: OutfitParams): BodyModel {
  const rig = buildRig(params);
  const s = rig.s;
  const f = rig.dims.female;
  const b = params.build;
  const g = (1 + 0.13 * b) * (1 - 0.1 * f); // limb girth
  const gt = 1 + 0.1 * b; // torso girth
  const lean = 1 - 0.45 * Math.max(b, 0); // muscle definition fades on a heavy build
  const gi = outfit.attire === 'gi';
  const prims: Prim[] = [];
  const S = (v: V3): V3 => [v[0] * s, v[1] * s, v[2] * s];

  const push = (p: Prim) => { prims.push(p); return p; };
  const withCut = (base: (x: number, y: number, z: number) => number, cut?: { p: V3; n: V3 }) => {
    if (!cut) return base;
    const P = S(cut.p), n = cut.n;
    return (x: number, y: number, z: number) => Math.max(base(x, y, z), (x - P[0]) * n[0] + (y - P[1]) * n[1] + (z - P[2]) * n[2]);
  };
  const rc = (bone: string, a: V3, bb: V3, r1: number, r2: number, k = 0.02, skin = true, cut?: { p: V3; n: V3 }) => {
    const A = S(a), B = S(bb);
    const R = Math.max(r1, r2) * s;
    return push({
      bone, k: k * s, skin, c: mid(A, B), br: len(A, B) / 2 + R, r: Math.min(r1, r2) * s, d: withCut(roundCone(A, B, r1 * s, r2 * s), cut),
      bb: [[Math.min(A[0], B[0]) - R, Math.min(A[1], B[1]) - R, Math.min(A[2], B[2]) - R], [Math.max(A[0], B[0]) + R, Math.max(A[1], B[1]) + R, Math.max(A[2], B[2]) + R]],
    });
  };
  const el = (bone: string, c: V3, r: V3, k = 0.03, skin = false, m?: M3, cut?: { p: V3; n: V3 }) => {
    const C = S(c), R = S(r);
    const mr = Math.max(R[0], R[1], R[2]);
    const e: V3 = m ? [mr, mr, mr] : R;
    return push({
      bone, k: k * s, skin, c: C, br: mr, r: Math.min(R[0], R[1], R[2]), d: withCut(ellipsoid(C, R, m), cut),
      bb: [[C[0] - e[0], C[1] - e[1], C[2] - e[2]], [C[0] + e[0], C[1] + e[1], C[2] + e[2]]],
    });
  };
  /** smooth subtraction of an ellipsoid / round cone from everything pushed so far */
  const carve = (c: V3, r: V3, k: number, m?: M3) => { const p = el('pelvis', c, r, k, false, m); p.sub = true; return p; };
  const carveRc = (a: V3, bb: V3, r1: number, r2: number, k: number) => { const p = rc('pelvis', a, bb, r1, r2, k, false); p.sub = true; return p; };

  const sh = rig.dims.shoulderHalf;
  const u = (v: V3): V3 => [v[0] / s, v[1] / s, v[2] / s]; // rig rest (scaled) -> reference units

  // =========================================================================================================
  // gi shells that are hollow at their openings come first, so their carves do not cut the body inside them
  // =========================================================================================================
  const hemY = 0.838;
  /** folds in loose cloth: push a shape's surface in and out a few millimetres (`amp` bounds it, for culling) */
  const folded = (p: Prim, amp: number, fold: (x: number, y: number, z: number) => number) => {
    const d = p.d, near = 0.022 * s, fade = 0.008 * s;
    // only near the surface does a fold change anything; further in or out the plain shape is enough (and much cheaper)
    p.d = (x, y, z) => {
      const v = d(x, y, z), w = (near - Math.abs(v)) / fade;
      return w <= 0 ? v : v - fold(x / s, y / s, z / s) * s * Math.min(1, w);
    };
    p.br += amp * s;
    if (p.bb) p.bb = [[p.bb[0][0] - amp * s, p.bb[0][1] - amp * s, p.bb[0][2] - amp * s], [p.bb[1][0] + amp * s, p.bb[1][1] + amp * s, p.bb[1][2] + amp * s]];
  };
  const bell = (d: number, w: number) => { const q = d / w; return q * q > 9 ? 0 : Math.exp(-q * q); };
  if (gi) {
    // jacket skirt below the belt, open at the hem, with a thick stitched border
    const skirt = el('pelvis', [0, 0.95, -0.004], [0.212 * gt, 0.152, 0.143 * gt], 0.02, true, undefined, { p: [0, hemY, 0], n: [0, -1, 0] });
    folded(skirt, 0.004, (_x, y) => 0.0028 * bell(y - hemY - 0.012, 0.011));
    carve([0, 0.83, -0.004], [0.198 * gt, 0.045, 0.129 * gt], 0.006);
    // side vents: a notch on each hip from the hem up toward the belt
    for (const sg of [1, -1]) carve([sg * 0.213 * gt, 0.855, -0.012], [0.05, 0.078, 0.0085], 0.006);
    for (const side of SIDES) {
      const a = rig.armDir[side];
      const Sh = u(rig.rest['upperArm' + side]);
      const E = u(rig.rest['forearm' + side]);
      const K = u(rig.rest['shin' + side]);
      const A = u(rig.rest['foot' + side]);
      const H = u(rig.rest['thigh' + side]);
      const sg = side === 'L' ? 1 : -1;
      const n = palmNormal(side);
      // sleeves: wide, ending in an open cuff short of the wrist, bunched in the crook and above the cuff
      const cuffA = add(E, a, 0.2);
      const sleeveFold = (x: number, y: number, z: number) => {
        const t = (x - Sh[0]) * a[0] + (y - Sh[1]) * a[1] + (z - Sh[2]) * a[2];
        if (t < 0.08) return 0;
        const around = Math.atan2((x - Sh[0]) * n[0] + (y - Sh[1]) * n[1], z - Sh[2]);
        // each fold runs only part of the way round, so they never read as rings
        const patch = 0.55 + 0.45 * Math.sin(around * 2.0 + t * 47 + sg);
        return (0.0042 * bell(t - 0.3, 0.05) * Math.sin(t * 125 + 2.4 * Math.sin(around + t * 30))
          + 0.003 * bell(t - 0.43, 0.04) * Math.sin(t * 150 + 2 * Math.sin(around * 2 + 1))
          + 0.0022 * bell(t - 0.17, 0.05) * Math.sin(t * 90 - 2 * Math.sin(around + 2))) * patch
          + 0.0022 * bell(t - 0.492, 0.0075); // the doubled cloth of the cuff
      };
      folded(rc('upperArm' + side, add(add(Sh, a, 0.03), n, 0.004), E, 0.0495, 0.0505, 0.03, true), 0.004, sleeveFold);
      folded(rc('forearm' + side, E, add(E, a, 0.24), 0.0505, 0.048, 0.02, true, { p: cuffA, n: a }), 0.004, sleeveFold);
      carveRc(add(cuffA, a, 0.012), add(cuffA, a, -0.03), 0.039, 0.033, 0.004);
      // trousers: loose, open cuff above the ankle, bunched behind the knee and over the cuff
      const cuffL = mid(K, A, 0.8);
      const legFold = (x: number, y: number, z: number) => {
        const around = Math.atan2(x - sg * 0.1, z);
        const patch = 0.55 + 0.45 * Math.sin(around * 2.0 + y * 41 - sg);
        return (0.0045 * bell(y - K[1], 0.065) * Math.sin(y * 95 + 2.6 * Math.sin(around + y * 25)) * (z < 0.02 ? 1 : 0.4)
          + 0.0038 * bell(y - cuffL[1] - 0.065, 0.045) * Math.sin(y * 120 + 2.2 * Math.sin(around * 2))
          + 0.0024 * bell(y - 0.73, 0.08) * Math.sin(y * 70 - 2 * Math.sin(around + 1))) * patch
          + 0.0022 * bell(y - cuffL[1] - 0.009, 0.008);
      };
      folded(rc('thigh' + side, add(H, [sg * 0.008, -0.012, 0]), K, 0.092, 0.073, 0.035, true), 0.004, legFold);
      folded(rc('shin' + side, K, mid(K, A, 0.9), 0.071, 0.064, 0.025, true, { p: cuffL, n: [0, -1, 0] }), 0.004, legFold);
      carveRc(add(cuffL, [0, -0.012, 0]), add(cuffL, [0, 0.03, 0]), 0.053, 0.042, 0.004);
    }
  }

  // ---- torso -------------------------------------------------------------
  el('pelvis', [0, 0.975, -0.005], [(0.151 + 0.012 * f) * gt, 0.105, 0.105 * gt], 0.04, true);
  el('pelvis', [0.074, 0.928, -0.056], [0.081 * gt, 0.092, 0.069 * gt], 0.038);
  el('pelvis', [-0.074, 0.928, -0.056], [0.081 * gt, 0.092, 0.069 * gt], 0.038);
  el('spine1', [0, 1.075, 0.008], [(0.141 - 0.015 * f) * gt, 0.1, (0.091 + 0.02 * Math.max(b, 0)) * gt], 0.04, true);
  el('spine1', [0, 1.175, 0.006], [(0.143 - 0.025 * f) * gt, 0.11, (0.093 + 0.015 * Math.max(b, 0)) * gt], 0.04, true);
  el('spine2', [0, 1.3, -0.011], [(0.153 - 0.016 * f) * gt, 0.15, 0.104 * gt], 0.04, true);
  el('spine2', [0, 1.42, -0.022], [sh - 0.036, 0.074, 0.09], 0.035, true);
  if (f) {
    // (under a jacket the chest is flattened by the cloth, which also keeps the two surfaces from fusing into a bulge)
    for (const sg of [1, -1]) el('spine2', [sg * 0.07, 1.338, gi ? 0.058 : 0.062], [0.062, 0.056, gi ? 0.04 : 0.041], gi ? 0.03 : 0.04);
  } else {
    for (const sg of [1, -1]) {
      // the chest muscle: a flat fan from the breastbone up into the front of the armpit (a jacket hides its shape)
      if (!gi) el('spine2', [sg * 0.078, 1.37, 0.0515], [0.088 * gt, 0.06, 0.029], 0.032, false, frame([sg, 0.3, -0.24], [0, 1, 0]));
      rc('spine2', [sg * 0.07, 1.4, gi ? 0.036 : 0.05], [sg * (sh - 0.044), 1.402, 0.01], 0.023, 0.025, 0.035, false);
    }
  }
  for (const sg of [1, -1]) {
    // lats: the V from the armpit to the waist
    rc('spine2', [sg * (0.123 - 0.012 * f) * gt, 1.352, -0.042], [sg * 0.078 * gt, 1.17, -0.046], (gi ? 0.038 : 0.047) * gt, (gi ? 0.026 : 0.032) * gt, 0.035, false);
    // trapezius: a slope from high on the neck down to the point of the shoulder
    rc('spine2', [0, 1.515, -0.038], [sg * (sh - 0.058), 1.458, -0.033], 0.05 - 0.008 * f, 0.033, 0.035, false);
    rc('spine2', [sg * 0.03, 1.578 - 0.01 * f, -0.03], [sg * (sh - 0.073), 1.49, -0.031], 0.028 - 0.007 * f, 0.026, 0.042, false);
    rc('spine2', [sg * (sh - 0.078), 1.484, -0.028], [sg * (sh - 0.012), 1.448, -0.02], 0.025, 0.022, 0.03, false); // over the collar bone to the shoulder
    el('spine2', [sg * 0.083, 1.362, -0.097], [0.05, 0.07, 0.022], 0.028); // shoulder blade
    rc('spine1', [sg * 0.032, 1.25, -0.087], [sg * 0.032, 1.05, -0.08], 0.024 * gt, 0.022 * gt, 0.028, false); // spinal erectors
    el('spine1', [sg * 0.108 * gt, 1.085, 0.004], [0.04 * gt, 0.085, 0.066 * gt], 0.03); // obliques
  }
  if (!gi) {
    // definition that reads through a rash guard: sternum and spine lines, abdominal wall, collar bones
    const def = lean * (1 - 0.45 * f);
    if (!f) carveRc([0, 1.405, 0.124], [0, 1.3, 0.127], 0.0045 * def, 0.0035 * def, 0.03);
    carveRc([0, 1.285, 0.119 * gt], [0, 1.095, 0.113 * gt], 0.004 * def, 0.003 * def, 0.03);
    carveRc([0, 1.44, -0.136], [0, 1.07, -0.105 * gt], 0.0065 * lean, 0.006 * lean, 0.035);
    if (!f && def > 0.5) {
      // abdominal wall: six shallow pads that stand only a couple of millimetres proud of the belly
      const body = prims.slice();
      const frontZ = (x: number, y: number) => {
        let lo = 0, hi = 0.3;
        for (let i = 0; i < 20; i++) {
          const m = (lo + hi) / 2;
          let d = 1e9;
          for (const q of body) if (!q.sub) d = Math.min(d, q.d(x * s, y * s, m * s));
          if (d < 0) lo = m; else hi = m;
        }
        return lo;
      };
      for (const sg of [1, -1]) for (let i = 0; i < 3; i++) {
        const y = 1.252 - i * 0.062;
        el('spine1', [sg * 0.036, y, frontZ(sg * 0.036, y) - 0.0152], [0.033, 0.028, 0.017], 0.018);
      }
    }
    for (const sg of [1, -1]) rc('spine2', [sg * 0.022, 1.464, 0.054], [sg * (sh - 0.04), 1.464, 0.008], 0.0075, 0.007, 0.016, false); // collar bones
    carve([0, 1.472, 0.072], [0.012, 0.011, 0.01], 0.014); // sternal notch
  }
  // neck: a grappler's thick column, the two strap muscles running from behind the ear to the sternum, and a throat
  rc('neck', [0, 1.452, -0.018], [0, 1.608, -0.004], 0.0605 - 0.01 * f + 0.004 * b, 0.0525 - 0.008 * f + 0.003 * b, 0.028, true);
  for (const sg of [1, -1]) rc('neck', [sg * 0.053, 1.63, -0.016], [sg * 0.016, 1.474, 0.04], 0.0112 - 0.003 * f, 0.0085, 0.024, false);
  if (!f) el('neck', [0, 1.54, 0.0415], [0.01, 0.014, 0.008], 0.024);
  el('neck', [0, 1.585, -0.03], [0.042 - 0.006 * f, 0.055, 0.03 - 0.004 * f], 0.03); // the muscles up the back of the neck

  buildHead();
  buildHair();

  // ---- limbs ---------------------------------------------------------------
  const cloth = gi ? 0.007 : 0;
  // muscle reads on a lean athlete and rounds off on a heavy one
  const mk = 0.017 + 0.012 * (1 - lean);
  for (const side of SIDES) {
    const sg = side === 'L' ? 1 : -1;
    const a = rig.armDir[side];
    const n = palmNormal(side);
    const zf: V3 = [0, 0, 1];
    const armM: M3 = [a, n, zf];
    const Sh = u(rig.rest['upperArm' + side]);
    const E = u(rig.rest['forearm' + side]);
    const W = u(rig.rest['hand' + side]);
    /** a point of the arm: `t` along it from `o`, `front` toward the thumb side, `inw` toward the body */
    const P = (o: V3, t: number, front = 0, inw = 0): V3 => add(add(add(o, a, t), zf, front), n, inw);
    // shoulder: the deltoid lies along the arm, fullest at the point of the shoulder and tapering into the upper arm
    el('upperArm' + side, P(Sh, 0.058, 0, -0.002), [0.084 + cloth * 0.5, 0.044 * g + cloth * 0.5, 0.058 * g + cloth * 0.7], 0.028, false, armM);
    el('upperArm' + side, P(Sh, 0.028, 0, 0.008), [0.047 * g + cloth * 0.3, 0.042 * g + cloth * 0.3, 0.054 * g + cloth * 0.7], 0.03);
    rc('upperArm' + side, P(Sh, 0.022, 0, 0.004), E, 0.044 * g, 0.033 * g, 0.026, true);
    el('upperArm' + side, P(Sh, 0.168, 0.019, 0.004), [0.082, 0.033 * g, 0.035 * g], mk, false, armM); // biceps
    el('upperArm' + side, P(Sh, 0.135, -0.019, 0), [0.098, 0.035 * g, 0.035 * g], mk, false, armM); // triceps
    // elbow: narrow and bony, the two knobs at its sides and the point behind
    el('forearm' + side, E, [0.03, 0.0365 * g, 0.031 * g], 0.018, false, armM);
    el('forearm' + side, P(E, -0.006, -0.027, -0.002), [0.019, 0.016, 0.0145], 0.01, false, armM);
    // forearm: full just below the elbow, a long taper, then a flat wrist
    rc('forearm' + side, E, P(E, 0.25), 0.0335 * g, 0.0205 * (0.5 + g / 2), 0.022, true);
    el('forearm' + side, P(E, 0.064, 0.013, -0.009), [0.077, 0.031 * g, 0.033 * g], mk, false, armM); // brachioradialis and extensors
    el('forearm' + side, P(E, 0.072, -0.008, 0.012), [0.076, 0.031 * g, 0.033 * g], mk, false, armM); // flexors
    el('forearm' + side, P(E, 0.207, 0, 0), [0.062, 0.02, 0.028], 0.02, false, armM); // where the forearm turns flat
    el('forearm' + side, P(E, 0.251, -0.021, -0.008), [0.011, 0.009, 0.0095], 0.008, false, armM); // the knob of the ulna
    buildHand(side, W, a, n, zf, armM);

    // leg
    const H = u(rig.rest['thigh' + side]);
    const K = u(rig.rest['shin' + side]);
    const A = u(rig.rest['foot' + side]);
    rc('thigh' + side, add(H, [sg * 0.006, -0.012, 0]), K, (0.083 + 0.005 * f) * g, 0.049 * g, 0.032, true);
    el('thigh' + side, add(mid(H, K), [sg * 0.006, 0.028, 0.026]), [0.056 * g, 0.165, 0.056 * g], 0.026); // front of the thigh
    el('thigh' + side, add(K, [sg * 0.028, 0.17, 0.004]), [0.036 * g, 0.125, 0.044 * g], 0.026); // its outer sweep
    el('thigh' + side, add(mid(H, K), [0, 0.02, -0.029]), [0.056 * g, 0.165, 0.05 * g], 0.028); // hamstrings
    el('thigh' + side, add(mid(H, K), [-sg * 0.022, 0.095, -0.002]), [0.043 * g, 0.115, 0.047 * g], 0.03); // inner thigh
    el('thigh' + side, add(K, [sg * -0.023, 0.072, 0.027]), [0.027 * g, 0.052, 0.026 * g], 0.018); // the teardrop above the knee
    // knee: a flat cap with the tendon running down from it, hollows beside it and behind
    el('shin' + side, add(K, [0, 0.002, 0.002]), [0.0455 * g, 0.056, 0.046 * g], 0.028);
    el('shin' + side, add(K, [0, 0.004, 0.04]), [0.025, 0.029, 0.0135], 0.018);
    rc('shin' + side, add(K, [0, -0.02, 0.04]), add(K, [0, -0.066, 0.033]), 0.012, 0.0105, 0.016, false);
    if (!gi) carve(add(K, [0, -0.004, -0.07]), [0.02, 0.045, 0.02], 0.02);
    rc('shin' + side, K, A, 0.043 * g, 0.029, 0.022, true);
    rc('shin' + side, add(K, [0, -0.075, 0.028]), add(A, [0, 0.07, 0.018]), 0.0125, 0.0085, 0.016, false); // shin bone
    el('shin' + side, [A[0] + sg * 0.018, 0.392, -0.027], [0.038 * g, 0.1, 0.043 * g], 0.022); // calf, outer head
    el('shin' + side, [A[0] - sg * 0.019, 0.375, -0.029], [0.041 * g, 0.108, 0.047 * g], 0.022); // calf, inner head
    rc('shin' + side, [A[0], 0.24, -0.034], [A[0], 0.052, -0.035], 0.019, 0.019, 0.03, false); // achilles, running into the heel
    // foot: heel, instep, a wide ball, a hollow arch and five toes
    el('foot' + side, add(A, [0, -0.043, -0.019]), [0.0285, 0.0425, 0.0345], 0.03, true); // heel: a wedge, not a ball
    el('foot' + side, add(A, [sg * 0.024, -0.002, -0.012]), [0.01, 0.015, 0.015], 0.022); // outer ankle bone, lower
    el('foot' + side, add(A, [sg * -0.025, 0.012, -0.002]), [0.01, 0.016, 0.016], 0.022); // inner ankle bone, higher
    rc('foot' + side, [A[0], 0.047, -0.008], [A[0] + sg * 0.004, 0.027, 0.096], 0.031, 0.024, 0.02, true);
    rc('foot' + side, [A[0] - sg * 0.002, 0.075, 0.004], [A[0] - sg * 0.012, 0.03, 0.095], 0.025, 0.015, 0.022, false); // instep
    el('foot' + side, [A[0] + sg * 0.004, 0.02, 0.102], [0.048, 0.0205, 0.03], 0.014, true);
    carve([A[0] - sg * 0.04, -0.004, 0.038], [0.021, 0.022, 0.048], 0.016); // arch
    for (let i = 0; i < 5; i++) {
      const x = A[0] + sg * TOES.x[i], r = TOES.r[i];
      rc('toe' + side, [x, r + 0.003, TOES.z - 0.004], [x - sg * 0.001 * i, r * 0.88 + 0.001, TOES.z + TOES.len[i]], r, r * 0.9, 0.003, true);
    }
  }

  // ---- gi: jacket body, lapels, belt ----------------------------------------------------------------------
  /** left lapel centre line (crosses over to the right hip) and right lapel (tucks under it) */
  const lapelL: V3[] = [], lapelR: V3[] = [];
  /** front edge of the outer panel continuing below the belt to the hem */
  let edgeTail: [V3, V3] | null = null;
  const lapelR0 = 0.0205;
  if (gi) {
    // jacket body: cut straighter than the torso, bloused over the belt
    el('spine2', [0, 1.34, -0.014], [(0.17 - 0.014 * f) * gt, 0.17, 0.121 * gt], 0.03, true);
    el('spine2', [0, 1.418, -0.022], [sh - 0.028, 0.076, 0.098], 0.035, true);
    // gathered at the belt, bloused just above it
    folded(el('spine1', [0, 1.14, -0.002], [(0.164 - 0.012 * f) * gt, 0.105, 0.12 * gt], 0.035, true), 0.004,
      (x, y, z) => 0.003 * bell(y - 1.1, 0.04) * Math.sin(x * 74 + 2.6 * Math.sin(x * 31 + y * 55) + z * 45) * (0.6 + 0.4 * Math.sin(x * 23 + 1)));
    // the yoke hangs from the neck to the point of the shoulder in one slope, so the shoulders are not two separate balls
    for (const sg of [1, -1]) rc('spine2', [sg * 0.056, 1.508, -0.034], [sg * (sh - 0.02), 1.428, -0.022], 0.039, 0.046, 0.038, false);
    el('spine2', [0, 1.36, 0.034], [0.162 - 0.012 * f, 0.1, 0.086 + 0.004 * f], 0.04); // the cloth spans the chest instead of clinging to it
    // lapels: a thick rolled band, sunk into the jacket so about a centimetre stands proud
    const shell = prims.slice();
    const surfZ = (x: number, y: number) => {
      // front surface of what has been built so far at (x, y), by bisection along +z
      let lo = -0.05, hi = 0.3;
      const X = x * s, Y = y * s;
      for (let i = 0; i < 22; i++) {
        const m = (lo + hi) / 2;
        let d = 1e9;
        for (const p of shell) if (!p.sub) d = Math.min(d, p.d(X, Y, m * s));
        if (d < 0) lo = m; else hi = m;
      }
      return lo;
    };
    const onChest = (x: number, y: number): V3 => [x, y, surfZ(x, y) - lapelR0 + 0.013];
    lapelL.push([0, 1.546, -0.094], [0.052, 1.542, -0.074], [0.078, 1.533, -0.03], [0.075, 1.5, 0.018], onChest(0.066, 1.462), onChest(0.037, 1.42), onChest(0.001, 1.36), onChest(-0.075, 1.2), onChest(-0.118, 1.068));
    lapelR.push([0, 1.546, -0.094], [-0.052, 1.542, -0.074], [-0.078, 1.533, -0.03], [-0.075, 1.5, 0.018], onChest(-0.066, 1.462), onChest(-0.037, 1.42), add(onChest(-0.002, 1.362), [0, 0, -0.016]));
    const lap = (pts: V3[], bones: string[]) => {
      for (let i = 0; i < pts.length - 1; i++) rc(bones[i], pts[i], pts[i + 1], lapelR0, lapelR0, 0.005, false);
    };
    lap(lapelL, ['spine2', 'spine2', 'spine2', 'spine2', 'spine2', 'spine2', 'spine2', 'spine1']);
    lap(lapelR, ['spine2', 'spine2', 'spine2', 'spine2', 'spine2', 'spine2']);
    edgeTail = [[-0.122, 1.01, 0.1], [-0.134, hemY, 0.118]];
    // belt: a band cinched around the waist, a flat knot and two hanging tails
    const brx = BELT.rx * gt * s, brz = BELT.rz * gt * s, by = BELT.y * s, bzc = BELT.zc * s, bh = BELT.h * s;
    const rm = Math.min(brx, brz);
    push({
      bone: 'pelvis', k: 0.004 * s, skin: false, c: [0, by, bzc], br: Math.max(brx, brz) + 0.04 * s, r: 0.02 * s,
      d: (x, y, z) => {
        const l = Math.hypot(x / brx, (z - bzc) / brz);
        const dr = Math.abs((l - 1.0) * rm) - 0.011 * s;
        const dy = Math.abs(y - by) - bh;
        return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) - 0.003 * s;
      },
    });
    // knot: two crossed lobes and the wrap over the middle
    const kz = BELT.knot[2] * gt + (1 - gt) * 0.01;
    el('pelvis', [0.013, BELT.knot[1] + 0.003, kz], [0.026, 0.017, 0.017], 0.004, false, frame([0, 0, 1], [0.35, 1, 0]));
    el('pelvis', [-0.013, BELT.knot[1] - 0.001, kz], [0.026, 0.017, 0.017], 0.004, false, frame([0, 0, 1], [-0.35, 1, 0]));
    rc('pelvis', [0.002, BELT.knot[1] + 0.02, kz + 0.006], [-0.002, BELT.knot[1] - 0.02, kz + 0.006], 0.0125, 0.0125, 0.003, false);
    // tails: flat straps
    for (const t of BELT.tails) {
      const A = S([t[0][0], t[0][1], t[0][2] * gt]), Bq = S([t[1][0], t[1][1], t[1][2] * gt]);
      const cone = roundCone(A, Bq, 0.0205 * s, 0.0195 * s);
      const dir = norm([Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]]);
      const nrm = norm(cross(dir, cross([0, 0, 1], dir))); // strap faces forward
      const th = 0.0058 * s, L = len(A, Bq) + 0.006 * s;
      push({
        bone: 'pelvis', k: 0.003 * s, skin: false, c: mid(A, Bq), br: len(A, Bq) / 2 + 0.024 * s, r: 0.012 * s,
        d: (x, y, z) => Math.max(cone(x, y, z), Math.abs((x - A[0]) * nrm[0] + (y - A[1]) * nrm[1] + (z - A[2]) * nrm[2]) - th,
          (x - A[0]) * dir[0] + (y - A[1]) * dir[1] + (z - A[2]) * dir[2] - L) - 0.0015 * s,
      });
    }
  }

  // ---- garment fields (rest space, reference units) --------------------------
  const sleeveCut = outfit.sleeves === 'long' ? 0.535 : outfit.sleeves === 'short' ? 0.17 : -0.012;
  const hem = outfit.bottoms === 'spats' ? 0.125 : 0.63;
  const shL = u(rig.rest.upperArmL);
  const kneeL = u(rig.rest.shinL), ankleL = u(rig.rest.footL);
  const c = Math.SQRT1_2;
  const hairPrims = prims.filter((p) => hairSet.has(p));
  const polyDist = (pts: V3[], x: number, y: number, z: number): number => {
    // distance across the lapel band, measured in the plane of the chest (depth ignored: the band is a cylinder, so
    // its true distance to its own centre line is the same everywhere on it)
    let best = 1;
    if (z < -0.02) return best;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], bq = pts[i + 1];
      const bx = bq[0] - a[0], by = bq[1] - a[1];
      const l2 = bx * bx + by * by;
      if (l2 < 1e-8) continue;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by) / l2));
      if (Math.abs(z - (a[2] + (bq[2] - a[2]) * t)) > 0.07) continue;
      const d = Math.hypot(x - a[0] - bx * t, y - a[1] - by * t);
      if (d < best) best = d;
    }
    return best;
  };
  const fields = (X: number, Y: number, Z: number, out: Float32Array | number[]) => {
    const x = X / s, y = Y / s, z = Z / s;
    const ax = Math.abs(x);
    // distance along the arm from the shoulder (both sides via |x|), and radial distance from the arm axis
    const along = (ax - shL[0]) * c + (y - shL[1]) * -c;
    const apx = ax - shL[0] - along * c, apy = y - shL[1] + along * c, apz = z - shL[2];
    const armR = Math.hypot(apx, apy, apz);
    let top: number, bottom: number, rank = -1, trim = -1, bar = -1, edge = 1;
    if (gi) {
      // neck opening: the skin between the inner edges of the two lapels
      const yl = Math.min(y, 1.478);
      const xL = yl > 1.36 ? 0.001 + (yl - 1.36) * 0.6017 : 0.001 - (1.36 - yl) * 0.475;
      const xR = yl > 1.42 ? -0.072 + (1.478 - yl) * 0.6034 : -0.037 + (1.42 - yl) * 0.6;
      const v = Math.min(z, xL - 0.0165 - x, x - xR - 0.0165);
      const neck = Math.max(1.5 - y + Math.max(0, -z) * 0.3, Math.hypot(x, z + 0.012) - (z < 0.02 ? 0.07 : 0.07 + Math.min(0.028, (z - 0.02) * 1.2)));
      // sleeve: to the cuff, including the inside of the cuff opening but not the wrist passing through it
      const sleeve = Math.min(0.506 - along, along < 0.45 ? 1 : armR - 0.041 * g);
      top = Math.min(y - hemY + 0.004, sleeve, neck, -v, 1.565 - y);
      // the collar is cloth all the way round the neck, wherever the opening above says skin
      if (y > 1.4 && ax < 0.12) {
        let dc = 1;
        for (const pts of [lapelL, lapelR]) for (let i = 0; i < 5; i++) dc = Math.min(dc, segParam(x, y, z, pts[i], pts[i + 1])[0]);
        top = Math.max(top, lapelR0 + 0.0035 - dc);
      }
      const legR = Math.hypot(ax - (kneeL[0] + (ankleL[0] - kneeL[0]) * 0.8), z - (kneeL[2] + (ankleL[2] - kneeL[2]) * 0.8));
      const cuffY = kneeL[1] + (ankleL[1] - kneeL[1]) * 0.8;
      bottom = Math.min(1.0 - y, y - cuffY + 0.006, 0.3 - ax, y > cuffY + 0.05 ? 1 : legR - 0.047);
      // women wear a rash guard under the jacket: show it in the neck opening
      if (f) trim = Math.min(v, 1.452 - y - Math.max(0, ax - 0.03) * 0.25);
      const t0a: V3 = [BELT.tails[0][0][0], BELT.tails[0][0][1], BELT.tails[0][0][2] * gt], t0b: V3 = [BELT.tails[0][1][0], BELT.tails[0][1][1], BELT.tails[0][1][2] * gt];
      const t1a: V3 = [BELT.tails[1][0][0], BELT.tails[1][0][1], BELT.tails[1][0][2] * gt], t1b: V3 = [BELT.tails[1][1][0], BELT.tails[1][1][1], BELT.tails[1][1][2] * gt];
      const [d0, t0] = segParam(x, y, z, t0a, t0b);
      const [d1] = segParam(x, y, z, t1a, t1b);
      const kz = BELT.knot[2] * gt + (1 - gt) * 0.01;
      const knot = 0.036 - Math.hypot((x - BELT.knot[0]) * 0.8, y - BELT.knot[1], (z - kz) * 1.1);
      rank = Math.max(Math.min(BELT.h + 0.004 - Math.abs(y - BELT.y), 0.3 - ax), 0.0245 - d0, 0.0245 - d1, knot);
      // continuous along the tail (below 0 above the bar, above 1 past it) so its two ends are drawn crisply in the shader
      bar = d0 < 0.034 ? (t0 - 0.5) / 0.43 : -1;
      edge = Math.min(polyDist(lapelL, x, y, z), polyDist(lapelR, x, y, z));
      if (edgeTail && z > 0 && y < 1.02) edge = Math.min(edge, Math.hypot(x - (edgeTail[0][0] + (edgeTail[1][0] - edgeTail[0][0]) * sstep(edgeTail[0][1], edgeTail[1][1], y)), Math.max(0, hemY - y)));
    } else {
      // crew neck, sitting on the base of the neck: higher behind than in front. The sleeve ends where the arm (not the
      // flank beside it) passes the cut
      // (the opening: inside a column round the neck and above a plane that tips down to the front, with a rounded corner)
      const column = Math.hypot(x, z + 0.012) - (0.066 + 0.32 * Math.max(-0.025, Math.min(0.045, y - 1.515))) + 0.032, floor = 1.502 - 0.3 * (z - 0.012) - y + 0.032;
      const opening = Math.min(Math.max(column, floor), 0) + Math.hypot(Math.max(column, 0), Math.max(floor, 0)) - 0.032;
      const neckR = Math.min(1.566 - y, opening);
      const sleeve = Math.max(sleeveCut - along, armR - 0.088);
      top = Math.min(y - 1.02, sleeve, neckR);
      bottom = Math.min(1.048 - y, y - hem, 0.3 - ax);
      rank = Math.min(1.048 - y, y - 1.012, 0.3 - ax);
      // trim: shoulder/side panel and a slim stripe down the outside of the shorts
      const cuff = outfit.sleeves === 'none' ? -1 : Math.min(0.014 - Math.abs(sleeveCut - 0.014 - along), 0.6 - along, 0.088 - armR);
      // (down the outer side, along the axis of the leg)
      const zAxis = y > kneeL[1] ? 0.004 * (rig.rest.thighL[1] / s - y) / (rig.rest.thighL[1] / s - kneeL[1]) : 0.004 - 0.016 * Math.min(1, (kneeL[1] - y) / (kneeL[1] - ankleL[1]));
      const outer = ax - (kneeL[0] + Math.max(0, y - 0.86) * 0.35) - 0.018;
      const stripe = Math.min(1.012 - y, y - hem, 0.012 - Math.abs(z - zAxis), outer, 0.3 - ax);
      trim = Math.max(cuff, stripe); // (the side seam piping of the top is drawn by the material)
    }
    // hair: the scalp itself is coloured in the shader from the analytic hairline; this field marks the masses
    // that stand off the skull (bun, tail, lumps of longer hair)
    let hair = -0.05;
    if (hairPrims.length && y > 1.55) {
      let d = 1e9;
      for (let i = 0; i < hairPrims.length; i++) {
        const p = hairPrims[i];
        const dx = X - p.c[0], dy = Y - p.c[1], dz = Z - p.c[2];
        if (dx * dx + dy * dy + dz * dz > (p.br + 0.07 * s) * (p.br + 0.07 * s)) continue;
        // the same smooth union the mesher uses, so the field follows the blended surface of overlapping lumps
        const di = p.d(X, Y, Z), k = p.k;
        const h = Math.max(k - Math.abs(d - di), 0) / k;
        d = Math.min(d, di) - h * h * k * 0.25;
      }
      // clamped well inside the gate above, so the field has no step where a lump drops out of range
      hair = Math.max(-0.05, 0.006 - d / s);
    }
    out[0] = top * s; out[1] = bottom * s; out[2] = rank * s; out[3] = trim * s; out[4] = hair * s; out[5] = bar;
    // capped: a jump from centimetres to a metre inside one triangle is extrapolated by the GPU into dotted lines
    out[6] = Math.min(edge, 0.06);
  };

  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    if (p.sub) continue;
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p.bb ? p.bb[0][i] : p.c[i] - p.br);
      max[i] = Math.max(max[i], p.bb ? p.bb[1][i] : p.c[i] + p.br);
    }
  }
  // grid refinement: the head (everything above the collar) and the hands (the outer ends of the A-pose)
  const mHead = 0.5, mHand = 0.4;
  const wrist = rig.rest.handL;
  const lenses: Lens[] = [
    { axis: 1, t0: 1.5 * s, t1: 1.5 * s + (0.075 * s) / ((1 + mHead) / 2), m: mHead, c: [0, -0.005 * s] },
    { axis: 0, t0: wrist[0] - 0.1 * s, t1: wrist[0] - 0.1 * s + (0.07 * s) / ((1 + mHand) / 2), m: mHand, c: [wrist[1] - 0.055 * s, wrist[2]] },
  ];
  // grappling shorts hang a little off the thigh and flare to the hem; spats and rash guards are skin-tight and do not
  const thighX = rig.rest.thighL[0] / s;
  const drape = gi || outfit.bottoms !== 'shorts' ? undefined : (X: number, Y: number, Z: number): number => {
    const x = X / s, y = Y / s, z = Z / s, ax = Math.abs(x);
    if (y < hem - 0.004 || y > 0.94 || ax > 0.28) return 0;
    const down = sstep(0.93, 0.66, y);
    // less on the inner side, where the two legs nearly meet
    const side = 0.45 + 0.55 * sstep(thighX - 0.05, thighX + 0.01, ax);
    const fold = 0.0013 * Math.sin(y * 88 + ax * 70 + 2.4 * Math.sin(z * 34 + y * 21)) * bell(y - 0.79, 0.09);
    return (0.0012 + 0.0072 * down * side + fold) * sstep(0.94, 0.89, y) * sstep(hem - 0.004, hem + 0.002, y) * s;
  };

  return { rig, outfit, prims, fields, drape, bounds: { min, max }, lenses };

  // =========================================================================================================
  // head
  // =========================================================================================================
  function buildHead() {
    const H = 'head';
    // skull: a full, slightly flat-topped vault with the forehead in front and the back of the head behind
    el(H, [0, 1.721, -0.013], [0.0768 - 0.002 * f, 0.082, 0.09], 0.03, true);
    el(H, [0, 1.713, 0.018], [0.0665 - 0.002 * f, 0.082, 0.072 - 0.002 * f], 0.024, true);
    el(H, [0, 1.709, -0.034], [0.067 - 0.002 * f, 0.069, 0.069], 0.034, true);
    el(H, [0, 1.662, 0.032], [0.0578 - 0.003 * f, 0.07, 0.062], 0.028, true); // face
    el(H, [0, 1.622, 0.036], [0.039 - 0.003 * f, 0.024, 0.046], 0.022); // floor of the mouth, under the jaw
    for (const sg of [1, -1]) {
      // the temples are hollow above the cheek bone, so the head is not a ball
      carve([sg * (0.091 - 0.002 * f), 1.716, 0.048], [0.02, 0.031, 0.036], 0.022);
      // mandible: from the angle below the ear forward to the chin
      rc(H, [sg * (0.0495 - 0.007 * f), 1.6195, 0.006], [sg * (0.0185 - 0.003 * f), 1.5895 + 0.002 * f, 0.082], 0.012 - 0.002 * f, 0.0138 - 0.002 * f, 0.018, true);
      if (!f) el(H, [sg * 0.047, 1.628, 0.016], [0.012, 0.02, 0.019], 0.018); // corner of the jaw
      // cheek bone and the soft cheek below it
      el(H, [sg * (0.048 - 0.002 * f), 1.6665, 0.052], [0.0195, 0.0145, 0.024], 0.022);
      el(H, [sg * 0.034, 1.636, 0.055], [0.019, 0.026, 0.027], 0.03);
    }
    el(H, [0, 1.5905 + 0.002 * f, 0.0865 - 0.003 * f], [0.022 - 0.004 * f, 0.016, 0.016], 0.014); // chin
    el(H, [0, 1.6225, 0.072], [0.034 - 0.002 * f, 0.023, 0.03], 0.018); // muzzle (teeth behind the lips)
    for (const sg of [1, -1]) {
      // eye socket, the eyeball sitting in it, and the two lids wrapped over the ball
      carve([sg * 0.0315, 1.6885, 0.097], [0.022, 0.0132, 0.0195], 0.008);
      el(H, [sg * FACE.eyeX, 1.688, 0.068], [0.0168, 0.013, 0.0125], 0.004);
      rc(H, [sg * 0.0185, 1.6905, 0.0784], [sg * 0.0312, 1.695, 0.0806], 0.0026, 0.0031, 0.0035, false);
      rc(H, [sg * 0.0312, 1.695, 0.0806], [sg * 0.044, 1.6905, 0.0742], 0.0031, 0.0025, 0.0035, false);
      rc(H, [sg * 0.019, 1.6845, 0.0778], [sg * 0.0312, 1.6822, 0.0793], 0.0024, 0.0027, 0.0035, false);
      rc(H, [sg * 0.0312, 1.6822, 0.0793], [sg * 0.0435, 1.685, 0.0738], 0.0027, 0.0022, 0.0035, false);
      // brow ridge
      rc(H, [sg * 0.013, 1.7045, 0.0885 - 0.002 * f], [sg * 0.05, 1.7058, 0.0705 - 0.001 * f], 0.009 - 0.003 * f, 0.0072 - 0.0024 * f, 0.014, false);
    }
    // nose: bridge, tip, wings, and the columella underneath
    rc(H, [0, 1.695, 0.0865], [0, 1.657, 0.109 - 0.002 * f], 0.0064 - 0.0008 * f, 0.0074 - 0.001 * f, 0.006, false);
    el(H, [0, FACE.noseTipY, 0.1125 - 0.002 * f], [0.0092 - 0.001 * f, 0.0078, 0.0086], 0.007);
    rc(H, [0, 1.6462, 0.1085 - 0.002 * f], [0, 1.645, 0.0955], 0.0038, 0.0045, 0.005, false);
    for (const sg of [1, -1]) rc(H, [sg * 0.0065, 1.6488, 0.1065 - 0.002 * f], [sg * (0.0118 - 0.001 * f), 1.647, 0.095 - 0.001 * f], 0.0057, 0.0054 - 0.0004 * f, 0.006, false);
    // lips
    el(H, [0, 1.6226, 0.099], [0.022, 0.0056 + 0.0006 * f, 0.0074 + 0.0008 * f], 0.004);
    el(H, [0, 1.6108, 0.0975], [0.019, 0.0064 + 0.0008 * f, 0.0078 + 0.0008 * f], 0.004);
    carve([0, 1.6025, 0.1135], [0.021, 0.0062, 0.0125], 0.008); // groove between the lower lip and the chin
    // ears: a shell standing off the skull, with its rolled rim, the hollow, the flap before the canal and the lobe
    for (const sg of [1, -1]) {
      const fr = frame([sg * 0.87, 0.03, 0.49], [0, 0.97, -0.24]);
      const cE: V3 = [sg * 0.0795, 1.672, -0.012];
      /** a point of the ear: up, back, and out from its plane */
      const E = (up: number, back: number, out = 0): V3 => add(add(add(cE, fr[1], up), fr[2], -sg * back), fr[0], out);
      el(H, E(0.001, 0, -0.0012), [0.0042, 0.027, 0.0165], 0.005, false, fr);
      const rim: [number, number][] = [[0.003, -0.0115], [0.019, -0.009], [0.028, 0.0015], [0.0235, 0.0125], [0.01, 0.0155], [-0.006, 0.012], [-0.017, 0.0045]];
      for (let i = 0; i < rim.length - 1; i++) rc(H, E(rim[i][0], rim[i][1], 0.0025), E(rim[i + 1][0], rim[i + 1][1], 0.0025), 0.0037, 0.0036, 0.002, false);
      el(H, E(-0.0225, 0, 0.0004), [0.0052, 0.0085, 0.0085], 0.005, false, fr); // lobe
      carve(E(-0.002, -0.001, 0.0085), [0.0062, 0.0135, 0.0085], 0.003, fr); // hollow
      rc(H, E(-0.009, 0.0045, 0.0012), E(0.0125, 0.0045, 0.0008), 0.0026, 0.0024, 0.0025, false); // inner ridge
      el(H, E(-0.0055, -0.012, 0.0018), [0.0036, 0.0055, 0.0042], 0.003, false, fr); // tragus
    }
  }

  // =========================================================================================================
  // hair: every style is a mass (or masses) on the skull, cut cleanly at the hairline
  // =========================================================================================================
  function buildHair() {
    const style = outfit.hair;
    if (style === 'none' || style === 'buzz') return;
    const H = 'head';
    const start = prims.length;
    const lift = style === 'bun' || style === 'ponytail' ? 0.004 : 0;
    /** an ellipsoid shell around the skull, trimmed to the hairline */
    const cap = (c: V3, r: V3, k: number, trim = 0) => {
      const C = S(c), R = S(r);
      const base = ellipsoid(C, R);
      const mr = Math.max(R[0], R[1], R[2]);
      capSet.add(push({
        bone: H, k: k * s, skin: true, c: C, br: mr, r: Math.min(R[0], R[1], R[2]),
        d: (x, y, z) => Math.max(base(x, y, z), -(hairline(x / s, y / s, z / s, lift) + trim) * s),
        bb: [[C[0] - R[0], C[1] - R[1], C[2] - R[2]], [C[0] + R[0], C[1] + R[1], C[2] + R[2]]],
      }));
    };
    if (style === 'short') {
      // short crop: close on the sides, a little length on top brushed forward
      cap([0, 1.722, -0.006], [0.0805, 0.094, 0.1015], 0.006);
      cap([0, 1.762, 0.004], [0.064, 0.052, 0.086], 0.012);
    } else if (style === 'textured') {
      // short and messy on top: separate clumps lying on the skull, faded sides
      cap([0, 1.722, -0.006], [0.08, 0.093, 0.101], 0.006);
      cap([0, 1.758, 0.002], [0.066, 0.053, 0.088], 0.012);
      const N = 17, tilt = 0.21, cosMax = Math.cos(0.91);
      for (let i = 0; i < N; i++) {
        const pol = Math.acos(1 - ((i + 0.5) / N) * (1 - cosMax)), az = i * 2.39996 + 0.6;
        const dx = Math.sin(pol) * Math.cos(az), dy0 = Math.cos(pol), dz0 = Math.sin(pol) * Math.sin(az);
        const dy = dy0 * Math.cos(tilt) - dz0 * Math.sin(tilt), dz = dz0 * Math.cos(tilt) + dy0 * Math.sin(tilt);
        const r = 0.0185 + 0.0045 * Math.sin(i * 2.1 + 0.5);
        const c: V3 = [0.0765 * 1.02 * dx, 1.712 + 0.092 * 1.02 * dy, -0.004 + 0.097 * 1.02 * dz];
        if (hairline(c[0], c[1], c[2]) < 0.016) continue; // nothing hangs over the hairline
        el(H, c,
          [r * (1 + 0.18 * Math.sin(i * 1.3)), r * 0.5, r * (1 + 0.18 * Math.cos(i * 1.7))], 0.007);
      }
    } else if (style === 'bun') {
      cap([0, 1.718, -0.006], [0.0805, 0.0945, 0.1015], 0.006);
      el(H, [0, 1.782, -0.088], [0.037, 0.035, 0.037], 0.008, true);
      el(H, [0, 1.766, -0.074], [0.03, 0.022, 0.03], 0.01);
    } else if (style === 'ponytail') {
      // gathered high on the back of the head, then a tail that thins to its end
      cap([0, 1.718, -0.006], [0.0805, 0.0945, 0.1015], 0.006);
      el(H, [0, 1.75, -0.084], [0.032, 0.03, 0.024], 0.02);
      const tail: [V3, number][] = [[[0, 1.757, -0.092], 0.013], [[0, 1.75, -0.112], 0.017], [[0, 1.712, -0.127], 0.0185], [[0, 1.66, -0.121], 0.0155], [[0, 1.615, -0.106], 0.0105], [[0, 1.585, -0.097], 0.0065]];
      for (let i = 0; i < tail.length - 1; i++) rc(H, tail[i][0], tail[i + 1][0], tail[i][1], tail[i + 1][1], 0.008, i === 2);
    } else if (style === 'braids') {
      // braided rows straight back, gathered into a short tail of braids at the nape, each thinning to its end
      cap([0, 1.719, -0.006], [0.0815, 0.0955, 0.1025], 0.006);
      const ends = [1.588, 1.572, 1.578, 1.594];
      [-0.03, -0.01, 0.01, 0.03].forEach((x, i) => {
        rc(H, [x, 1.664, -0.091], [x * 1.2, 1.625, -0.1], 0.0105, 0.0088, 0.004, true);
        rc(H, [x * 1.2, 1.625, -0.1], [x * 1.32, ends[i], -0.096], 0.0088, 0.005, 0.004, false);
      });
    }
    for (let i = start; i < prims.length; i++) if (!capSet.has(prims[i])) hairSet.add(prims[i]);
  }

  // =========================================================================================================
  // hand: palm, knuckles, four separate fingers and an opposed thumb
  // =========================================================================================================
  function buildHand(side: 'L' | 'R', W: V3, a: V3, n: V3, zf: V3, armM: M3) {
    const hb = 'hand' + side;
    /** a point of the hand: `t` past the wrist, `z` toward the thumb, `inw` toward the palm */
    const P = (t: number, z = 0, inw = 0): V3 => add(add(add(W, a, t), zf, z), n, inw);
    rc(hb, P(-0.014), P(0.022), 0.0205 * (0.5 + g / 2), 0.0185, 0.012, true);
    el(hb, P(0.006), [0.031, 0.0185, 0.0295], 0.012, false, armM); // wrist, wider than deep
    el(hb, P(0.048, -0.0005), [0.051, 0.0122, 0.039], 0.011, true, armM); // palm (no thicker: the planner settles hands on it)
    rc(hb, P(0.083, 0.029, 0.001), P(0.077, -0.028, 0.001), 0.0122, 0.0108, 0.01, false); // across the knuckles
    el(hb, P(0.038, 0.0225, 0.0065), [0.033, 0.0135, 0.0175], 0.009, false, armM); // the pad of the thumb
    el(hb, P(0.043, -0.027, 0.0055), [0.034, 0.0115, 0.013], 0.009, false, armM); // the heel of the hand
    for (let i = 0; i < 4; i++) {
      const lean = HAND.fan[i];
      const dir: V3 = [a[0] * Math.cos(lean), a[1] * Math.cos(lean), Math.sin(lean)];
      const base = P(HAND.base[i], HAND.z[i]);
      el(hb, add(add(base, a, -0.003), n, -0.0046), [0.0098, 0.0062, 0.0086], 0.007, false, armM); // knuckle
      const cuts = [0, HAND.joint[0], HAND.joint[1], 1];
      const r = HAND.r[i], rad = [r, r * 0.9, r * 0.84, r * 0.72], len = HAND.len[i];
      const bones = ['fingerA', 'fingerB', 'fingerC'];
      for (let j = 0; j < 3; j++) {
        // each segment thins a little between its joints, so the joints read
        const p0 = add(base, dir, len * cuts[j]), p1 = add(base, dir, len * cuts[j + 1]), m = mid(p0, p1);
        rc(bones[j] + side, p0, m, rad[j], rad[j + 1] * 0.94, 0.0015, true);
        rc(bones[j] + side, m, p1, rad[j + 1] * 0.94, rad[j + 1], 0.0015, true);
      }
      el('fingerC' + side, add(add(base, dir, len * 0.89), n, 0.0016), [0.0095, r * 0.66, r * 0.8], 0.003, false, armM); // the pad of the tip
    }
    const td = thumbDir(side);
    const thA = u(rig.rest['thumbA' + side]);
    rc('thumbA' + side, add(thA, td, -0.02), add(thA, td, 0.024), 0.0162, 0.0124, 0.006, true);
    rc('thumbA' + side, add(thA, td, 0.024), add(thA, td, 0.041), 0.0124, 0.0116, 0.003, true);
    rc('thumbB' + side, add(thA, td, 0.041), add(thA, td, 0.057), 0.0114, 0.0103, 0.002, true);
    rc('thumbB' + side, add(thA, td, 0.057), add(thA, td, 0.073), 0.0108, 0.0092, 0.002, true);
    el('thumbB' + side, add(add(thA, td, 0.064), n, 0.0018), [0.011, 0.0068, 0.0085], 0.003, false, armM);
    // the web between the thumb and the first finger
    rc(hb, add(thA, td, 0.014), P(0.078, 0.028, 0.003), 0.0075, 0.0062, 0.012, false);
  }
}

const hairSet = new WeakSet<Prim>();
const capSet = new WeakSet<Prim>();

export function bodyKey(params: BodyParams, outfit: OutfitParams, voxel: number): string {
  return ['v11', params.sex, params.height.toFixed(3), params.build.toFixed(2), outfit.attire, outfit.sleeves, outfit.bottoms, outfit.hair, voxel.toFixed(4)].join('|');
}
