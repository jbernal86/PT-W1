// Body-against-body contact model.
// Each athlete is approximated by a handful of capsules that follow the solved skeleton. It is used
// to measure how far one athlete's body is inside the other's (validator, tests) and by the motion planner
// (motion.ts) to keep bodies apart. It is a mechanical check: it knows nothing about
// whether a technique is correct.
import { Vector3 } from 'three';
import { BONE_INDEX, SIDES, type V3 } from './skeleton';
import type { SolvedAthlete } from './pose';

export interface Capsule {
  /** stable name, e.g. 'chest', 'thighL' */
  part: string;
  /** which solver chain owns it: torso parts never move during limb resolution */
  group: 'torso' | 'armL' | 'armR' | 'legL' | 'legR';
  /** 0 = nearer the root joint of its limb, 1 = the middle segment, 2 = the end segment (hand / foot) */
  seg: number;
  a: Vector3;
  b: Vector3;
  r: number;
}

/** Offsets are in the 1.80 m reference frame of the named bone; radii in metres at 1.80 m. */
const TORSO: { part: string; bone: string; a: V3; b: V3; r: number }[] = [
  { part: 'hips', bone: 'pelvis', a: [-0.07, -0.03, 0], b: [0.07, -0.03, 0], r: 0.105 },
  { part: 'waist', bone: 'spine1', a: [-0.055, 0.03, 0.005], b: [0.055, 0.03, 0.005], r: 0.1 },
  { part: 'ribs', bone: 'spine2', a: [-0.075, 0.0, 0.0], b: [0.075, 0.0, 0.0], r: 0.108 },
  { part: 'chest', bone: 'spine2', a: [-0.095, 0.13, 0.0], b: [0.095, 0.13, 0.0], r: 0.108 },
  { part: 'shoulders', bone: 'spine2', a: [-0.12, 0.2, 0.0], b: [0.12, 0.2, 0.0], r: 0.064 },
  { part: 'neck', bone: 'neck', a: [0, 0, 0], b: [0, 0.09, 0.01], r: 0.052 },
  { part: 'head', bone: 'head', a: [0, 0.05, 0.012], b: [0, 0.13, 0.018], r: 0.092 },
];
export const LIMB_R = { upperArm: 0.047, forearm: 0.039, hand: 0.03, thigh: 0.074, shin: 0.05, foot: 0.036 };

export const TORSO_COUNT = TORSO.length;
export const CAPSULE_COUNT = TORSO_COUNT + 12;

export function newCapsules(): Capsule[] {
  const out: Capsule[] = TORSO.map((t) => ({ part: t.part, group: 'torso' as const, seg: 0, a: new Vector3(), b: new Vector3(), r: t.r }));
  for (const s of SIDES) {
    out.push({ part: 'upperArm' + s, group: ('arm' + s) as Capsule['group'], seg: 0, a: new Vector3(), b: new Vector3(), r: LIMB_R.upperArm });
    out.push({ part: 'forearm' + s, group: ('arm' + s) as Capsule['group'], seg: 1, a: new Vector3(), b: new Vector3(), r: LIMB_R.forearm });
    out.push({ part: 'hand' + s, group: ('arm' + s) as Capsule['group'], seg: 2, a: new Vector3(), b: new Vector3(), r: LIMB_R.hand });
    out.push({ part: 'thigh' + s, group: ('leg' + s) as Capsule['group'], seg: 0, a: new Vector3(), b: new Vector3(), r: LIMB_R.thigh });
    out.push({ part: 'shin' + s, group: ('leg' + s) as Capsule['group'], seg: 1, a: new Vector3(), b: new Vector3(), r: LIMB_R.shin });
    out.push({ part: 'foot' + s, group: ('leg' + s) as Capsule['group'], seg: 2, a: new Vector3(), b: new Vector3(), r: LIMB_R.foot });
  }
  return out;
}

const LIMB_BONES: [string, string, keyof typeof LIMB_R][] = [
  ['upperArm', 'forearm', 'upperArm'], ['forearm', 'hand', 'forearm'], ['hand', 'fingerA', 'hand'],
  ['thigh', 'shin', 'thigh'], ['shin', 'foot', 'shin'], ['foot', 'toe', 'foot'],
];

/** Update capsules from a solved athlete. `only` limits the work to one group (used inside the solver). */
export function updateCapsules(s: SolvedAthlete, caps: Capsule[], only?: Capsule['group']) {
  const k = s.rig.s;
  let i = 0;
  for (const t of TORSO) {
    const c = caps[i++];
    if (only && only !== 'torso') continue;
    const bi = BONE_INDEX[t.bone];
    c.a.set(t.a[0] * k, t.a[1] * k, t.a[2] * k).applyQuaternion(s.quat[bi]).add(s.pos[bi]);
    c.b.set(t.b[0] * k, t.b[1] * k, t.b[2] * k).applyQuaternion(s.quat[bi]).add(s.pos[bi]);
    c.r = t.r * k;
  }
  for (const side of SIDES) {
    for (const [from, to, rk] of LIMB_BONES) {
      const c = caps[i++];
      if (only && only !== c.group) continue;
      c.a.copy(s.pos[BONE_INDEX[from + side]]);
      c.b.copy(s.pos[BONE_INDEX[to + side]]);
      c.r = LIMB_R[rk] * k;
    }
  }
}

