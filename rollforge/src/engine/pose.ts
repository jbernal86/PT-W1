// Paired-athlete pose model + solver.
// A pose is authored as a small set of intentions (root transform, spine bend, and an IK
// target per limb that may be attached to an anchor on either athlete). The solver turns
// that into bone transforms with analytic two-bone IK, so grips stay attached and planted
// feet stay planted while everything else moves.
import { Quaternion, Vector3, Matrix4, Euler, MathUtils } from 'three';
import { ANCHORS, BONES, BONE_INDEX, SIDES, mirrorName, palmNormal, thumbDir, type Rig, type Side, type V3 } from './skeleton';
import { RANGES, forearmFor, limitHand, minReach } from './anatomy';

export type AthleteId = 'A' | 'B';
export type HandShape = 'open' | 'relaxed' | 'grip' | 'fist' | 'hook' | 'flat';
export type FootMode = 'auto' | 'flat' | 'point' | 'ball' | 'flex' | 'free';

/** Where a point lives: world space, or attached to a bone / named anchor of self or opponent. */
export interface Target {
  /** 'world' (default) | 'self:<bone|anchor>' | 'opp:<bone|anchor>' */
  a?: string;
  p: V3;
}
/** A limb target blended between two differently anchored targets (resolved in world space). */
interface BlendT extends Target {
  b?: Target;
  w?: number;
}
export interface ArmPose {
  t: Target;
  /** where the elbow should be, on either body. Wins over `pole`, and unlike a direction it still fits when the partner is taller or shorter */
  bend?: Target;
  /** elbow direction hint, in chest space unless poleWorld */
  pole?: V3;
  poleWorld?: boolean;
  hand?: HandShape;
  /** world direction the palm should face (twists the forearm) */
  palm?: V3;
  /** wrist [flex, deviation, twist] degrees, relative to the forearm */
  wrist?: V3;
  /** finger pointing direction on the mat for hand:'flat' */
  dir?: V3;
  /** the partner's limb this forearm is threaded beneath (`armR`): the planner then never takes it over the top, whatever the builds */
  under?: 'armL' | 'armR';
  /** set while blending into or out of `under`: the hand slides straight in and out instead of swinging round */
  threading?: boolean;
  /** this arm lies on the mat under the partner's weight: the planner keeps it where it is authored and moves everything else round it */
  pinned?: boolean;
}
export interface LegPose {
  t: Target;
  /** where the knee should be, on either body (see ArmPose.bend) */
  bend?: Target;
  /** knee direction hint, in pelvis space unless poleWorld */
  pole?: V3;
  poleWorld?: boolean;
  foot?: FootMode;
  /** extra foot [pitch (point+), yaw (toe-out+)] degrees */
  footRot?: [number, number];
  /** this leg is the base: the planner leaves its knee where it is authored, even against the partner's body */
  pinned?: boolean;
}
export interface AthletePose {
  /** r = yaw, pitch, roll (deg). spin = extra roll about the body's long axis (deg) — e.g. supine + spin 90 = lying on the left side. */
  root: { p: V3; a?: string; r: V3; spin?: number };
  /** [flex(+forward), side, twist] degrees over the whole spine */
  spine?: V3;
  /** [pitch(+down), yaw, roll] degrees relative to the chest */
  head?: V3;
  armL: ArmPose;
  armR: ArmPose;
  legL: LegPose;
  legR: LegPose;
}
export interface PairPose {
  A: AthletePose;
  B: AthletePose;
}

export interface SolveIssue {
  athlete: AthleteId;
  kind: 'reach' | 'ground' | 'joint';
  part: string;
  amount: number;
  message: string;
}

/**
 * Planned control for one limb (see motion.ts): where the end goes in world space and which way the
 * elbow / knee points. When given, it replaces the authored target and pole.
 */
export interface LimbControl {
  t: Vector3;
  pole: Vector3;
  /** arms: 0 = `t` is the palm, 1 = the hand lies flat and `t` is the wrist; in between while it changes */
  flat?: number;
}

export interface SolvedAthlete {
  /** scale of the shared mat space: the mean of both athletes, so a tall and a short partner still meet where the pose says */
  mat?: number;
  rig: Rig;
  pos: Vector3[];
  quat: Quaternion[];
}

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const tmpE = new Euler();

