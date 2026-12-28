// Pose / technique editor — all editing logic as pure functions over immutable data.
// No DOM, no WebGL: the editor UI (src/screens/editor) calls these and the unit tests run them in node.
//
//   History<T>            undo / redo stack with coalescing of continuous gestures
//   key / pose / step ops immutable updates of a TechniqueDemo
//   anchor re-expression  world position <-> a target's own anchor space (plain numbers in, plain numbers out)
//   bakePose              turn an interpolated pose (with blend artefacts) into a clean authored pose
//   importDemo            shape validation of untrusted JSON
import { Euler, Quaternion, Vector3 } from 'three';
import {
  mirrorPair, newSolved, resolveAnchor, rootQ, solvePair, targetWorld,
  type ArmPose, type AthleteId, type AthletePose, type FootMode, type HandShape, type LegPose, type PairPose, type SolvedAthlete, type Target,
} from '../engine/pose';
import { ANCHOR_NAMES, BONES, BONE_INDEX, DEFAULT_BODY, buildRig, type V3 } from '../engine/skeleton';
import {
  samplePose,
  type ArrowSpec, type CameraPreset, type ContactSpec, type DemoKey, type DemoStep, type Ease, type GripSpec, type TechniqueDemo,
} from '../engine/demo';
import type { DemoWarning } from '../engine/validate';

// ------------------------------------------------------------------------------------------------
// Vocabulary

export const EASES: Ease[] = ['io', 'in', 'out', 'lin', 'hold'];
export const EASE_LABEL: Record<Ease, string> = { io: 'Ease in-out', in: 'Ease in', out: 'Ease out', lin: 'Linear', hold: 'Hold' };
export const CAMERA_PRESETS: CameraPreset[] = ['iso', 'front', 'back', 'left', 'right', 'top', 'low', 'povA', 'povB'];
export const CAMERA_LABEL: Record<CameraPreset, string> = {
  iso: '3/4', front: 'Front', back: 'Back', left: 'Left', right: 'Right', top: 'Overhead', low: 'Mat level', povA: 'POV one', povB: 'POV two',
};
export const HAND_SHAPES: HandShape[] = ['open', 'relaxed', 'grip', 'fist', 'hook', 'flat'];
export const FOOT_MODES: FootMode[] = ['auto', 'flat', 'point', 'ball', 'flex', 'free'];
export const DEMO_KINDS: TechniqueDemo['kind'][] = ['position', 'technique'];
export const ATTIRES: TechniqueDemo['attire'][] = ['gi', 'nogi', 'both'];
/** Parts a step can highlight (limb groups understood by the athlete renderer). */
export const HIGHLIGHT_GROUPS = ['armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR', 'hips', 'torso', 'head'] as const;

export type EditorPart = 'root' | 'spine' | 'head' | 'armL' | 'armR' | 'legL' | 'legR';
export const EDITOR_PARTS: EditorPart[] = ['root', 'spine', 'head', 'armL', 'armR', 'legL', 'legR'];
export const PART_LABEL: Record<EditorPart, string> = { root: 'Root', spine: 'Spine', head: 'Head', armL: 'Arm L', armR: 'Arm R', legL: 'Leg L', legR: 'Leg R' };
export type LimbPart = 'armL' | 'armR' | 'legL' | 'legR';
export const LIMB_PARTS: LimbPart[] = ['armL', 'armR', 'legL', 'legR'];
export const isLimb = (p: EditorPart): p is LimbPart => p === 'armL' || p === 'armR' || p === 'legL' || p === 'legR';
export const isArm = (p: EditorPart): p is 'armL' | 'armR' => p === 'armL' || p === 'armR';
export const isLeg = (p: EditorPart): p is 'legL' | 'legR' => p === 'legL' || p === 'legR';

/** Minimum spacing between two keyframes (seconds). */
export const MIN_KEY_GAP = 0.05;
const T_EPS = 1e-4;
const round = (x: number, d: number) => {
  const k = 10 ** d;
  const r = Math.round(x * k) / k;
  return Object.is(r, -0) ? 0 : r;
};
export const roundT = (t: number) => round(t, 3);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const roundV = (v: V3, d: number): V3 => [round(v[0], d), round(v[1], d), round(v[2], d)];

// ------------------------------------------------------------------------------------------------
// History (undo / redo with coalescing)

export const HISTORY_LIMIT = 200;
/** Edits with the same tag that arrive within this window collapse into one undo step. */
export const COALESCE_MS = 900;

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** tag of the gesture that produced `present` (null = sealed: the next edit always starts a new step) */
  tag: string | null;
  /** timestamp (ms) of the last commit */
  at: number;
}

export function initHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], tag: null, at: 0 };
}

/**
 * Record an edit. Continuous gestures (a handle drag, a slider move) pass the same `tag` on every call so the whole
 * gesture becomes one undo step. `now` is injected so this stays pure.
 */
export function commit<T>(h: History<T>, next: T, opts: { tag?: string; now?: number; window?: number; limit?: number } = {}): History<T> {
  if (next === h.present) return h;
  const now = opts.now ?? 0;
  const tag = opts.tag ?? null;
  if (tag !== null && tag === h.tag && now - h.at <= (opts.window ?? COALESCE_MS)) {
    return { past: h.past, present: next, future: [], tag, at: now };
  }
  const limit = opts.limit ?? HISTORY_LIMIT;
  const past = h.past.length >= limit ? [...h.past.slice(h.past.length - limit + 1), h.present] : [...h.past, h.present];
  return { past, present: next, future: [], tag, at: now };
}

/** End the current gesture: the next commit starts a new undo step even if it carries the same tag. */
export function seal<T>(h: History<T>): History<T> {
  return h.tag === null ? h : { ...h, tag: null };
}

export const canUndo = <T>(h: History<T>) => h.past.length > 0;
export const canRedo = <T>(h: History<T>) => h.future.length > 0;

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], tag: null, at: h.at };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), tag: null, at: h.at };
}

// ------------------------------------------------------------------------------------------------
// Anchor space <-> world space
//
// Mirrors targetWorld()/bonePoint() in engine/pose.ts:
//   world target      W = p * selfScale
//   anchored target   W = bonePos + boneQuat * ((anchorOffset + p) * bodyScale)     (bodyScale = rig.s of the athlete that owns the bone)

export type Quat = [number, number, number, number];
/** The solved frame of one anchor, as plain numbers. */
export interface AnchorFrame {
  /** world position of the bone the anchor rides on */
  pos: V3;
  /** world orientation of that bone (x, y, z, w) */
  quat: Quat;
  /** rig.s of the athlete that owns the bone */
  scale: number;
  /** the anchor's offset in the bone frame (1.80 m reference figure); [0,0,0] for a bare bone */
  offset: V3;
}

