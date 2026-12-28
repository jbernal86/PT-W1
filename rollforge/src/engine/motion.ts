// Motion planner: turns an authored demo (sparse keyframes) into a finished clip.
//
// Why this exists: solving each frame on its own cannot keep two bodies apart *and* move smoothly. The
// best way round an obstacle at one instant is often on the other side of the limb a frame later, so
// elbows and knees snap. The planner looks at the whole clip at once:
//   1. body tracks   – hips, spine and head are sampled from the keys, smoothed over time (momentum),
//                      and pushed apart where the two torsos (or the mat) overlap
//   2. limb plans    – for every arm and leg a shortest-path search (dynamic programming over time)
//                      picks the elbow / knee direction, and a detour for the free hand or foot, that
//                      stays outside both bodies, inside joint limits and close to the authored pose
//   3. final solve   – the ordinary IK runs on the planned controls, grips are re-attached, and wrists
//                      and feet are eased so nothing pops
// It is a mechanical model. It knows nothing about whether a technique is taught correctly.
import { Quaternion, Vector3 } from 'three';
import { BONES, BONE_INDEX, DEFAULT_BODY, PARENT, SIDES, buildRig, mirrorName, type BodyParams, type Rig, type Side } from './skeleton';
import { newSolved, rootQ, solveArm, towardHeld, solveLeg, solveTorso, targetWorld, type ArmPose, type LegPose, type AthleteId, type AthletePose, type LimbControl, type PairPose, type SolvedAthlete, type SolveIssue, type Target } from './pose';
import { demoDuration, samplePose, type TechniqueDemo } from './demo';
import { settleHands } from './hands';
import { RANGES, limitAnkle, minReach, shoulderExtension, shoulderRotation } from './anatomy';
import { buildSurface } from './surface';
import { CAPSULE_COUNT, TORSO_COUNT, closestSegSegN, overUnder, newCapsules, updateCapsules, type Capsule } from './collide';

export const CLIP_FPS = 30;
const NB = BONES.length;
/** floats per bone in a clip: position xyz + quaternion xyzw */
const STRIDE = 7;

export interface MotionClip {
  fps: number;
  frames: number;
  duration: number;
  A: Float32Array;
  B: Float32Array;
  issues: { t: number; issue: SolveIssue }[];
}

type Limb = 'armL' | 'armR' | 'legL' | 'legR';
const LIMBS: Limb[] = ['legL', 'legR', 'armL', 'armR'];
const isLeg = (l: Limb) => l[0] === 'l';
const sideOf = (l: Limb) => l[3] as Side;
/** index of a limb's first capsule (see collide.ts: 6 torso, then arm+leg per side) */
const CAP0: Record<Limb, number> = { armL: TORSO_COUNT, legL: TORSO_COUNT + 3, armR: TORSO_COUNT + 6, legR: TORSO_COUNT + 9 };

/** Soft tissue and cloth give this much before two bodies count as overlapping (metres). */
export const SLACK = 0.02;

// planner weights (cost is unitless; roughly "1 = a 5 cm overlap for one planning step")
const W = { depth: 700, pole: 0.5, joint: 14, floor: 2800, step: 90, stepEnd: 130, off: 26, cross: 24, bend: 6, under: 14, shoulder: 60, forearm: 12, pinned: 3000 };

/** states this much worse than the best one at a frame are not explored */
const PRUNE = 12;

const gauss = (sigma: number, dt: number) => {
  const r = Math.max(1, Math.round((sigma * 2.6) / dt)), k: number[] = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 * ((i * dt) / sigma) ** 2); k.push(v); sum += v; }
  return { r, k: k.map((v) => v / sum) };
};
const clampI = (i: number, n: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);

/** Gaussian smoothing of a track of vectors, ends held. */
function smoothV(v: Vector3[], sigma: number, dt: number) {
  const { r, k } = gauss(sigma, dt), n = v.length;
  const out = v.map((_, i) => {
    const o = new Vector3();
    for (let j = -r; j <= r; j++) o.addScaledVector(v[clampI(i + j, n)], k[j + r]);
    return o;
  });
  for (let i = 0; i < n; i++) v[i].copy(out[i]);
}
function smoothQ(q: Quaternion[], sigma: number, dt: number) {
  const { r, k } = gauss(sigma, dt), n = q.length;
  const out = q.map((c, i) => {
    let x = 0, y = 0, z = 0, w = 0;
    for (let j = -r; j <= r; j++) {
      const p = q[clampI(i + j, n)], s = p.dot(c) < 0 ? -k[j + r] : k[j + r];
      x += p.x * s; y += p.y * s; z += p.z * s; w += p.w * s;
    }
    return new Quaternion(x, y, z, w).normalize();
  });
  for (let i = 0; i < n; i++) q[i].copy(out[i]);
}

// ---------------------------------------------------------------------------------------------
// joint comfort: how far a thigh / upper arm is twisted or swung past what people can do

const _u2 = new Vector3(), _f2 = new Vector3(), _ant = new Vector3();
const _v = new Vector3(), _v2 = new Vector3(), _v3 = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion();
const DEG = Math.PI / 180;
/**
 * Axial rotation of the thigh in radians, + = external (foot turned in, as when sitting cross-legged).
 * Measured clinically: flexion about the pelvis' left-right axis, then abduction, then what is left over is rotation.
 */
export function hipRotation(pelvis: Quaternion, dir: Vector3, hinge: Vector3, side: Side): number {
  _q.copy(pelvis).invert();
  _v.copy(dir).applyQuaternion(_q);
  _v2.copy(hinge).applyQuaternion(_q);
  const flat = Math.hypot(_v.y, _v.z) || 1e-6, sy = _v.y / flat, sz = _v.z / flat;
  // hinge of the unrotated thigh: the left-right axis carried through abduction and flexion
  _v3.set(flat, -_v.x * sy, -_v.x * sz);
  const c = _v2.dot(_v3), a = Math.atan2(_v3.cross(_v2).dot(_v), c);
  return side === 'L' ? -a : a;
}
export const HIP_LIMIT = { external: 65 * DEG, internal: 40 * DEG };
const over = (a: number, lo: number, hi: number) => (a > hi ? a - hi : a < -lo ? -lo - a : 0);

// ---------------------------------------------------------------------------------------------

interface Track {
  id: AthleteId;
  rig: Rig;
  s: SolvedAthlete[];
  caps: Capsule[][];
  ctl: Record<Limb, LimbControl[]>;
}

const newTrack = (id: AthleteId, rig: Rig, n: number): Track => {
  const ctl = () => Array.from({ length: n }, () => ({ t: new Vector3(), pole: new Vector3(0, 0, 1) }));
  return {
    id, rig,
    s: Array.from({ length: n }, () => newSolved(rig)),
    caps: Array.from({ length: n }, () => newCapsules()),
    ctl: { armL: ctl(), armR: ctl(), legL: ctl(), legR: ctl() },
  };
};

const usesOpp = (t: Target) => !!t.a && t.a.startsWith('opp');