export function eulerQ(yaw: number, pitch: number, roll: number, out = new Quaternion()): Quaternion {
  tmpE.set(pitch * DEG, yaw * DEG, roll * DEG, 'YXZ');
  return out.setFromEuler(tmpE);
}

const _spin = new Quaternion();
/** Root orientation of a pose (authored euler + spin, or a pre-blended quaternion). */
export function rootQ(root: AthletePose['root'], out = new Quaternion()): Quaternion {
  const bq = (root as { q?: [number, number, number, number] }).q;
  if (bq) return out.set(bq[0], bq[1], bq[2], bq[3]);
  eulerQ(root.r[0], root.r[1], root.r[2], out);
  if (root.spin) out.multiply(_spin.setFromAxisAngle(Y, root.spin * DEG));
  return out;
}

export function newSolved(rig: Rig): SolvedAthlete {
  return { rig, pos: BONES.map((b) => new Vector3(...rig.rest[b])), quat: BONES.map(() => new Quaternion()) };
}

const v3 = (a: V3) => new Vector3(a[0], a[1], a[2]);

/** World position of a point attached to a bone (offset given in the 1.80 m reference frame). */
export function bonePoint(s: SolvedAthlete, bone: string, p: V3, out = new Vector3()): Vector3 {
  const i = BONE_INDEX[bone];
  return out.set(p[0], p[1], p[2]).multiplyScalar(s.rig.s).applyQuaternion(s.quat[i]).add(s.pos[i]);
}

export function resolveAnchor(name: string): { bone: string; p: V3 } | null {
  if (BONE_INDEX[name] !== undefined) return { bone: name, p: [0, 0, 0] };
  return ANCHORS[name] ?? null;
}

/** Resolve a target to world space. */
export function targetWorld(t: Target, self: SolvedAthlete, opp: SolvedAthlete, out = new Vector3()): Vector3 {
  const bt = t as BlendT;
  if (bt.b && bt.w !== undefined) {
    const p0 = targetWorld({ a: t.a, p: t.p }, self, opp, new Vector3());
    const p1 = targetWorld(bt.b, self, opp, new Vector3());
    return out.copy(p0).lerp(p1, bt.w);
  }
  const a = t.a;
  const k = self.rig.s;
  if (!a || a === 'world') {
    const m = self.mat ?? k;
    // heights near the mat are the athlete's own (ankle, knee), everything else is shared space
    return out.set(t.p[0] * m, t.p[1] * (t.p[1] < 0.14 ? k : m), t.p[2] * m);
  }
  const [who, name] = a.split(':');
  const body = who === 'opp' ? opp : self;
  const an = resolveAnchor(name);
  if (!an) return out.set(t.p[0] * k, t.p[1] * k, t.p[2] * k);
  return bonePoint(body, an.bone, [an.p[0] + t.p[0], an.p[1] + t.p[1], an.p[2] + t.p[2]], out);
}

function setChild(s: SolvedAthlete, child: string, parent: string) {
  const c = BONE_INDEX[child], p = BONE_INDEX[parent];
  const r = s.rig.rest;
  s.pos[c].set(r[child][0] - r[parent][0], r[child][1] - r[parent][1], r[child][2] - r[parent][2]).applyQuaternion(s.quat[p]).add(s.pos[p]);
}

const m4 = new Matrix4();
const qa = new Quaternion(), qb = new Quaternion();
/** Quaternion that maps the rest frame (dir0, hinge0) onto the posed frame (dir, hinge). */
function frameQ(dir0: Vector3, hinge0: Vector3, dir: Vector3, hinge: Vector3, out: Quaternion): Quaternion {
  const c0 = new Vector3().crossVectors(dir0, hinge0);
  m4.makeBasis(dir0, hinge0, c0);
  qa.setFromRotationMatrix(m4).invert();
  const c1 = new Vector3().crossVectors(dir, hinge);
  m4.makeBasis(dir, hinge, c1);
  qb.setFromRotationMatrix(m4);
  return out.copy(qb).multiply(qa);
}

