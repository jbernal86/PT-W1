// Anatomical joint model: reads the joint angles out of a solved skeleton the way a physiotherapist would name them, and holds the
// ranges a healthy shoulder, elbow, forearm, wrist, hip, knee, ankle, spine and neck can reach. The pose solver, the planner, the
// hand fitting and the checks all use these numbers, so a pose cannot be legal for one of them and broken for another.
// Every bone has an identity rest orientation (see skeleton.ts): a posed quaternion is the rotation away from the rest A-pose.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, palmNormal, type Rig, type Side } from './skeleton';
import type { SolvedAthlete } from './pose';

const DEG = Math.PI / 180;
const Z = new Vector3(0, 0, 1);
const mirrorX = (v: Vector3, side: Side) => { if (side === 'R') v.x = -v.x; return v; };

/** [lowest, highest] comfortable angle and the margin past it at which the pose is called impossible, degrees */
export interface Range { min: number; max: number; hard: number }
const range = (min: number, max: number, hard = 12): Range => ({ min, max, hard });

/**
 * Ranges of a healthy, warmed-up adult athlete (general clinical range-of-motion figures, rounded outward a little because
 * grapplers are flexible). They are limits of the model, not advice on where to stop a lock: a joint lock is shown well inside them.
 */
export const RANGES = {
  /** elbow and knee: 0 is straight, positive is bent the way the joint bends. Below 0 is hyperextension. */
  elbow: range(-3, 148, 7),
  knee: range(-3, 150, 7),
  /** sideways play of a hinge joint (there is none worth speaking of in an elbow or knee) */
  offHinge: range(-8, 8, 6),
  /** upper arm about its own length: + outward (external), - inward, from the mid position for that arm direction */
  shoulderRot: range(-90, 95, 12),
  /** upper arm behind the line of the body */
  shoulderExt: range(-180, 55, 10),
  /** forearm: + pronation (palm turns down), - supination, from thumb-up */
  pronation: range(-88, 82, 8),
  /** hand bent toward the palm (+) or back (-) */
  wristFlex: range(-72, 78, 8),
  /** hand bent toward the thumb (+) or little finger (-) */
  wristDev: range(-38, 24, 8),
  hipExt: range(-180, 28, 8),
  hipFlex: range(-30, 135, 12),
  hipAbd: range(-35, 70, 10),
  /** foot toward the shin (+) or pointed away (-) */
  ankle: range(-65, 30, 10),
  spineFlex: range(-30, 75, 10),
  spineSide: range(-35, 35, 8),
  spineTwist: range(-48, 48, 8),
  neckFlex: range(-65, 60, 10),
  neckSide: range(-42, 42, 8),
  neckTwist: range(-80, 80, 8),
} as const;
export type AngleName = keyof typeof RANGES;

/** joint-to-end distance at which a two-bone limb is folded by `flex` degrees */
export const minReach = (l1: number, l2: number, flex: number) => Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(flex * DEG));

/** how far past the comfortable range, degrees (0 inside it) */
export const excess = (r: Range, a: number) => (a > r.max ? a - r.max : a < r.min ? r.min - a : 0);

// ---------------------------------------------------------------------------------------------
// shoulder: which way the elbow crease faces is what decides whether an arm looks right or broken

/**
 * Where the elbow crease faces in the middle of the shoulder's rotation range, for a left arm pointing along `d` (thorax frame:
 * +X out to that side, +Y up, +Z forward). Hanging or out to the side it faces forward, reaching forward it faces up, overhead
 * it faces back and in, behind the body it faces down.
 */
const NEUTRAL: [Vector3, Vector3][] = ([
  [[0, -1, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0]], [[0, 1, 0], [-0.6, 0, -0.8]], [[0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 1, 0]],
] as [number[], number[]][]).map(([d, a]) => [new Vector3(...(d as [number, number, number])), new Vector3(...(a as [number, number, number])).normalize()]);
const _nq = new Quaternion(), _nv = new Vector3();
export function neutralAnterior(d: Vector3, out = new Vector3()): Vector3 {
  out.set(0, 0, 0);
  for (const [k, a] of NEUTRAL) {
    const c = d.dot(k);
    // carry the reference along the shortest way from its direction to d; opposite directions have none and weigh almost nothing
    if (c < -0.98) continue;
    out.addScaledVector(_nv.copy(a).applyQuaternion(_nq.setFromUnitVectors(k, d)), Math.exp(4 * (c - 1)) * (1 + c));
  }
  out.addScaledVector(d, -out.dot(d));
  return out.lengthSq() > 1e-10 ? out.normalize() : out.set(0, 0, 1);
}

