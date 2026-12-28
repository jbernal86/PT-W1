// Core positions. Authored by the dev team from widely taught fundamentals — NOT yet reviewed by a qualified instructor.
// World: metres, Y up. A supine athlete lies with the head toward −Z and the feet toward +Z; their right side is −X.
import type { TechniqueDemo } from '../engine/demo';
import { arm, leg, on, pose, w, type Body, type Pair } from './author';

/** Supine athlete, head toward -Z, feet toward +Z, knees up, feet planted. */
export const supine = (over: Partial<Body> = {}): Body => ({
  root: { p: [0, 0.165, 0], r: [0, -90, 0] },
  // back and head rest on the mat: a flexed spine leaves both hovering
  spine: [-4, 0, 0],
  head: [-6, 0, 0],
  armL: arm(on('self:pelvis', 0.3, 0.2, 0.12)),
  armR: arm(on('self:pelvis', -0.3, 0.2, 0.12)),
  legL: leg(w(0.2, 0.085, 0.66)),
  legR: leg(w(-0.2, 0.085, 0.66)),
  ...over,
});

// ---------------------------------------------------------------------------------------------
/** Same-side collar tie and elbow control, mirrored for both. */
export const STANCE: Pair = {
  A: {
    root: { p: [0.07, 0.8, -0.5], r: [0, 26, 0] },
    spine: [16, 0, 0], head: [-28, 12, 0],
    armR: arm(on('opp:nape', 0.05, 0.05, 0.0), undefined, 'grip', { pole: [-0.6, -1, 0.1], palm: [0.8, -0.3, -0.6] }),
    armL: arm(on('opp:tricepR', 0, -0.06, 0), undefined, 'grip', { pole: [0.6, -0.8, -0.2], palm: [-1, 0.2, 0] }),
    legR: leg(w(-0.17, 0.085, -0.25)),
    legL: leg(w(0.22, 0.085, -0.7), undefined, undefined, { footRot: [0, 25] }),
  },
  B: {
    root: { p: [-0.07, 0.8, 0.5], r: [180, 26, 0] },
    spine: [16, 0, 0], head: [-28, 12, 0],
    armR: arm(on('opp:nape', 0.05, 0.05, 0.0), undefined, 'grip', { pole: [-0.6, -1, 0.1], palm: [-0.8, -0.3, 0.6] }),
    armL: arm(on('opp:tricepR', 0, -0.06, 0), undefined, 'grip', { pole: [0.6, -0.8, -0.2], palm: [1, 0.2, 0] }),
    legR: leg(w(0.17, 0.085, 0.25)),
    legL: leg(w(-0.22, 0.085, 0.7), undefined, undefined, { footRot: [0, 25] }),
  },
};

/** A = bottom (guard player), B = top, kneeling inside the guard, posture broken by the collar grip, hands on the belt line. */
export const CLOSED_GUARD: Pair = {
  A: supine({
    root: { p: [0, 0.17, 0.02], r: [0, -90, 0] },
    spine: [22, 0, 0], head: [24, 0, 0],
    // right hand deep in B's right collar across the body, left hand on B's right sleeve
    armR: arm(on('opp:collarR', 0.01, -0.07, 0.045), w(-0.3, 0.2, -0.22), 'fist'),
    armL: arm(on('opp:sleeveR', 0, 0, 0), w(0.42, 0.24, -0.2), 'grip'),
    // thighs clamp the waist, shins run across the lower back, ankles crossed
    legL: leg(on('opp:pelvis', -0.02, 0.1, -0.25), w(0.4, 0.4, 0.38), 'flex'),
    legR: leg(on('opp:pelvis', 0.02, 0.19, -0.26), w(-0.4, 0.42, 0.38), 'flex'),
  }),
  B: {
    root: { p: [0, 0.39, 0.46], r: [180, 46, 0] },
    spine: [22, 0, 0], head: [-22, 0, 0],
    armL: arm(on('opp:beltFront', -0.13, -0.05, 0.03), w(-0.34, 0.34, 0.1), 'open', { palm: [0, -1, 0] }),
    armR: arm(on('opp:beltFront', 0.12, -0.02, 0.02), w(0.34, 0.34, 0.1), 'open', { palm: [0, -1, 0] }),
    legL: leg(w(-0.16, 0.055, 0.72), w(-0.24, 0.05, 0.3)),
    legR: leg(w(0.16, 0.055, 0.72), w(0.24, 0.05, 0.3)),
  },
};

