// Surface-nets mesher: converts the body SDF into one continuous skinned mesh.
// Pure TypeScript with no DOM / three.js dependency so it runs in a Web Worker and in Node tests.
//
// The sampling grid is not uniform: "lenses" (see bodySdf.ts) funnel the grid lines together around the head and the
// hands, so those small regions are meshed at about twice the linear resolution of the body while the mesh stays one
// watertight surface. Everything else about surface nets is unchanged: one vertex per sign-changing cell, one quad per
// sign-changing grid edge.
import { BONE_INDEX, SKIN_HELPERS, SKIN_NEIGHBOURS, BONES } from './skeleton';

const PELVIS = BONE_INDEX.pelvis, THIGH_L = BONE_INDEX.thighL, THIGH_R = BONE_INDEX.thighR;
/** elbows and knees: [upper bone, lower bone, the half-turning helper between them] */
const HINGES = SKIN_HELPERS.flatMap((h, i) => (/^(elbow|knee)/.test(h.name) ? [[BONE_INDEX[h.between[0]], BONE_INDEX[h.between[1]], BONES.length + i]] : []));
import type { BodyModel, Lens, Prim } from './bodySdf';

export interface BodyMesh {
  position: Float32Array;
  normal: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  /** garment fields [top, bottom, rank, trim] (metres, signed) */
  garment: Float32Array;
  /** [hair field, rank-bar coordinate, cavity (0 open .. 1 deep crease), distance to the jacket edge line] */
  extra: Float32Array;
  /** dominant bone index per vertex (for limb highlighting) */
  bone: Float32Array;
  index: Uint32Array;
  stats: { vertices: number; triangles: number; ms: number; voxel: number };
}

function evalList(list: Prim[], x: number, y: number, z: number) {
  let d = 1e9;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    // lower bound from the bounding sphere: skip primitives too far away to change the result
    const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
    const lb = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br;
    const k = p.k;
    if (p.sub) {
      // smooth subtraction: carve this primitive out of everything before it
      if (lb >= k - d) continue;
      const c = -p.d(x, y, z);
      const h = Math.max(k - Math.abs(d - c), 0) / k;
      d = Math.max(d, c) + h * h * k * 0.25;
    } else {
      if (lb >= d + k) continue;
      const v = p.d(x, y, z);
      const h = Math.max(k - Math.abs(d - v), 0) / k;
      d = Math.min(d, v) - h * h * k * 0.25;
    }
  }
  return d;
}

// ---- lenses ------------------------------------------------------------------------------------------
// A lens is a funnel along one axis: beyond t0 the grid spacing along the axis shrinks smoothly to m (reached at t1)
// and the two other coordinates are scaled by the same factor about a centre line. t0 / t1 are in unwarped space.
const smooth = (t: number) => t * t * (3 - 2 * t);
function lensScale(l: Lens, u: number) {
  if (u <= l.t0) return 1;
  if (u >= l.t1) return l.m;
  return 1 + (l.m - 1) * smooth((u - l.t0) / (l.t1 - l.t0));
}
/** unwarped axis coordinate -> world */
function lensFwd(l: Lens, u: number) {
  if (u <= l.t0) return u;
  const w = l.t1 - l.t0;
  if (u >= l.t1) return l.t0 + w * (1 + l.m) * 0.5 + (u - l.t1) * l.m;
  const t = (u - l.t0) / w;
  return l.t0 + w * (t + (l.m - 1) * (t * t * t - 0.5 * t * t * t * t));
}
/** world axis coordinate -> unwarped */
function lensInv(l: Lens, uw: number) {
  if (uw <= l.t0) return uw;
  const end = lensFwd(l, l.t1);
  if (uw >= end) return l.t1 + (uw - end) / l.m;
  let a = l.t0, b = l.t1;
  for (let i = 0; i < 32; i++) {
    const c = (a + b) * 0.5;
    if (lensFwd(l, c) < uw) a = c; else b = c;
  }
  return (a + b) * 0.5;
}