export interface BakeOptions {
  bodyA: BodyParams;
  bodyB: BodyParams;
  fps?: number;
}

/**
 * Plan a demo for two athletes. Distances on the mat are authored for people of 1.80 m, so partners of equal height are planned
 * at that height and the finished movement is scaled: every height gets the same, checked, movement.
 */
export function bakeDemo(d: TechniqueDemo, o: BakeOptions): MotionClip {
  const h = o.bodyA.height, ref = DEFAULT_BODY.height;
  if (h === ref || (!d.solo && o.bodyB.height !== h)) return plan(d, o);
  const clip = plan(d, { ...o, bodyA: { ...o.bodyA, height: ref }, bodyB: { ...o.bodyB, height: ref } });
  for (const f of [clip.A, clip.B]) for (let k = 0; k < f.length; k += STRIDE) { f[k] *= h / ref; f[k + 1] *= h / ref; f[k + 2] *= h / ref; }
  return clip;
}

function plan(d: TechniqueDemo, o: BakeOptions): MotionClip {
  const fps = o.fps ?? CLIP_FPS, dt = 1 / fps;
  const duration = demoDuration(d);
  const n = Math.max(2, Math.round(duration * fps) + 1);
  const poses: PairPose[] = [];
  for (let i = 0; i < n; i++) poses.push(samplePose(d, Math.min(i * dt, duration)));
  const A = newTrack('A', buildRig(o.bodyA), n), B = newTrack('B', buildRig(o.bodyB), n);
  const solo = !!d.solo;
  if (!solo) for (const t of [A, B]) for (const s of t.s) s.mat = (A.rig.s + B.rig.s) / 2;
  const K = gauss(0.075, dt);

  bodyTracks(poses, A, B, K, dt, solo, d.level);
  const pairs: [Track, Track][] = solo ? [[A, B]] : [[A, B], [B, A]];

  // authored intent everywhere first, so that obstacles exist before planning
  const refresh = (me: Track, op: Track, limb: Limb, withPole: boolean) => {
    for (let i = 0; i < n; i++) authored(poses, me, op, limb, i, K, n, withPole);
  };
  const solve = (me: Track, op: Track, limb: Limb, issues?: MotionClip['issues']) => {
    for (let i = 0; i < n; i++) solveLimb(poses[i], me, op, limb, i, issues ? (is) => issues.push({ t: i * dt, issue: is }) : undefined);
  };
  for (let pass = 0; pass < 3; pass++) for (const limb of LIMBS) for (const [me, op] of pairs) { refresh(me, op, limb, true); solve(me, op, limb); }
  if (solo) for (const limb of LIMBS) { refresh(B, A, limb, true); solve(B, A, limb); }

  const rounds = 2;
  for (let round = 0; round < rounds; round++) {
    for (const limb of LIMBS) for (const [me, op] of pairs) {
      refresh(me, op, limb, true);
      planLimb(poses, me, op, limb, n, dt, solo);
      solve(me, op, limb);
    }
  }
  // grips follow the limbs they hold, which moved after they were planned
  for (let pass = 0; pass < 2; pass++) for (const limb of LIMBS) for (const [me, op] of pairs) {
    const pl = poses.map((p) => p[me.id][limb].t);
    if (!pl.some(usesOpp) && !pl.some((t) => t.a?.startsWith('self'))) continue;
    reattach(poses, me, op, limb, n, K);
    solve(me, op, limb);
  }
  relax(poses, pairs, n, dt, K, solo, (me, op, limb) => solve(me, op, limb));
  const issues: MotionClip['issues'] = [];
  for (const [me, op] of pairs) for (const limb of LIMBS) solve(me, op, limb, issues);

  for (const [me] of pairs) {
    easeEnds(me, n, dt);
    for (const s of me.s) for (const side of SIDES) limitAnkle(s, side);
  }
  settleHands([{ id: 'A', s: A.s, surface: buildSurface(o.bodyA) }, { id: 'B', s: B.s, surface: buildSurface(o.bodyB) }], poses, dt, solo);

  const pack = (t: Track) => {
    const f = new Float32Array(n * NB * STRIDE);
    for (let i = 0; i < n; i++) for (let b = 0; b < NB; b++) {
      const k = (i * NB + b) * STRIDE, p = t.s[i].pos[b], q = t.s[i].quat[b];
      f[k] = p.x; f[k + 1] = p.y; f[k + 2] = p.z; f[k + 3] = q.x; f[k + 4] = q.y; f[k + 5] = q.z; f[k + 6] = q.w;
    }
    return f;
  };
  return { fps, frames: n, duration, A: pack(A), B: pack(B), issues };
}

/** The same exchange on the other side: reflect every bone instead of planning again. */
export function mirrorClip(c: MotionClip): MotionClip {
  const flip = (f: Float32Array) => {
    const o = new Float32Array(f.length);
    for (let b = 0; b < NB; b++) {
      const from = BONE_INDEX[mirrorName(BONES[b])];
      for (let i = 0; i < c.frames; i++) {
        const k = (i * NB + b) * STRIDE, m = (i * NB + from) * STRIDE;
        o[k] = -f[m]; o[k + 1] = f[m + 1]; o[k + 2] = f[m + 2];
        o[k + 3] = f[m + 3]; o[k + 4] = -f[m + 4]; o[k + 5] = -f[m + 5]; o[k + 6] = f[m + 6];
      }
    }
    return o;
  };
  return { ...c, A: flip(c.A), B: flip(c.B), issues: c.issues.map((x) => ({ t: x.t, issue: { ...x.issue, part: mirrorName(x.issue.part) } })) };
}