/** A = top, chest across B from B's right side. B = bottom with both frames in. */
export const SIDE_CONTROL: Pair = {
  A: {
    root: { p: [-0.44, 0.3, -0.27], r: [90, 72, 0] },
    spine: [8, 0, 0], head: [-14, -28, 0],
    // head-side arm under the neck, hand cupping the far shoulder; hip-side hand blocks the far hip
    armL: arm(w(0.19, 0.11, -0.6), w(-0.14, 0.1, -0.64), 'grip', { palm: [0.3, 1, 0.6] }),
    armR: arm(w(0.3, 0.03, -0.02), w(0.22, 0.3, 0.12), 'flat', { dir: [1, 0, 0.2] }),
    // near knee on the mat against the hip, other leg sprawled on the ball of the foot
    legR: leg(w(-0.72, 0.075, 0.2), w(-0.32, 0.06, 0.12)),
    legL: leg(w(-1.2, 0.09, -0.42), w(-0.82, 0.12, -0.38), 'ball', { footRot: [-20, 0] }),
  },
  B: supine({
    // cradled: the forearm under the neck holds the head and shoulders a little off the mat
    spine: [6, 0, 0], head: [10, 22, 0],
    // near forearm frames on A's hip, far forearm frames under A's neck and shoulder
    armR: arm(on('opp:hipR', 0.05, 0.05, 0.07), w(-0.36, 0.08, -0.22), 'open'),
    armL: arm(on('opp:shoulderL', -0.1, 0.0, 0.08), w(0.38, 0.25, -0.3), 'open'),
  }),
};

/** A = top (mounted, hips on the belly, shins along B's sides), B = bottom, elbows in, hands framing on the thighs. */
export const MOUNT: Pair = {
  A: {
    root: { p: [0, 0.42, -0.02], r: [180, 34, 0] },
    spine: [14, 0, 0], head: [12, 0, 0],
    armL: arm(on('opp:sternum', -0.08, 0.02, 0.02), w(-0.34, 0.55, -0.3), 'open', { palm: [0, -1, 0] }),
    armR: arm(on('opp:sternum', 0.08, 0.02, 0.02), w(0.34, 0.55, -0.3), 'open', { palm: [0, -1, 0] }),
    legL: leg(w(-0.23, 0.055, 0.2), w(-0.28, 0.06, -0.21), 'point'),
    legR: leg(w(0.23, 0.055, 0.2), w(0.28, 0.06, -0.21), 'point'),
  },
  B: supine({
    armL: arm(on('opp:thighR', -0.03, -0.2, 0.09), w(0.36, 0.1, -0.33), 'open'),
    armR: arm(on('opp:thighL', 0.03, -0.2, 0.09), w(-0.36, 0.1, -0.33), 'open'),
  }),
};

/** A = on the back with hooks and a seatbelt (right arm over, left arm under), B = seated in front, two hands on the choking arm. */
export const BACK_CONTROL: Pair = {
  A: {
    root: { p: [0, 0.15, -0.14], r: [0, -20, 0] },
    spine: [22, 0, 0], head: [10, 18, -6],
    // the under hand closes over the back of the over hand
    armR: arm(on('opp:sternum', 0.06, -0.05, 0.035), w(-0.22, 0.66, 0.08), 'fist', { palm: [0, 0, -1] }),
    armL: arm(on('opp:sternum', 0.035, -0.06, 0.08), w(0.33, 0.36, 0.0), 'grip', { palm: [0, 0.2, -1] }),
    // hooks: each leg comes round the outside of that hip, the shin crosses over the thigh and the foot turns down inside it.
    // The feet stay apart, one inside each thigh: never crossed, never resting on the belly
    legL: leg(on('opp:thighL', -0.1, -0.21, 0.066), on('opp:hipL', 0.33, 0.2, 0.05), 'free', { footRot: [-20, 90] }),
    legR: leg(on('opp:thighR', 0.1, -0.21, 0.066), on('opp:hipR', -0.33, 0.2, 0.05), 'free', { footRot: [-20, 90] }),
  },
  B: {
    root: { p: [0, 0.15, 0.1], r: [0, -26, 0] },
    spine: [26, 0, 0], head: [18, 0, 0],
    // two hands on the arm that threatens the neck, side by side from the elbow to the wrist
    // (the arm lies on the chest there, so the lower hand presses on it from the front instead of closing round it)
    armL: arm(on('opp:forearmR', -0.1, -0.17, -0.03), undefined, 'open', { palm: [0, 0, -1], pole: [1, -0.6, 0.5], poleWorld: true }),
    armR: arm(on('opp:forearmR', -0.06, -0.06, 0.03), w(-0.34, 0.36, 0.28), 'grip'),
    legL: leg(w(0.38, 0.085, 0.7), w(0.36, 0.38, 0.44)),
    legR: leg(w(-0.38, 0.085, 0.7), w(-0.36, 0.38, 0.44)),
  },
};