/** Map an unwarped grid position to world space. out = [x, y, z, local scale]. */
export function warpPoint(lenses: Lens[], x: number, y: number, z: number, out: Float64Array | number[]) {
  let sc = 1;
  for (let i = 0; i < lenses.length; i++) {
    const l = lenses[i];
    if (l.axis === 1) {
      if (y > l.t0) {
        const s = lensScale(l, y);
        x = l.c[0] + (x - l.c[0]) * s;
        z = l.c[1] + (z - l.c[1]) * s;
        y = lensFwd(l, y);
        sc *= s;
      }
    } else {
      const ax = Math.abs(x);
      if (ax > l.t0) {
        const s = lensScale(l, ax);
        y = l.c[0] + (y - l.c[0]) * s;
        z = l.c[1] + (z - l.c[1]) * s;
        x = (x < 0 ? -1 : 1) * lensFwd(l, ax);
        sc *= s;
      }
    }
  }
  out[0] = x; out[1] = y; out[2] = z; out[3] = sc;
}

/** Grow a world-space box to the unwarped box that covers it (conservative). */
function unwarpBox(lenses: Lens[], lo: number[], hi: number[]) {
  for (let i = lenses.length - 1; i >= 0; i--) {
    const l = lenses[i];
    const grow = (ax: number, c: number, s: number) => {
      lo[ax] = Math.min(lo[ax], c + (lo[ax] - c) / s);
      hi[ax] = Math.max(hi[ax], c + (hi[ax] - c) / s);
    };
    if (l.axis === 1) {
      if (hi[1] <= l.t0) continue;
      const s = lensScale(l, lensInv(l, hi[1]));
      grow(0, l.c[0], s);
      grow(2, l.c[1], s);
      lo[1] = lensInv(l, lo[1]);
      hi[1] = lensInv(l, hi[1]);
    } else {
      const m = Math.max(Math.abs(lo[0]), Math.abs(hi[0]));
      if (m <= l.t0) continue;
      const s = lensScale(l, lensInv(l, m));
      grow(1, l.c[0], s);
      grow(2, l.c[1], s);
      const inv = (v: number) => (v < 0 ? -1 : 1) * lensInv(l, Math.abs(v));
      lo[0] = inv(lo[0]);
      hi[0] = inv(hi[0]);
    }
  }
}