function qRotate(q: Quat, v: V3): V3 {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  // t = 2 * cross(q.xyz, v);  v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}
const qConj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

export const isWorldAnchor = (a: string | undefined): boolean => !a || a === 'world';

/** Split 'opp:sleeveR' into its parts. World / malformed anchors return null. */
export function parseAnchor(a: string | undefined): { who: 'self' | 'opp'; name: string } | null {
  if (isWorldAnchor(a)) return null;
  const i = a!.indexOf(':');
  if (i < 0) return null;
  const who = a!.slice(0, i), name = a!.slice(i + 1);
  if ((who !== 'self' && who !== 'opp') || !resolveAnchor(name)) return null;
  return { who, name };
}

/** World position of a target expressed in an anchor frame (frame = null for a world target). */
export function targetPToWorld(p: V3, frame: AnchorFrame | null, selfScale: number): V3 {
  if (!frame) return [p[0] * selfScale, p[1] * selfScale, p[2] * selfScale];
  const k = frame.scale;
  const local: V3 = [(frame.offset[0] + p[0]) * k, (frame.offset[1] + p[1]) * k, (frame.offset[2] + p[2]) * k];
  const r = qRotate(frame.quat, local);
  return [r[0] + frame.pos[0], r[1] + frame.pos[1], r[2] + frame.pos[2]];
}

/** Inverse of targetPToWorld: express a world position as a target `p` in the given anchor frame. */
export function worldToTargetP(world: V3, frame: AnchorFrame | null, selfScale: number): V3 {
  if (!frame) return [world[0] / selfScale, world[1] / selfScale, world[2] / selfScale];
  const d: V3 = [world[0] - frame.pos[0], world[1] - frame.pos[1], world[2] - frame.pos[2]];
  const l = qRotate(qConj(frame.quat), d);
  const k = frame.scale;
  return [l[0] / k - frame.offset[0], l[1] / k - frame.offset[1], l[2] / k - frame.offset[2]];
}

/** Read the frame of an anchor out of a solved pair (adapter from the solver's vectors to plain numbers). */
export function frameOf(anchor: string | undefined, self: SolvedAthlete, opp: SolvedAthlete): AnchorFrame | null {
  const pa = parseAnchor(anchor);
  if (!pa) return null;
  const body = pa.who === 'opp' ? opp : self;
  const an = resolveAnchor(pa.name)!;
  const i = BONE_INDEX[an.bone];
  const p = body.pos[i], q = body.quat[i];
  return { pos: [p.x, p.y, p.z], quat: [q.x, q.y, q.z, q.w], scale: body.rig.s, offset: [an.p[0], an.p[1], an.p[2]] };
}

const P_DECIMALS = 4; // 0.1 mm
/** Move a target to a world position, keeping its anchor. */
export function retarget(t: Target, world: V3, frame: AnchorFrame | null, selfScale: number): Target {
  const p = roundV(worldToTargetP(world, frame, selfScale), P_DECIMALS);
  return isWorldAnchor(t.a) ? { p } : { a: t.a, p };
}
/** Change a target's anchor while keeping it where it is in world space. */
export function reanchor(world: V3, newAnchor: string | undefined, newFrame: AnchorFrame | null, selfScale: number): Target {
  const p = roundV(worldToTargetP(world, newFrame, selfScale), P_DECIMALS);
  return isWorldAnchor(newAnchor) || !newFrame ? { p } : { a: newAnchor, p };
}

// ------------------------------------------------------------------------------------------------
// Poses

const stripUndef = <T extends object>(o: T): T => {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
};

function cleanTarget(t: Target): Target {
  return isWorldAnchor(t.a) ? { p: [t.p[0], t.p[1], t.p[2]] } : { a: t.a, p: [t.p[0], t.p[1], t.p[2]] };
}
function cleanArm(a: ArmPose, t: Target = cleanTarget(a.t)): ArmPose {
  return stripUndef({
    t, bend: a.bend && cleanTarget(a.bend), pole: a.pole && ([...a.pole] as V3), poleWorld: a.poleWorld || undefined, hand: a.hand, palm: a.palm && ([...a.palm] as V3),
    wrist: a.wrist && ([...a.wrist] as V3), dir: a.dir && ([...a.dir] as V3), under: a.under, pinned: a.pinned || undefined,
  });
}
function cleanLeg(l: LegPose, t: Target = cleanTarget(l.t)): LegPose {
  return stripUndef({
    t, bend: l.bend && cleanTarget(l.bend), pole: l.pole && ([...l.pole] as V3), poleWorld: l.poleWorld || undefined, foot: l.foot,
    footRot: l.footRot && ([l.footRot[0], l.footRot[1]] as [number, number]), pinned: l.pinned || undefined,
  });
}

interface BlendTargetLike extends Target { b?: Target; w?: number }
interface BlendRootLike { p: V3; a?: string; r: V3; spin?: number; q?: Quat; blend?: { a: AthletePose['root']; b: AthletePose['root']; w: number } }

/** True when a pose carries interpolation artefacts (it came out of blendPair, not out of an author's hands). */
export function isBlended(pose: PairPose): boolean {
  for (const who of ['A', 'B'] as const) {
    const a = pose[who];
    const root = a.root as BlendRootLike;
    if (root.q || root.blend) return true;
    for (const l of LIMB_PARTS) {
      const t = a[l].t as BlendTargetLike;
      if (t.b || t.w !== undefined) return true;
    }
  }
  return false;
}

const _e = new Euler();
const _q = new Quaternion();
/** Root quaternion -> authored [yaw, pitch, roll] degrees (inverse of eulerQ in pose.ts). */
export function quatToYpr(q: Quat): V3 {
  _e.setFromQuaternion(_q.set(q[0], q[1], q[2], q[3]).normalize(), 'YXZ');
  const d = 180 / Math.PI;
  return [round(_e.y * d, 2), round(_e.x * d, 2), round(_e.z * d, 2)];
}

let _defaultPair: { A: SolvedAthlete; B: SolvedAthlete } | null = null;
function defaultPair() {
  return (_defaultPair ??= { A: newSolved(buildRig(DEFAULT_BODY)), B: newSolved(buildRig(DEFAULT_BODY)) });
}

/**
 * Turn any pose (including one sampled between two keys) into a clean authored pose:
 * a blended root becomes plain yaw / pitch / roll, and a limb target blended between two different anchors is
 * re-expressed in the anchor of the nearer key at the place it currently is in world space.
 * `solved` lets the caller supply the rigs to solve on (the stage's real athletes); default bodies otherwise.
 */
export function bakePose(pose: PairPose, solved?: { A: SolvedAthlete; B: SolvedAthlete }): PairPose {
  const needSolve = isBlended(pose);
  const s = needSolve ? (solved ?? defaultPair()) : null;
  if (s) solvePair(pose, s.A, s.B);
  const one = (who: AthleteId): AthletePose => {
    const a = pose[who];
    const self = s ? s[who] : null, opp = s ? s[who === 'A' ? 'B' : 'A'] : null;
    const root = a.root as BlendRootLike;
    let rootOut: AthletePose['root'];
    if (root.q || root.blend) {
      const q = rootQ(a.root, new Quaternion());
      const r = quatToYpr([q.x, q.y, q.z, q.w]);
      let anchor = root.a, p: V3 = [root.p[0], root.p[1], root.p[2]];
      if (root.blend && self && opp) {
        anchor = root.blend.w < 0.5 ? root.blend.a.a : root.blend.b.a;
        const pel = self.pos[BONE_INDEX.pelvis];
        p = worldToTargetP([pel.x, pel.y, pel.z], frameOf(anchor, self, opp), self.rig.s);
      }
      rootOut = stripUndef({ p: roundV(p, P_DECIMALS), a: isWorldAnchor(anchor) ? undefined : anchor, r });
    } else {
      rootOut = stripUndef({ p: [...root.p] as V3, a: isWorldAnchor(root.a) ? undefined : root.a, r: [...root.r] as V3, spin: root.spin || undefined });
    }
    const limbT = (t: Target): Target => {
      const bt = t as BlendTargetLike;
      if (bt.b && bt.w !== undefined && self && opp) {
        const anchor = bt.w < 0.5 ? bt.a : bt.b.a;
        const w = targetWorld(t, self, opp, new Vector3());
        return reanchor([w.x, w.y, w.z], anchor, frameOf(anchor, self, opp), self.rig.s);
      }
      const c = cleanTarget(t);
      return needSolve ? { ...c, p: roundV(c.p, P_DECIMALS) } : c;
    };
    const rv = (v: V3 | undefined, d: number) => (v ? (needSolve ? roundV(v, d) : ([...v] as V3)) : undefined);
    const armOut = (arm: ArmPose) => cleanArm({ ...arm, bend: arm.bend && limbT(arm.bend), pole: rv(arm.pole, 4), palm: rv(arm.palm, 4), wrist: rv(arm.wrist, 2), dir: rv(arm.dir, 4) }, limbT(arm.t));
    const legOut = (leg: LegPose) => cleanLeg({ ...leg, bend: leg.bend && limbT(leg.bend), pole: rv(leg.pole, 4), footRot: leg.footRot && (needSolve ? [round(leg.footRot[0], 2), round(leg.footRot[1], 2)] : leg.footRot) }, limbT(leg.t));
    return stripUndef({
      root: rootOut,
      spine: rv(a.spine, 2),
      head: rv(a.head, 2),
      armL: armOut(a.armL), armR: armOut(a.armR), legL: legOut(a.legL), legR: legOut(a.legR),
    });
  };
  return { A: one('A'), B: one('B') };
}

/** Both athletes standing square to each other, arms hanging, knees soft. */
export const NEUTRAL_STANDING: PairPose = {
  A: {
    root: { p: [0, 0.95, -0.5], r: [0, 0, 0] },
    spine: [4, 0, 0],
    head: [0, 0, 0],
    armL: { t: { a: 'self:pelvis', p: [0.27, -0.12, 0.08] }, hand: 'relaxed' },
    armR: { t: { a: 'self:pelvis', p: [-0.27, -0.12, 0.08] }, hand: 'relaxed' },
    legL: { t: { p: [0.12, 0.085, -0.5] } },
    legR: { t: { p: [-0.12, 0.085, -0.5] } },
  },
  B: {
    root: { p: [0, 0.95, 0.5], r: [180, 0, 0] },
    spine: [4, 0, 0],
    head: [0, 0, 0],
    armL: { t: { a: 'self:pelvis', p: [0.27, -0.12, 0.08] }, hand: 'relaxed' },
    armR: { t: { a: 'self:pelvis', p: [-0.27, -0.12, 0.08] }, hand: 'relaxed' },
    legL: { t: { p: [-0.12, 0.085, 0.5] } },
    legR: { t: { p: [0.12, 0.085, 0.5] } },
  },
};

// ------------------------------------------------------------------------------------------------
// Demo construction / normalisation

export const duration = (d: TechniqueDemo) => d.keys[d.keys.length - 1].t;

export function newBlankDemo(id: string, name = 'Untitled technique'): TechniqueDemo {
  const pose = bakePose(NEUTRAL_STANDING);
  return {
    id, name, kind: 'technique', attire: 'both', roles: { A: 'Athlete one', B: 'Athlete two' }, review: 'draft', camera: 'iso',
    keys: [{ t: 0, pose }, { t: 2, pose }],
    steps: [{ title: 'Start', from: 0, to: 2, cue: '' }],
  };
}

/** A fresh technique that starts from the first pose of a built-in position. */
export function newFromPosition(id: string, position: TechniqueDemo): TechniqueDemo {
  const pose = bakePose(position.keys[0].pose);
  return {
    id, name: `From ${position.name}`, kind: 'technique', attire: position.attire, roles: { ...position.roles }, review: 'draft', camera: position.camera ?? 'iso',
    ...(position.solo ? { solo: true } : {}),
    keys: [{ t: 0, pose }, { t: 2, pose }],
    steps: [{ title: position.name, from: 0, to: 2, cue: '' }],
  };
}

/** An editable copy of any demo (built-ins are never modified — the editor only ever works on copies). */
export function copyOfDemo(id: string, src: TechniqueDemo, name = `${src.name} (copy)`): TechniqueDemo {
  return normalizeDemo({ ...(JSON.parse(JSON.stringify(src)) as TechniqueDemo), id, name });
}

function cleanStep(s: DemoStep): DemoStep {
  return stripUndef({
    title: s.title, from: s.from, to: s.to, cue: s.cue,
    details: s.details && s.details.length ? [...s.details] : undefined,
    camera: s.camera,
    view: s.view && ([...s.view] as V3),
    close: s.close || undefined,
    highlight: s.highlight && (s.highlight.A?.length || s.highlight.B?.length)
      ? stripUndef({ A: s.highlight.A?.length ? [...s.highlight.A] : undefined, B: s.highlight.B?.length ? [...s.highlight.B] : undefined })
      : undefined,
    arrows: s.arrows && s.arrows.length ? s.arrows.map((a) => stripUndef({ who: a.who, from: cleanTarget(a.from), to: a.to && cleanTarget(a.to), lift: a.lift })) : undefined,
    grips: s.grips && s.grips.length ? s.grips.map((g) => ({ who: g.who, hand: g.hand, label: g.label })) : undefined,
    contacts: s.contacts && s.contacts.length ? s.contacts.map((c) => ({ who: c.who, at: cleanTarget(c.at), label: c.label })) : undefined,
  });
}

/**
 * Make a demo safe to edit and store: keys sorted and strictly increasing from t = 0, poses baked to authored form,
 * steps inside the timeline, empty optional fields removed, review forced to 'draft'
 * (anything that leaves this editor is authored locally and has not been instructor reviewed).
 */
export function normalizeDemo(d: TechniqueDemo): TechniqueDemo {
  let keys: DemoKey[] = [...d.keys].sort((a, b) => a.t - b.t).map((k) => stripUndef({ t: roundT(k.t), pose: bakePose(k.pose), ease: k.ease && k.ease !== 'io' ? k.ease : undefined, label: k.label || undefined }));
  if (keys.length === 1) keys = [keys[0], { ...keys[0], t: keys[0].t + 2 }];
  const t0 = keys[0].t;
  if (t0 !== 0) keys = keys.map((k) => ({ ...k, t: roundT(k.t - t0) }));
  for (let i = 1; i < keys.length; i++) if (keys[i].t < keys[i - 1].t + MIN_KEY_GAP - T_EPS) keys[i] = { ...keys[i], t: roundT(keys[i - 1].t + MIN_KEY_GAP) };
  const dur = keys[keys.length - 1].t;
  const steps = d.steps.map((s) => {
    const from = clamp(roundT(s.from - t0), 0, dur);
    return cleanStep({ ...s, from, to: clamp(roundT(s.to - t0), from, dur) });
  });
  return stripUndef({
    id: d.id, name: d.name, techniqueId: d.techniqueId || undefined, kind: d.kind, attire: d.attire, roles: { A: d.roles.A, B: d.roles.B },
    keys, steps, camera: d.camera, solo: d.solo || undefined, level: d.level || undefined, review: 'draft' as const, notes: d.notes || undefined, beingCorrected: d.beingCorrected || undefined, withheld: d.withheld || undefined,
  });
}

/** The exact object written by "Export JSON": a plain TechniqueDemo. */
export function exportDemo(d: TechniqueDemo): TechniqueDemo {
  return JSON.parse(JSON.stringify({ ...d, review: 'draft' })) as TechniqueDemo;
}
export const exportFileName = (d: TechniqueDemo) => `${(d.id || 'demo').replace(/[^a-z0-9-_]+/gi, '-')}.demo.json`;

// ------------------------------------------------------------------------------------------------
// Keys

/** Index of the key at time t (within tolerance), or -1. */
export function keyIndexAt(d: TechniqueDemo, t: number, eps = 1e-3): number {
  for (let i = 0; i < d.keys.length; i++) if (Math.abs(d.keys[i].t - t) <= eps) return i;
  return -1;
}
/** Index of the key nearest to t. */
export function nearestKey(d: TechniqueDemo, t: number): number {
  let best = 0;
  for (let i = 1; i < d.keys.length; i++) if (Math.abs(d.keys[i].t - t) < Math.abs(d.keys[best].t - t)) best = i;
  return best;
}
/** Snap a time to the nearest keyframe time. */
export const snapToKey = (d: TechniqueDemo, t: number) => d.keys[nearestKey(d, t)].t;

const withKeys = (d: TechniqueDemo, keys: DemoKey[]): TechniqueDemo => ({ ...d, keys });

/**
 * Add a key at time t holding the pose the demo shows at that moment (interpolated, then baked to authored form).
 * If a key already sits at t (or closer than the minimum gap) nothing is added and that key's index is returned.
 */
export function addKey(d: TechniqueDemo, t: number, solved?: { A: SolvedAthlete; B: SolvedAthlete }): { demo: TechniqueDemo; index: number; added: boolean } {
  t = roundT(Math.max(0, t));
  for (let i = 0; i < d.keys.length; i++) if (Math.abs(d.keys[i].t - t) < MIN_KEY_GAP - T_EPS) return { demo: d, index: i, added: false };
  const pose = bakePose(samplePose(d, t), solved);
  let index = d.keys.findIndex((k) => k.t > t);
  if (index < 0) index = d.keys.length;
  const keys = [...d.keys.slice(0, index), { t, pose }, ...d.keys.slice(index)];
  return { demo: withKeys(d, keys), index, added: true };
}

/** Delete a key (a demo always keeps at least two). The first key always sits at t = 0. */
export function deleteKey(d: TechniqueDemo, i: number): TechniqueDemo {
  if (d.keys.length <= 2 || i < 0 || i >= d.keys.length) return d;
  const keys = d.keys.filter((_, j) => j !== i);
  if (keys[0].t !== 0) keys[0] = { ...keys[0], t: 0 };
  return clampSteps(withKeys(d, keys));
}

/** Duplicate a key: the copy lands halfway to the next key, or half a second after the last one. */
export function duplicateKey(d: TechniqueDemo, i: number): { demo: TechniqueDemo; index: number } {
  const k = d.keys[i];
  if (!k) return { demo: d, index: i };
  const next = d.keys[i + 1];
  if (next && next.t - k.t < MIN_KEY_GAP * 2 - T_EPS) return { demo: d, index: i };
  const t = roundT(next ? (k.t + next.t) / 2 : k.t + 0.5);
  const copy: DemoKey = stripUndef({ t, pose: k.pose, label: k.label });
  return { demo: withKeys(d, [...d.keys.slice(0, i + 1), copy, ...d.keys.slice(i + 1)]), index: i + 1 };
}

/** The range a key may be moved in without passing its neighbours. */
export function retimeBounds(d: TechniqueDemo, i: number): [number, number] {
  if (i <= 0) return [0, 0];
  const lo = d.keys[i - 1].t + MIN_KEY_GAP;
  const hi = i < d.keys.length - 1 ? d.keys[i + 1].t - MIN_KEY_GAP : Infinity;
  return [roundT(lo), hi === Infinity ? hi : roundT(hi)];
}

/**
 * Move key i in time. Order is preserved: the key is clamped between its neighbours (the first key stays at 0).
 * Step boundaries that sat exactly on the key travel with it, so steps stay snapped to the timeline.
 */
export function retimeKey(d: TechniqueDemo, i: number, t: number): TechniqueDemo {
  if (i <= 0 || i >= d.keys.length || !Number.isFinite(t)) return d;
  const [lo, hi] = retimeBounds(d, i);
  if (hi < lo) return d;
  const old = d.keys[i].t;
  const nt = roundT(clamp(t, lo, hi));
  if (nt === old) return d;
  const keys = d.keys.map((k, j) => (j === i ? { ...k, t: nt } : k));
  const move = (x: number) => (Math.abs(x - old) < 1e-6 ? nt : x);
  const steps = d.steps.some((s) => move(s.from) !== s.from || move(s.to) !== s.to) ? d.steps.map((s) => (move(s.from) !== s.from || move(s.to) !== s.to ? { ...s, from: move(s.from), to: move(s.to) } : s)) : d.steps;
  return clampSteps({ ...d, keys, steps });
}

function clampSteps(d: TechniqueDemo): TechniqueDemo {
  const dur = duration(d);
  if (!d.steps.some((s) => s.from > dur || s.to > dur)) return d;
  return { ...d, steps: d.steps.map((s) => (s.from > dur || s.to > dur ? { ...s, from: Math.min(s.from, dur), to: Math.min(s.to, dur) } : s)) };
}

export function updateKey(d: TechniqueDemo, i: number, patch: Partial<Pick<DemoKey, 'ease' | 'label'>>): TechniqueDemo {
  const k = d.keys[i];
  if (!k) return d;
  const next: DemoKey = stripUndef({ ...k, ...patch, ease: 'ease' in patch ? (patch.ease && patch.ease !== 'io' ? patch.ease : undefined) : k.ease, label: 'label' in patch ? patch.label || undefined : k.label });
  return withKeys(d, d.keys.map((x, j) => (j === i ? next : x)));
}

export function setKeyPose(d: TechniqueDemo, i: number, pose: PairPose): TechniqueDemo {
  if (!d.keys[i] || d.keys[i].pose === pose) return d;
  return withKeys(d, d.keys.map((k, j) => (j === i ? { ...k, pose } : k)));
}

export function copyPoseFromKey(d: TechniqueDemo, to: number, from: number): TechniqueDemo {
  if (!d.keys[to] || !d.keys[from] || to === from) return d;
  return setKeyPose(d, to, d.keys[from].pose);
}

/** Left-right flip of one key's pose. Applying it twice gives the original pose back. */
export function mirrorKey(d: TechniqueDemo, i: number): TechniqueDemo {
  if (!d.keys[i]) return d;
  return setKeyPose(d, i, bakePose(mirrorPair(d.keys[i].pose)));
}

// ------------------------------------------------------------------------------------------------
// Pose patches (always on one athlete of one key)

export function updateAthlete(d: TechniqueDemo, i: number, who: AthleteId, fn: (a: AthletePose) => AthletePose): TechniqueDemo {
  const k = d.keys[i];
  if (!k) return d;
  const next = fn(k.pose[who]);
  if (next === k.pose[who]) return d;
  return setKeyPose(d, i, { ...k.pose, [who]: next } as PairPose);
}

export function patchRoot(d: TechniqueDemo, i: number, who: AthleteId, patch: Partial<AthletePose['root']>): TechniqueDemo {
  return updateAthlete(d, i, who, (a) => {
    const root = stripUndef({ ...a.root, ...patch });
    if (isWorldAnchor(root.a)) delete root.a;
    if (!root.spin) delete root.spin;
    return { ...a, root };
  });
}
export const patchSpine = (d: TechniqueDemo, i: number, who: AthleteId, spine: V3) => updateAthlete(d, i, who, (a) => ({ ...a, spine }));
export const patchHead = (d: TechniqueDemo, i: number, who: AthleteId, head: V3) => updateAthlete(d, i, who, (a) => ({ ...a, head }));

/** Patch an arm. A key set to `undefined` in the patch removes that optional field. */
export function patchArm(d: TechniqueDemo, i: number, who: AthleteId, part: 'armL' | 'armR', patch: Partial<ArmPose>): TechniqueDemo {
  return updateAthlete(d, i, who, (a) => ({ ...a, [part]: cleanArm({ ...a[part], ...patch }, patch.t ? cleanTarget(patch.t) : a[part].t) }));
}
export function patchLeg(d: TechniqueDemo, i: number, who: AthleteId, part: 'legL' | 'legR', patch: Partial<LegPose>): TechniqueDemo {
  return updateAthlete(d, i, who, (a) => ({ ...a, [part]: cleanLeg({ ...a[part], ...patch }, patch.t ? cleanTarget(patch.t) : a[part].t) }));
}
/** Replace the IK target of a limb. */
export function setLimbTarget(d: TechniqueDemo, i: number, who: AthleteId, part: LimbPart, t: Target): TechniqueDemo {
  return isArm(part) ? patchArm(d, i, who, part, { t }) : patchLeg(d, i, who, part, { t });
}
export function setRootTarget(d: TechniqueDemo, i: number, who: AthleteId, t: Target): TechniqueDemo {
  return updateAthlete(d, i, who, (a) => {
    const root = stripUndef({ ...a.root, p: t.p, a: isWorldAnchor(t.a) ? undefined : t.a });
    return { ...a, root };
  });
}

/** Default pole hints used by the solver when a limb has none (so the inspector can show real numbers). */
export function defaultPole(part: LimbPart): V3 {
  const sg = part.endsWith('L') ? 1 : -1;
  return isArm(part) ? [sg * 0.55, -0.75, -0.4] : [sg * 0.22, 0.1, 1];
}

// ------------------------------------------------------------------------------------------------
// Steps

const withSteps = (d: TechniqueDemo, steps: DemoStep[]): TechniqueDemo => ({ ...d, steps });

export function updateStep(d: TechniqueDemo, i: number, patch: Partial<DemoStep>): TechniqueDemo {
  if (!d.steps[i]) return d;
  return withSteps(d, d.steps.map((s, j) => (j === i ? cleanStep({ ...s, ...patch }) : s)));
}

/**
 * Set a step's time range, snapped to keyframe times (from < to whenever the timeline allows it).
 * A boundary shared with the neighbouring step moves with it, so contiguous steps stay contiguous —
 * unless that would leave the neighbour with no time at all, in which case the neighbour is left alone
 * and the validator reports the overlap.
 */
export function setStepRange(d: TechniqueDemo, i: number, range: { from?: number; to?: number }): TechniqueDemo {
  const s = d.steps[i];
  if (!s) return d;
  let from = range.from !== undefined ? snapToKey(d, range.from) : s.from;
  let to = range.to !== undefined ? snapToKey(d, range.to) : s.to;
  if (to <= from) {
    if (range.from !== undefined && range.to === undefined) to = d.keys.find((k) => k.t > from)?.t ?? from;
    else from = [...d.keys].reverse().find((k) => k.t < to)?.t ?? to;
  }
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const prev = d.steps[i - 1], next = d.steps[i + 1];
  const steps = d.steps.map((x, j) => {
    if (j === i) return cleanStep({ ...x, from, to });
    if (j === i - 1 && prev && !same(from, s.from) && same(prev.to, s.from) && from > prev.from + 1e-6) return { ...x, to: from };
    if (j === i + 1 && next && !same(to, s.to) && same(next.from, s.to) && to < next.to - 1e-6) return { ...x, from: to };
    return x;
  });
  return withSteps(d, steps);
}

/**
 * Add a step. The step under `atTime` is split at the nearest keyframe when that keyframe is strictly inside it;
 * otherwise the new step is appended after the last one (covering what is left of the timeline).
 */
export function addStep(d: TechniqueDemo, atTime: number): { demo: TechniqueDemo; index: number } {
  const dur = duration(d);
  const blank = (from: number, to: number): DemoStep => ({ title: 'New step', from, to, cue: '' });
  if (!d.steps.length) return { demo: withSteps(d, [blank(0, dur)]), index: 0 };
  const t = snapToKey(d, atTime);
  const i = d.steps.findIndex((s) => t > s.from + 1e-6 && t < s.to - 1e-6);
  if (i >= 0) {
    const s = d.steps[i];
    const steps = [...d.steps.slice(0, i), { ...s, to: t }, blank(t, s.to), ...d.steps.slice(i + 1)];
    return { demo: withSteps(d, steps), index: i + 1 };
  }
  const last = d.steps[d.steps.length - 1];
  const from = Math.min(last.to, dur);
  return { demo: withSteps(d, [...d.steps, blank(from, dur)]), index: d.steps.length };
}

/** Delete a step. Its time is handed to the previous step (or the next one) so the timeline stays covered. */
export function deleteStep(d: TechniqueDemo, i: number): TechniqueDemo {
  const s = d.steps[i];
  if (!s) return d;
  const steps = d.steps.filter((_, j) => j !== i);
  if (i > 0 && Math.abs(steps[i - 1].to - s.from) < 1e-6) steps[i - 1] = { ...steps[i - 1], to: s.to };
  else if (steps[i] && Math.abs(steps[i].from - s.to) < 1e-6) steps[i] = { ...steps[i], from: s.from };
  return withSteps(d, steps);
}

/**
 * Reorder: move a step's content one slot earlier (-1) or later (+1). Time slots stay where they are,
 * so the steps still tile the timeline in order — only what is taught in each slot changes.
 */
export function moveStep(d: TechniqueDemo, i: number, dir: -1 | 1): TechniqueDemo {
  const j = i + dir;
  if (!d.steps[i] || !d.steps[j]) return d;
  const a = d.steps[i], b = d.steps[j];
  const steps = [...d.steps];
  steps[i] = { ...b, from: a.from, to: a.to };
  steps[j] = { ...a, from: b.from, to: b.to };
  return withSteps(d, steps);
}

export const blankArrow = (): ArrowSpec => ({ who: 'A', from: { a: 'self:handR', p: [0, 0, 0] }, to: { a: 'self:handR', p: [0, 0, 0.25] }, lift: 0.12 });
export const blankGrip = (): GripSpec => ({ who: 'A', hand: 'R', label: 'Grip' });
export const blankContact = (): ContactSpec => ({ who: 'A', at: { a: 'self:sternum', p: [0, 0, 0] }, label: 'Pressure' });

// ------------------------------------------------------------------------------------------------
// Demo properties

export type DemoMeta = Pick<TechniqueDemo, 'name' | 'kind' | 'attire' | 'roles' | 'solo' | 'techniqueId' | 'notes' | 'camera'>;
export function setMeta(d: TechniqueDemo, patch: Partial<DemoMeta>): TechniqueDemo {
  const next = stripUndef({ ...d, ...patch, review: 'draft' as const });
  if (!next.solo) delete next.solo;
  if (!next.techniqueId) delete next.techniqueId;
  if (!next.notes) delete next.notes;
  return next;
}

// ------------------------------------------------------------------------------------------------
// Camera capture

/** The preset whose viewing direction is closest to `dir` (camera position minus orbit target). */
export function nearestCameraPreset(dir: V3, presets: Partial<Record<CameraPreset, V3>>): CameraPreset {
  const n = (v: V3): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const d = n(dir);
  let best: CameraPreset = 'iso', bestDot = -Infinity;
  for (const k of CAMERA_PRESETS) {
    const p = presets[k];
    if (!p) continue;
    const q = n(p);
    const dot = d[0] * q[0] + d[1] * q[1] + d[2] * q[2];
    if (dot > bestDot + 1e-9) { bestDot = dot; best = k; }
  }
  return best;
}

// ------------------------------------------------------------------------------------------------
// Warnings -> selection

const BONE_PART: Record<string, EditorPart> = (() => {
  const m: Record<string, EditorPart> = { pelvis: 'root', spine1: 'spine', spine2: 'spine', neck: 'head', head: 'head' };
  for (const b of BONES) {
    const side = b.endsWith('L') ? 'L' : b.endsWith('R') ? 'R' : '';
    if (!side) continue;
    if (/^(thigh|shin|foot|toe)/.test(b)) m[b] = ('leg' + side) as EditorPart;
    else m[b] = ('arm' + side) as EditorPart;
  }
  return m;
})();
/** Which editor part a validation warning (or solver issue) is about. */
export function partOfWarning(whole: string | undefined): EditorPart | null {
  // pass-through warnings name a part of each athlete: "forearmL/neck"
  const part = whole?.split('/')[0];
  if (!part) return null;
  if ((EDITOR_PARTS as string[]).includes(part)) return part as EditorPart;
  return BONE_PART[part] ?? null;
}
export const warningCounts = (w: DemoWarning[]) => ({ error: w.filter((x) => x.severity === 'error').length, warn: w.filter((x) => x.severity === 'warn').length, info: w.filter((x) => x.severity === 'info').length });

// ------------------------------------------------------------------------------------------------
// Import validation (untrusted JSON -> TechniqueDemo)

export type ImportResult = { ok: true; demo: TechniqueDemo; notes: string[] } | { ok: false; errors: string[] };

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isV3 = (x: unknown): x is V3 => Array.isArray(x) && x.length === 3 && x.every(isNum);
const KNOWN_NAMES = new Set([...BONES, ...ANCHOR_NAMES]);
const HL_NAMES = new Set<string>([...HIGHLIGHT_GROUPS, ...BONES]);

class Bad {
  errors: string[] = [];
  add(path: string, msg: string) {
    if (this.errors.length < 40) this.errors.push(`${path}: ${msg}`);
  }
}

function readAnchor(x: unknown, path: string, bad: Bad): string | undefined {
  if (x === undefined || x === 'world') return undefined;
  if (!isStr(x)) { bad.add(path, 'anchor must be a string'); return undefined; }
  const m = /^(self|opp):(.+)$/.exec(x);
  if (!m || !KNOWN_NAMES.has(m[2])) { bad.add(path, `unknown anchor "${x}" (use world, self:<bone|anchor> or opp:<bone|anchor>)`); return undefined; }
  return x;
}
function readTarget(x: unknown, path: string, bad: Bad): Target {
  if (!isObj(x)) { bad.add(path, 'target must be an object { a?, p: [x, y, z] }'); return { p: [0, 0, 0] }; }
  if ('b' in x || 'w' in x) bad.add(path, 'blended targets are not authored data');
  if (!isV3(x.p)) { bad.add(path + '.p', 'must be three finite numbers'); return { p: [0, 0, 0] }; }
  const a = readAnchor(x.a, path + '.a', bad);
  const p: V3 = [x.p[0], x.p[1], x.p[2]];
  return a ? { a, p } : { p };
}
function optV3(x: unknown, path: string, bad: Bad): V3 | undefined {
  if (x === undefined) return undefined;
  if (!isV3(x)) { bad.add(path, 'must be three finite numbers'); return undefined; }
  return [x[0], x[1], x[2]];
}
function optBool(x: unknown, path: string, bad: Bad): boolean | undefined {
  if (x === undefined) return undefined;
  if (typeof x !== 'boolean') { bad.add(path, 'must be true or false'); return undefined; }
  return x;
}
function optEnum<T extends string>(x: unknown, allowed: readonly T[], path: string, bad: Bad): T | undefined {
  if (x === undefined) return undefined;
  if (!isStr(x) || !(allowed as readonly string[]).includes(x)) { bad.add(path, `must be one of ${allowed.join(', ')}`); return undefined; }
  return x as T;
}

function readArm(x: unknown, path: string, bad: Bad): ArmPose {
  if (!isObj(x)) { bad.add(path, 'missing arm'); return { t: { p: [0, 0, 0] } }; }
  return stripUndef({
    t: readTarget(x.t, path + '.t', bad), bend: x.bend === undefined ? undefined : readTarget(x.bend, path + '.bend', bad),
    pole: optV3(x.pole, path + '.pole', bad), poleWorld: optBool(x.poleWorld, path + '.poleWorld', bad),
    hand: optEnum(x.hand, HAND_SHAPES, path + '.hand', bad), palm: optV3(x.palm, path + '.palm', bad),
    wrist: optV3(x.wrist, path + '.wrist', bad), dir: optV3(x.dir, path + '.dir', bad), under: optEnum(x.under, ['armL', 'armR'], path + '.under', bad), pinned: optBool(x.pinned, path + '.pinned', bad),
  });
}
function readLeg(x: unknown, path: string, bad: Bad): LegPose {
  if (!isObj(x)) { bad.add(path, 'missing leg'); return { t: { p: [0, 0, 0] } }; }
  let footRot: [number, number] | undefined;
  if (x.footRot !== undefined) {
    if (Array.isArray(x.footRot) && x.footRot.length === 2 && x.footRot.every(isNum)) footRot = [x.footRot[0], x.footRot[1]];
    else bad.add(path + '.footRot', 'must be two finite numbers');
  }
  return stripUndef({
    t: readTarget(x.t, path + '.t', bad), bend: x.bend === undefined ? undefined : readTarget(x.bend, path + '.bend', bad),
    pole: optV3(x.pole, path + '.pole', bad), poleWorld: optBool(x.poleWorld, path + '.poleWorld', bad),
    foot: optEnum(x.foot, FOOT_MODES, path + '.foot', bad), footRot, pinned: optBool(x.pinned, path + '.pinned', bad),
  });
}
function readAthlete(x: unknown, path: string, bad: Bad): AthletePose {
  const blank: AthletePose = { root: { p: [0, 0, 0], r: [0, 0, 0] }, armL: { t: { p: [0, 0, 0] } }, armR: { t: { p: [0, 0, 0] } }, legL: { t: { p: [0, 0, 0] } }, legR: { t: { p: [0, 0, 0] } } };
  if (!isObj(x)) { bad.add(path, 'missing athlete pose'); return blank; }
  let root = blank.root;
  if (!isObj(x.root)) bad.add(path + '.root', 'missing root');
  else {
    const r = x.root;
    if ('q' in r || 'blend' in r) bad.add(path + '.root', 'blended roots are not authored data');
    if (!isV3(r.p)) bad.add(path + '.root.p', 'must be three finite numbers');
    if (!isV3(r.r)) bad.add(path + '.root.r', 'must be [yaw, pitch, roll] in degrees');
    if (r.spin !== undefined && !isNum(r.spin)) bad.add(path + '.root.spin', 'must be a number');
    const a = readAnchor(r.a, path + '.root.a', bad);
    if (a && a.startsWith('self:')) bad.add(path + '.root.a', 'a root cannot be anchored to its own body');
    if (isV3(r.p) && isV3(r.r)) root = stripUndef({ p: [r.p[0], r.p[1], r.p[2]] as V3, a, r: [r.r[0], r.r[1], r.r[2]] as V3, spin: isNum(r.spin) ? r.spin : undefined });
  }
  return stripUndef({
    root,
    spine: optV3(x.spine, path + '.spine', bad), head: optV3(x.head, path + '.head', bad),
    armL: readArm(x.armL, path + '.armL', bad), armR: readArm(x.armR, path + '.armR', bad),
    legL: readLeg(x.legL, path + '.legL', bad), legR: readLeg(x.legR, path + '.legR', bad),
  });
}
const readWho = (x: unknown, path: string, bad: Bad): AthleteId => {
  if (x !== 'A' && x !== 'B') { bad.add(path, 'must be "A" or "B"'); return 'A'; }
  return x;
};
function optArr<T>(x: unknown, path: string, bad: Bad, read: (v: unknown, p: string) => T): T[] | undefined {
  if (x === undefined) return undefined;
  if (!Array.isArray(x)) { bad.add(path, 'must be a list'); return undefined; }
  return x.map((v, i) => read(v, `${path}[${i}]`));
}
function readStep(x: unknown, path: string, bad: Bad): DemoStep {
  if (!isObj(x)) { bad.add(path, 'step must be an object'); return { title: '', from: 0, to: 0, cue: '' }; }
  if (!isStr(x.title)) bad.add(path + '.title', 'must be text');
  if (!isStr(x.cue)) bad.add(path + '.cue', 'must be text');
  if (!isNum(x.from) || !isNum(x.to)) bad.add(path, 'from and to must be numbers (seconds)');
  else if (x.to < x.from) bad.add(path, 'ends before it starts');
  let highlight: DemoStep['highlight'];
  if (x.highlight !== undefined) {
    if (!isObj(x.highlight)) bad.add(path + '.highlight', 'must be { A?: [...], B?: [...] }');
    else {
      const parts = (v: unknown, p: string) => optArr(v, p, bad, (s, sp) => {
        if (!isStr(s) || !HL_NAMES.has(s)) { bad.add(sp, 'unknown body part'); return ''; }
        return s;
      });
      highlight = stripUndef({ A: parts(x.highlight.A, path + '.highlight.A'), B: parts(x.highlight.B, path + '.highlight.B') });
    }
  }
  return stripUndef({
    title: isStr(x.title) ? x.title : '', from: isNum(x.from) ? x.from : 0, to: isNum(x.to) ? x.to : 0, cue: isStr(x.cue) ? x.cue : '',
    details: optArr(x.details, path + '.details', bad, (v, p) => { if (!isStr(v)) { bad.add(p, 'must be text'); return ''; } return v; }),
    camera: optEnum(x.camera, CAMERA_PRESETS, path + '.camera', bad),
    view: optV3(x.view, path + '.view', bad),
    close: x.close === true || undefined,
    highlight,
    arrows: optArr(x.arrows, path + '.arrows', bad, (v, p): ArrowSpec => {
      if (!isObj(v)) { bad.add(p, 'arrow must be an object'); return blankArrow(); }
      if (v.lift !== undefined && !isNum(v.lift)) bad.add(p + '.lift', 'must be a number');
      return stripUndef({ who: readWho(v.who, p + '.who', bad), from: readTarget(v.from, p + '.from', bad), to: v.to === undefined ? undefined : readTarget(v.to, p + '.to', bad), lift: isNum(v.lift) ? v.lift : undefined });
    }),
    grips: optArr(x.grips, path + '.grips', bad, (v, p): GripSpec => {
      if (!isObj(v)) { bad.add(p, 'grip must be an object'); return blankGrip(); }
      if (v.hand !== 'L' && v.hand !== 'R') bad.add(p + '.hand', 'must be "L" or "R"');
      if (!isStr(v.label)) bad.add(p + '.label', 'must be text');
      return { who: readWho(v.who, p + '.who', bad), hand: v.hand === 'L' ? 'L' : 'R', label: isStr(v.label) ? v.label : '' };
    }),
    contacts: optArr(x.contacts, path + '.contacts', bad, (v, p): ContactSpec => {
      if (!isObj(v)) { bad.add(p, 'contact must be an object'); return blankContact(); }
      if (!isStr(v.label)) bad.add(p + '.label', 'must be text');
      return { who: readWho(v.who, p + '.who', bad), at: readTarget(v.at, p + '.at', bad), label: isStr(v.label) ? v.label : '' };
    }),
  });
}

/**
 * Validate untrusted JSON as a TechniqueDemo. Accepts a bare demo or a `{ demo: … }` wrapper (a stored custom demo).
 * Only known fields are copied, so nothing unexpected rides along. The result is always marked 'draft'.
 */
export function importDemo(input: unknown): ImportResult {
  const bad = new Bad();
  const notes: string[] = [];
  let x = input;
  if (isObj(x) && isObj(x.demo) && !('keys' in x)) x = x.demo;
  if (!isObj(x)) return { ok: false, errors: ['This is not a technique demo: expected a JSON object with id, name, keys and steps.'] };
  if (!isStr(x.id) || !x.id.trim()) bad.add('id', 'missing');
  if (!isStr(x.name) || !x.name.trim()) bad.add('name', 'missing');
  const kind = optEnum(x.kind, DEMO_KINDS, 'kind', bad);
  if (x.kind === undefined) bad.add('kind', 'missing');
  const attire = optEnum(x.attire, ATTIRES, 'attire', bad);
  if (x.attire === undefined) bad.add('attire', 'missing');
  let roles = { A: '', B: '' };
  if (!isObj(x.roles) || !isStr(x.roles.A) || !isStr(x.roles.B)) bad.add('roles', 'must be { A: text, B: text }');
  else roles = { A: x.roles.A, B: x.roles.B };

  const keys: DemoKey[] = [];
  if (!Array.isArray(x.keys)) bad.add('keys', 'missing list of keyframes');
  else {
    if (x.keys.length < 2) bad.add('keys', 'a demo needs at least two keyframes');
    x.keys.forEach((k: unknown, i: number) => {
      const path = `keys[${i}]`;
      if (!isObj(k)) { bad.add(path, 'keyframe must be an object'); return; }
      if (!isNum(k.t) || k.t < 0) bad.add(path + '.t', 'time must be a number of seconds, zero or more');
      else if (i > 0 && keys[i - 1] && k.t <= keys[i - 1].t) bad.add(path + '.t', `keyframes must be sorted by time (key ${i + 1} is not later than key ${i})`);
      const ease = optEnum(k.ease, EASES, path + '.ease', bad);
      if (k.label !== undefined && !isStr(k.label)) bad.add(path + '.label', 'must be text');
      let pose: PairPose;
      if (!isObj(k.pose)) { bad.add(path + '.pose', 'missing pose'); pose = { A: readAthlete({}, path, new Bad()), B: readAthlete({}, path, new Bad()) }; }
      else pose = { A: readAthlete(k.pose.A, path + '.pose.A', bad), B: readAthlete(k.pose.B, path + '.pose.B', bad) };
      keys.push(stripUndef({ t: isNum(k.t) ? k.t : 0, pose, ease, label: isStr(k.label) ? k.label : undefined }));
    });
  }
  const steps: DemoStep[] = [];
  if (!Array.isArray(x.steps)) bad.add('steps', 'missing list of steps (it may be empty)');
  else x.steps.forEach((s: unknown, i: number) => steps.push(readStep(s, `steps[${i}]`, bad)));

  const camera = optEnum(x.camera, CAMERA_PRESETS, 'camera', bad);
  const solo = optBool(x.solo, 'solo', bad), level = optBool(x.level, 'level', bad);
  if (x.techniqueId !== undefined && !isStr(x.techniqueId)) bad.add('techniqueId', 'must be text');
  if (x.notes !== undefined && !isStr(x.notes)) bad.add('notes', 'must be text');
  if (x.review !== undefined && x.review !== 'draft' && x.review !== 'instructor-reviewed') bad.add('review', 'must be "draft" or "instructor-reviewed"');
  if (bad.errors.length) return { ok: false, errors: bad.errors };
  if (x.review === 'instructor-reviewed') notes.push('The file was marked instructor reviewed. Anything opened in the editor is a draft again until an instructor checks it.');
  const t0 = keys[0].t;
  if (t0 !== 0) {
    // the editor and the player both assume the timeline starts at zero
    notes.push(`The first keyframe was at ${t0} s. The whole timeline was moved to start at 0 s.`);
    for (const k of keys) k.t = roundT(k.t - t0);
    for (const s of steps) { s.from = Math.max(0, roundT(s.from - t0)); s.to = Math.max(0, roundT(s.to - t0)); }
  }
  const demo: TechniqueDemo = stripUndef({
    id: x.id as string, name: x.name as string, techniqueId: isStr(x.techniqueId) ? x.techniqueId : undefined, kind: kind!, attire: attire!, roles,
    keys, steps, camera, solo, level, review: 'draft' as const, notes: isStr(x.notes) ? x.notes : undefined, beingCorrected: isStr(x.beingCorrected) ? x.beingCorrected : undefined, withheld: x.withheld === true || undefined,
  });
  return { ok: true, demo, notes };
}

/** Parse the text of a JSON file and validate it. */
export function importDemoText(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`This file is not valid JSON (${e instanceof Error ? e.message : 'parse error'}).`] };
  }
  return importDemo(data);
}

// ------------------------------------------------------------------------------------------------
// Pose library

export interface SavedPose {
  id: string;
  name: string;
  pose: PairPose;
  savedAt: string;
}
export const POSE_LIBRARY_KEY = 'editor.poseLibrary';

export function addSavedPose(list: SavedPose[], entry: SavedPose): SavedPose[] {
  return [{ ...entry, pose: bakePose(entry.pose) }, ...list.filter((p) => p.id !== entry.id)];
}
export const removeSavedPose = (list: SavedPose[], id: string) => list.filter((p) => p.id !== id);
/** Defensive read of whatever is in storage. */
export function readPoseLibrary(x: unknown): SavedPose[] {
  if (!Array.isArray(x)) return [];
  const out: SavedPose[] = [];
  for (const e of x) {
    if (!isObj(e) || !isStr(e.id) || !isStr(e.name) || !isObj(e.pose)) continue;
    const bad = new Bad();
    const pose = { A: readAthlete(e.pose.A, 'A', bad), B: readAthlete(e.pose.B, 'B', bad) };
    if (!bad.errors.length) out.push({ id: e.id, name: e.name, pose, savedAt: isStr(e.savedAt) ? e.savedAt : '' });
  }
  return out;
}