const _d1 = new Vector3(), _d2 = new Vector3(), _r = new Vector3();
/**
 * Closest points between segments p1-q1 and p2-q2. Writes them to c1 / c2 and returns the squared
 * distance. (Ericson, Real-Time Collision Detection, 5.1.9.)
 */
export function closestSegSeg(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3, c1: Vector3, c2: Vector3): number {
  _d1.subVectors(q1, p1);
  _d2.subVectors(q2, p2);
  _r.subVectors(p1, p2);
  const a = _d1.lengthSq(), e = _d2.lengthSq(), f = _d2.dot(_r);
  let s = 0, t = 0;
  const EPS = 1e-10;
  if (a <= EPS && e <= EPS) {
    s = t = 0;
  } else if (a <= EPS) {
    t = Math.min(Math.max(f / e, 0), 1);
  } else {
    const c = _d1.dot(_r);
    if (e <= EPS) {
      s = Math.min(Math.max(-c / a, 0), 1);
    } else {
      const b = _d1.dot(_d2);
      const den = a * e - b * b;
      s = den > EPS ? Math.min(Math.max((b * f - c * e) / den, 0), 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(Math.max(-c / a, 0), 1); }
      else if (t > 1) { t = 1; s = Math.min(Math.max((b - c) / a, 0), 1); }
    }
  }
  c1.copy(p1).addScaledVector(_d1, s);
  c2.copy(p2).addScaledVector(_d2, t);
  return c1.distanceToSquared(c2);
}

export const closestSegSegN = (x: Capsule, y: Capsule, c1: Vector3, c2: Vector3) => closestSegSeg(x.a, x.b, y.a, y.b, c1, c2);

const _ab = new Vector3(), _ap = new Vector3();
/** Closest point on segment a-b to p (written to out). Returns the distance. */
export function closestOnSeg(p: Vector3, a: Vector3, b: Vector3, out: Vector3): number {
  _ab.subVectors(b, a);
  const l2 = _ab.lengthSq();
  const t = l2 > 1e-12 ? Math.min(Math.max(_ap.subVectors(p, a).dot(_ab) / l2, 0), 1) : 0;
  out.copy(a).addScaledVector(_ab, t);
  return out.distanceTo(p);
}

export interface Overlap {
  /** part of the first athlete */
  a: string;
  /** part of the second athlete */
  b: string;
  /** how far the two surfaces are inside each other, metres */
  depth: number;
  /** depth as a share of the two radii: 1 means the centre lines cross */
  ratio: number;
}

const _c1 = new Vector3(), _c2 = new Vector3();
/** Every pair of parts (one from each athlete) whose surfaces overlap by more than `slack` metres. */
export function pairOverlaps(A: Capsule[], B: Capsule[], slack = 0): Overlap[] {
  const out: Overlap[] = [];
  for (const ca of A) {
    for (const cb of B) {
      const d2 = closestSegSeg(ca.a, ca.b, cb.a, cb.b, _c1, _c2);
      const rr = ca.r + cb.r - slack;
      if (d2 < rr * rr) { const depth = ca.r + cb.r - Math.sqrt(d2); out.push({ a: ca.part, b: cb.part, depth, ratio: depth / (ca.r + cb.r) }); }
    }
  }
  return out;
}

/**
 * Does the line a-b pass below a capsule? Seen from above the line has to reach within 5 cm of its axis, about the radius of an
 * upper arm, so under its width: when it does not, the distance between them is returned (metres, positive). When it does, the height of the line above the capsule's own line at the crossing: negative is below.
 */
export function overUnder(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: Capsule): number {
  const ux = bx - ax, uz = bz - az, vx = c.b.x - c.a.x, vz = c.b.z - c.a.z, wx = ax - c.a.x, wz = az - c.a.z;
  const uu = ux * ux + uz * uz, vv = vx * vx + vz * vz, uv = ux * vx + uz * vz, uw = ux * wx + uz * wz, vw = vx * wx + vz * wz, den = uu * vv - uv * uv;
  const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  let s = den > 1e-9 ? clamp((uv * vw - vv * uw) / den) : 0;
  const t = vv > 1e-9 ? clamp((uv * s + vw) / vv) : 0;
  if (uu > 1e-9) s = clamp((uv * t - uw) / uu);
  const beside = Math.hypot(wx + ux * s - vx * t, wz + uz * s - vz * t);
  return beside > 0.05 ? beside : ay + (by - ay) * s - (c.a.y + (c.b.y - c.a.y) * t);
}