export function generateBodyMesh(model: BodyModel, voxel: number): BodyMesh {
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = now();
  const h = voxel;
  const pad = h * 3;
  const B = 4; // block size in cells; blocks are grouped 2x2x2 into super blocks for culling
  const B3 = B * B * B;
  const prims = model.prims;
  const lenses = model.lenses ?? [];
  const warped = lenses.length > 0;

  // grid bounds in unwarped space
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const lo = [0, 0, 0], hi = [0, 0, 0];
  for (const p of prims) {
    if (p.sub) continue;
    for (let i = 0; i < 3; i++) {
      // several shapes blended together swell past each of their own boxes, so leave the blend width around them
      lo[i] = (p.bb ? p.bb[0][i] : p.c[i] - p.br) - p.k * 0.5;
      hi[i] = (p.bb ? p.bb[1][i] : p.c[i] + p.br) + p.k * 0.5;
    }
    if (warped) unwarpBox(lenses, lo, hi);
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], lo[i]);
      max[i] = Math.max(max[i], hi[i]);
    }
  }
  for (let i = 0; i < 3; i++) { min[i] -= pad; max[i] += pad; }

  const nsb = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / (h * B * 2)));
  const nb = nsb.map((n) => n * 2);
  const nx = nb[0] * B + 1, ny = nb[1] * B + 1, nz = nb[2] * B + 1;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const nBlocks = nb[0] * nb[1] * nb[2];
  const blockPrims: (Prim[] | null)[] = new Array(nBlocks).fill(null);
  const blockSlot = new Int32Array(nBlocks).fill(-1);
  const active: number[] = [];
  const w = new Float64Array(4);
  const wc = new Float64Array(4);

  /** world-space bounding sphere of a (possibly warped) cube of the grid -> bs = [cx, cy, cz, r] */
  const bs = new Float64Array(4);
  const sphere = (ux: number, uy: number, uz: number, hb: number) => {
    bs[0] = ux; bs[1] = uy; bs[2] = uz; bs[3] = Math.sqrt(3) * hb;
    if (!warped) return;
    warpPoint(lenses, ux, uy, uz, wc);
    let r2 = 0, any = wc[3] !== 1;
    for (let c = 0; c < 8; c++) {
      warpPoint(lenses, ux + (c & 1 ? hb : -hb), uy + (c & 2 ? hb : -hb), uz + (c & 4 ? hb : -hb), w);
      if (w[3] !== 1) any = true;
      const dx = w[0] - wc[0], dy = w[1] - wc[1], dz = w[2] - wc[2];
      r2 = Math.max(r2, dx * dx + dy * dy + dz * dz);
    }
    if (!any) return;
    bs[0] = wc[0]; bs[1] = wc[1]; bs[2] = wc[2];
    bs[3] = Math.sqrt(r2) * 1.08 + h * 0.25;
  };
  const near = (src: Prim[], cx: number, cy: number, cz: number, rB: number) => {
    const list: Prim[] = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i];
      const dx = cx - p.c[0], dy = cy - p.c[1], dz = cz - p.c[2];
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br < rB + p.k + h * 2) list.push(p);
    }
    return list;
  };
  /** mark the nodes owned by a cube of `n` cells at node (x0, y0, z0) as inside */
  const fillInside = (x0: number, y0: number, z0: number, n: number) => {
    const x1 = x0 + n === nx - 1 ? n + 1 : n, y1 = y0 + n === ny - 1 ? n + 1 : n, z1 = z0 + n === nz - 1 ? n + 1 : n;
    for (let k = 0; k < z1; k++) for (let j = 0; j < y1; j++) {
      const o = x0 + nx * (y0 + j + ny * (z0 + k));
      field.fill(-1, o, o + x1);
    }
  };

  // pass 1: sparse evaluation of the field (super block -> block -> nodes)
  for (let sz = 0; sz < nsb[2]; sz++) for (let sy = 0; sy < nsb[1]; sy++) for (let sx = 0; sx < nsb[0]; sx++) {
    sphere(min[0] + (sx + 0.5) * 2 * B * h, min[1] + (sy + 0.5) * 2 * B * h, min[2] + (sz + 0.5) * 2 * B * h, B * h);
    const sl = near(prims, bs[0], bs[1], bs[2], bs[3]);
    if (!sl.length) continue;
    const sd = evalList(sl, bs[0], bs[1], bs[2]);
    if (Math.abs(sd) > bs[3] * 1.7 + h) {
      if (sd < 0) fillInside(sx * 2 * B, sy * 2 * B, sz * 2 * B, 2 * B);
      continue;
    }
    for (let c = 0; c < 8; c++) {
      const bx = sx * 2 + (c & 1), by = sy * 2 + ((c >> 1) & 1), bz = sz * 2 + (c >> 2);
      sphere(min[0] + (bx + 0.5) * B * h, min[1] + (by + 0.5) * B * h, min[2] + (bz + 0.5) * B * h, B * h * 0.5);
      const list = near(sl, bs[0], bs[1], bs[2], bs[3]);
      if (!list.length) continue;
      const dc = evalList(list, bs[0], bs[1], bs[2]);
      if (Math.abs(dc) > bs[3] * 1.7 + h) {
        if (dc < 0) fillInside(bx * B, by * B, bz * B, B);
        continue;
      }
      const bi = bx + nb[0] * (by + nb[1] * bz);
      blockPrims[bi] = list;
      blockSlot[bi] = active.length;
      active.push(bi);
      const x1 = bx === nb[0] - 1 ? B + 1 : B, y1 = by === nb[1] - 1 ? B + 1 : B, z1 = bz === nb[2] - 1 ? B + 1 : B;
      for (let k = 0; k < z1; k++) {
        const z = min[2] + (bz * B + k) * h;
        for (let j = 0; j < y1; j++) {
          const y = min[1] + (by * B + j) * h;
          let o = bx * B + nx * (by * B + j + ny * (bz * B + k));
          if (warped) {
            for (let i = 0; i < x1; i++, o++) {
              warpPoint(lenses, min[0] + (bx * B + i) * h, y, z, w);
              field[o] = evalList(list, w[0], w[1], w[2]);
            }
          } else for (let i = 0; i < x1; i++, o++) field[o] = evalList(list, min[0] + (bx * B + i) * h, y, z);
        }
      }
    }
  }

  // pass 2: one vertex per sign-changing cell
  const vertIdx = new Int32Array(active.length * B3).fill(-1);
  const pos: number[] = [];
  const vertBlock: number[] = [];
  const vertScale: number[] = [];
  const corner = new Float32Array(8);
  for (let slot = 0; slot < active.length; slot++) {
    const bi = active[slot];
    const bx = bi % nb[0], by = Math.floor(bi / nb[0]) % nb[1], bz = Math.floor(bi / (nb[0] * nb[1]));
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const x = bx * B + i, y = by * B + j, z = bz * B + k;
      const o = x + nx * (y + ny * z);
      let mask = 0;
      for (let c = 0; c < 8; c++) {
        const v = field[o + (c & 1) + nx * (((c >> 1) & 1) + ny * ((c >> 2) & 1))];
        corner[c] = v;
        if (v < 0) mask |= 1 << c;
      }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let e = 0; e < 12; e++) {
        const axis = e >> 2; // 0:x 1:y 2:z
        const r = e & 3;
        let c0: number;
        if (axis === 0) c0 = (r & 1) * 2 + (r >> 1) * 4;
        else if (axis === 1) c0 = (r & 1) + (r >> 1) * 4;
        else c0 = (r & 1) + (r >> 1) * 2;
        const c1 = c0 + (1 << axis);
        const v0 = corner[c0], v1 = corner[c1];
        if (v0 < 0 === v1 < 0) continue;
        const t = v0 / (v0 - v1);
        sx += (c0 & 1) + (axis === 0 ? t : 0);
        sy += ((c0 >> 1) & 1) + (axis === 1 ? t : 0);
        sz += ((c0 >> 2) & 1) + (axis === 2 ? t : 0);
        n++;
      }
      vertIdx[slot * B3 + i + B * (j + B * k)] = pos.length / 3;
      const ux = min[0] + (x + sx / n) * h, uy = min[1] + (y + sy / n) * h, uz = min[2] + (z + sz / n) * h;
      if (warped) {
        warpPoint(lenses, ux, uy, uz, w);
        pos.push(w[0], w[1], w[2]);
        vertScale.push(w[3]);
      } else {
        pos.push(ux, uy, uz);
        vertScale.push(1);
      }
      vertBlock.push(bi);
    }
  }

  // pass 3: quads around every sign-changing grid edge
  const idx: number[] = [];
  const cv = (x: number, y: number, z: number) => {
    const sl = blockSlot[(x >> 2) + nb[0] * ((y >> 2) + nb[1] * (z >> 2))];
    return sl < 0 ? -1 : vertIdx[sl * B3 + (x & 3) + B * ((y & 3) + B * (z & 3))];
  };
  for (const bi of active) {
    const bx = bi % nb[0], by = Math.floor(bi / nb[0]) % nb[1], bz = Math.floor(bi / (nb[0] * nb[1]));
    for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
      const x = bx * B + i, y = by * B + j, z = bz * B + k;
      if (x === 0 || y === 0 || z === 0) continue;
      const o = x + nx * (y + ny * z);
      const v0 = field[o];
      for (let axis = 0; axis < 3; axis++) {
        const v1 = field[o + (axis === 0 ? 1 : axis === 1 ? nx : nx * ny)];
        if (v0 < 0 === v1 < 0) continue;
        let a: number, b: number, c: number, d: number;
        if (axis === 0) { a = cv(x, y - 1, z - 1); b = cv(x, y, z - 1); c = cv(x, y, z); d = cv(x, y - 1, z); }
        else if (axis === 1) { a = cv(x - 1, y, z - 1); b = cv(x - 1, y, z); c = cv(x, y, z); d = cv(x, y, z - 1); }
        else { a = cv(x - 1, y - 1, z); b = cv(x, y - 1, z); c = cv(x, y, z); d = cv(x - 1, y, z); }
        if (a < 0 || b < 0 || c < 0 || d < 0) continue;
        if (v0 < 0) idx.push(a, b, c, a, c, d);
        else idx.push(a, c, b, a, d, c);
      }
    }
  }

  // pass 4: normals (SDF gradient), cavity, skin weights, garment fields
  const nv = pos.length / 3;
  const position = new Float32Array(pos);
  const normal = new Float32Array(nv * 3);
  const skinIndex = new Uint16Array(nv * 4);
  const skinWeight = new Float32Array(nv * 4);
  const garment = new Float32Array(nv * 4);
  const extra = new Float32Array(nv * 4);
  const bone = new Float32Array(nv);
  const NBONE = BONES.length;
  const neigh = BONES.map((b) => SKIN_NEIGHBOURS[b].map((n) => BONE_INDEX[n]));
  const u = new Float32Array(NBONE);
  const g8 = new Float32Array(8);
  // skinning candidates per block (a primitive only matters within 6 of its radii)
  const skinPrims = prims.filter((p) => p.skin);
  const skinBone = new Map<Prim, number>(skinPrims.map((p) => [p, BONE_INDEX[p.bone]]));
  const aoR1 = 0.006 * model.rig.s, aoR2 = Math.min(0.017 * model.rig.s, 2 * h + 0.003);
  let lastBlock = -1, sList: Prim[] = [], sBone: number[] = [];
  for (let v = 0; v < nv; v++) {
    const x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    const bi = vertBlock[v];
    const list = blockPrims[bi]!;
    // tetrahedral gradient (4 samples)
    const e = h * 0.5 * vertScale[v];
    const f1 = evalList(list, x + e, y - e, z - e), f2 = evalList(list, x - e, y - e, z + e);
    const f3 = evalList(list, x - e, y + e, z - e), f4 = evalList(list, x + e, y + e, z + e);
    let gx = f1 - f2 - f3 + f4, gy = -f1 - f2 + f3 + f4, gz = -f1 + f2 - f3 + f4;
    const gl = Math.hypot(gx, gy, gz) || 1;
    gx /= gl; gy /= gl; gz /= gl;
    normal[v * 3] = gx; normal[v * 3 + 1] = gy; normal[v * 3 + 2] = gz;
    // cavity: how much closer the surface is than it would be over a flat patch, sampled along the normal
    const o1 = aoR1 - evalList(list, x + gx * aoR1, y + gy * aoR1, z + gz * aoR1);
    const o2 = aoR2 - evalList(list, x + gx * aoR2, y + gy * aoR2, z + gz * aoR2);
    const cav = Math.min(1, Math.max(0, (o1 / aoR1) * 0.6 + (o2 / aoR2) * 0.5 - 0.07));

    // skin weights: normalised distance to each bone's primitives
    if (bi !== lastBlock) {
      lastBlock = bi;
      sphere(min[0] + ((bi % nb[0]) + 0.5) * B * h, min[1] + ((Math.floor(bi / nb[0]) % nb[1]) + 0.5) * B * h, min[2] + (Math.floor(bi / (nb[0] * nb[1])) + 0.5) * B * h, B * h * 0.5);
      sList = [];
      for (const p of skinPrims) {
        const dx = bs[0] - p.c[0], dy = bs[1] - p.c[1], dz = bs[2] - p.c[2];
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br - bs[3] <= p.r * 6) sList.push(p);
      }
      sBone = sList.map((p) => skinBone.get(p)!);
    }
    u.fill(1e9);
    for (let i = 0; i < sList.length; i++) {
      const p = sList[i];
      const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
      const far = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br;
      if (far > p.r * 6) continue;
      const b = sBone[i];
      // lower bound first: skip primitives that cannot beat the current best for their bone
      if (far > 0 && far / p.r >= u[b]) continue;
      const d = Math.max(p.d(x, y, z), 0) / p.r;
      if (d < u[b]) u[b] = d;
    }
    let best = 0;
    for (let b = 1; b < NBONE; b++) if (u[b] < u[best]) best = b;
    const cand = [best, ...neigh[best]];
    const ws: [number, number][] = [];
    let sum = 0;
    for (const b of cand) {
      if (u[b] > 50) continue;
      const wgt = Math.pow(0.16 / (u[b] - u[best] + 0.16), 2.2);
      if (wgt < 0.02) continue;
      ws.push([b, wgt]);
    }
    if (best === PELVIS || best === THIGH_L || best === THIGH_R) hipBlend(ws, x, y, model.rig.rest.thighL, model.rig.s);
    for (const [upper, lower, half] of HINGES) if (best === upper || best === lower) hingeBlend(ws, upper, lower, half);
    ws.sort((p, q) => q[1] - p[1]);
    ws.length = Math.min(ws.length, 4);
    for (const wg of ws) sum += wg[1];
    for (let i = 0; i < ws.length; i++) {
      skinIndex[v * 4 + i] = ws[i][0];
      skinWeight[v * 4 + i] = ws[i][1] / sum;
    }
    bone[v] = best;
    model.fields(x, y, z, g8);
    garment[v * 4] = g8[0]; garment[v * 4 + 1] = g8[1]; garment[v * 4 + 2] = g8[2]; garment[v * 4 + 3] = g8[3];
    extra[v * 4] = g8[4]; extra[v * 4 + 1] = g8[5]; extra[v * 4 + 2] = cav; extra[v * 4 + 3] = g8[6];
    // loose cloth, pushed out after everything above was read from the body underneath
    const out = model.drape?.(x, y, z);
    if (out) { position[v * 3] = x + gx * out; position[v * 3 + 1] = y + gy * out; position[v * 3 + 2] = z + gz * out; }
  }

  const t1 = now();
  return {
    position, normal, skinIndex, skinWeight, garment, extra, bone,
    index: new Uint32Array(idx),
    stats: { vertices: nv, triangles: idx.length / 3, ms: Math.round(t1 - t0), voxel },
  };
}