const _pa = new Vector3(), _pb = new Vector3(), _qa = new Quaternion();
/** Write the clip's pose at time t into two solved athletes. */
export function sampleClip(c: MotionClip, t: number, A: SolvedAthlete, B: SolvedAthlete) {
  const x = Math.min(Math.max(t * c.fps, 0), c.frames - 1);
  const i = Math.min(Math.floor(x), c.frames - 2), w = x - i;
  for (const [f, s] of [[c.A, A], [c.B, B]] as const) {
    for (let b = 0; b < NB; b++) {
      const k = (i * NB + b) * STRIDE, m = k + NB * STRIDE;
      s.pos[b].copy(_pa.fromArray(f, k).lerp(_pb.fromArray(f, m), w));
      s.quat[b].fromArray(f, k + 3).slerp(_qa.fromArray(f, m + 3), w);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// 1. body tracks

function bodyTracks(poses: PairPose[], A: Track, B: Track, K: { r: number; k: number[] }, dt: number, solo: boolean, level = false) {
  const n = poses.length;
  // the head and upper spine follow the hips a beat later: force starts at the hips
  const lagSpine = Math.round(0.04 / dt), lagHead = Math.round(0.08 / dt);
  const aDep = poses.some((p) => p.A.root.a?.startsWith('opp'));
  const order: [Track, Track][] = aDep ? [[B, A], [A, B]] : [[A, B], [B, A]];
  const offs: Record<AthleteId, Vector3[]> = { A: poses.map(() => new Vector3(0, level ? Math.max(0, B.rig.s - A.rig.s) * 0.55 : 0, 0)), B: poses.map(() => new Vector3()) };
  const roots: Record<AthleteId, { q: Quaternion; spine: [number, number, number]; head: [number, number, number] }[]> = { A: [], B: [] };
  for (const [me] of order) {
    for (let i = 0; i < n; i++) {
      const c = rootQ(poses[i][me.id].root, new Quaternion());
      let x = 0, y = 0, z = 0, w = 0;
      const spine: [number, number, number] = [0, 0, 0], head: [number, number, number] = [0, 0, 0];
      for (let j = -K.r; j <= K.r; j++) {
        const g = K.k[j + K.r];
        const p = rootQ(poses[clampI(i + j, n)][me.id].root, _qa), s = p.dot(c) < 0 ? -g : g;
        x += p.x * s; y += p.y * s; z += p.z * s; w += p.w * s;
        const sp = poses[clampI(i + j - lagSpine, n)][me.id].spine ?? [0, 0, 0], hd = poses[clampI(i + j - lagHead, n)][me.id].head ?? [0, 0, 0];
        for (let a = 0; a < 3; a++) { spine[a] += sp[a] * g; head[a] += hd[a] * g; }
      }
      roots[me.id].push({ q: new Quaternion(x, y, z, w).normalize(), spine, head });
    }
  }
  const place = () => {
    for (const [me, op] of order) for (let i = 0; i < n; i++) {
      const p = new Vector3();
      for (let j = -K.r; j <= K.r; j++) p.addScaledVector(rootPos(poses[clampI(i + j, n)], me, op, i), K.k[j + K.r]);
      p.add(offs[me.id][i]);
      const r = roots[me.id][i], inv = 1 / me.rig.s;
      const mat = me.s[i].mat;
      me.s[i].mat = undefined; // p is already in metres
      solveTorso({ ...poses[i][me.id], root: { p: [p.x * inv, p.y * inv, p.z * inv], r: [0, 0, 0], q: [r.q.x, r.q.y, r.q.z, r.q.w] } as never, spine: r.spine, head: r.head }, me.s[i], null);
      me.s[i].mat = mat;
      updateCapsules(me.s[i], me.caps[i], 'torso');
    }
  };
  place();
  // push overlapping torsos apart (the upper body yields) and keep both out of the mat
  const c1 = new Vector3(), c2 = new Vector3();
  for (let it = 0; it < 7; it++) {
    let worst = 0;
    const push: Record<AthleteId, Vector3[]> = { A: poses.map(() => new Vector3()), B: poses.map(() => new Vector3()) };
    for (let i = 0; i < n; i++) {
      for (const me of solo ? [A] : [A, B]) {
        let up = 0;
        for (let c = 0; c < TORSO_COUNT; c++) { const cp = me.caps[i][c]; up = Math.max(up, cp.r - 0.015 - Math.min(cp.a.y, cp.b.y)); }
        if (up > 0) { push[me.id][i].y += up; worst = Math.max(worst, up); }
      }
      if (solo) continue;
      const topIsA = A.s[i].pos[0].y + A.s[i].pos[2].y >= B.s[i].pos[0].y + B.s[i].pos[2].y;
      const v = new Vector3();
      let deep = 0;
      for (let a = 0; a < TORSO_COUNT; a++) for (let b = 0; b < TORSO_COUNT; b++) {
        const ca = A.caps[i][a], cb = B.caps[i][b];
        const dist = Math.sqrt(closestSegSegN(ca, cb, c1, c2)), dep = ca.r + cb.r - SLACK - dist;
        if (dep > deep) { deep = dep; v.subVectors(c1, c2); if (v.lengthSq() < 1e-8) v.set(0, 1, 0); v.normalize().multiplyScalar(dep); }
      }
      if (deep > 0) {
        worst = Math.max(worst, deep);
        const share = Math.abs((A.s[i].pos[0].y + A.s[i].pos[2].y) - (B.s[i].pos[0].y + B.s[i].pos[2].y)) < 0.12 ? 0.5 : 1;
        if (topIsA) { push.A[i].addScaledVector(v, share); push.B[i].addScaledVector(v, share - 1); }
        else { push.B[i].addScaledVector(v, -share); push.A[i].addScaledVector(v, 1 - share); }
      }
    }
    if (worst < 0.003) break;
    for (const id of ['A', 'B'] as const) {
      smoothV(push[id], 0.1, dt);
      for (let i = 0; i < n; i++) offs[id][i].addScaledVector(push[id][i], 1.15);
    }
    place();
  }
}

/** Authored pelvis position of pose p, evaluated against the bodies at frame i. */
function rootPos(p: PairPose, me: Track, op: Track, i: number): Vector3 {
  const root = p[me.id].root;
  const rb = (root as { blend?: { a: typeof root; b: typeof root; w: number } }).blend;
  if (rb) {
    targetWorld({ a: rb.a.a, p: rb.a.p }, me.s[i], op.s[i], _pa);
    targetWorld({ a: rb.b.a, p: rb.b.p }, me.s[i], op.s[i], _pb);
    return _pa.lerp(_pb, rb.w);
  }
  return targetWorld({ a: root.a, p: root.p }, me.s[i], op.s[i], _pa);
}

// ---------------------------------------------------------------------------------------------
// 2. limb plans

/** Where the pose asks this limb to go at frame i: smoothed over neighbouring poses, evaluated on the bodies at frame i (so grips do not slip). */
function authored(poses: PairPose[], me: Track, op: Track, limb: Limb, i: number, K: { r: number; k: number[] }, n: number, withPole: boolean) {
  const c = me.ctl[limb][i], leg = isLeg(limb), sg = limb[3] === 'L' ? 1 : -1;
  const parent = me.s[i].quat[leg ? BONE_INDEX.pelvis : BONE_INDEX.spine2];
  c.t.set(0, 0, 0);
  c.flat = 0;
  if (withPole) c.pole.set(0, 0, 0);
  for (let j = -K.r; j <= K.r; j++) {
    const lp = poses[clampI(i + j, n)][me.id][limb], g = K.k[j + K.r];
    c.t.addScaledVector(targetWorld(lp.t, me.s[i], op.s[i], _v), g);
    const hop = lp.t as Target & { b?: Target; w?: number };
    if (!leg && hop.b && hop.w && !(lp as ArmPose).threading) {
      // a hand that lets go of one place to reach another swings out around the partner's body, not along a ruler
      const d = targetWorld({ a: hop.a, p: hop.p }, me.s[i], op.s[i], _p1).distanceTo(targetWorld(hop.b, me.s[i], op.s[i], _p2));
      _v.sub(op.s[i].pos[BONE_INDEX.spine2]);
      if (_v.y < 0) _v.y = 0;
      c.t.addScaledVector(_v.normalize(), g * Math.sin(Math.PI * hop.w) * Math.min(0.11, d * 0.3));
    }
    if (!leg && (lp as ArmPose).hand === 'flat') {
      // a hand flat on the mat: the wrist sits behind and above the palm
      const dir = (lp as ArmPose).dir;
      if (dir) _v.set(dir[0], 0, dir[2]);
      else _v.set(0, 0, 1).applyQuaternion(parent).setY(0);
      _v.normalize().multiplyScalar(-me.rig.len.palm * 0.9);
      _v.y = 0.03 * me.rig.s;
      c.t.addScaledVector(_v, g);
      c.flat += g;
    }
    if (withPole) {
      if (lp.bend) targetWorld(lp.bend, me.s[i], op.s[i], _v).sub(me.s[i].pos[BONE_INDEX[(leg ? 'thigh' : 'upperArm') + limb[3]]]);
      else if (lp.pole) { _v.fromArray(lp.pole); if (!lp.poleWorld) _v.applyQuaternion(parent); }
      else (leg ? _v.set(sg * 0.22, 0.1, 1) : _v.set(sg * 0.55, -0.75, -0.4)).applyQuaternion(parent);
      c.pole.addScaledVector(_v.normalize(), g);
    }
  }
}

const offsets = new WeakMap<Track, Record<Limb, Vector3[]>>();
function offsetOf(me: Track, limb: Limb, i: number): Vector3 {
  let o = offsets.get(me);
  if (!o) { const mk = () => me.s.map(() => new Vector3()); o = { armL: mk(), armR: mk(), legL: mk(), legR: mk() }; offsets.set(me, o); }
  return o[limb][i];
}
function reattach(poses: PairPose[], me: Track, op: Track, limb: Limb, n: number, K: { r: number; k: number[] }) {
  for (let i = 0; i < n; i++) { authored(poses, me, op, limb, i, K, n, false); me.ctl[limb][i].t.add(offsetOf(me, limb, i)); }
}

function solveLimb(pose: PairPose, me: Track, op: Track, limb: Limb, i: number, note?: (i: SolveIssue) => void) {
  const issues: SolveIssue[] | undefined = note ? [] : undefined;
  const f = isLeg(limb) ? solveLeg : solveArm;
  f(sideOf(limb), pose[me.id], me.s[i], op.s[i], issues, me.id, me.ctl[limb][i]);
  updateCapsules(me.s[i], me.caps[i], limb);
  if (note) issues!.forEach(note);
}

const FLAT = 7;
const _S = new Vector3(), _E = new Vector3(), _M = new Vector3(), _u = new Vector3(), _p1 = new Vector3(), _p2 = new Vector3(), _ref = new Vector3(), _h = new Vector3(), _d = new Vector3();

/** squared distance between segments, plain numbers (hot loop) */
function segSeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, o: Float64Array, k: number): number {
  const d1x = bx - ax, d1y = by - ay, d1z = bz - az;
  const px = o[k], py = o[k + 1], pz = o[k + 2], d2x = o[k + 3] - px, d2y = o[k + 4] - py, d2z = o[k + 5] - pz;
  const rx = ax - px, ry = ay - py, rz = az - pz;
  const a = d1x * d1x + d1y * d1y + d1z * d1z + 1e-9, e = d2x * d2x + d2y * d2y + d2z * d2z + 1e-9;
  const f = d2x * rx + d2y * ry + d2z * rz, c = d1x * rx + d1y * ry + d1z * rz, b = d1x * d2x + d1y * d2y + d1z * d2z;
  const den = a * e - b * b;
  let s = den > 1e-10 ? (b * f - c * e) / den : 0;
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = -c / a; s = s < 0 ? 0 : s > 1 ? 1 : s; } else if (t > 1) { t = 1; s = (b - c) / a; s = s < 0 ? 0 : s > 1 ? 1 : s; }
  const x = rx + d1x * s - d2x * t, y = ry + d1y * s - d2y * t, z = rz + d1z * s - d2z * t;
  return x * x + y * y + z * z;
}

/** Does athlete `who`'s limb hold on to this limb of the partner? Then its end is a grip, not an obstacle. */
const ARM_PARTS = /^(upperArm|forearm|hand|finger[ABC]|thumb[AB]|bicep|tricep|elbow|wrist|sleeve|palm)([LR])$/, LEG_PARTS = /^(thigh|shin|foot|toe|hamstring|knee|kneePit|calf|ankle|heel|instep|pantKnee)([LR])$/;
function heldLimb(t: Target & { b?: Target; w?: number }): string | null {
  const a = t.b && (t.w ?? 0) > 0.5 ? t.b.a : t.a;
  if (!a?.startsWith('opp:')) return null;
  const n = a.slice(4), m = ARM_PARTS.exec(n), l = LEG_PARTS.exec(n);
  return m ? 'arm' + m[2] : l ? 'leg' + l[2] : null;
}

/** Own arm that this arm holds (or is held by), e.g. a figure-four: the two are meant to touch. */
const ownHold = (p: AthletePose, a: 'armL' | 'armR', b: 'armL' | 'armR') => [[a, b], [b, a]].some(([x, y]) => {
  const t = p[x as 'armL'].t as Target & { b?: Target };
  return [t.a, t.b?.a].some((n) => !!n?.startsWith('self:') && ARM_PARTS.exec(n.slice(5))?.[2] === y[3]);
});

/** Obstacles for one limb at one frame: the opponent's capsules and the relevant parts of one's own body. */
function obstacles(pose: PairPose, me: Track, op: Track, limb: Limb, i: number, solo: boolean, out: Float64Array): number {
  let k = 0;
  const put = (c: Capsule, r: number) => { out[k] = c.a.x; out[k + 1] = c.a.y; out[k + 2] = c.a.z; out[k + 3] = c.b.x; out[k + 4] = c.b.y; out[k + 5] = c.b.z; out[k + 6] = r; k += FLAT; };
  if (!solo) for (let j = 0; j < CAPSULE_COUNT; j++) {
    const c = op.caps[i][j], grips = c.group !== 'torso' && c.seg > 0 && heldLimb(pose[op.id][c.group].t) === limb;
    // a hand on my sleeve: keep the capsule slot but make it harmless
    put(c, grips ? -1 : c.r - SLACK);
  }
  const own = me.caps[i];
  if (isLeg(limb)) {
    const other = CAP0[limb === 'legL' ? 'legR' : 'legL'];
    for (let c = other; c < other + 3; c++) put(own[c], own[c].r - 0.025);
  } else {
    for (let c = 0; c < TORSO_COUNT; c++) put(own[c], own[c].r - 0.03);
    // arms also stay out of one's own legs and the other arm
    for (const l of ['legL', 'legR'] as const) for (let c = CAP0[l]; c < CAP0[l] + 2; c++) put(own[c], own[c].r - 0.02);
    const other = limb === 'armL' ? 'armR' : 'armL', held = ownHold(pose[me.id], 'armL', 'armR');
    for (let c = CAP0[other]; c < CAP0[other] + 3; c++) put(own[c], held ? -1 : own[c].r - 0.015);
  }
  return k / FLAT;
}

interface PlanFrame {
  S: Vector3; T: Vector3; pole: Vector3; parent: Quaternion;
  ob: Float64Array; count: number; opp: number;
  /** obstacle the end is meant to touch */
  touch: Uint8Array;
  /** the end may not take a detour here (planted or holding) */
  fixed: boolean;
  /** joint to end length */
  l2: number;
  /** how much the bend direction matters */
  bend: number;
  /** upper arm of the partner that this forearm has to pass below */
  under?: Capsule;
  /** the partner's forearm that is threaded below this upper arm: the held arm may not dodge it by dropping */
  above?: Capsule;
  /** arms: where the palm has to face, when the pose says so or the hand holds something */
  palm?: Vector3;
}

/** Feet stand and flat hands post. A hand that only lies on the mat gives way when something comes through. */
const posts = (p: PairPose, who: AthleteId, limb: Limb) => isLeg(limb) || (p[who][limb] as ArmPose).hand === 'flat';

/** Is this hand or foot meant to stay where it is on the mat? One on its way to another spot may go up and round. */
function standing(poses: PairPose[], who: AthleteId, limb: Limb, i: number, dt: number) {
  const at = (j: number) => poses[clampI(j, poses.length)][who][limb].t as Target & { b?: Target };
  const t = at(i);
  if ((t.a && t.a !== 'world') || t.b) return false;
  const a = at(i - 1), b = at(i + 1);
  if (a.b || b.b || (a.a ?? 'world') !== (b.a ?? 'world')) return true;
  return Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) < 0.2 * 2 * dt;
}

