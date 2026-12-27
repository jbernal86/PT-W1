// Surface-nets mesher: converts the body SDF into one continuous skinned mesh.
// Pure TypeScript with no DOM / three.js dependency so it runs in a Web Worker and in Node tests.
import { BONE_INDEX, SKIN_NEIGHBOURS, BONES } from './skeleton';
import type { BodyModel, Prim } from './bodySdf';

export interface BodyMesh {
  position: Float32Array;
  normal: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  /** garment fields [top, bottom, rank, trim] (metres, signed) */
  garment: Float32Array;
  /** [hair field, rank-bar coordinate] */
  extra: Float32Array;
  /** dominant bone index per vertex (for limb highlighting) */
  bone: Float32Array;
  index: Uint32Array;
  stats: { vertices: number; triangles: number; ms: number; voxel: number };
}

function smin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function evalList(list: Prim[], x: number, y: number, z: number) {
  let d = 1e9;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    d = smin(d, p.d(x, y, z), p.k);
  }
  return d;
}

export function generateBodyMesh(model: BodyModel, voxel: number): BodyMesh {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const h = voxel;
  const pad = h * 3;
  const B = 8; // block size in cells
  const min = model.bounds.min.map((v) => v - pad);
  const max = model.bounds.max.map((v) => v + pad);
  const nb = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / (h * B)));
  const nx = nb[0] * B + 1, ny = nb[1] * B + 1, nz = nb[2] * B + 1;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const blockPrims: (Prim[] | null)[] = new Array(nb[0] * nb[1] * nb[2]).fill(null);
  const hd = (Math.sqrt(3) * h * B) / 2;
  const prims = model.prims;
  const active: number[] = [];

  // pass 1: sparse evaluation of the field
  for (let bz = 0; bz < nb[2]; bz++) for (let by = 0; by < nb[1]; by++) for (let bx = 0; bx < nb[0]; bx++) {
    const cx = min[0] + (bx + 0.5) * B * h, cy = min[1] + (by + 0.5) * B * h, cz = min[2] + (bz + 0.5) * B * h;
    const list: Prim[] = [];
    for (const p of prims) {
      const dx = cx - p.c[0], dy = cy - p.c[1], dz = cz - p.c[2];
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br < hd + p.k + h * 2) list.push(p);
    }
    if (!list.length) continue;
    const dc = evalList(list, cx, cy, cz);
    const x1 = bx === nb[0] - 1 ? B + 1 : B, y1 = by === nb[1] - 1 ? B + 1 : B, z1 = bz === nb[2] - 1 ? B + 1 : B;
    if (Math.abs(dc) > hd * 1.7 + h) {
      if (dc < 0) {
        for (let k = 0; k < z1; k++) for (let j = 0; j < y1; j++) for (let i = 0; i < x1; i++) field[bx * B + i + nx * (by * B + j + ny * (bz * B + k))] = -1;
      }
      continue;
    }
    const bi = bx + nb[0] * (by + nb[1] * bz);
    blockPrims[bi] = list;
    active.push(bi);
    for (let k = 0; k < z1; k++) {
      const z = min[2] + (bz * B + k) * h;
      for (let j = 0; j < y1; j++) {
        const y = min[1] + (by * B + j) * h;
        let o = bx * B + nx * (by * B + j + ny * (bz * B + k));
        for (let i = 0; i < x1; i++, o++) field[o] = evalList(list, min[0] + (bx * B + i) * h, y, z);
      }
    }
  }

  // pass 2: one vertex per sign-changing cell
  const cellVert = new Map<number, number>();
  const pos: number[] = [];
  const vertBlock: number[] = [];
  const cnx = nx - 1, cny = ny - 1;
  const corner = new Float32Array(8);
  for (const bi of active) {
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
      cellVert.set(x + cnx * (y + cny * z), pos.length / 3);
      pos.push(min[0] + (x + sx / n) * h, min[1] + (y + sy / n) * h, min[2] + (z + sz / n) * h);
      vertBlock.push(bi);
    }
  }

  // pass 3: quads around every sign-changing grid edge
  const idx: number[] = [];
  const cv = (x: number, y: number, z: number) => cellVert.get(x + cnx * (y + cny * z));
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
        let a: number | undefined, b: number | undefined, c: number | undefined, d: number | undefined;
        if (axis === 0) { a = cv(x, y - 1, z - 1); b = cv(x, y, z - 1); c = cv(x, y, z); d = cv(x, y - 1, z); }
        else if (axis === 1) { a = cv(x - 1, y, z - 1); b = cv(x - 1, y, z); c = cv(x, y, z); d = cv(x, y, z - 1); }
        else { a = cv(x - 1, y - 1, z); b = cv(x, y - 1, z); c = cv(x, y, z); d = cv(x - 1, y, z); }
        if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
        if (v0 < 0) idx.push(a, b, c, a, c, d);
        else idx.push(a, c, b, a, d, c);
      }
    }
  }

  // pass 4: normals (SDF gradient), skin weights, garment fields
  const nv = pos.length / 3;
  const position = new Float32Array(pos);
  const normal = new Float32Array(nv * 3);
  const skinIndex = new Uint16Array(nv * 4);
  const skinWeight = new Float32Array(nv * 4);
  const garment = new Float32Array(nv * 4);
  const extra = new Float32Array(nv * 2);
  const bone = new Float32Array(nv);
  const NBONE = BONES.length;
  const skinPrims = prims.filter((p) => p.skin);
  const primBone = skinPrims.map((p) => BONE_INDEX[p.bone]);
  const neigh = BONES.map((b) => SKIN_NEIGHBOURS[b].map((n) => BONE_INDEX[n]));
  const u = new Float32Array(NBONE);
  const g5 = new Float32Array(6);
  const e = h * 0.5;
  for (let v = 0; v < nv; v++) {
    const x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    const list = blockPrims[vertBlock[v]]!;
    let gx = evalList(list, x + e, y, z) - evalList(list, x - e, y, z);
    let gy = evalList(list, x, y + e, z) - evalList(list, x, y - e, z);
    let gz = evalList(list, x, y, z + e) - evalList(list, x, y, z - e);
    const gl = Math.hypot(gx, gy, gz) || 1;
    normal[v * 3] = gx / gl; normal[v * 3 + 1] = gy / gl; normal[v * 3 + 2] = gz / gl;

    // skin weights: normalised distance to each bone's primitives
    u.fill(1e9);
    for (let i = 0; i < skinPrims.length; i++) {
      const p = skinPrims[i];
      const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
      const far = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br;
      if (far > p.r * 6) continue;
      const d = Math.max(p.d(x, y, z), 0) / p.r;
      const b = primBone[i];
      if (d < u[b]) u[b] = d;
    }
    let best = 0;
    for (let b = 1; b < NBONE; b++) if (u[b] < u[best]) best = b;
    const cand = [best, ...neigh[best]];
    const ws: [number, number][] = [];
    let sum = 0;
    for (const b of cand) {
      if (u[b] > 50) continue;
      const w = Math.pow(0.16 / (u[b] - u[best] + 0.16), 2.2);
      if (w < 0.02) continue;
      ws.push([b, w]);
    }
    ws.sort((p, q) => q[1] - p[1]);
    ws.length = Math.min(ws.length, 4);
    for (const w of ws) sum += w[1];
    for (let i = 0; i < ws.length; i++) {
      skinIndex[v * 4 + i] = ws[i][0];
      skinWeight[v * 4 + i] = ws[i][1] / sum;
    }
    bone[v] = best;
    model.fields(x, y, z, g5);
    garment[v * 4] = g5[0]; garment[v * 4 + 1] = g5[1]; garment[v * 4 + 2] = g5[2]; garment[v * 4 + 3] = g5[3];
    extra[v * 2] = g5[4]; extra[v * 2 + 1] = g5[5];
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    position, normal, skinIndex, skinWeight, garment, extra, bone,
    index: new Uint32Array(idx),
    stats: { vertices: nv, triangles: idx.length / 3, ms: Math.round(t1 - t0), voxel },
  };
}