/**
 * Around the hips, share the weight of pelvis and thighs by how far down the thigh the skin is, not by which bone is nearest:
 * the seat and the crotch stay with the pelvis and hand over gradually. Halfway, the half-turning helper bone carries it.
 */
function hipBlend(ws: [number, number][], x: number, y: number, joint: readonly number[], s: number) {
  let total = 0, l = 0, r = 0;
  for (let i = ws.length - 1; i >= 0; i--) {
    const [b, w] = ws[i];
    if (b !== PELVIS && b !== THIGH_L && b !== THIGH_R) continue;
    total += w;
    if (b === THIGH_L) l = w; else if (b === THIGH_R) r = w;
    ws.splice(i, 1);
  }
  const down = joint[1] - y, medial = Math.max(0, joint[0] - Math.abs(x));
  const k = Math.min(1, Math.max(0, (down - 0.9 * medial + 0.03 * s) / (0.19 * s))), t = k * k * (3 - 2 * k);
  const left = l + r > 1e-6 ? l / (l + r) : x > 0 ? 1 : 0;
  const half = t < 0.5 ? 2 * t : 2 - 2 * t, full = Math.max(0, 2 * t - 1);
  for (const [b, w] of [[PELVIS, Math.max(0, 1 - 2 * t)], [THIGH_L, full * left], [THIGH_R, full * (1 - left)], [BONES.length, half * left], [BONES.length + 1, half * (1 - left)]]) {
    if (w * total > 0.004) ws.push([b, w * total]);
  }
}

/**
 * Across an elbow or a knee, go from the upper bone to the lower one by way of the helper that is turned half as far: two
 * gentle blends instead of one steep one, which keeps the joint its thickness when it is folded.
 */
function hingeBlend(ws: [number, number][], upper: number, lower: number, helper: number) {
  let u = -1, l = -1;
  for (let i = 0; i < ws.length; i++) { if (ws[i][0] === upper) u = i; else if (ws[i][0] === lower) l = i; }
  if (u < 0 || l < 0) return;
  const total = ws[u][1] + ws[l][1], k = ws[l][1] / total;
  const half = k < 0.5 ? 2 * k : 2 - 2 * k;
  ws[u][1] = total * Math.max(0, 1 - 2 * k);
  ws[l][1] = total * Math.max(0, 2 * k - 1);
  ws.push([helper, total * half]);
}