/** Extra price near the point where two centre lines meet: past it, a limb comes out on the other side like a ghost. */
const crossing = (depth: number, radii: number) => { const x = depth / radii - 0.5; return x > 0 ? W.cross * x : 0; };

const _held: Capsule = { ...newCapsules()[0], a: new Vector3(), b: new Vector3() };
const threaded = (p: AthletePose, limb: Limb) => (isLeg(limb) ? undefined : (p[limb] as ArmPose).under);

function planLimb(poses: PairPose[], me: Track, op: Track, limb: Limb, n: number, dt: number, solo: boolean) {
  const leg = isLeg(limb), side = sideOf(limb), rig = me.rig, k = rig.s;
  const iR = BONE_INDEX[(leg ? 'thigh' : 'upperArm') + side], iP = leg ? BONE_INDEX.pelvis : BONE_INDEX.spine2;
  const l1 = leg ? rig.len.thigh : rig.len.upperArm;
  const c0 = me.caps[0][CAP0[limb]].r, c1 = me.caps[0][CAP0[limb] + 1].r, rEnd = me.caps[0][CAP0[limb] + 2].r;
  // sleeves and trouser legs stand off the limb: a free hand goes round the cloth, not the bone
  const rFree = leg ? rEnd : rEnd + 0.024 * k;
  const floorMid = leg ? 0.055 * k : 0.045 * k, floorEnd = leg ? 0.0527 * k : 0.03 * k;

  const frames: PlanFrame[] = [], asked: Vector3[] = [];
  let anyFree = false;
  for (let i = 0; i < n; i++) {
    const c = me.ctl[limb][i], t = poses[i][me.id][limb].t as Target & { b?: Target };
    asked.push(c.t.clone());
    const ob = new Float64Array(40 * FLAT), count = obstacles(poses[i], me, op, limb, i, solo, ob);
    const touch = new Uint8Array(40), oppN = solo ? 0 : CAPSULE_COUNT;
    const holds = (x: Target) => !!x.a && x.a !== 'world';
    let near = false;
    // on its way from one hold to the next a hand or foot is in the air: nothing to touch, free to go round
    const w = t.b ? (t as { w?: number }).w ?? 0 : 0, travelling = !!t.b && w > 0.1 && w < 0.9;
    if (!travelling && (holds(t) || (t.b && holds(t.b)))) for (let j = 0; j < count; j++) {
      const q = j * FLAT, dist = Math.sqrt(segSeg(c.t.x, c.t.y, c.t.z, c.t.x, c.t.y, c.t.z, ob, q));
      if (dist < ob[q + 6] + rEnd + 0.045) { touch[j] = 1; near = true; }
    }
    // hands and feet rest on the surface they hold, not inside it
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < count; j++) if (touch[j]) {
      const q = j * FLAT, need = ob[q + 6] + (leg ? rEnd * 0.9 : 0.022 * k);
      pushFrom(c.t, ob, q, need);
    }
    if (c.t.y < floorEnd) c.t.y = floorEnd;
    const planted = c.t.y < 0.12 * k && posts(poses[i], me.id, limb) && standing(poses, me.id, limb, i, dt);
    const pinned = !!(poses[i][me.id][limb] as ArmPose | LegPose).pinned;
    const fixed = planted || near || pinned;
    if (!fixed) anyFree = true;
    let palm: Vector3 | undefined;
    if (!leg) {
      const a = poses[i][me.id][limb] as ArmPose;
      if (a.hand === 'flat') palm = new Vector3(0, -1, 0);
      else if (a.palm) palm = new Vector3(...a.palm).normalize();
      else if (a.hand === 'grip') palm = towardHeld(a.t, me.s[i], op.s[i], c.t)?.normalize() ?? undefined;
    }
    frames.push({ palm, S: me.s[i].pos[iR].clone(), T: c.t.clone(), pole: c.pole.clone(), parent: me.s[i].quat[iP], ob, count, opp: oppN, touch, fixed, l2: leg ? rig.len.shin : rig.len.forearm + rig.len.palm * (1 - (c.flat ?? 0)), bend: pinned ? W.pinned : poses[i][me.id][limb].bend ? W.bend : 1, ...(!leg && !solo && {
      under: threaded(poses[i][me.id], limb) && op.caps[i][CAP0[threaded(poses[i][me.id], limb)!]],
      above: (['armL', 'armR'] as const).filter((l) => threaded(poses[i][op.id], l) === limb).map((l) => op.caps[i][CAP0[l] + 1])[0],
    }) });
  }

  // state = end detour x swivel bin
  const evalFrame = (f: PlanFrame, off: Vector3 | null, sw: number[], mids: Float64Array, cost: Float64Array, at: number) => {
    const l2 = f.l2;
    _S.copy(f.S);
    _E.copy(f.T);
    if (off) _E.add(off);
    if (_E.y < floorEnd) _E.y = floorEnd;
    _u.subVectors(_E, _S);
    const raw = _u.length() || 1e-6;
    _u.multiplyScalar(1 / raw);
    const dd = Math.min(Math.max(raw, minReach(l1, l2, leg ? RANGES.knee.max : RANGES.elbow.max)), (l1 + l2) * 0.9985);
    _E.copy(_S).addScaledVector(_u, dd);
    const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
    _p1.copy(f.pole).addScaledVector(_u, -f.pole.dot(_u));
    if (_p1.lengthSq() < 1e-6) _p1.set(0, 1, 0.3).addScaledVector(_u, -_u.y - 0.3 * _u.z);
    _p1.normalize();
    _p2.crossVectors(_u, _p1);
    // the end itself against everything it is not holding
    let endCost = off ? W.off * off.lengthSq() : 0;
    for (let j = 0; j < f.count; j++) {
      const q = j * FLAT;
      if (f.touch[j]) continue;
      if (f.ob[q + 6] < 0) continue;
      const dep = f.ob[q + 6] + rFree - Math.sqrt(segSeg(_E.x, _E.y, _E.z, _E.x, _E.y, _E.z, f.ob, q));
      if (dep > 0) endCost += W.depth * dep * dep;
    }
    for (let b = 0; b < sw.length; b++) {
      const cs = Math.cos(sw[b]), sn = Math.sin(sw[b]);
      const mx = _S.x + _u.x * a + (_p1.x * cs + _p2.x * sn) * hh, my = _S.y + _u.y * a + (_p1.y * cs + _p2.y * sn) * hh, mz = _S.z + _u.z * a + (_p1.z * cs + _p2.z * sn) * hh;
      let c = endCost + W.pole * f.bend * (1 - cs) * Math.min(1, hh / 0.12);
      if (my < floorMid) c += W.floor * (floorMid - my) ** 2;
      if (f.under) c += W.under * Math.min(1, Math.max(0, overUnder(mx, my, mz, _E.x, _E.y, _E.z, f.under) + 0.03) / 0.08);
      if (f.above) {
        _held.a.copy(_S); _held.b.set(mx, my, mz);
        const o = f.above;
        c += W.under * Math.min(1, Math.max(0, overUnder(o.a.x, o.a.y, o.a.z, o.b.x, o.b.y, o.b.z, _held) + 0.03) / 0.08);
      }
      // skip the first part of the upper segment: the joint itself cannot move away
      const sx = _S.x + (mx - _S.x) * 0.3, sy = _S.y + (my - _S.y) * 0.3, sz = _S.z + (mz - _S.z) * 0.3;
      for (let j = 0; j < f.count; j++) {
        const q = j * FLAT, own = j >= f.opp;
        const r = f.ob[q + 6];
        if (!own || leg) {
          const dep = r + c0 - Math.sqrt(segSeg(sx, sy, sz, mx, my, mz, f.ob, q));
          if (dep > 0) c += W.depth * dep * dep * (own ? 0.5 : 1) + crossing(dep, r + c0);
        }
        const cut = f.touch[j] ? 0.55 : 1;
        const dep = r + c1 - Math.sqrt(segSeg(mx, my, mz, mx + (_E.x - mx) * cut, my + (_E.y - my) * cut, mz + (_E.z - mz) * cut, f.ob, q));
        if (dep > 0) c += W.depth * dep * dep * (own ? 0.5 : 1) + (f.touch[j] ? 0 : crossing(dep, r + c1));
      }
      if (leg && hh > 0.02) {
        _M.set(mx, my, mz);
        _d.subVectors(_M, _S).normalize();
        _ref.set(_p1.x * cs + _p2.x * sn, _p1.y * cs + _p2.y * sn, _p1.z * cs + _p2.z * sn);
        _h.crossVectors(_ref, _u).normalize();
        const tw = hipRotation(f.parent, _d, _h, side);
        const v = over(tw, HIP_LIMIT.internal, HIP_LIMIT.external);
        c += W.joint * v * v;
        // hips do not extend far behind the body
        _d.applyQuaternion(_q.copy(f.parent).invert());
        const ext = Math.atan2(-_d.z, Math.hypot(_d.y, _d.x));
        if (ext > 0.45) c += W.joint * 2 * (ext - 0.45) ** 2;
      } else if (!leg) {
        // elbows do not fold behind the back
        _d.set(mx - _S.x, my - _S.y, mz - _S.z).normalize().applyQuaternion(_q.copy(f.parent).invert());
        const back = -_d.z - 0.72, cross = (side === 'L' ? -_d.x : _d.x) - 0.62;
        if (back > 0) c += W.joint * 4 * back * back;
        if (cross > 0) c += W.joint * 4 * cross * cross;
        // and no swivel may ask the shoulder or the forearm for a turn they do not have
        _u2.set(mx - _S.x, my - _S.y, mz - _S.z).normalize();
        _f2.set(_E.x - mx, _E.y - my, _E.z - mz).normalize();
        const along = _u2.dot(_f2), bent = Math.min(1, Math.max(0, (Math.acos(Math.max(-1, Math.min(1, along))) - 0.26) / 0.35));
        _ant.copy(_f2).addScaledVector(_u2, -along);
        if (bent > 0 && _ant.lengthSq() > 1e-8) {
          _ant.normalize();
          const rot = shoulderRotation(f.parent, _u2, _ant, side);
          const past = Math.max(0, rot - (RANGES.shoulderRot.max - 8), RANGES.shoulderRot.min + 8 - rot) * DEG;
          c += W.shoulder * bent * past * past;
          if (f.palm) {
            // thumb-up is the elbow's own hinge; the palm's angle from it is how far the forearm would have to turn
            _h.crossVectors(_u2, _ant);
            _h.addScaledVector(_f2, -_h.dot(_f2)).normalize();
            _ref.copy(f.palm).addScaledVector(_f2, -f.palm.dot(_f2));
            if (_ref.lengthSq() > 0.1) {
              _ref.normalize();
              const turn = Math.atan2(_d.crossVectors(_h, _ref).dot(_f2), _h.dot(_ref)) * (side === 'L' ? 1 : -1) / DEG;
              const much = Math.max(0, turn - RANGES.pronation.max, RANGES.pronation.min - turn) * DEG;
              c += W.forearm * bent * much * much;
            }
          }
        }
        const reach = shoulderExtension(f.parent, _u2) - RANGES.shoulderExt.max;
        if (reach > 0) c += W.shoulder * (reach * DEG) ** 2;
      }
      cost[at + b] = c;
      const m = (at + b) * 3;
      mids[m] = mx; mids[m + 1] = my; mids[m + 2] = mz;
    }
  };

  /** Shortest path through (frame, state). Returns the chosen state per frame. */
  const search = (idx: number[], offs: (Vector3 | null)[], sw: (i: number) => number[], nS: number, stepScale: number, mayDetour?: Uint8Array) => {
    const nO = offs.length, N = nO * nS, F = idx.length;
    const mids = idx.map(() => new Float64Array(N * 3)), cost = idx.map(() => new Float64Array(N));
    for (let q = 0; q < F; q++) {
      const f = frames[idx[q]], sws = sw(q);
      for (let o = 0; o < nO; o++) {
        if (o > 0 && (f.fixed || (mayDetour && !mayDetour[q]))) { cost[q].fill(1e9, o * nS, (o + 1) * nS); continue; }
        evalFrame(f, offs[o], sws, mids[q], cost[q], o * nS);
      }
    }
    const hop = new Float64Array(nO * nO), zero = new Vector3();
    for (let a = 0; a < nO; a++) for (let b = 0; b < nO; b++) hop[a * nO + b] = W.stepEnd * stepScale * (offs[a] ?? zero).distanceToSquared(offs[b] ?? zero);
    const back = idx.map(() => new Int16Array(N)), step = W.step * stepScale;
    let prev = cost[0].slice();
    for (let q = 1; q < F; q++) {
      const cur = new Float64Array(N), Sa = frames[idx[q - 1]].S, Sb = frames[idx[q]].S;
      const dx = Sb.x - Sa.x, dy = Sb.y - Sa.y, dz = Sb.z - Sa.z, ma = mids[q - 1], mb = mids[q];
      // cheapest predecessors first, so the scan stops as soon as none of the rest can win
      let lo = Infinity, loC = Infinity;
      for (let r = 0; r < N; r++) { if (prev[r] < lo) lo = prev[r]; if (cost[q][r] < loC) loC = cost[q][r]; }
      const order: number[] = [];
      for (let r = 0; r < N; r++) if (prev[r] < lo + PRUNE) order.push(r);
      order.sort((a, b) => prev[a] - prev[b]);
      for (let s = 0; s < N; s++) {
        if (cost[q][s] > loC + PRUNE) { cur[s] = 1e12; continue; }
        const x = mb[s * 3] - dx, y = mb[s * 3 + 1] - dy, z = mb[s * 3 + 2] - dz, os = (s / nS) | 0;
        let best = 1e15, bi = 0;
        for (const r of order) {
          if (prev[r] >= best) break;
          let c = prev[r] + hop[((r / nS) | 0) * nO + os];
          if (c >= best) continue;
          const ax = ma[r * 3] - x, ay = ma[r * 3 + 1] - y, az = ma[r * 3 + 2] - z;
          c += step * (ax * ax + ay * ay + az * az);
          if (c < best) { best = c; bi = r; }
        }
        cur[s] = best + cost[q][s];
        back[q][s] = bi;
      }
      prev = cur;
    }
    let s = 0;
    for (let r = 1; r < N; r++) if (prev[r] < prev[s]) s = r;
    const path = new Array<number>(F);
    for (let q = F - 1; q >= 0; q--) { path[q] = s; s = back[q][s]; }
    return { path, mids, total: idx.map((_, q) => cost[q][path[q]]) };
  };

  // coarse pass: ten frames a second, 15 degree bins, detours only if the straight plan still collides
  const every = Math.max(1, Math.round((leg ? 0.1 : 0.067) / dt));
  const idx: number[] = [];
  for (let i = 0; i < n; i += every) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const bins = Array.from({ length: 24 }, (_, b) => ((b - 12) * Math.PI) / 12);
  let offs: (Vector3 | null)[] = [null];
  let res = search(idx, offs, () => bins, bins.length, 1);
  if (anyFree && Math.max(...res.total) > 0.35) {
    const lat: (Vector3 | null)[] = [null];
    const g = 0.075 * k;
    for (let x = -3; x <= 3; x++) for (let y = -2; y <= 3; y++) for (let z = -3; z <= 3; z++) {
      const r2 = x * x + y * y + z * z;
      if (r2 && r2 <= 9 && (x + y + z) % 2 === 0) lat.push(new Vector3(x * g, y * g, z * g));
    }
    const wide = Array.from({ length: 12 }, (_, b) => ((b - 6) * Math.PI) / 6);
    // only around the trouble: elsewhere the straight way is already fine
    const may = new Uint8Array(idx.length), reach = Math.round(0.7 / (every * dt));
    res.total.forEach((c, q) => { if (c > 0.3) may.fill(1, Math.max(0, q - reach), q + reach + 1); });
    const alt = search(idx, lat, () => wide, wide.length, 1, may);
    const bad = (r: typeof res) => r.total.reduce((a, c) => a + Math.max(0, c - 0.3), 0);
    if (bad(alt) < bad(res) * 0.7) { res = alt; offs = lat; }
  }
  const nS = offs.length > 1 ? 12 : 24;
  // upsample the plan
  const dirK = idx.map((fi, q) => { const m = res.path[q] * 3; return new Vector3(res.mids[q][m], res.mids[q][m + 1], res.mids[q][m + 2]).sub(frames[fi].S); });
  const offK = idx.map((_, q) => offs[(res.path[q] / nS) | 0] ?? new Vector3());
  const off = frames.map(() => new Vector3()), mid = frames.map(() => new Vector3());
  for (let q = 0; q < idx.length - 1; q++) for (let i = idx[q]; i <= idx[q + 1]; i++) {
    const w = (i - idx[q]) / (idx[q + 1] - idx[q]);
    off[i].lerpVectors(offK[q], offK[q + 1], w);
    mid[i].lerpVectors(dirK[q], dirK[q + 1], w);
  }
  smoothV(off, 0.09, dt);
  // fine pass on the bend direction, every frame, near the coarse plan
  for (let i = 0; i < n; i++) { frames[i].T.add(off[i]); if (frames[i].T.y < floorEnd) frames[i].T.y = floorEnd; frames[i].pole.copy(mid[i]); }
  const near = Array.from({ length: 13 }, (_, b) => ((b - 6) * 5 * Math.PI) / 180);
  const all = frames.map((_, i) => i);
  const fine = search(all, [null], () => near, near.length, 6);
  const out = all.map((i) => { const m = fine.path[i] * 3; return new Vector3(fine.mids[i][m], fine.mids[i][m + 1], fine.mids[i][m + 2]).sub(frames[i].S); });
  smoothV(out, 0.07, dt);
  for (let i = 0; i < n; i++) {
    const c = me.ctl[limb][i];
    // reattach() recomputes the authored target, so keep everything the plan added to it as an offset
    offsetOf(me, limb, i).subVectors(frames[i].T, asked[i]);
    c.t.copy(frames[i].T);
    c.pole.copy(out[i]);
  }
}

