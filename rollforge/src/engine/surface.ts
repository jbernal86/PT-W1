// The visible surface of a posed athlete, for contact that has to look right close up: hands and fingers.
// collide.ts keeps whole bodies apart with a few capsules along the bones; a hand resting on a sleeve needs the
// sleeve. This evaluates the shapes the mesh is made from (bodySdf.ts), each carried by its bone. The blend between shapes is
// left out, so it can be a few millimetres inside the drawn surface.
import { Quaternion, Vector3 } from 'three';
import { BONES, BONE_INDEX, buildRig, thumbDir, type BodyParams, type Rig, type Side } from './skeleton';
import { DEFAULT_OUTFIT, buildBody, type Attire, type Prim } from './bodySdf';
import type { SolvedAthlete } from './pose';

export interface BoneShape { bone: number; name: string; prims: Prim[]; c: Vector3; r: number }
export interface Surface { rig: Rig; shapes: BoneShape[] }

export function buildSurface(body: BodyParams, attire: Attire = 'gi'): Surface {
  const rig = buildRig(body), by = new Map<string, Prim[]>();
  for (const p of buildBody(body, { ...DEFAULT_OUTFIT, attire, hair: 'none' }).prims) if (!p.sub) by.set(p.bone, [...(by.get(p.bone) ?? []), p]);
  const shapes = [...by].map(([name, prims]) => {
    const c = new Vector3();
    for (const p of prims) c.add(_a.fromArray(p.c));
    c.divideScalar(prims.length);
    return { bone: BONE_INDEX[name], name, prims, c, r: Math.max(...prims.map((p) => _a.fromArray(p.c).distanceTo(c) + p.br)) };
  });
  return { rig, shapes: shapes.filter((s) => s.bone !== undefined) };
}

const _a = new Vector3();

/** One posed athlete's surface: call `pose` once per frame, then `dist` as often as needed. */
export class PosedSurface {
  private inv: Quaternion[];
  private mid: Vector3[];
  constructor(readonly surface: Surface) {
    this.inv = surface.shapes.map(() => new Quaternion());
    this.mid = surface.shapes.map(() => new Vector3());
  }
  private s!: SolvedAthlete;
  pose(s: SolvedAthlete): this {
    this.s = s;
    this.surface.shapes.forEach((b, i) => {
      this.inv[i].copy(s.quat[b.bone]).invert();
      this.mid[i].copy(b.c).sub(_a.fromArray(this.surface.rig.rest[b.name])).applyQuaternion(s.quat[b.bone]).add(s.pos[b.bone]);
    });
    return this;
  }
  /** Signed distance from p to the nearest shape (negative inside), no further than `far`. `skip` leaves bones out. */
  dist(p: Vector3, far: number, skip?: (bone: string) => boolean): number {
    // called several hundred thousand times per clip: spheres are compared squared, and the turn into the bone is written out
    const { shapes } = this.surface;
    let best = far;
    this.last = '';
    for (let i = 0; i < shapes.length; i++) {
      const b = shapes[i], m = this.mid[i], near = best + b.r;
      if (near <= 0) continue;
      const mx = p.x - m.x, my = p.y - m.y, mz = p.z - m.z;
      if (mx * mx + my * my + mz * mz > near * near || skip?.(b.name)) continue;
      const q = this.inv[i], qx = q.x, qy = q.y, qz = q.z, qw = q.w;
      const tx = 2 * (qy * mz - qz * my), ty = 2 * (qz * mx - qx * mz), tz = 2 * (qx * my - qy * mx);
      const x = mx + qw * tx + qy * tz - qz * ty + b.c.x, y = my + qw * ty + qz * tx - qx * tz + b.c.y, z = mz + qw * tz + qx * ty - qy * tx + b.c.z;
      for (const k of b.prims) {
        const reach = best + k.br, dx = x - k.c[0], dy = y - k.c[1], dz = z - k.c[2];
        if (reach <= 0 || dx * dx + dy * dy + dz * dz > reach * reach) continue;
        const d = k.d(x, y, z);
        if (d < best) { best = d; this.last = b.name; }
      }
    }
    return best;
  }
  /** bone that gave the last `dist` */
  last = '';
}

/** Points on a hand, in the rest frame of the bone that carries them, with the thickness of the hand there. */
export interface HandPoint { bone: string; p: Vector3; r: number; part: 'palm' | 'finger' | 'thumb' }
export function handPoints(rig: Rig, side: Side): HandPoint[] {
  const k = rig.s, a = new Vector3(...rig.armDir[side]), out: HandPoint[] = [];
  const at = (bone: string, along: number, z: number, r: number, part: HandPoint['part']) =>
    // offsets from the bone's own origin: finger bones sit 0, 3.6 and 6 cm past the knuckles
    out.push({ bone: bone + side, p: a.clone().multiplyScalar(along * k).add(new Vector3(0, 0, z * k)), r: r * k, part });
  for (const z of [-0.028, 0, 0.028]) { at('hand', 0.05, z, 0.013, 'palm'); at('hand', 0.09, z, 0.011, 'palm'); }
  for (const [z, len] of [[-0.036, 0.8], [0, 1.05], [0.036, 0.98]]) {
    at('fingerA', 0.034 * len, z, 0.0085, 'finger');
    at('fingerB', 0.022 * len, z, 0.008, 'finger');
    at('fingerC', 0.018 * len, z, 0.007, 'finger');
  }
  const t = new Vector3(...thumbDir(side));
  out.push({ bone: 'thumbA' + side, p: t.clone().multiplyScalar(0.03 * k), r: 0.0115 * k, part: 'thumb' });
  out.push({ bone: 'thumbB' + side, p: t.clone().multiplyScalar(0.03 * k), r: 0.009 * k, part: 'thumb' });
  return out;
}

export const pointAt = (h: HandPoint, s: SolvedAthlete, out: Vector3) => {
  const i = BONE_INDEX[h.bone];
  return out.copy(h.p).applyQuaternion(s.quat[i]).add(s.pos[i]);
};

/** A hand is never measured against the arm it belongs to. */
export const ownArm = (side: Side) => {
  const set = new Set(BONES.filter((b) => b.endsWith(side) && /^(clav|upperArm|forearm|hand|finger|thumb)/.test(b)));
  return (bone: string) => set.has(bone);
};
