// Core positions. Authored by the dev team from widely taught fundamentals — NOT yet reviewed by a qualified instructor.
import type { TechniqueDemo } from '../engine/demo';
import type { AthletePose, PairPose, Target } from '../engine/pose';

export const w = (x: number, y: number, z: number): Target => ({ p: [x, y, z] });
export const on = (a: string, x = 0, y = 0, z = 0): Target => ({ a, p: [x, y, z] });

/** Supine athlete, head toward -Z, feet toward +Z, knees up, feet planted. */
export const supine = (over: Partial<AthletePose> = {}): AthletePose => ({
  root: { p: [0, 0.165, 0], r: [0, -90, 0] },
  spine: [6, 0, 0],
  head: [14, 0, 0],
  armL: { t: on('self:pelvis', 0.3, 0.2, 0.12), hand: 'relaxed' },
  armR: { t: on('self:pelvis', -0.3, 0.2, 0.12), hand: 'relaxed' },
  legL: { t: w(0.2, 0.085, 0.66) },
  legR: { t: w(-0.2, 0.085, 0.66) },
  ...over,
});

// ---------------------------------------------------------------------------------------------
export const STANCE: PairPose = {
  A: {
    root: { p: [0.07, 0.8, -0.5], r: [0, 26, 0] },
    spine: [16, 0, 0],
    head: [-28, 12, 0],
    armR: { t: on('opp:nape', 0, 0.01, -0.02), hand: 'grip', pole: [-0.35, -1, 0.1], palm: [0, 0, -1] },
    armL: { t: on('opp:tricepR', 0, -0.06, 0), hand: 'grip', pole: [0.6, -0.8, -0.2], palm: [-1, 0.2, 0] },
    legR: { t: w(-0.17, 0.085, -0.25) },
    legL: { t: w(0.22, 0.085, -0.7), footRot: [0, 25] },
  },
  B: {
    root: { p: [-0.07, 0.8, 0.5], r: [180, 26, 0] },
    spine: [16, 0, 0],
    head: [-28, 12, 0],
    armR: { t: on('opp:nape', 0, 0.01, -0.02), hand: 'grip', pole: [-0.35, -1, 0.1], palm: [0, 0, 1] },
    armL: { t: on('opp:tricepR', 0, -0.06, 0), hand: 'grip', pole: [0.6, -0.8, -0.2], palm: [1, 0.2, 0] },
    legR: { t: w(0.17, 0.085, 0.25) },
    legL: { t: w(-0.22, 0.085, 0.7), footRot: [0, 25] },
  },
};

/** A = bottom (guard player), B = top (inside the guard). */
export const CLOSED_GUARD: PairPose = {
  A: supine({
    spine: [20, 0, 0],
    head: [22, 0, 0],
    armR: { t: on('opp:lapelR', 0.05, -0.04, 0.03), hand: 'grip', pole: [-0.8, -0.3, 0.2] },
    armL: { t: on('opp:sleeveR', 0, 0, 0), hand: 'grip', pole: [0.9, -0.3, 0.1] },
    legL: { t: on('opp:pelvis', 0.03, 0.12, -0.17), pole: [1, 0.25, 0.45], foot: 'flex' },
    legR: { t: on('opp:pelvis', -0.03, 0.17, -0.2), pole: [-1, 0.25, 0.45], foot: 'flex' },
  }),
  B: {
    root: { p: [0, 0.4, 0.46], r: [180, 41, 0] },
    spine: [18, 0, 0],
    head: [-10, 0, 0],
    armL: { t: on('opp:belly', -0.06, 0.1, 0.03), hand: 'open', palm: [0, -1, 0], pole: [0.8, -0.2, -0.5] },
    armR: { t: on('opp:belly', 0.05, 0, 0.03), hand: 'open', palm: [0, -1, 0], pole: [-0.8, -0.2, -0.5] },
    legL: { t: w(-0.15, 0.055, 0.63), pole: [0.4, -0.4, 1] },
    legR: { t: w(0.15, 0.055, 0.63), pole: [-0.4, -0.4, 1] },
  },
};