/** Solve the torso (root, spine, neck, head, clavicle bases) of one athlete. */
export function solveTorso(pose: AthletePose, s: SolvedAthlete, opp: SolvedAthlete | null) {
  const I = BONE_INDEX;
  const q = s.quat, p = s.pos;
  rootQ(pose.root, q[I.pelvis]);
  const rb = (pose.root as { blend?: { a: AthletePose['root']; b: AthletePose['root']; w: number } }).blend;
  const o = opp ?? s;
  if (rb) {
    const p0 = targetWorld({ a: rb.a.a, p: rb.a.p }, s, o, new Vector3());
    const p1 = targetWorld({ a: rb.b.a, p: rb.b.p }, s, o, new Vector3());
    p[I.pelvis].copy(p0).lerp(p1, rb.w);
  } else targetWorld({ a: pose.root.a, p: pose.root.p }, s, o, p[I.pelvis]);
  const sp = pose.spine ?? [0, 0, 0];
  const hd = pose.head ?? [0, 0, 0];
  const part = (f: number, v: V3) => eulerQ(v[2] * f, v[0] * f, v[1] * f, new Quaternion());
  q[I.spine1].copy(q[I.pelvis]).multiply(part(0.45, sp));
  q[I.spine2].copy(q[I.spine1]).multiply(part(0.55, sp));
  const hv: V3 = [hd[0], hd[2], hd[1]];
  q[I.neck].copy(q[I.spine2]).multiply(part(0.4, hv));
  q[I.head].copy(q[I.neck]).multiply(part(0.6, hv));
  setChild(s, 'spine1', 'pelvis');
  setChild(s, 'spine2', 'spine1');
  setChild(s, 'neck', 'spine2');
  setChild(s, 'head', 'neck');
  for (const side of SIDES) {
    setChild(s, 'clav' + side, 'spine2');
    setChild(s, 'thigh' + side, 'pelvis');
    q[I['clav' + side]].copy(q[I.spine2]);
    setChild(s, 'upperArm' + side, 'clav' + side);
  }
}

export const HAND_CURL: Record<HandShape, [number, number, number, number]> = {
  // fingerA, fingerB, fingerC curl, thumb opposition (deg)
  open: [4, 6, 4, 10],
  flat: [0, 2, 2, 20],
  relaxed: [22, 30, 20, 20],
  grip: [58, 72, 46, 52],
  hook: [35, 85, 60, 15],
  fist: [84, 102, 74, 78],
};

const _S = new Vector3(), _T = new Vector3(), _u = new Vector3(), _pp = new Vector3(), _mid = new Vector3(), _hinge = new Vector3();
const _d1 = new Vector3(), _d2 = new Vector3(), _a = new Vector3(), _h0 = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion();

export function twoBone(S: Vector3, T: Vector3, l1: number, l2: number, pole: Vector3, mid: Vector3, end: Vector3, hinge: Vector3): number {
  _u.subVectors(T, S);
  const raw = _u.length();
  const maxLen = (l1 + l2) * 0.9985;
  const minLen = Math.abs(l1 - l2) + 0.02;
  const d = MathUtils.clamp(raw, minLen, maxLen);
  if (raw < 1e-6) _u.set(0, -1, 0);
  else _u.multiplyScalar(1 / raw);
  _pp.copy(pole).addScaledVector(_u, -pole.dot(_u));
  if (_pp.lengthSq() < 1e-8) {
    _pp.set(0, 0, 1).addScaledVector(_u, -_u.z);
    if (_pp.lengthSq() < 1e-8) _pp.set(1, 0, 0);
  }
  _pp.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const hh = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  mid.copy(S).addScaledVector(_u, a).addScaledVector(_pp, hh);
  end.copy(S).addScaledVector(_u, d);
  hinge.crossVectors(_pp, _u).normalize();
  return raw - d; // >0: target out of reach, <0: too close
}