const _d = new Vector3(), _a = new Vector3(), _n = new Vector3(), _c = new Vector3(), _qi = new Quaternion();
/**
 * External rotation (degrees, + outward) of an upper arm pointing along `upper` whose elbow crease faces `anterior`
 * (both world directions), for a thorax turned by `chest`.
 */
export function shoulderRotation(chest: Quaternion, upper: Vector3, anterior: Vector3, side: Side): number {
  _qi.copy(chest).invert();
  mirrorX(_d.copy(upper).applyQuaternion(_qi), side).normalize();
  mirrorX(_a.copy(anterior).applyQuaternion(_qi), side);
  _a.addScaledVector(_d, -_a.dot(_d)).normalize();
  neutralAnterior(_d, _n);
  return -Math.atan2(_c.crossVectors(_n, _a).dot(_d), _n.dot(_a)) / DEG;
}
/** degrees the upper arm points behind the line of the body */
export function shoulderExtension(chest: Quaternion, upper: Vector3): number {
  _d.copy(upper).applyQuaternion(_qi.copy(chest).invert()).normalize();
  return Math.asin(Math.max(-1, Math.min(1, -_d.z))) / DEG;
}

// ---------------------------------------------------------------------------------------------
// elbow, forearm and wrist

const m4 = new Matrix4(), _qa = new Quaternion(), _qb = new Quaternion(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3();
/** Quaternion that maps the rest frame (dir0, hinge0) onto the posed frame (dir, hinge); both pairs at right angles. */
export function frameQuat(dir0: Vector3, hinge0: Vector3, dir: Vector3, hinge: Vector3, out = new Quaternion()): Quaternion {
  m4.makeBasis(dir0, hinge0, _x.crossVectors(dir0, hinge0));
  _qa.setFromRotationMatrix(m4).invert();
  m4.makeBasis(dir, hinge, _x.crossVectors(dir, hinge));
  _qb.setFromRotationMatrix(m4);
  return out.copy(_qb).multiply(_qa);
}

export const restArm = (rig: Rig, side: Side) => {
  const a = new Vector3(...rig.armDir[side]);
  return { a, hinge: new Vector3().crossVectors(a, Z), palm: new Vector3(...palmNormal(side)) };
};

/** The forearm with no twist at all, pointing along `fore`, for an upper arm turned by `upperQ`. */
export function neutralForearm(rig: Rig, side: Side, upperQ: Quaternion, fore: Vector3, out = new Quaternion()): Quaternion {
  const { a, hinge } = restArm(rig, side);
  const h = _y.copy(hinge).applyQuaternion(upperQ);
  h.addScaledVector(fore, -h.dot(fore));
  if (h.lengthSq() < 1e-8) h.copy(Z).applyQuaternion(upperQ);
  h.normalize();
  return frameQuat(a, hinge, _z.copy(fore).normalize(), h.clone(), out);
}

export interface HandAngles {
  /** + pronation, - supination, degrees from thumb-up */
  pronation: number;
  wristFlex: number;
  wristDev: number;
}
const _rel = new Quaternion(), _tw = new Quaternion(), _u = new Vector3(), _qn = new Quaternion();
/** The turn of a hand relative to the untwisted forearm, split into forearm rotation and the two wrist bends. */
export function handAngles(rig: Rig, side: Side, forearmNeutral: Quaternion, hand: Quaternion): HandAngles {
  const { a, palm } = restArm(rig, side), sg = side === 'L' ? 1 : -1;
  _rel.copy(forearmNeutral).invert().multiply(hand);
  if (_rel.w < 0) _rel.set(-_rel.x, -_rel.y, -_rel.z, -_rel.w);
  const t = 2 * Math.atan2(_rel.x * a.x + _rel.y * a.y + _rel.z * a.z, _rel.w);
  _tw.setFromAxisAngle(a, t);
  // the fingers' direction as seen by the turned forearm
  _u.copy(a).applyQuaternion(_rel).applyQuaternion(_tw.invert());
  return {
    pronation: (sg * t) / DEG,
    wristFlex: Math.atan2(_u.dot(palm), _u.dot(a)) / DEG,
    wristDev: Math.asin(Math.max(-1, Math.min(1, _u.dot(Z)))) / DEG,
  };
}

const clampTo = (r: Range, a: number) => (a > r.max ? r.max : a < r.min ? r.min : a);
const _w = new Quaternion();
/** The hand quaternion for the given angles. */
export function handFromAngles(rig: Rig, side: Side, forearmNeutral: Quaternion, h: HandAngles, out = new Quaternion()): Quaternion {
  const { a, palm } = restArm(rig, side), sg = side === 'L' ? 1 : -1;
  // where the fingers point as seen by the turned forearm (flexion toward the palm, deviation toward the thumb), reached by the
  // shortest way round: bending must not add a turn about the forearm of its own, or this is not the inverse of handAngles
  const f = h.wristFlex * DEG, d = h.wristDev * DEG, c = Math.cos(d);
  _u.copy(a).multiplyScalar(c * Math.cos(f)).addScaledVector(palm, c * Math.sin(f)).addScaledVector(Z, Math.sin(d)).normalize();
  _w.setFromUnitVectors(a, _u);
  return out.copy(forearmNeutral).multiply(_tw.setFromAxisAngle(a, sg * h.pronation * DEG)).multiply(_w);
}

/**
 * The nearest hand a real arm can make: forearm rotation and wrist bends each brought inside their range. `hand` is changed
 * in place; the returned angles say what the arm now does, `over` how many degrees had to be taken off.
 */
export function limitHand(rig: Rig, side: Side, upperQ: Quaternion, fore: Vector3, hand: Quaternion): HandAngles & { over: number } {
  const n = neutralForearm(rig, side, upperQ, fore, _qn), h = handAngles(rig, side, n, hand);
  // past a half turn the near way round is the other one: a hand asked for at +170 is at -190, and both are out of range
  const c = { pronation: clampTo(RANGES.pronation, h.pronation), wristFlex: clampTo(RANGES.wristFlex, h.wristFlex), wristDev: clampTo(RANGES.wristDev, h.wristDev) };
  const over = Math.abs(c.pronation - h.pronation) + Math.abs(c.wristFlex - h.wristFlex) + Math.abs(c.wristDev - h.wristDev);
  if (over > 1e-3) handFromAngles(rig, side, n, c, hand);
  return { ...c, over };
}

/** The forearm carries half of the hand's rotation, so that the skin does not wring at the wrist. */
export function forearmFor(rig: Rig, side: Side, upperQ: Quaternion, fore: Vector3, pronation: number, out = new Quaternion()): Quaternion {
  const { a } = restArm(rig, side), sg = side === 'L' ? 1 : -1;
  return neutralForearm(rig, side, upperQ, fore, out).multiply(_tw.setFromAxisAngle(a, sg * pronation * 0.5 * DEG));
}

// ---------------------------------------------------------------------------------------------
// every joint of one athlete

export interface JointAngle {
  /** `elbowL`, `shoulderRotR`, `kneeL`, `spine` ... */
  joint: string;
  name: AngleName;
  /** bone the diagnostic view hangs the number on */
  bone: string;
  angle: number;
}

const _s = new Vector3(), _e = new Vector3(), _h = new Vector3(), _up = new Vector3(), _fo = new Vector3(), _ant = new Vector3(), _hi = new Vector3(), _q = new Quaternion();
const signed = (v: number) => (v > 180 ? v - 360 : v < -180 ? v + 360 : v);

export function armJointAngles(s: SolvedAthlete, side: Side): JointAngle[] {
  const I = BONE_INDEX, rig = s.rig, out: JointAngle[] = [];
  const sh = s.pos[I['upperArm' + side]], el = s.pos[I['forearm' + side]], wr = s.pos[I['hand' + side]], qU = s.quat[I['upperArm' + side]], chest = s.quat[I.spine2];
  const { hinge } = restArm(rig, side);
  _up.subVectors(el, sh).normalize();
  _fo.subVectors(wr, el).normalize();
  _ant.copy(Z).applyQuaternion(qU);
  _ant.addScaledVector(_up, -_ant.dot(_up)).normalize();
  _hi.copy(hinge).applyQuaternion(qU).normalize();
  const flex = Math.atan2(_fo.dot(_ant), _fo.dot(_up)) / DEG, off = Math.asin(Math.max(-1, Math.min(1, _fo.dot(_hi)))) / DEG;
  const add = (name: AngleName, joint: string, bone: string, angle: number) => out.push({ name, joint: joint + side, bone: bone + side, angle });
  add('elbow', 'elbow', 'forearm', flex);
  add('offHinge', 'elbowSide', 'forearm', off);
  add('shoulderRot', 'shoulderRot', 'upperArm', shoulderRotation(chest, _up, _ant, side));
  add('shoulderExt', 'shoulderExt', 'upperArm', shoulderExtension(chest, _up));
  const h = handAngles(rig, side, neutralForearm(rig, side, qU, _fo, _q), s.quat[I['hand' + side]]);
  add('pronation', 'pronation', 'hand', signed(h.pronation));
  add('wristFlex', 'wristFlex', 'hand', h.wristFlex);
  add('wristDev', 'wristDev', 'hand', h.wristDev);
  return out;
}

export function legJointAngles(s: SolvedAthlete, side: Side): JointAngle[] {
  const I = BONE_INDEX, rig = s.rig, out: JointAngle[] = [], sg = side === 'L' ? 1 : -1;
  const hip = s.pos[I['thigh' + side]], knee = s.pos[I['shin' + side]], ankle = s.pos[I['foot' + side]], qT = s.quat[I['thigh' + side]], pelvis = s.quat[I.pelvis];
  const t0 = new Vector3(...rig.rest['shin' + side]).sub(_s.fromArray(rig.rest['thigh' + side])).normalize();
  _hi.crossVectors(Z, t0).normalize().applyQuaternion(qT);
  _up.subVectors(knee, hip).normalize();
  _fo.subVectors(ankle, knee).normalize();
  // behind the thigh: the way the shin folds
  _ant.crossVectors(_hi, _up).normalize();
  const flex = Math.atan2(_fo.dot(_ant), _fo.dot(_up)) / DEG, off = Math.asin(Math.max(-1, Math.min(1, _fo.dot(_hi)))) / DEG;
  const add = (name: AngleName, joint: string, bone: string, angle: number) => out.push({ name, joint: joint + side, bone: bone + side, angle });
  add('knee', 'knee', 'shin', flex);
  add('offHinge', 'kneeSide', 'shin', off);
  // thigh in the pelvis frame: +y up, +z forward, +x to this side
  _e.copy(_up).applyQuaternion(_q.copy(pelvis).invert());
  _e.x *= sg;
  // a thigh spread far out to the side has hardly any forward or back direction left to measure
  const fold = Math.atan2(_e.z, -_e.y) / DEG;
  add('hipFlex', 'hipFlex', 'thigh', Math.hypot(_e.y, _e.z) < 0.45 ? 0 : fold > -90 ? fold : fold + 360);
  add('hipExt', 'hipExt', 'thigh', Math.atan2(-_e.z, Math.hypot(_e.x, _e.y)) / DEG);
  add('hipAbd', 'hipAbd', 'thigh', Math.asin(Math.max(-1, Math.min(1, _e.x))) / DEG);
  // foot against shin: at rest the foot is at a right angle to it
  const f0 = _s.set(0, rig.rest['toe' + side][1] - rig.rest['foot' + side][1], rig.rest['toe' + side][2] - rig.rest['foot' + side][2]).normalize();
  const s0 = _h.fromArray(rig.rest['foot' + side]).sub(_e.fromArray(rig.rest['shin' + side])).normalize();
  const rest = Math.acos(Math.max(-1, Math.min(1, f0.dot(s0.negate())))) / DEG;
  const fwd = new Vector3().copy(f0).applyQuaternion(s.quat[I['foot' + side]]);
  add('ankle', 'ankle', 'foot', rest - Math.acos(Math.max(-1, Math.min(1, fwd.dot(_fo.clone().negate())))) / DEG);
  return out;
}

export function trunkAngles(s: SolvedAthlete): JointAngle[] {
  const I = BONE_INDEX, out: JointAngle[] = [];
  const parts = (from: string, to: string) => {
    const q = _q.copy(s.quat[I[from]]).invert().multiply(s.quat[I[to]]);
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    // the turn about the trunk's own length first, then how that length leans forward and sideways
    const twist = 2 * Math.atan2(q.y, q.w);
    const up = _up.set(0, 1, 0).applyQuaternion(q);
    return { flex: Math.atan2(up.z, up.y) / DEG, side: Math.asin(Math.max(-1, Math.min(1, -up.x))) / DEG, twist: twist / DEG };
  };
  const sp = parts('pelvis', 'spine2'), nk = parts('spine2', 'head');
  out.push({ name: 'spineFlex', joint: 'spineFlex', bone: 'spine1', angle: sp.flex }, { name: 'spineSide', joint: 'spineSide', bone: 'spine1', angle: sp.side }, { name: 'spineTwist', joint: 'spineTwist', bone: 'spine1', angle: sp.twist });
  out.push({ name: 'neckFlex', joint: 'neckFlex', bone: 'neck', angle: nk.flex }, { name: 'neckSide', joint: 'neckSide', bone: 'neck', angle: nk.side }, { name: 'neckTwist', joint: 'neckTwist', bone: 'neck', angle: nk.twist });
  return out;
}

export const jointAngles = (s: SolvedAthlete): JointAngle[] => [...trunkAngles(s), ...armJointAngles(s, 'L'), ...armJointAngles(s, 'R'), ...legJointAngles(s, 'L'), ...legJointAngles(s, 'R')];

/** Bones must keep their length and stay attached: each child has to sit where its parent carries it. */
const ATTACHED: [string, string, boolean][] = [
  ['spine1', 'pelvis', true], ['spine2', 'spine1', true], ['neck', 'spine2', true], ['head', 'neck', true],
  ...(['L', 'R'] as const).flatMap((s) => [
    ['clav' + s, 'spine2', true], ['upperArm' + s, 'clav' + s, true], ['forearm' + s, 'upperArm' + s, true], ['hand' + s, 'forearm' + s, true],
    ['fingerA' + s, 'hand' + s, true], ['fingerB' + s, 'fingerA' + s, true], ['fingerC' + s, 'fingerB' + s, true], ['thumbA' + s, 'hand' + s, true], ['thumbB' + s, 'thumbA' + s, true],
    ['thigh' + s, 'pelvis', true], ['shin' + s, 'thigh' + s, true], ['foot' + s, 'shin' + s, true], ['toe' + s, 'foot' + s, true],
  ] as [string, string, boolean][]),
];
/** metres between each joint and where its parent bone puts it (torn or stretched skin), and its bone's length error */
export function attachment(s: SolvedAthlete): { bone: string; gap: number; stretch: number }[] {
  const I = BONE_INDEX;
  return ATTACHED.map(([b, p]) => {
    const rest = _s.fromArray(s.rig.rest[b]).sub(_e.fromArray(s.rig.rest[p]));
    const len = rest.length();
    return { bone: b, gap: _h.copy(rest).applyQuaternion(s.quat[I[p]]).add(s.pos[I[p]]).distanceTo(s.pos[I[b]]), stretch: Math.abs(s.pos[I[b]].distanceTo(s.pos[I[p]]) - len) };
  });
}

/** which range a joint name like `elbowSideL` or `shoulderRotR` is measured against */
export function rangeOf(joint: string): Range {
  const n = joint.replace(/[LR]$/, '');
  return RANGES[(n === 'elbowSide' || n === 'kneeSide' ? 'offHinge' : n) as AngleName];
}

/**
 * Degrees the forearm bone's own twist is away from half of the hand's. The skin of the forearm follows that bone, so when the two
 * disagree the arm looks wrung at the wrist or the elbow even though every joint is where it should be.
 */
export function forearmWring(s: SolvedAthlete, side: Side): number {
  const I = BONE_INDEX, { a } = restArm(s.rig, side), sg = side === 'L' ? 1 : -1;
  const el = s.pos[I['forearm' + side]];
  _fo.subVectors(s.pos[I['hand' + side]], el).normalize();
  const n = neutralForearm(s.rig, side, s.quat[I['upperArm' + side]], _fo, _q);
  const hand = handAngles(s.rig, side, n, s.quat[I['hand' + side]]).pronation;
  _rel.copy(n).invert().multiply(s.quat[I['forearm' + side]]);
  if (_rel.w < 0) _rel.set(-_rel.x, -_rel.y, -_rel.z, -_rel.w);
  const fore = (sg * 2 * Math.atan2(_rel.x * a.x + _rel.y * a.y + _rel.z * a.z, _rel.w)) / DEG;
  return Math.abs(signed(fore - hand / 2));
}

// ---------------------------------------------------------------------------------------------
// holding a planned movement to what a body can do (anatomy wins over reaching a target)

const smoothTrack = (v: number[], sigma: number, dt: number) => {
  const r = Math.max(1, Math.round((2 * sigma) / dt)), n = v.length;
  return v.map((_, i) => {
    let sum = 0, weight = 0;
    for (let j = -r; j <= r; j++) {
      const w = Math.exp((-0.5 * (j * dt) ** 2) / sigma ** 2);
      sum += v[Math.min(n - 1, Math.max(0, i + j))] * w;
      weight += w;
    }
    return sum / weight;
  });
};

const _S = new Vector3(), _E = new Vector3(), _W = new Vector3(), _ax = new Vector3(), _e2 = new Vector3(), _u2 = new Vector3(), _f2 = new Vector3(), _a2 = new Vector3();
/** How far the shoulder is out of its range with the elbow swung `delta` radians about the line from shoulder to wrist. */
function shoulderStrain(chest: Quaternion, S: Vector3, E: Vector3, W: Vector3, side: Side, delta: number): number {
  _ax.subVectors(W, S).normalize();
  _e2.subVectors(E, S).applyAxisAngle(_ax, delta).add(S);
  _u2.subVectors(_e2, S).normalize();
  _f2.subVectors(W, _e2).normalize();
  const flex = Math.acos(Math.max(-1, Math.min(1, _u2.dot(_f2)))) / DEG;
  let over = Math.max(0, shoulderExtension(chest, _u2) - (RANGES.shoulderExt.max - 2));
  // the roll of a straight arm is free: it is set when the arm is rebuilt
  if (flex > 15) {
    _a2.copy(_f2).addScaledVector(_u2, -_f2.dot(_u2)).normalize();
    const rot = shoulderRotation(chest, _u2, _a2, side);
    over += Math.max(0, rot - (RANGES.shoulderRot.max - 3), RANGES.shoulderRot.min + 3 - rot) * Math.min(1, (flex - 15) / 20);
  }
  return over;
}
/** the smallest swing of the elbow (radians) that brings the shoulder into range, or as near as swinging can */
export function swivelIntoRange(chest: Quaternion, S: Vector3, E: Vector3, W: Vector3, side: Side): number {
  let best = 0, least = shoulderStrain(chest, S, E, W, side, 0);
  if (least <= 0) return 0;
  for (let k = 1; k <= 36 && least > 0; k++) for (const sg of [1, -1]) {
    const d = sg * k * 5 * DEG, c = shoulderStrain(chest, S, E, W, side, d) + k * 0.15;
    if (c < least) { least = c; best = d; }
  }
  return best;
}

const ARM_CHAIN = ['fingerA', 'fingerB', 'fingerC', 'thumbA', 'thumbB'];
const FINGER_PARENT: Record<string, string> = { fingerA: 'hand', fingerB: 'fingerA', fingerC: 'fingerB', thumbA: 'hand', thumbB: 'thumbA' };
const _un = new Vector3(), _fn = new Vector3(), _cur = new Vector3(), _geo = new Vector3(), _nq2 = new Quaternion(), _hq = new Quaternion(), _rq = new Quaternion();

/**
 * Rebuild one arm from where its joints are, so that the elbow is a plain hinge, the upper arm is rolled no further than a shoulder
 * allows, and forearm and wrist stay inside their ranges. `prev` carries the forearm's turn from the frame before, so that a
 * hand asked for behind its range does not jump from one end of it to the other.
 */
function rebuildBones(s: SolvedAthlete, side: Side, swivel: number): HandAngles {
  const I = BONE_INDEX, rig = s.rig, iU = I['upperArm' + side], iF = I['forearm' + side], iH = I['hand' + side];
  const chest = s.quat[I.spine2], sg = side === 'L' ? 1 : -1;
  _S.copy(s.pos[iU]);
  _E.copy(s.pos[iF]);
  _W.copy(s.pos[iH]);
  if (swivel) _E.sub(_S).applyAxisAngle(_ax.subVectors(_W, _S).normalize(), swivel).add(_S);
  _un.subVectors(_E, _S).normalize();
  _fn.subVectors(_W, _E).normalize();
  const flex = Math.acos(Math.max(-1, Math.min(1, _un.dot(_fn)))) / DEG;
  // which way the elbow crease faces: given by the bend, and by the roll it had where the arm is nearly straight
  _cur.copy(Z).applyQuaternion(s.quat[iU]);
  _cur.addScaledVector(_un, -_cur.dot(_un));
  if (_cur.lengthSq() < 1e-6) _cur.copy(neutralAnterior(_a2.copy(_un).applyQuaternion(_qi.copy(chest).invert()), _geo)).applyQuaternion(chest);
  _cur.normalize();
  const rot = shoulderRotation(chest, _un, _cur, side), held = Math.max(RANGES.shoulderRot.min, Math.min(RANGES.shoulderRot.max, rot));
  if (held !== rot) _cur.applyAxisAngle(_un, (held - rot) * DEG * -sg);
  _geo.copy(_fn).addScaledVector(_un, -_fn.dot(_un));
  const w = Math.max(0, Math.min(1, (flex - 6) / 18));
  if (w > 0 && _geo.lengthSq() > 1e-8) {
    _geo.normalize();
    const turn = Math.atan2(_a2.crossVectors(_cur, _geo).dot(_un), _cur.dot(_geo));
    _cur.applyAxisAngle(_un, turn * w);
  }
  const { a, hinge } = restArm(rig, side);
  _a2.crossVectors(_un, _cur).normalize();
  frameQuat(a, hinge, _un, _a2.clone(), s.quat[iU]);
  s.pos[iF].copy(_E);
  s.pos[iH].copy(_E).addScaledVector(_fn, rig.len.forearm);

  return handAngles(rig, side, neutralForearm(rig, side, s.quat[iU], _fn.clone(), _nq2), s.quat[iH]);
}

/** Put the hand (with its fingers) and the forearm's share of the turn at the given angles from the upper arm and elbow. */
function setHand(s: SolvedAthlete, side: Side, c: HandAngles) {
  const I = BONE_INDEX, rig = s.rig, iU = I['upperArm' + side], iF = I['forearm' + side], iH = I['hand' + side];
  _fn.subVectors(s.pos[iH], s.pos[iF]).normalize();
  neutralForearm(rig, side, s.quat[iU], _fn.clone(), _nq2);
  handFromAngles(rig, side, _nq2, c, _hq);
  forearmFor(rig, side, s.quat[iU], _fn.clone(), c.pronation, s.quat[iF]);
  const rel = ARM_CHAIN.map((b) => s.quat[I[(FINGER_PARENT[b] + side)]].clone().invert().multiply(s.quat[I[b + side]]));
  s.quat[iH].copy(_hq);
  ARM_CHAIN.forEach((b, k) => {
    const me = I[b + side], par = FINGER_PARENT[b] + side;
    s.quat[me].copy(s.quat[I[par]]).multiply(_rq.copy(rel[k]));
    s.pos[me].set(rig.rest[b + side][0] - rig.rest[par][0], rig.rest[b + side][1] - rig.rest[par][1], rig.rest[b + side][2] - rig.rest[par][2]).applyQuaternion(s.quat[I[par]]).add(s.pos[I[par]]);
  });
}

const inRange = (h: HandAngles): HandAngles => ({ pronation: clampTo(RANGES.pronation, h.pronation), wristFlex: clampTo(RANGES.wristFlex, h.wristFlex), wristDev: clampTo(RANGES.wristDev, h.wristDev) });

/** One posed arm brought inside what a body can do: elbow swung, rebuilt as a hinge, forearm and wrist in range. */
export function rebuildArm(s: SolvedAthlete, side: Side, swivel = 0): void {
  setHand(s, side, inRange(rebuildBones(s, side, swivel)));
}

/**
 * `rebuildArm` over a whole clip, so that the correction itself never jerks: the elbow's swing is eased, the angles are
 * brought into range and the result is eased again. A hand asked for just past the far side of the circle (+170 a moment,
 * then -170) stays on the side it was on. Angles are never counted on past that: a count carried through a whole clip can
 * end a full turn out, and then holds a perfectly ordinary hand at the end of its range.
 */
export function anatomizeArm(frames: SolvedAthlete[], side: Side, dt: number) {
  const I = BONE_INDEX;
  const swing = frames.map((s) => swivelIntoRange(s.quat[I.spine2], s.pos[I['upperArm' + side]], s.pos[I['forearm' + side]], s.pos[I['hand' + side]], side));
  const eased = smoothTrack(swing, 0.09, dt);
  const raw = frames.map((s, i) => rebuildBones(s, side, eased[i]));
  const track = (key: keyof HandAngles) => {
    const mid = (RANGES[key].min + RANGES[key].max) / 2;
    const v = raw.map((h) => h[key] - 360 * Math.round((h[key] - mid) / 360));
    for (let i = 1; i < v.length; i++) {
      if (Math.abs(v[i] - mid) <= 140) continue;
      const other = v[i] - 360 * Math.sign(v[i] - mid);
      if (Math.abs(other - v[i - 1]) < Math.abs(v[i] - v[i - 1])) v[i] = other;
    }
    return smoothTrack(v.map((x) => clampTo(RANGES[key], x)), 0.05, dt);
  };
  const pronation = track('pronation'), wristFlex = track('wristFlex'), wristDev = track('wristDev');
  frames.forEach((s, i) => setHand(s, side, { pronation: pronation[i], wristFlex: wristFlex[i], wristDev: wristDev[i] }));
}

const _fwd = new Vector3(), _up3 = new Vector3(), _axis = new Vector3(), _aq = new Quaternion();
/** Turn a foot back into the range of the ankle. */
export function limitAnkle(s: SolvedAthlete, side: Side) {
  const I = BONE_INDEX, rig = s.rig, iF = I['foot' + side], iT = I['toe' + side];
  const angle = legJointAngles(s, side).find((j) => j.name === 'ankle')!.angle;
  const over = angle > RANGES.ankle.max ? angle - RANGES.ankle.max : angle < RANGES.ankle.min ? angle - RANGES.ankle.min : 0;
  if (!over) return;
  _fwd.set(0, rig.rest['toe' + side][1] - rig.rest['foot' + side][1], rig.rest['toe' + side][2] - rig.rest['foot' + side][2]).normalize().applyQuaternion(s.quat[iF]);
  _up3.subVectors(s.pos[I['shin' + side]], s.pos[iF]).normalize();
  _axis.crossVectors(_up3, _fwd);
  if (_axis.lengthSq() < 1e-8) return;
  _aq.setFromAxisAngle(_axis.normalize(), over * DEG);
  s.quat[iF].premultiply(_aq);
  s.quat[iT].premultiply(_aq);
  s.pos[iT].sub(s.pos[iF]).applyQuaternion(_aq).add(s.pos[iF]);
}