function pushFrom(p: Vector3, ob: Float64Array, q: number, need: number) {
  _p1.set(ob[q], ob[q + 1], ob[q + 2]);
  _p2.set(ob[q + 3], ob[q + 4], ob[q + 5]).sub(_p1);
  const l2 = _p2.lengthSq(), t = l2 > 1e-9 ? Math.min(Math.max(_v.subVectors(p, _p1).dot(_p2) / l2, 0), 1) : 0;
  _p1.addScaledVector(_p2, t);
  _v.subVectors(p, _p1);
  const d = _v.length();
  if (d >= need || d < 1e-5) return;
  p.addScaledVector(_v, (need - d) / d);
}

/**
 * The plans above were made one limb at a time against partners that then moved a little themselves.
 * Ease out what is left: every overlap pushes both limbs involved, spread over neighbouring frames.
 */
function relax(poses: PairPose[], pairs: [Track, Track][], n: number, dt: number, K: { r: number; k: number[] }, solo: boolean, solve: (me: Track, op: Track, limb: Limb) => void) {
  const pushEnd = new Map<string, Vector3[]>(), pushMid = new Map<string, Vector3[]>();
  const zero = () => poses.map(() => new Vector3());
  const c1 = new Vector3(), c2 = new Vector3(), nrm = new Vector3();
  for (let it = 0; it < RELAX_STEPS; it++) {
    let worst = 0;
    for (const [me, op] of pairs) for (const limb of LIMBS) {
      const leg = isLeg(limb), base = CAP0[limb], E = zero(), M = zero(), k = me.rig.s;
      const floorMid = leg ? 0.055 * k : 0.045 * k, own = limb.slice(0, 3) + (limb[3] === 'L' ? 'R' : 'L');
      for (let i = 0; i < n; i++) {
        // a limb pinned to the mat does not make way: the others do
        if ((poses[i][me.id][limb] as ArmPose | LegPose).pinned) continue;
        const mine = me.caps[i], t = poses[i][me.id][limb].t as Target & { b?: Target; w?: number };
        const w = t.b ? t.w ?? 0 : 0, holdsNow = !(t.b && w > 0.1 && w < 0.9) && ((!!t.a && t.a !== 'world') || (!!t.b?.a && t.b.a !== 'world'));
        const planted = me.ctl[limb][i].t.y < 0.12 * k && posts(poses[i], me.id, limb) && standing(poses, me.id, limb, i, dt);
        const mid = me.s[i].pos[BONE_INDEX[(leg ? 'shin' : 'forearm') + limb[3]]];
        if (mid.y < floorMid) M[i].y += floorMid - mid.y;
        const against = (o: Capsule, slack: number, share: number) => {
          for (let g = 0; g < 3; g++) {
            const x = mine[base + g];
            // the end of a limb that holds or stands on something is supposed to touch it
            if (g === 2 && (holdsNow || planted)) continue;
            const dist = Math.sqrt(closestSegSegN(x, o, c1, c2)), dep = x.r + o.r - slack - dist;
            if (dep <= 0) continue;
            const len = x.a.distanceTo(x.b) || 1, along = x.a.distanceTo(c1) / len;
            if (g === 1 && holdsNow && along > 0.6) continue;
            if (g === 0 && along < 0.2) continue;
            if (dep > worst) worst = dep;
            nrm.subVectors(c1, c2);
            if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0);
            nrm.normalize().multiplyScalar(dep * share);
            if (g === 0) M[i].addScaledVector(nrm, 1 / Math.max(along, 0.4));
            else {
              const f = g === 2 ? 1 : along;
              if (!holdsNow && !planted) { E[i].addScaledVector(nrm, f); M[i].addScaledVector(nrm, 1 - f * 0.5); }
              else M[i].addScaledVector(nrm, 1 / Math.max(1 - f, 0.4));
            }
          }
        };
        const holding = heldLimb(t);
        if (!solo) for (const o of op.caps[i]) if (o.group === 'torso' || ((o.seg === 0 || heldLimb(poses[i][op.id][o.group].t) !== limb) && holding !== o.group)) against(o, SLACK, o.group === 'torso' ? 0.8 : 0.45);
        if (leg) for (let c = CAP0[own as Limb]; c < CAP0[own as Limb] + 3; c++) against(mine[c], 0.025, 0.45);
        else {
          for (let c = 0; c < 4; c++) against(mine[c], 0.03, 0.8);
          for (const l of ['legL', 'legR'] as const) for (let c = CAP0[l]; c < CAP0[l] + 2; c++) against(mine[c], 0.02, 0.8);
          if (!ownHold(poses[i][me.id], 'armL', 'armR')) for (let c = CAP0[own as Limb]; c < CAP0[own as Limb] + 3; c++) against(mine[c], 0.015, 0.45);
        }
        // never more than a few centimetres per step, or limbs jump across thin obstacles
        E[i].clampLength(0, 0.05);
        M[i].clampLength(0, 0.06);
      }
      pushEnd.set(me.id + limb, E);
      pushMid.set(me.id + limb, M);
    }
    if (worst < 0.004) break;
    for (const [me, op] of pairs) for (const limb of LIMBS) {
      const E = pushEnd.get(me.id + limb)!, M = pushMid.get(me.id + limb)!, leg = isLeg(limb);
      smoothV(E, 0.07, dt);
      smoothV(M, 0.07, dt);
      for (let i = 0; i < n; i++) {
        const c = me.ctl[limb][i];
        const root = me.s[i].pos[BONE_INDEX[(leg ? 'thigh' : 'upperArm') + limb[3]]], mid = me.s[i].pos[BONE_INDEX[(leg ? 'shin' : 'forearm') + limb[3]]];
        c.t.add(E[i]);
        offsetOf(me, limb, i).add(E[i]);
        // the pole is the direction from hip / shoulder to knee / elbow, so nudging the joint nudges the pole
        c.pole.subVectors(mid, root).add(M[i]);
      }
    }
    for (const limb of LIMBS) for (const [me, op] of pairs) {
      if (poses.some((p) => { const t = p[me.id][limb].t as Target & { b?: Target }; return (t.a && t.a !== 'world') || t.b; })) reattach(poses, me, op, limb, n, K);
      solve(me, op, limb);
    }
  }
}
const RELAX_STEPS = 14;

