// Core positions. Authored by the dev team from widely taught fundamentals — NOT yet reviewed by a qualified instructor.
// World: metres, Y up. A supine athlete lies with the head toward −Z and the feet toward +Z; their right side is −X.
import type { TechniqueDemo } from '../engine/demo';
import { arm, leg, on, pose, supine, w, type Pair } from './author';
export { supine };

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
    root: { p: [-0.064, 0.17, 0.038], r: [3.117, -90, 0] },
    spine: [19.222, 0, 0], head: [28.744, 0, 0],
    // right hand deep in B's right collar across the body, left hand on B's right sleeve
    armR: arm(on('opp:collarR', -0.062, -0.049, 0.01), w(-0.064, 0.353, -0.538), 'fist'),
    armL: arm(on('opp:sleeveR', 0, 0, 0.006), w(0.445, 0.199, -0.085), 'grip'),
    // thighs clamp the waist, the shins come round behind and the ankles cross at the small of the back, at belt height
    legL: leg(on('opp:beltBack', 0.015, 0.014, -0.058), w(0.554, 0.371, 0.169), 'point', { footRot: [10.908, -58.311] }),
    legR: leg(on('opp:beltBack', 0.005, -0.048, -0.079), w(-0.364, 0.161, 0.416), 'point', { footRot: [-61.715, 42.606] }),
  }),
  B: {
    root: { p: [-0.057, 0.422, 0.429], r: [180, 49.496, 0] },
    spine: [22.368, 0, 0], head: [-14.515, 0, 0],
    armL: arm(on('opp:beltFront', -0.128, -0.118, 0.014), w(-0.34, 0.329, 0.147), 'open', { palm: [0, -1, 0] }),
    armR: arm(on('opp:beltFront', 0.12, -0.028, 0.02), w(0.389, 0.372, 0.03), 'open', { palm: [0, -1, 0] }),
    legL: leg(w(-0.157, 0.055, 0.72), w(-0.264, 0.05, 0.3)),
    legR: leg(w(0.157, 0.055, 0.72), w(0.264, 0.05, 0.3)),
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
    root: { p: [0.009, 0.15, -0.111], r: [3.476, -15.272, 0] },
    spine: [30.086, -0.808, -0.523], head: [5.076, 33.88, 2.893],
    // seatbelt: the right (choking) arm comes over the right shoulder, the left goes under the left armpit, and the under
    // hand closes on the over hand on the partner's chest. The head is beside theirs on the over-arm side
    armR: arm(on('opp:sternum', 0.181, -0.042, 0.062), w(-0.227, 0.64, 0.153), 'fist', { palm: [0, 0, -1] }),
    armL: arm(on('opp:sternum', 0.045, -0.074, 0.08), w(0.312, 0.358, -0.053), 'grip', { palm: [0, 0.2, -1] }),
    // hooks: each leg comes round the outside of that hip, the shin crosses over the thigh and the foot turns down inside it.
    // The feet stay apart, one inside each thigh: never crossed, never resting on the belly
    legL: leg(on('opp:thighL', -0.107, -0.231, 0.064), on('opp:hipL', 0.247, 0.206, -0.01), 'free', { footRot: [-31.938, 76.523] }),
    legR: leg(on('opp:thighR', 0.107, -0.231, 0.064), on('opp:hipR', -0.247, 0.206, -0.01), 'free', { footRot: [-31.938, 76.523] }),
  },
  B: {
    root: { p: [0, 0.15, 0.081], r: [-0.762, -37.525, 0] },
    spine: [26, 0.139, 0], head: [21.565, 45.87, -17.792],
    // two hands on the arm that threatens the neck, one nearer the elbow and one nearer the wrist
    armL: arm(on('opp:forearmR', -0.217, -0.102, 0.025), w(0.656, 0.4, 0.455), 'grip'),
    armR: arm(on('opp:forearmR', -0.061, -0.03, -0.043), w(-0.467, 0.272, 0.224), 'grip'),
    legL: leg(w(0.325, 0.084, 0.692), w(0.392, 0.355, 0.335)),
    legR: leg(w(-0.325, 0.084, 0.692), w(-0.392, 0.355, 0.335)),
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
    'gi'), // gi: collar and sleeve grips need one
  still('pos-side-control', 'Side control', SIDE_CONTROL, { A: 'Top', B: 'Bottom' }, 'Chest on chest, cross-face under the head, hips low and heavy.',
    ['Top: near knee blocks the hip, far leg sprawled for base', 'Top: cross-face turns the head away', 'Bottom: frames on the hip and shoulder keep space to breathe and move'],
    { highlight: { A: ['armL'] }, contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] }),
  still('pos-mount', 'Mount', MOUNT, { A: 'Top', B: 'Bottom' }, 'Hips low, knees tight, hands light on the chest and ready to post wide.',
    ['Top: feet tucked close to the hips', 'Bottom: elbows tight, hands framing on the hips', 'Top: weight drops through the hips, not the hands'],
    { highlight: { A: ['hips'] } }),
  still('pos-back-control', 'Back control', BACK_CONTROL, { A: 'On the back', B: 'Defending' }, 'Seatbelt grip — one arm over the shoulder, one under the arm — with both hooks in.',
    ['Chest glued to the back, head beside the head', 'Hooks inside the thighs, never crossed at the ankles', 'Defender: two hands on the choking arm, chin down'],
    { grips: [{ who: 'A', hand: 'R', label: 'Seatbelt — over' }, { who: 'A', hand: 'L', label: 'Seatbelt — under' }], highlight: { A: ['legL', 'legR'] } }),
];

export { AVATAR_IDLE } from './idle';