/** A hand closed on a limb turns its palm to that limb: direction from the palm to the nearest point on the limb's axis. */
const LIMB_END: Record<string, string> = { upperArm: 'forearm', forearm: 'hand', thigh: 'shin', shin: 'foot' };
/** Direction of the limb a hand is holding (joint to joint), or null when it holds something else. */
export function heldAxis(t: Target & { b?: Target; w?: number }, s: SolvedAthlete, opp: SolvedAthlete): Vector3 | null {
  const at = t.b && (t.w ?? 0) >= 0.5 ? t.b : t, [who, anchor] = (at.a ?? 'world').split(':');
  if (!anchor) return null;
  const bone = ANCHORS[anchor]?.bone ?? anchor, next = LIMB_END[bone.slice(0, -1)], o = who === 'self' ? s : opp;
  return next ? new Vector3().subVectors(o.pos[BONE_INDEX[next + bone.slice(-1)]], o.pos[BONE_INDEX[bone]]).normalize() : null;
}
export function towardHeld(t: Target & { b?: Target; w?: number }, s: SolvedAthlete, opp: SolvedAthlete, palm: Vector3): Vector3 | null {
  const at = t.b && (t.w ?? 0) >= 0.5 ? t.b : t;
  const [who, anchor] = (at.a ?? 'world').split(':');
  if (!anchor) return null;
  const bone = ANCHORS[anchor]?.bone ?? anchor, next = LIMB_END[bone.slice(0, -1)];
  if (!next) return null;
  const o = who === 'self' ? s : opp, a = o.pos[BONE_INDEX[bone]], ab = new Vector3().subVectors(o.pos[BONE_INDEX[next + bone.slice(-1)]], a);
  const k = MathUtils.clamp(new Vector3().subVectors(palm, a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1);
  const out = ab.multiplyScalar(k).add(a).sub(palm);
  return out.length() > 0.012 ? out : null; // on the axis: no direction to turn to
}

export function solveArm(side: Side, pose: AthletePose, s: SolvedAthlete, opp: SolvedAthlete, issues?: SolveIssue[], who: AthleteId = 'A', ctl?: LimbControl) {
  const I = BONE_INDEX;
  const arm = side === 'L' ? pose.armL : pose.armR;
  const sg = side === 'L' ? 1 : -1;
  const rig = s.rig;
  const iC = I['clav' + side], iU = I['upperArm' + side], iF = I['forearm' + side], iH = I['hand' + side];
  const chest = s.quat[I.spine2];
  if (ctl) _T.copy(ctl.t);
  else targetWorld(arm.t, s, opp, _T);
  const shape = arm.hand ?? 'relaxed';
  const flat = shape === 'flat';
  // flat hand on a surface: the wrist sits a little behind and above the palm centre
  let flatDir: Vector3 | null = null;
  const palmLen = rig.len.palm;
  if (flat) {
    flatDir = new Vector3();
    if (arm.dir) flatDir.set(arm.dir[0], 0, arm.dir[2]);
    else flatDir.subVectors(_T, s.pos[iU]).setY(0);
    if (flatDir.lengthSq() < 1e-6) flatDir.copy(Z).applyQuaternion(chest).setY(0);
    flatDir.normalize();
    if (!ctl) {
      _T.addScaledVector(flatDir, -palmLen * 0.9);
      _T.y += 0.03 * rig.s;
    }
  }
  if (_T.y < 0.028 * rig.s) _T.y = 0.028 * rig.s;

  // clavicle: shrug / protract toward the target
  const restS = new Vector3(...rig.rest['upperArm' + side]).sub(new Vector3(...rig.rest['clav' + side]));
  _S.copy(restS).applyQuaternion(chest).add(s.pos[iC]);
  _d1.subVectors(_T, _S).applyQuaternion(_q.copy(chest).invert());
  const reach = rig.len.upperArm + rig.len.forearm;
  const elev = MathUtils.clamp((_d1.y / reach + 0.5) * 0.8, 0, 1);
  const prot = MathUtils.clamp(_d1.z / reach, -0.5, 1);
  _q.setFromAxisAngle(Z, sg * elev * 20 * DEG);
  _q2.setFromAxisAngle(Y, -sg * prot * 18 * DEG);
  s.quat[iC].copy(chest).multiply(_q2).multiply(_q);
  s.pos[iU].copy(restS).applyQuaternion(s.quat[iC]).add(s.pos[iC]);
  _S.copy(s.pos[iU]);

  const pole = _d2;
  if (ctl) pole.copy(ctl.pole);
  else if (arm.bend) targetWorld(arm.bend, s, opp, pole).sub(_S);
  else if (arm.pole) {
    pole.set(arm.pole[0], arm.pole[1], arm.pole[2]);
    if (!arm.poleWorld) pole.applyQuaternion(chest);
  } else pole.set(sg * 0.55, -0.75, -0.4).applyQuaternion(chest);
  const l2 = rig.len.forearm + palmLen * (1 - (ctl?.flat ?? (flat ? 1 : 0)));
  const end = new Vector3();
  // an elbow folds only so far: a hand asked for closer to the shoulder than that stays further out
  const near = minReach(rig.len.upperArm, l2, RANGES.elbow.max);
  if (_T.distanceTo(_S) < near) {
    _d1.subVectors(_T, _S);
    _T.copy(_S).addScaledVector(_d1.lengthSq() > 1e-8 ? _d1.normalize() : pole.clone().negate().normalize(), near);
  }
  const err = twoBone(_S, _T, rig.len.upperArm, l2, pole, _mid, end, _hinge);
  if (issues && err > 0.03) issues.push({ athlete: who, kind: 'reach', part: 'arm' + side, amount: err, message: `${side === 'L' ? 'Left' : 'Right'} hand cannot reach its target (${(err * 100).toFixed(0)} cm short)` });

  _a.set(...rig.armDir[side]);
  _h0.crossVectors(_a, Z); // rest elbow hinge
  _d1.subVectors(_mid, _S).normalize();
  frameQ(_a, _h0, _d1, _hinge, s.quat[iU]);
  s.pos[iF].copy(_mid);
  _d1.subVectors(end, _mid).normalize();
  frameQ(_a, _h0, _d1, _hinge, s.quat[iF]);
  s.pos[iH].copy(_mid).addScaledVector(_d1, rig.len.forearm);

  // hand orientation
  const hq = s.quat[iH];
  const n0 = v3(palmNormal(side));
  if (flat && flatDir) {
    // palm down, fingers along flatDir
    const hingeFlat = new Vector3().crossVectors(new Vector3(0, -1, 0), flatDir); // palm normal x dir
    // rest frame: dir=a, second axis = palm normal n0
    frameQ(_a, n0, flatDir, new Vector3(0, -1, 0), hq);
    void hingeFlat;
  } else {
    hq.copy(s.quat[iF]);
    let twist = 0;
    const want = arm.palm ? new Vector3(arm.palm[0], arm.palm[1], arm.palm[2]) : shape === 'grip' ? towardHeld(arm.t, s, opp, end) : null;
    if (want) {
      want.addScaledVector(_d1, -want.dot(_d1));
      if (want.lengthSq() > 1e-6) {
        want.normalize();
        const cur = n0.clone().applyQuaternion(hq);
        cur.addScaledVector(_d1, -cur.dot(_d1)).normalize();
        twist = Math.atan2(new Vector3().crossVectors(cur, want).dot(_d1), cur.dot(want));
      }
    }
    const w = arm.wrist ?? [0, 0, 0];
    twist += w[2] * DEG;
    if (twist) hq.multiply(_q.setFromAxisAngle(_a, twist));
    if (w[0]) hq.multiply(_q.setFromAxisAngle(Z, -sg * w[0] * DEG));
    if (w[1]) hq.multiply(_q.setFromAxisAngle(n0, w[1] * DEG));
  }
  // forearm and wrist as far as they go, the turn shared between them so the skin does not wring
  const turned = limitHand(rig, side, s.quat[iU], _d1, hq);
  forearmFor(rig, side, s.quat[iU], _d1, turned.pronation, s.quat[iF]);
  // fingers
  const curl = HAND_CURL[shape];
  const cAxis = new Vector3(0, 0, -sg);
  const names = ['fingerA', 'fingerB', 'fingerC'];
  let prev = 'hand' + side;
  for (let j = 0; j < 3; j++) {
    const b = names[j] + side;
    setChild(s, b, prev);
    s.quat[I[b]].copy(s.quat[I[prev]]).multiply(_q.setFromAxisAngle(cAxis, curl[j] * DEG));
    prev = b;
  }
  setChild(s, 'thumbA' + side, 'hand' + side);
  s.quat[I['thumbA' + side]].copy(hq).multiply(_q.setFromAxisAngle(_a, sg * curl[3] * DEG));
  setChild(s, 'thumbB' + side, 'thumbA' + side);
  const td = v3(thumbDir(side));
  const tAxis = new Vector3().crossVectors(td, n0).normalize();
  s.quat[I['thumbB' + side]].copy(s.quat[I['thumbA' + side]]).multiply(_q.setFromAxisAngle(tAxis, -curl[3] * 0.6 * DEG));
}

export function solveLeg(side: Side, pose: AthletePose, s: SolvedAthlete, opp: SolvedAthlete, issues?: SolveIssue[], who: AthleteId = 'A', ctl?: LimbControl) {
  const I = BONE_INDEX;
  const leg = side === 'L' ? pose.legL : pose.legR;
  const sg = side === 'L' ? 1 : -1;
  const rig = s.rig;
  const iT = I['thigh' + side], iS = I['shin' + side], iF = I['foot' + side], iToe = I['toe' + side];
  const pelvis = s.quat[I.pelvis];
  if (ctl) _T.copy(ctl.t);
  else targetWorld(leg.t, s, opp, _T);
  const floor = rig.len.ankleH * 0.62;
  if (_T.y < floor) _T.y = floor;
  _S.copy(s.pos[iT]);
  const pole = _d2;
  if (ctl) pole.copy(ctl.pole);
  else if (leg.bend) targetWorld(leg.bend, s, opp, pole).sub(_S);
  else if (leg.pole) {
    pole.set(leg.pole[0], leg.pole[1], leg.pole[2]);
    if (!leg.poleWorld) pole.applyQuaternion(pelvis);
  } else pole.set(sg * 0.22, 0.1, 1).applyQuaternion(pelvis);
  const end = new Vector3();
  const near = minReach(rig.len.thigh, rig.len.shin, RANGES.knee.max);
  if (_T.distanceTo(_S) < near) _T.sub(_S).setLength(near).add(_S);
  const err = twoBone(_S, _T, rig.len.thigh, rig.len.shin, pole, _mid, end, _hinge);
  if (issues && err > 0.03) issues.push({ athlete: who, kind: 'reach', part: 'leg' + side, amount: err, message: `${side === 'L' ? 'Left' : 'Right'} foot cannot reach its target (${(err * 100).toFixed(0)} cm short)` });
  const r = rig.rest;
  const t0 = new Vector3(...r['shin' + side]).sub(new Vector3(...r['thigh' + side])).normalize();
  const s0 = new Vector3(...r['foot' + side]).sub(new Vector3(...r['shin' + side])).normalize();
  const h0t = new Vector3().crossVectors(Z, t0).normalize();
  const h0s = new Vector3().crossVectors(Z, s0).normalize();
  _d1.subVectors(_mid, _S).normalize();
  frameQ(t0, h0t, _d1, _hinge, s.quat[iT]);
  s.pos[iS].copy(_mid);
  const shinDir = new Vector3().subVectors(end, _mid).normalize();
  frameQ(s0, h0s, shinDir, _hinge, s.quat[iS]);
  s.pos[iF].copy(end);

  // foot
  let mode = leg.foot ?? 'auto';
  const ankleY = end.y, kneeY = _mid.y;
  if (mode === 'auto') {
    if (ankleY < rig.len.ankleH * 1.5 && kneeY > 0.24 * rig.s) mode = 'flat';
    else if (ankleY < rig.len.ankleH * 2.2 && kneeY <= 0.24 * rig.s) mode = 'point';
    else mode = 'free';
  }
  const fq = s.quat[iF];
  const rot = leg.footRot ?? [0, 0];
  let toeBend = 0;
  if (mode === 'flat' || mode === 'ball') {
    // toes point perpendicular to the knee hinge, on the mat
    const fwd = new Vector3().crossVectors(_hinge, Y);
    if (fwd.lengthSq() < 1e-4) fwd.copy(Z).applyQuaternion(pelvis).setY(0);
    fwd.setY(0).normalize();
    if (rot[1]) fwd.applyAxisAngle(Y, sg * rot[1] * DEG);
    frameQ(Z, Y, fwd, Y, fq);
    if (mode === 'ball') {
      const lift = MathUtils.clamp((ankleY - rig.len.ankleH) / rig.len.footLen, 0, 0.95);
      const ang = Math.asin(lift) + rot[0] * DEG;
      const side3 = new Vector3().crossVectors(Y, fwd);
      fq.premultiply(_q.setFromAxisAngle(side3, ang));
      toeBend = -ang;
    }
  } else {
    // foot follows the shin: toes forward of the shin, in the leg's bending plane
    const fwd = new Vector3().crossVectors(_hinge, shinDir).negate();
    const up = shinDir.clone().negate();
    const pitch = (mode === 'point' ? 62 : mode === 'flex' ? -12 : 28) + rot[0];
    frameQ(Z, Y, fwd, up, fq);
    fq.premultiply(_q.setFromAxisAngle(_hinge, pitch * DEG));
    if (rot[1]) fq.premultiply(_q.setFromAxisAngle(shinDir, -sg * rot[1] * DEG));
  }
  if (mode !== 'flat' && mode !== 'ball') {
    // a relaxed foot rests on the mat instead of going through it
    const toe = _S.set(0, r['toe' + side][1] - r['foot' + side][1], r['toe' + side][2] - r['foot' + side][2]).applyQuaternion(fq);
    const min = 0.02 * rig.s - end.y;
    if (toe.y < min) {
      const h = Math.hypot(toe.x, toe.z), len = toe.length();
      if (h > 1e-4) {
        const want = Math.asin(MathUtils.clamp(min / len, -1, 1)), cur = Math.atan2(toe.y, h);
        _d1.set(-toe.z / h, 0, toe.x / h); // axis that raises the toe
        fq.premultiply(_q.setFromAxisAngle(_d1, want - cur));
      }
    }
  }
  setChild(s, 'toe' + side, 'foot' + side);
  s.quat[iToe].copy(fq);
  if (toeBend) s.quat[iToe].multiply(_q.setFromAxisAngle(X, toeBend));
}

/** Solve both athletes. Limbs are iterated so cross-attachments (hand on the other's wrist, …) settle. */
export function solvePair(pose: PairPose, A: SolvedAthlete, B: SolvedAthlete, issues?: SolveIssue[]) {
  const aDependent = !!pose.A.root.a && pose.A.root.a.startsWith('opp');
  if (aDependent) {
    solveTorso(pose.B, B, A);
    solveTorso(pose.A, A, B);
  } else {
    solveTorso(pose.A, A, B);
    solveTorso(pose.B, B, A);
  }
  for (let pass = 0; pass < 3; pass++) {
    const last = pass === 2 ? issues : undefined;
    for (const side of SIDES) {
      solveLeg(side, pose.A, A, B, last, 'A');
      solveLeg(side, pose.B, B, A, last, 'B');
    }
    for (const side of SIDES) {
      solveArm(side, pose.A, A, B, last, 'A');
      solveArm(side, pose.B, B, A, last, 'B');
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Interpolation

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lerpAng = (a: number, b: number, t: number) => {
  let d = ((b - a + 540) % 360) - 180;
  return a + d * t;
};

function blendTarget(a: Target, b: Target, t: number, step = false): BlendT {
  if ((a.a ?? 'world') === (b.a ?? 'world')) {
    const p = lerpV(a.p, b.p, t);
    if (step && (!a.a || a.a === 'world') && a.p[1] < 0.16 && b.p[1] < 0.16) {
      // a planted foot that changes position steps (lifts) instead of sliding
      const d = Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]);
      if (d > 0.05) p[1] += Math.sin(Math.PI * t) ** 0.7 * Math.min(0.13, d * 0.4);
    }
    return { a: a.a, p };
  }
  return { a: a.a, p: a.p, b, w: t };
}

function optV(a: V3 | undefined, b: V3 | undefined, t: number, def: V3): V3 {
  return lerpV(a ?? def, b ?? def, t);
}

function blendArm(a: ArmPose, b: ArmPose, t: number, side: Side): ArmPose {
  const sg = side === 'L' ? 1 : -1;
  const defPole: V3 = [sg * 0.55, -0.75, -0.4];
  const sameSpace = !!a.poleWorld === !!b.poleWorld;
  return {
    t: blendTarget(a.t, b.t, t),
    bend: a.bend && b.bend ? blendTarget(a.bend, b.bend, t) : undefined,
    pole: a.pole || b.pole ? (sameSpace ? optV(a.pole, b.pole, t, defPole) : t < 0.5 ? a.pole : b.pole) : undefined,
    poleWorld: sameSpace ? a.poleWorld : t < 0.5 ? a.poleWorld : b.poleWorld,
    hand: t < 0.5 ? a.hand : b.hand,
    palm: a.palm && b.palm ? lerpV(a.palm, b.palm, t) : t < 0.5 ? a.palm : b.palm,
    wrist: a.wrist || b.wrist ? optV(a.wrist, b.wrist, t, [0, 0, 0]) : undefined,
    dir: a.dir && b.dir ? lerpV(a.dir, b.dir, t) : t < 0.5 ? a.dir : b.dir,
    under: t < 0.5 ? a.under : b.under,
    ...(a.pinned && b.pinned && { pinned: true }),
    ...((a.under || b.under) && { threading: true }),
  };
}
function blendLeg(a: LegPose, b: LegPose, t: number, side: Side): LegPose {
  const sg = side === 'L' ? 1 : -1;
  const defPole: V3 = [sg * 0.22, 0.1, 1];
  const sameSpace = !!a.poleWorld === !!b.poleWorld;
  return {
    t: blendTarget(a.t, b.t, t, true),
    bend: a.bend && b.bend ? blendTarget(a.bend, b.bend, t) : undefined,
    pole: a.pole || b.pole ? (sameSpace ? optV(a.pole, b.pole, t, defPole) : t < 0.5 ? a.pole : b.pole) : undefined,
    poleWorld: sameSpace ? a.poleWorld : t < 0.5 ? a.poleWorld : b.poleWorld,
    foot: t < 0.5 ? a.foot : b.foot,
    ...(a.pinned && b.pinned && { pinned: true }),
    footRot: a.footRot || b.footRot ? [lerp(a.footRot?.[0] ?? 0, b.footRot?.[0] ?? 0, t), lerp(a.footRot?.[1] ?? 0, b.footRot?.[1] ?? 0, t)] : undefined,
  };
}

export function blendAthlete(a: AthletePose, b: AthletePose, t: number): AthletePose {
  const sameRoot = (a.root.a ?? 'world') === (b.root.a ?? 'world');
  const q = rootQ(a.root, new Quaternion()).slerp(rootQ(b.root, new Quaternion()), t);
  const rq = { r: a.root.r, q: [q.x, q.y, q.z, q.w] };
  const root = sameRoot
    ? { a: a.root.a, p: lerpV(a.root.p, b.root.p, t), ...rq }
    : { ...(t < 0.5 ? a.root : b.root), ...rq, blend: { a: a.root, b: b.root, w: t } };
  return {
    root: root as AthletePose['root'],
    spine: optV(a.spine, b.spine, t, [0, 0, 0]),
    head: optV(a.head, b.head, t, [0, 0, 0]),
    armL: blendArm(a.armL, b.armL, t, 'L'),
    armR: blendArm(a.armR, b.armR, t, 'R'),
    legL: blendLeg(a.legL, b.legL, t, 'L'),
    legR: blendLeg(a.legR, b.legR, t, 'R'),
  };
}

export function blendPair(a: PairPose, b: PairPose, t: number): PairPose {
  return { A: blendAthlete(a.A, b.A, t), B: blendAthlete(a.B, b.B, t) };
}

// ---------------------------------------------------------------------------------------------
// Mirroring (left-right flip of a whole exchange)

const mx = (v: V3): V3 => [-v[0], v[1], v[2]];
function mirrorTarget(t: Target): Target {
  let a = t.a;
  if (a && a !== 'world') {
    const [who, name] = a.split(':');
    a = who + ':' + mirrorName(name);
  }
  return { a, p: mx(t.p) };
}
function mirrorArm(a: ArmPose): ArmPose {
  return { ...a, ...(a.under && { under: a.under === 'armL' ? 'armR' : 'armL' }), t: mirrorTarget(a.t), ...(a.bend && { bend: mirrorTarget(a.bend) }), pole: a.pole && mx(a.pole), palm: a.palm && mx(a.palm), dir: a.dir && mx(a.dir), wrist: a.wrist && [a.wrist[0], -a.wrist[1], -a.wrist[2]] };
}
function mirrorLeg(l: LegPose): LegPose {
  return { ...l, t: mirrorTarget(l.t), ...(l.bend && { bend: mirrorTarget(l.bend) }), pole: l.pole && mx(l.pole) };
}
export function mirrorAthlete(p: AthletePose): AthletePose {
  let ra = p.root.a;
  if (ra && ra !== 'world') {
    const [who, name] = ra.split(':');
    ra = who + ':' + mirrorName(name);
  }
  return {
    root: { a: ra, p: mx(p.root.p), r: [-p.root.r[0], p.root.r[1], -p.root.r[2]], spin: p.root.spin ? -p.root.spin : undefined },
    spine: p.spine && [p.spine[0], -p.spine[1], -p.spine[2]],
    head: p.head && [p.head[0], -p.head[1], -p.head[2]],
    armL: mirrorArm(p.armR),
    armR: mirrorArm(p.armL),
    legL: mirrorLeg(p.legR),
    legR: mirrorLeg(p.legL),
  };
}
export function mirrorPair(p: PairPose): PairPose {
  return { A: mirrorAthlete(p.A), B: mirrorAthlete(p.B) };
}

export function clonePose<T>(p: T): T {
  return JSON.parse(JSON.stringify(p));
}