/** A = top, chest across B from B's right side. B = bottom. */
export const SIDE_CONTROL: PairPose = {
  A: {
    root: { p: [-0.3, 0.3, -0.25], r: [90, 72, 0] },
    spine: [8, 0, 0],
    head: [-18, -30, 0],
    armL: { t: on('opp:shoulderL', 0.02, 0.0, -0.1), hand: 'grip', pole: [0, 1, -0.6], poleWorld: true },
    armR: { t: on('opp:hipL', 0.1, 0.02, -0.09), hand: 'flat', dir: [1, 0, 0], pole: [0.2, 0.6, 1], poleWorld: true },
    legR: { t: w(-0.63, 0.06, 0.12), pole: [0.8, -0.3, 0.6], poleWorld: true },
    legL: { t: w(-1.06, 0.09, -0.46), pole: [0.2, -1, 0], poleWorld: true, foot: 'ball' },
  },
  B: supine({
    head: [10, 25, 0],
    armR: { t: on('opp:hipR', 0, 0.02, 0.05), hand: 'open', pole: [-0.6, -0.6, 0.3] },
    armL: { t: on('opp:upperBack', 0.05, -0.02, -0.02), hand: 'open', pole: [0.9, -0.2, 0.2] },
  }),
};

/** A = top (mounted), B = bottom. */
export const MOUNT: PairPose = {
  A: {
    root: { a: 'opp:spine1', p: [0, 0.0, 0.3], r: [180, 30, 0] },
    spine: [14, 0, 0],
    head: [12, 0, 0],
    armL: { t: on('opp:sternum', 0.08, 0.02, 0.025), hand: 'open', palm: [0, -1, 0], pole: [0.8, 0.1, -0.5] },
    armR: { t: on('opp:sternum', -0.08, 0.02, 0.025), hand: 'open', palm: [0, -1, 0], pole: [-0.8, 0.1, -0.5] },
    legL: { t: on('opp:pelvis', -0.2, -0.1, -0.105), pole: [0.5, -0.5, 1] },
    legR: { t: on('opp:pelvis', 0.2, -0.1, -0.105), pole: [-0.5, -0.5, 1] },
  },
  B: supine({
    armL: { t: on('opp:hipR', 0, 0.03, 0.04), hand: 'open', pole: [0.8, -0.5, 0.1] },
    armR: { t: on('opp:hipL', 0, 0.03, 0.04), hand: 'open', pole: [-0.8, -0.5, 0.1] },
  }),
};

/** A = on the back with hooks and a seatbelt, B = defending in front. */
export const BACK_CONTROL: PairPose = {
  A: {
    root: { p: [0, 0.15, -0.2], r: [0, -20, 0] },
    spine: [22, 0, 0],
    head: [10, 18, 0],
    armR: { t: on('opp:sternum', 0.03, -0.03, 0.03), hand: 'grip', pole: [-0.2, 1, 0.3] },
    armL: { t: on('opp:sternum', -0.02, -0.05, 0.04), hand: 'grip', pole: [0.8, -0.7, 0.1] },
    legL: { t: on('opp:thighL', -0.08, 0.1, -0.02), pole: [1, 0.3, 0.5], foot: 'flex' },
    legR: { t: on('opp:thighR', 0.08, 0.1, -0.02), pole: [-1, 0.3, 0.5], foot: 'flex' },
  },
  B: {
    root: { p: [0, 0.15, 0.1], r: [0, -26, 0] },
    spine: [26, 0, 0],
    head: [18, 0, 0],
    armL: { t: on('opp:wristR', 0, 0, 0.03), hand: 'grip', pole: [0.8, -0.6, 0] },
    armR: { t: on('opp:wristR', 0, 0.05, 0.03), hand: 'grip', pole: [-0.8, -0.6, 0] },
    legL: { t: w(0.26, 0.085, 0.78) },
    legR: { t: w(-0.26, 0.085, 0.78) },
  },
};

const still = (id: string, name: string, pose: PairPose, roles: { A: string; B: string }, cue: string, details: string[], extra: Partial<TechniqueDemo['steps'][number]> = {}): TechniqueDemo => ({
  id, name, kind: 'position', attire: 'both', roles, review: 'draft',
  keys: [{ t: 0, pose }, { t: 2, pose }],
  steps: [{ title: name, from: 0, to: 2, cue, details, ...extra }],
});