// ---------------------------------------------------------------------------------------------
// 3. wrists, ankles, fingers and toes ease instead of switching between authored modes

function easeEnds(me: Track, n: number, dt: number) {
  const I = BONE_INDEX;
  const child = (i: number, b: string) => {
    const s = me.s[i], p = PARENT[b]!, r = me.rig.rest;
    s.pos[I[b]].set(r[b][0] - r[p][0], r[b][1] - r[p][1], r[b][2] - r[p][2]).applyQuaternion(s.quat[I[p]]).add(s.pos[I[p]]);
  };
  for (const side of SIDES) {
    // the forearm carries half of the hand's twist, so its roll has to ease as well; the direction stays the solved one
    const iF = I['forearm' + side], iU = I['upperArm' + side], iH = I['hand' + side], axis = new Vector3().fromArray(me.rig.armDir[side]);
    const roll = me.s.map((s) => s.quat[iU].clone().invert().multiply(s.quat[iF]));
    smoothQ(roll, 0.08, dt);
    me.s.forEach((s, i) => {
      const f = s.quat[iF].copy(s.quat[iU]).multiply(roll[i]);
      _v.subVectors(s.pos[iH], s.pos[iF]).normalize();
      f.premultiply(_q.setFromUnitVectors(_v2.copy(axis).applyQuaternion(f), _v));
    });
    for (const [end, chain] of [['hand', ['fingerA', 'fingerB', 'fingerC', 'thumbA', 'thumbB']], ['foot', ['toe']]] as const) {
      const eb = end + side;
      const rel: Record<string, Quaternion[]> = {};
      for (const c of chain) rel[c] = me.s.map((s) => s.quat[I[PARENT[c + side]!]].clone().invert().multiply(s.quat[I[c + side]]));
      const w = me.s.map((s) => s.quat[I[eb]].clone());
      smoothQ(w, 0.08, dt);
      for (const c of chain) smoothQ(rel[c], 0.08, dt);
      for (let i = 0; i < n; i++) {
        me.s[i].quat[I[eb]].copy(w[i]);
        for (const c of chain) { child(i, c + side); me.s[i].quat[I[c + side]].copy(me.s[i].quat[I[PARENT[c + side]!]]).multiply(rel[c][i]); }
      }
    }
  }
}