const still = (id: string, name: string, p: Pair, roles: { A: string; B: string }, cue: string, details: string[], extra: Partial<TechniqueDemo['steps'][number]> = {}, attire: TechniqueDemo['attire'] = 'both'): TechniqueDemo => {
  const k = pose(p);
  return {
    id, name, kind: 'position', attire, roles, review: 'draft',
    keys: [{ t: 0, pose: k }, { t: 2, pose: k }],
    steps: [{ title: name, from: 0, to: 2, cue, details, ...extra }],
  };
};
export const POSITION_DEMOS: TechniqueDemo[] = [
  still('pos-stance', 'Standing — collar tie', STANCE, { A: 'Athlete one', B: 'Athlete two' }, 'Hips back, head up, one hand behind the neck and one controlling the elbow.',
    ['Staggered feet, weight on the balls of the feet', 'Elbows in — do not reach with straight arms', 'Forehead level with your partner’s, never looking at the mat'],
    { grips: [{ who: 'A', hand: 'R', label: 'Collar tie' }, { who: 'A', hand: 'L', label: 'Elbow control' }] }),
  still('pos-closed-guard', 'Closed guard', CLOSED_GUARD, { A: 'Bottom — guard player', B: 'Top — inside the guard' }, 'Ankles locked behind the back, knees squeezing. The bottom player breaks posture with collar and sleeve; the top player works to win it back.',
    ['Bottom: cross-collar grip and same-side sleeve', 'Top wants the opposite: hands on the torso, back straight, head over hips', 'The guard is closed only while the ankles are crossed'],
    { grips: [{ who: 'A', hand: 'R', label: 'Cross collar' }, { who: 'A', hand: 'L', label: 'Sleeve' }], highlight: { A: ['legL', 'legR'] } },
    'gi'), // collar and sleeve grips: without a gi there is nothing to hold
  still('pos-side-control', 'Side control', SIDE_CONTROL, { A: 'Top', B: 'Bottom' }, 'Chest on chest, cross-face under the head, hips low and heavy.',
    ['Top: near knee blocks the hip, far leg sprawled for base', 'Top: cross-face turns the head away', 'Bottom: frames on the hip and shoulder keep space to breathe and move'],
    { highlight: { A: ['armL'] }, contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] }),
  still('pos-mount', 'Mount', MOUNT, { A: 'Top', B: 'Bottom' }, 'Hips low, knees tight, hands light on the chest and ready to post wide.',
    ['Top: feet tucked close to the hips', 'Bottom: elbows tight, hands framing on the hips', 'Top: weight drops through the hips, not the hands'],
    { highlight: { A: ['hips'] } }),
  // on builds unlike the reference pair the defender's hands on the choking arm overlap the attacker's arms
  { ...still('pos-back-control', 'Back control', BACK_CONTROL, { A: 'On the back', B: 'Defending' }, 'Seatbelt grip — one arm over the shoulder, one under the arm — with both hooks in.',
    ['Chest glued to the back, head beside the head', 'Hooks inside the thighs, never crossed at the ankles', 'Defender: two hands on the choking arm, chin down'],
    { grips: [{ who: 'A', hand: 'R', label: 'Seatbelt — over' }, { who: 'A', hand: 'L', label: 'Seatbelt — under' }], highlight: { A: ['legL', 'legR'] } }), beingCorrected: 'On some body shapes the defender’s hands overlap the attacker’s arms.' },
];

// ---------------------------------------------------------------------------------------------
// Solo idle used for the profile avatar (dashboard, onboarding, customisation preview). Not a technique.
const PARKED = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] }, legL: { t: on('self:pelvis', 0.2, -0.5, 0.3) }, legR: { t: on('self:pelvis', -0.2, -0.5, 0.3) } });
const idle = (sink: number, sway: number) => pose({
  A: {
    // standing easy, holding the belt either side of the knot with the elbows down; the weight drifts from one leg to the other and the chest breathes
    root: { p: [sway, 0.962 - sink, 0], r: [1 + sink * 60, 7 + sway * 120, sway * -60] },
    spine: [2 - sink * 90, -2, sway * 50],
    head: [2 + sink * 60, -4 - sway * 90, 0],
    armL: { t: on('self:pelvis', 0.075, 0.06, 0.17), hand: 'fist', pole: [0.5, -0.8, -0.6] },
    armR: { t: on('self:pelvis', -0.075, 0.06, 0.17), hand: 'fist', pole: [-0.5, -0.8, -0.6] },
    legL: { t: w(0.15, 0.085, 0.045), footRot: [0, 16] },
    legR: { t: w(-0.15, 0.085, -0.045), footRot: [0, 18] },
  },
  B: PARKED,
});
export const AVATAR_IDLE: TechniqueDemo = {
  id: 'avatar-idle', name: 'Standing easy', kind: 'position', attire: 'both', solo: true, roles: { A: '', B: '' }, review: 'draft', camera: 'front',
  keys: [{ t: 0, pose: idle(0, 0) }, { t: 1.7, pose: idle(0.025, 0.012) }, { t: 3.4, pose: idle(0, 0) }],
  steps: [{ title: 'Standing easy', from: 0, to: 3.4, cue: 'Standing easy, hands on the belt.' }],
};