export const POSITION_DEMOS: TechniqueDemo[] = [
  still('pos-stance', 'Standing — collar tie', STANCE, { A: 'Athlete one', B: 'Athlete two' }, 'Hips back, head up, one hand behind the neck and one controlling the elbow.',
    ['Staggered feet, weight on the balls of the feet', 'Elbows in — do not reach with straight arms', 'Forehead level with your partner’s, never looking at the mat'],
    { grips: [{ who: 'A', hand: 'R', label: 'Collar tie' }, { who: 'A', hand: 'L', label: 'Elbow control' }] }),
  still('pos-closed-guard', 'Closed guard', CLOSED_GUARD, { A: 'Bottom — guard player', B: 'Top — inside the guard' }, 'Ankles locked behind the back, knees squeezing, posture broken with collar and sleeve.',
    ['Bottom: cross-collar grip and same-side sleeve', 'Top: hands on the torso, back straight, head over hips', 'The guard is closed only while the ankles are crossed'],
    { grips: [{ who: 'A', hand: 'R', label: 'Cross collar' }, { who: 'A', hand: 'L', label: 'Sleeve' }], highlight: { A: ['legL', 'legR'] } }),
  still('pos-side-control', 'Side control', SIDE_CONTROL, { A: 'Top', B: 'Bottom' }, 'Chest on chest, cross-face under the head, hips low and heavy.',
    ['Top: near knee blocks the hip, far leg sprawled for base', 'Top: cross-face turns the head away', 'Bottom: frames on the hip and shoulder keep space to breathe and move'],
    { highlight: { A: ['armL'] }, contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] }),
  still('pos-mount', 'Mount', MOUNT, { A: 'Top', B: 'Bottom' }, 'Knees pinched high, hips heavy, hands posted on the chest ready to base or attack.',
    ['Top: feet tucked close to the hips', 'Bottom: elbows tight, hands framing on the hips', 'Top: weight drops through the hips, not the hands'],
    { highlight: { A: ['hips'] } }),
  still('pos-back-control', 'Back control', BACK_CONTROL, { A: 'On the back', B: 'Defending' }, 'Seatbelt grip — one arm over the shoulder, one under the arm — with both hooks in.',
    ['Chest glued to the back, head beside the head', 'Hooks inside the thighs, never crossed at the ankles', 'Defender: two hands on the choking arm, chin down'],
    { grips: [{ who: 'A', hand: 'R', label: 'Seatbelt — over' }, { who: 'A', hand: 'L', label: 'Seatbelt — under' }], highlight: { A: ['legL', 'legR'] } }),
];

// ---------------------------------------------------------------------------------------------
// Solo idle used for the profile avatar (dashboard, onboarding, customisation preview). Not a technique.
const PARKED: AthletePose = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] }, legL: { t: on('self:pelvis', 0.2, -0.5, 0.3) }, legR: { t: on('self:pelvis', -0.2, -0.5, 0.3) } });
const idle = (sink: number, sway: number): PairPose => ({
  A: {
    root: { p: [sway, 0.87 - sink, 0], r: [-12 + sway * 60, 6 + sink * 60, 0] },
    spine: [8 + sink * 40, 0, 0],
    head: [-6, 10, 0],
    armL: { t: on('self:spine2', 0.16, 0.06 - sink, 0.36), hand: 'relaxed', pole: [0.8, -0.7, -0.1] },
    armR: { t: on('self:spine2', -0.15, 0.12 - sink, 0.34), hand: 'relaxed', pole: [-0.8, -0.7, -0.1] },
    legL: { t: w(0.19, 0.085, 0.13), footRot: [0, 14] },
    legR: { t: w(-0.19, 0.085, -0.14), footRot: [0, 22] },
  },
  B: PARKED,
});
export const AVATAR_IDLE: TechniqueDemo = {
  id: 'avatar-idle', name: 'Ready stance', kind: 'position', attire: 'both', solo: true, roles: { A: '', B: '' }, review: 'draft', camera: 'front',
  keys: [{ t: 0, pose: idle(0, 0) }, { t: 1.7, pose: idle(0.025, 0.012) }, { t: 3.4, pose: idle(0, 0) }],
  steps: [{ title: 'Ready stance', from: 0, to: 3.4, cue: 'Knees soft, hands up, weight on the balls of the feet.' }],
};
