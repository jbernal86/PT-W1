// Animated technique demonstrations (authored keyframes).
// Content status: written by the dev team from widely taught fundamentals. NOT reviewed by a qualified instructor.
// Keys say where hips, hands, feet, knees and elbows are; src/engine/motion.ts turns them into continuous movement.
import type { TechniqueDemo } from '../engine/demo';
import { arm, change, leg, on, pose, turn, w, type Body, type Pair } from './author';
import { BACK_CONTROL, CLOSED_GUARD, MOUNT, SIDE_CONTROL, supine } from './positions';

const keys = (...k: [number, Pair | null, string?][]): TechniqueDemo['keys'] => {
  // null = hold the previous pose
  let last = pose(k[0][1]!);
  return k.map(([t, p, label]) => { if (p) last = pose(p); return label ? { t, pose: last, label } : { t, pose: last }; });
};

// ------------------------------------------------------------------------------------------------
// 1. Side control -> mount (knee slide). The knee travels over the belly, never through it; the foot crosses last.
const SM0 = SIDE_CONTROL;
// arm under the head, hand cupping the far shoulder: it stays there until the mount is settled
const under = arm(w(0.12, 0.1, -0.6), w(-0.17, 0.16, -0.58), 'grip', { palm: [0.3, 1, 0.6] });
// free the hips: they rise over a chest that stays on the partner
const SM1 = change(SM0, {
  root: { p: [-0.43, 0.38, -0.28], r: [96.04, 92.04, 0.04] }, spine: [4, 0, 0], armL: under,
  legR: leg(w(-0.56, 0.135, 0.2), w(-0.36, 0.32, 0.2), 'ball'),
  legL: leg(w(-1.12, 0.09, -0.3), w(-0.74, 0.14, -0.26), 'ball'),
}, { head: [12, 18, 0], armR: arm(w(-0.4, 0.14, 0.02), w(-0.44, 0.09, -0.24), 'open'),
  armL: arm(on('opp:shoulderR', -0.13, 0.04, -0.05), w(0.38, 0.11, -0.33), 'open') });
// knee onto the belt line, shin low across the near hip; B stretches out, near arm pinned below the hip
const bFlat = { legL: leg(w(0.19, 0.06, 0.8)), legR: leg(w(-0.19, 0.06, 0.8)) }; // on the heels
const SM2 = change(SM1, {
  root: { p: [-0.4, 0.47, -0.14], r: [106, 101, 0] }, spine: [0, 0, 0],
  legR: leg(w(-0.32, 0.33, 0.16), w(0.08, 0.42, 0.06), 'point'),
  legL: leg(w(-1.0, 0.09, -0.24), w(-0.62, 0.14, -0.2), 'ball'),
}, {
  ...bFlat,
  armR: arm(w(-0.34, 0.07, -0.12), w(-0.4, 0.07, -0.36), 'relaxed'),
  armL: arm(on('opp:shoulderR', -0.03, -0.04, 0.07), w(0.55, 0.11, -0.44), 'open'),
});
// slide: knee heads for the far-side mat, chest stays low, foot still on the near hip
const SM3 = change(SM2, {
  root: { p: [-0.23, 0.48, -0.09], r: [128, 102, 0] }, head: [-10, -18, 0],
  legR: leg(w(-0.21, 0.37, 0.24), w(0.28, 0.26, 0.0), 'point'),
  legL: leg(w(-0.81, 0.12, 0.19), w(-0.27, 0.11, -0.15), 'ball'),
  armR: arm(w(0.44, 0.03, -0.12), w(0.42, 0.3, -0.12), 'flat', { dir: [0.3, 0, -1] }),
}, { root: { p: [0.01, 0.17, 0], r: [0, -90, 0], spin: -6 }, head: [14, 8, 0] });
// the far hand walks up past the elbow to post beside the head, out of the way of the knee
const post = arm(w(0.5, 0.03, -0.42), w(0.44, 0.3, -0.3), 'flat', { dir: [0.2, 0, -1] });
// knee lands, foot rides over the belly toward the far hip
const SM4 = change(SM3, {
  root: { p: [-0.1, 0.48, -0.06], r: [152, 102, 0] }, head: [0, -6, 0],
  legR: leg(w(0.07, 0.39, 0.19), w(0.33, 0.12, -0.12), 'point'),
  legL: leg(w(-0.36, 0.06, 0.18), w(-0.3, 0.07, -0.19), 'point'), armR: post,
});
// foot clears the far hip
const SM5 = change(SM4, {
  root: { p: [0.02, 0.45, -0.03], r: [166, 98, 0] }, head: [4, 0, 0],
  legR: leg(w(0.29, 0.22, 0.17), w(0.31, 0.08, -0.2), 'point'),
  legL: leg(w(-0.24, 0.055, 0.19), w(-0.28, 0.06, -0.21), 'point'),
}, { root: { p: [0, 0.165, 0], r: [0, -90, 0], spin: 0 }, head: [14, 0, 0] });
// low mount: head still controlled, far hand still posting
const SM6 = change(MOUNT, {
  root: { p: [0.04, 0.42, -0.02], r: [168, 90, 0] }, head: [-20, -10, 0], spine: [4, 0, 0],
  armL: under, armR: post,
}, { root: { p: [0, 0.165, 0], r: [0, -90, 0], spin: 0 }, spine: [6, 0, 0], head: [30, 0, 0], ...bFlat, armL: SM2.B.armL });
// the arm slides back out along the mat, behind the head, before the chest comes up
const SM7 = change(SM6, {
  root: { r: [172, 80, 0] }, head: [-20, 0, 0],
  armL: arm(w(-0.28, 0.05, -0.6), w(-0.42, 0.25, -0.46), 'open'),
  armR: arm(w(0.54, 0.34, -0.52), w(0.54, 0.5, -0.4), 'open'),
});
const SM8 = change(SM7, {
  root: { p: [0, 0.42, -0.02], r: [180, 44, 0] }, head: [0, 0, 0], spine: [12, 0, 0], armL: arm(w(-0.26, 0.38, -0.5), w(-0.42, 0.5, -0.38), 'open'), armR: arm(w(0.3, 0.42, -0.48), w(0.44, 0.54, -0.36), 'open'),
}, { spine: [-4, 0, 0], head: [-2, 0, 0], armL: MOUNT.B.armL });

export const SIDE_TO_MOUNT: TechniqueDemo = {
  id: 'tech-side-to-mount', name: 'Side control to mount — knee slide', techniqueId: 'side-control-to-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — advancing', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: keys([0, SM0], [0.8, null], [1.6, SM1], [2.4, SM2], [3.2, SM3], [3.9, SM4], [4.5, SM5], [5.1, SM6], [5.9, SM7], [6.5, SM8], [7.1, MOUNT], [7.8, null]),
  steps: [
    { title: 'Settle side control', from: 0, to: 0.8, cue: 'Chest heavy, cross-face in, knee tight against their near hip.', camera: 'iso', highlight: { A: ['armL', 'armR'] },
      details: ['Do not move until the hips and head are controlled'], contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] },
    { title: 'Knee to the belly line', from: 0.8, to: 2.4, cue: 'Walk the hips up and bring the near knee tight across the belt line.', camera: 'top', highlight: { A: ['legR'] },
      details: ['Keep your weight on their chest while the hips move', 'Your shin stays low so a knee cannot slip underneath'],
      arrows: [{ who: 'A', from: on('self:kneeR') }] },
    { title: 'Slide across', from: 2.4, to: 4.5, cue: 'Slide the knee to the far-side mat. Your foot is the last thing to clear the hip.', camera: 'left', highlight: { A: ['legR', 'hips'] },
      details: ['Stay chest-down while the knee travels', 'Hook the near hip with your foot until the knee lands'],
      arrows: [{ who: 'A', from: on('self:kneeR') }] },
    { title: 'Settle the mount', from: 4.5, to: 7.8, cue: 'Both knees pinched, feet tucked, hips heavy, hands ready.', camera: 'iso', highlight: { A: ['hips', 'legL', 'legR'] },
      details: ['Squeeze the knees before you sit up', 'Expect the elbow-knee escape immediately'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 2. Americana (keylock) from mount, attacking B's right arm
const AM0 = MOUNT;
// B's arm drifts away from the ribs; A leans in and takes the wrist with the same-side hand
const AM0b = change(AM0, { root: { r: [180, 42, 0] }, armL: arm(w(-0.32, 0.46, -0.48), w(-0.36, 0.56, -0.32), 'open') }, { armR: arm(w(-0.64, 0.18, -0.34), w(-0.42, 0.1, -0.36), 'open') });
const AM1 = change(AM0, {
  root: { p: [-0.08, 0.46, -0.06], r: [180, 56, 0] }, spine: [20, 0, 0], head: [8, 0, 0],
  armL: arm(on('opp:wristR', -0.038, 0.003, 0.068), w(-0.233, 0.287, -0.737), 'grip', { palm: [0, -1, 0] }),
  armR: arm(w(0.14, 0.34, -0.36), w(0.34, 0.46, -0.28), 'open'),
// a short bridge as the wrist is taken: the top rides it out and settles heavier
}, { root: { p: [0, 0.225, 0], r: [0, -98, 0] }, head: [4, -26, 0], armR: arm(w(-0.476, 0.206, -0.647), w(-0.415, 0.116, -0.432), 'open') });
// wrist pinned to the mat, elbow bent to an L, chest low, weight over the trapped arm, both knees down
const AM2 = change(AM1, {
  root: { p: [-0.135, 0.463, -0.01], r: [187.967, 72.078, 5.049] }, spine: [13.925, 2.008, 8.074], head: [-15.985, 4.003, 6.054],
  legL: leg(w(-0.351, 0.069, 0.297), w(-0.438, 0.085, -0.095), 'point'),
  legR: leg(w(0.086, 0.065, 0.313), w(0.355, 0.033, -0.222), 'point'),
  armL: arm(on('opp:wristR', 0.027, 0.022, 0.023), w(-0.236, 0.033, -0.889), 'grip', { palm: [0, -1, 0] }),
  armR: arm(w(-0.288, 0.35, -0.129), w(0.091, 0.414, -0.132), 'open'),
}, {
  root: { p: [0, 0.166, 0], r: [-3.103, -84.138, 1.281] }, spine: [-1.774, 0.902, 1.875], head: [-5.96, 14.336, 0.618],
  armR: arm(w(-0.531, 0.053, -0.659), w(-0.475, 0.055, -0.448), 'relaxed'),
});
// the free hand comes over the belly to the near side of the trapped arm, goes down beside the ribs ...
const AM3a = change(AM2, {
  legR: leg(w(-0.023, 0.073, 0.362), w(0.26, -0.001, -0.172), 'point'),
  root: { p: [-0.149, 0.453, -0.01], r: [189.03, 76.961, 8.004] },
  armR: arm(w(-0.419, 0.056, -0.223), w(-0.257, 0.197, -0.145), 'open'),
}, { armR: arm(w(-0.5, 0.045, -0.68), w(-0.49, 0.14, -0.42), 'relaxed') });
// ... and slides under the upper arm, which gives a little, while the chest settles
const AM3 = change(AM3a, {
  root: { p: [-0.159, 0.411, 0.052], r: [191.162, 81.236, 11.101] }, spine: [10.122, 7.33, 22.396], head: [-10.558, 6.517, 12.706],
  armR: arm(w(-0.41, 0.128, -0.484), w(-0.223, 0.102, -0.292), 'open', { under: 'armR' }),
}, { armR: arm(w(-0.589, 0.042, -0.641), w(-0.508, 0.092, -0.443), 'relaxed') });
// figure-four: the hand comes up from below and closes on the own wrist
const lockR = arm(on('self:wristL', -0.01, -0.112, 0.105), w(-0.281, 0.087, -0.259), 'grip', { under: 'armR' });
const AM4 = change(AM3, { armR: lockR }, { armR: arm(w(-0.508, 0.044, -0.661), w(-0.439, 0.177, -0.424), 'relaxed') });
// paint: the hand slides toward the hip, the elbow rises a little, the hand stays on the mat
const AM5 = change(AM4, {}, { armR: arm(w(-0.52, 0.04, -0.62), w(-0.52, 0.21, -0.39), 'relaxed'), head: [4, 6, 0] });
const AM6 = change(AM5, {}, { armR: arm(w(-0.52, 0.04, -0.57), w(-0.54, 0.25, -0.38), 'relaxed'), head: [2, 0, 0] });
// two clear taps on A's back with the free hand, where A and everybody else can see and feel them
const tapOff = arm(on('opp:latR', -0.06, 0.03, -0.14), w(0.46, 0.42, -0.24), 'open'), tapOn = arm(on('opp:latR', 0, 0.03, -0.02), w(0.46, 0.42, -0.24), 'open');
const AM6a = change(AM6, {}, { armL: tapOff }), AM6b = change(AM6, {}, { armL: tapOn });
// the threading hand lets go first and slides back out the way it came while the other one still rests on the wrist, then the chest comes up
const AM7 = change(AM6a, {
  armR: arm(w(-0.277, 0.126, -0.278), w(-0.075, 0.238, -0.169), 'open', { under: 'armR' }),
});
const AM7b = change(AM7, {
  root: { p: [-0.142, 0.454, 0.026], r: [186.01, 66.025, 5.005] }, spine: [12.054, -0.011, 4.008], head: [-7.844, 1.929, 1.924],
  armL: arm(w(-0.396, 0.344, -0.709), w(-0.593, 0.721, -0.37), 'open'),
  armR: arm(w(-0.306, 0.411, -0.096), w(0.039, 0.669, -0.047), 'open'),
}, { armR: arm(w(-0.52, 0.03, -0.62), w(-0.52, 0.2, -0.39), 'relaxed'), head: [-6, -6, 0], armL: MOUNT.B.armL });
const AM8 = change(MOUNT, { root: { r: [180, 44, 0] }, armL: arm(w(-0.24, 0.4, -0.46), w(-0.38, 0.52, -0.34), 'open'), armR: arm(w(0.12, 0.36, -0.34), w(0.32, 0.46, -0.26), 'open') }, { armR: AM7b.B.armR });
export const AMERICANA: TechniqueDemo = {
  id: 'tech-americana-mount', name: 'Americana from mount', techniqueId: 'americana-from-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — attacking', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: keys([0, AM0], [0.8, null], [1.3, AM0b], [1.85, AM1], [2.45, AM2], [2.65, null], [3.05, AM3a], [3.45, AM3], [4.0, AM4], [4.9, AM5], [5.6, AM6], [5.8, AM6b], [6.0, AM6a], [6.2, AM6b], [6.35, AM6a], [6.7, AM7], [7.15, AM7b], [7.7, AM8], [8.1, null]),
  steps: [
    { title: 'Stable mount', from: 0, to: 0.8, cue: 'Hips heavy, knees pinched. Wait for an arm to drift away from the ribs.', camera: 'back' },
    { title: 'Pin the wrist', from: 0.8, to: 2.4, cue: 'Drive the wrist to the mat with your same-side hand, elbow tight to the head.', camera: 'back', highlight: { A: ['armL'], B: ['armR'] },
      details: ['Use body weight, not arm strength', 'Their arm should make an “L” on the mat'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }] },
    { title: 'Figure-four', from: 2.4, to: 4, cue: 'Thread your other hand under the upper arm and grab your own wrist.', camera: 'back', highlight: { A: ['armR', 'armL'] },
      details: ['Thumbs alongside the fingers', 'Keep your head low so you cannot be bridged'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'Paint the mat', from: 4, to: 8.1, cue: 'Slide their hand toward the hip, then lift the elbow slowly. Let go on the tap.', camera: 'back', highlight: { B: ['armR'] },
      details: ['Apply slowly and release on the tap', 'The knuckles stay on the mat while the elbow rises'],
      arrows: [{ who: 'B', from: on('self:handR') }] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 3. Rear naked choke from back control
// here the defender still has a hand closed round the arm, high up: that is the hand A has to win first
const RN0 = change(BACK_CONTROL, {}, { armL: arm(on('opp:forearmR', -0.1, -0.102, 0), w(0.32, 0.36, 0.24), 'grip') });
// the under-arm hand takes B's top wrist ...
// (the hand leaves its own fist sideways, so that it does not cut through the arms on the way)
const RN0x = change(RN0, { armL: arm(w(0.23, 0.42, 0.28), w(0.37, 0.348, 0.12), 'grip', { palm: [0, 0.2, -1] }) });
const RN0a = change(RN0, { armL: arm(on('opp:wristL', 0.016, -0.055, 0.016), w(0.349, 0.36, 0.047), 'grip') }, { armL: arm(w(0.06, 0.56, 0.24), w(0.36, 0.4, 0.28), 'relaxed') });
// ... peels it forward off the arm ...
const RN0b = change(RN0a, {}, { armL: arm(w(0.013, 0.541, 0.209), w(0.341, 0.566, 0.048), 'relaxed') });
// ... and takes it down to the lap, where it stays pinned until the choke is in
const RN1 = change(RN0b, {
  root: { p: [0.02, 0.16, -0.14], r: [0, -14, 0] }, spine: [18, 0, 8],
}, {
  root: { p: [0, 0.15, 0.12], r: [0, -28, 0] }, head: [24, 0, 0],
  armL: arm(w(0.23, 0.37, 0.29), w(0.42, 0.42, 0.08), 'relaxed'),
});
// over arm travels up to the far shoulder in front of the collarbones
const RN2 = change(RN1, {
  spine: [18, 0, 8],
  armR: arm(on('opp:shoulderL', -0.113, -0.056, 0.105), on('opp:throat', -0.084, -0.096, 0.145), 'open'),
}, { head: [6, -4, 0] });
// elbow crook under the chin, hand over the back of the far shoulder
const lockHead: [number, number, number] = [5.111, 34.21, 2.51];
const crook = on('opp:throat', 0.011, -0.019, 0.032);
const RN3 = change(RN2, {
  // the head goes to the side of the choking arm, ear to ear, which leaves room for the hand behind the other head
  root: { p: [0.084, 0.161, -0.098], r: [2.56, -16.449, 0.604] }, spine: [11.548, 3.174, 0.97], head: lockHead,
  armR: arm(on('opp:shoulderL', 0.058, 0.07, -0.005), crook, 'open'),
}, {
  root: { p: [0.038, 0.097, 0.13], r: [0.176, -34.021, 1.909] }, spine: [17.743, 3.67, -1.031], head: [3.563, -10.304, 3.446],
  armR: arm(on('opp:elbowR', -0.032, 0.058, -0.013), w(-0.298, 0.407, 0.218), 'grip'),
});
// only now the free arm lets go, slips back out from under the armpit, comes up outside the shoulder and goes behind the head
const RN3a = change(RN3, { armL: arm(w(0.313, 0.499, 0.036), w(0.464, 0.333, -0.34), 'open') });
const RN3b = change(RN3a, { armL: arm(w(0.432, 0.576, -0.073), w(0.454, 0.423, -0.417), 'open') });
const RN3c = change(RN3b, { armL: arm(w(0.261, 0.889, 0.07), w(0.394, 0.722, 0.087), 'open') });
// crook in front of the throat, forearm along the far side of the neck, hand on the own biceps, the other hand behind the head
const RN4 = change(RN3c, {
  root: { p: [0.084, 0.161, -0.098], r: [2.56, -16.449, 0.604] }, spine: [11.548, 3.174, 0.97], head: lockHead,
  armR: arm(on('self:bicepL', -0.007, 0.008, 0.029), on('opp:throat', 0.011, -0.019, 0.032), 'grip'),
  armL: arm(on('opp:head', 0.043, 0.132, -0.114), w(0.396, 0.768, 0.012), 'open', { palm: [0, 0, 1] }),
}, {
  root: { p: [0.038, 0.097, 0.13], r: [0.176, -34.021, 1.909] }, spine: [17.743, 3.67, -1.031], head: [3.563, -10.304, 3.446],
  armR: arm(on('opp:forearmR', -0.012, 0.031, -0.009), w(-0.379, 0.506, 0.218), 'grip'),
  armL: arm(on('opp:forearmR', -0.075, -0.085, -0.015), w(0.371, 0.373, 0.343), 'grip'),
});
// squeeze: chest up, elbows together, hips hold
const RN6 = change(RN4, { root: { r: [2.821, -15.1, 0.317] }, spine: [9.461, 3.793, 2.138] });
// two clear taps on A's knee, in plain sight (hand off, on, off, on)
const tap = (off: number) => change(RN6, {}, { armR: arm(on('opp:kneeR', 0.007, -0.054, 0.04 + off), w(-0.46, 0.48, -0.039), 'open', { palm: [0.2, -1, 0] }) });
const RN6t = tap(0), RN7u = tap(0.09);
// the hand behind the head comes away first and that elbow opens, then the choking hand lifts off the biceps, then both arms are out
const RN7a = change(RN7u, { armL: arm(w(0.111, 1.018, 0.101), w(0.356, 0.6, -0.023), 'open') });
const RN7c = change(RN7a, { armL: arm(w(0.499, 0.979, 0.058), w(0.343, 0.61, -0.044), 'open'), armR: arm(w(0.135, 0.817, 0.072), w(-0.101, 0.581, 0.15), 'open') });
const RN7b = change(RN7c, {
  root: { r: [0, -16, 0] }, spine: [16, 8, 0],
  armR: arm(w(-0.011, 0.632, 0.339), w(-0.226, 0.812, 0.098), 'open'),
  armL: arm(w(0.178, 1.015, 0.099), w(0.362, 0.615, 0.194), 'open'),
}, { armR: arm(on('opp:pelvis', -0.24, 0.36, 0.5), w(-0.4, 0.44, 0.14), 'relaxed'), armL: arm(w(0.306, 0.475, 0.544), w(0.446, 0.461, 0.005), 'relaxed') });
const RN8 = change(RN7b, {
  spine: [18, 0, 0], head: [0, 6, 0],
  armR: arm(on('opp:shoulderR', 0.02, 0.03, 0.02), w(-0.44, 0.56, -0.06), 'open'),
  armL: arm(on('opp:shoulderL', -0.02, 0.03, 0.02), w(0.44, 0.56, -0.06), 'open'),
}, { head: [14, 0, 0] });
export const RNC: TechniqueDemo = {
  id: 'tech-rnc', level: true, name: 'Rear naked choke', techniqueId: 'rear-naked-choke', kind: 'technique', attire: 'both',
  roles: { A: 'On the back — attacking', B: 'Defending' }, review: 'draft', camera: 'front',
  keys: keys([0, RN0], [0.8, null], [1.02, RN0x], [1.28, RN0a], [1.52, RN0b], [1.95, RN1], [2.5, RN2], [3.15, RN3], [3.4, RN3a], [3.65, RN3b], [3.95, RN3c], [4.35, RN4], [4.75, null], [5.05, RN6], [5.55, RN7u], [5.75, RN6t], [5.95, RN7u], [6.15, RN6t], [6.4, RN7a], [6.65, RN7c], [7.0, RN7b], [7.6, RN8], [8.1, null]),
  steps: [
    { title: 'Seatbelt and hooks', from: 0, to: 0.8, cue: 'Chest to back, hooks in, hands locked.', camera: 'iso', grips: [{ who: 'A', hand: 'R', label: 'Over' }, { who: 'A', hand: 'L', label: 'Under' }] },
    { title: 'Clear the hand', from: 0.8, to: 1.8, cue: 'Your under-arm hand peels their top hand down before you go for the neck.', camera: 'front', highlight: { A: ['armL'], B: ['armL'] },
      details: ['Two of their hands on your choking arm is a stalemate. Win one hand first', 'Your chest stays glued to their back'], grips: [{ who: 'A', hand: 'L', label: 'Wrist' }] },
    { title: 'Elbow under the chin', from: 1.8, to: 3.2, cue: 'Slide the choking arm across until the crook of your elbow lines up with their chin.', camera: 'front', highlight: { A: ['armR'] },
      details: ['Hand reaches over the far shoulder', 'The crook of the elbow sits at the front, so the pressure goes to the sides of the neck'] },
    { title: 'Lock the figure-four', from: 3.2, to: 4.7, cue: 'Choking hand to your own biceps. The free hand slides behind their head.', camera: 'left', highlight: { A: ['armR', 'armL'] },
      details: ['Hide the second hand quickly, it is the one being attacked', 'Head tight beside theirs'], grips: [{ who: 'A', hand: 'R', label: 'Biceps' }] },
    { title: 'Finish and release', from: 4.7, to: 8.1, cue: 'Draw the elbows together and expand the chest. Release the instant they tap.', camera: 'front', highlight: { A: ['armR', 'armL', 'torso'] },
      details: ['It works in seconds: let go with both arms on the tap', 'Never crank across the jaw or face in training'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 4. Scissor sweep from closed guard. B falls toward +X, the side of the controlled right sleeve.
// the sleeve is already pulled off the hip, up toward A's chest; B's other hand waits on the thigh
// one place on the collar for the whole exchange: a second one, however near, would be letting go and gripping again
const collar = on('opp:collarR', 0.016, -0.06, 0.077);
const SS0 = change(CLOSED_GUARD, { armR: arm(collar, w(-0.3, 0.2, -0.22), 'fist') }, {
  armR: arm(w(0.16, 0.48, -0.1), w(0.42, 0.44, 0.12), 'relaxed'),
  armL: arm(on('self:thighL', 0.03, -0.26, 0.09), w(-0.5, 0.48, 0.3), 'open'),
});
const grips = (elbowR = w(-0.3, 0.26, -0.16)): Pick<Body, 'armL' | 'armR'> => ({
  armR: arm(collar, elbowR, 'fist'),
  armL: arm(on('opp:sleeveR', 0, 0, 0), w(0.28, 0.16, -0.22), 'grip', { palm: [0, -1, 0] }),
});
// ankles uncross, the left leg swings out around B's knee
const SS0b = change(SS0, {
  root: { p: [-0.06, 0.18, -0.03], r: [-8, -90, 0], spin: 16 },
  legL: leg(w(0.56, 0.42, 0.44), w(0.36, 0.48, 0.24), 'flex'),
  legR: leg(w(-0.42, 0.42, 0.6), w(-0.34, 0.5, 0.28), 'flex'),
  // B's hand comes off the thigh before the leg swings out through there
}, { armL: arm(w(-0.3, 0.74, 0.14), w(-0.56, 0.62, 0.36), 'open') });
// open the guard, foot on the mat, hips escape out to the side: the body now lies at an angle to the partner
const SS1 = change(SS0, {
  ...grips(), root: { p: [-0.14, 0.19, -0.1], r: [-18, -88, 0], spin: 42 }, spine: [34, 0, 0], head: [16, 0, 0],
  legL: leg(w(0.46, 0.085, 0.22), w(0.32, 0.4, 0.04)),
  legR: leg(w(-0.42, 0.3, 0.52), w(-0.24, 0.56, 0.24), 'flex'),
  // B's hand comes off the thigh before the shin arrives there
}, { root: { p: [0, 0.41, 0.51], r: [180, 40, 0] }, spine: [20, 0, 0], head: [-18, 0, 0], armL: arm(w(-0.14, 0.72, 0.1), w(-0.42, 0.66, 0.26), 'open') });
// shin across the belt line, knee toward the far shoulder; the other leg flat on the mat along the outside of the knee
const shinAcross = leg(on('opp:hipL', 0.08, -0.01, 0.07), w(0.24, 0.68, 0.12), 'flex');
const SS2 = change(SS1, {
  root: { p: [-0.18, 0.2, -0.05], r: [-24, -88, 0], spin: 62 }, spine: [34, 0, 0],
  legR: shinAcross,
  legL: leg(w(0.48, 0.05, 0.46), w(0.36, 0.05, 0.12), 'flex'),
}, { root: { p: [0, 0.42, 0.52], r: [180, 30, 0] }, spine: [14, 0, 0], head: [-14, 0, 0] });
// B lets go to post: the hand lifts over the shin
const SS2b = change(SS2, {}, { armL: arm(w(-0.24, 0.62, 0.02), w(-0.42, 0.52, 0.18), 'relaxed') });
// pull: weight comes forward onto the shin
const SS3 = change(SS2, {
  root: { p: [-0.18, 0.2, -0.1], r: [-24, -88, 0], spin: 66 }, spine: [26, 0, 0], head: [10, 0, 0],
  // the bottom leg closes in on the outside of the knee it is about to take
  legL: leg(w(0.48, 0.05, 0.46), w(0.36, 0.05, 0.12), 'flex'),
}, {
  root: { p: [0.02, 0.46, 0.43], r: [180, 46, 6] }, spine: [14, 0, 0], head: [-20, 0, 0],
  armL: arm(w(-0.34, 0.1, -0.12), w(-0.36, 0.36, 0.0), 'open'), // reaches for the mat, too late
  armR: arm(w(0.27, 0.41, -0.17), w(0.42, 0.43, 0.05), 'relaxed'),
});
// the chop pushes the post knee in, and the body starts to tip with it
const SS3b = change(SS3, {
  root: { p: [-0.12, 0.205, -0.12], r: [6, -82, 0], spin: 62 }, spine: [34, 0, 0],
  legL: leg(w(0.18, 0.1, 0.43), w(0.27, 0.07, 0.02), 'flex'),
}, {
  root: { p: [0.09, 0.5, 0.46], r: [180, 56, 20] },
  armL: arm(w(-0.2, 0.42, -0.26), w(-0.26, 0.6, 0.02), 'open'),
  legR: leg(w(0.08, 0.1, 0.76), w(0.13, 0.08, 0.36)),
  legL: leg(w(-0.16, 0.12, 0.78), w(-0.3, 0.16, 0.4)),
});
// scissor: top leg kicks across, bottom leg chops the knee
const SS4 = change(SS3, {
  root: { p: [-0.02, 0.22, -0.1], r: [16, -72, 0], spin: 52 }, spine: [46, 0, 0],
  // the knee drives over to the far side: the top blade
  legR: leg(on('opp:hipL', -0.002, -0.075, -0.003), w(0.62, 0.4, 0.14), 'flex'),
  legL: leg(w(-0.2, 0.08, 0.4), w(0.08, 0.05, 0.02), 'flex'),
  armR: grips(w(0.2, 0.7, -0.2)).armR, // the collar elbow goes over the top leg
  armL: arm(on('opp:sleeveR', 0, 0, 0), w(0.15, 0.415, -0.106), 'grip'),
}, {
  root: { p: [0.15, 0.461, 0.482], r: [180, 42, 36] },
  // the free arm is thrown over the top as the balance goes
  armL: arm(w(-0.02, 0.8, -0.08), w(-0.06, 0.82, 0.16), 'open'),
  armR: arm(w(0.52, 0.2, -0.12), w(0.42, 0.18, -0.03), 'relaxed'),
  legL: leg(w(-0.16, 0.3, 0.84), w(-0.18, 0.44, 0.44)),
  legR: leg(w(-0.04, 0.18, 0.84), w(-0.16, 0.26, 0.42)),
});
// the bottom leg folds back in, clear of B's thigh
const SS4b = change(SS4, {
  root: { p: [0.09, 0.27, -0.04], r: [30, -20, 0], spin: 20 }, spine: [38, -18, 0],
  legL: leg(w(0.278, 0.11, 0.193), w(0.393, 0.395, -0.19), 'flex'),
  armL: arm(on('opp:sleeveR', 0, 0, 0), w(0.3, 0.5, -0.3), 'grip'), // the sleeve stays held: B cannot post on that hand
  // the top leg stays across the hip and rides over it, knee outside the collar arm
  legR: leg(w(0.2, 0.44, 0.56), w(0.64, 0.42, 0.28), 'flex'),
}, {
  root: { p: [0.32, 0.31, 0.43], r: [188, 26, 60] }, armL: arm(w(0.44, 0.92, 0.2), w(0.3, 0.84, 0.36), 'open'), armR: arm(w(0.62, 0.25, -0.26), w(0.48, 0.22, -0.12), 'relaxed'),
  legL: leg(w(-0.16, 0.26, 0.76), w(-0.02, 0.38, 0.4)), legR: leg(w(-0.08, 0.07, 0.76), w(-0.04, 0.07, 0.34)),
});
const SS4c = change(SS4b, {
  root: { p: [0.14, 0.29, -0.04], r: [42, -2, 0], spin: 10 }, spine: [38, -24, 0],
  legL: leg(w(0.135, 0.106, 0.153), w(0.313, 0.191, -0.03), 'flex'),
  // the collar elbow comes round in front as A follows: without this the forearm whips across on large bodies
  armR: arm(collar, w(0.3, 0.76, -0.1), 'fist'),
}, { root: { p: [0.37, 0.28, 0.42], r: [191, 18, 70] } });
// B is on the side, A has come up off the hand over the bottom knee and follows
const SS5 = change(SS4, {
  root: { p: [0.2, 0.33, -0.03], r: [64, 18, 0], spin: 0 }, spine: [40, 0, 0], head: [-14, 0, 0],
  // B is down and can no longer post: now the sleeve hand goes to the mat to come up on
  armL: arm(w(0.52, 0.03, -0.44), w(0.5, 0.3, -0.4), 'flat', { dir: [0.6, 0, -1] }),
  legR: leg(w(0.36, 0.14, 0.68), w(0.7, 0.42, 0.44), 'flex'),
  legL: leg(w(0.1, 0.02, 0.1), w(0.21, 0.17, 0.18), 'point'),
  armR: arm(collar, w(0.462, 0.709, 0.094), 'fist'),
}, {
  root: { p: [0.44, 0.24, 0.4], r: [196, 8, 82] }, spine: [8, 0, 0], head: [0, 0, 0],
  armL: arm(w(0.92, 0.7, 0.44), w(0.78, 0.62, 0.5), 'open'),
  armR: arm(w(0.6, 0.2, -0.16), w(0.73, 0.1, 0.0), 'relaxed'),
  legL: leg(w(-0.12, 0.22, 0.62), w(0.1, 0.36, 0.36)),
  legR: leg(w(-0.18, 0.08, 0.58), w(0.06, 0.07, 0.3)),
});
// over the top on the knees
const SS7: Pair = {
  A: { ...turn(MOUNT.A, -90, 0.62, 0.36), ...grips(w(0.9, 0.5, 0.7)), legR: leg(w(0.42, 0.055, 0.59), w(0.83, 0.06, 0.64), 'point', { bend: w(0.83, 0.06, 0.66) }) },
  // B's free arm lands beside the head, clear of the knee that comes down there
  B: { ...turn(MOUNT.B, -90, 0.62, 0.36), armR: arm(w(0.9, 0.3, 0.06), w(0.86, 0.12, 0.06), 'relaxed'), armL: arm(w(1.32, 0.09, 0.76), w(1.08, 0.06, 0.93), 'relaxed') },
};
const SS6 = change(SS7, {
  root: { p: [0.5, 0.5, 0.2], r: [70, 34, 0] },
  legR: leg(w(0.52, 0.3, 0.66), w(0.86, 0.3, 0.62), 'point'),
  legL: leg(w(0.3, 0.06, 0.16), w(0.7, 0.08, 0.05), 'point'),
}, {
  root: { p: [0.6, 0.18, 0.37], r: [270, -84, 0], spin: -24 },
  armL: arm(w(1.3, 0.3, 0.8), w(1.08, 0.16, 0.9), 'open'),
});
// the knee is put out wide on the way down, so that it does not come down on the partner
const SS6b = change(SS7, { legR: leg(w(0.42, 0.08, 0.66), w(0.9, 0.06, 0.8), 'point', { bend: w(0.9, 0.06, 0.8) }) });
export const SCISSOR_SWEEP: TechniqueDemo = {
  id: 'tech-scissor-sweep', name: 'Scissor sweep', techniqueId: 'scissor-sweep', kind: 'technique', attire: 'gi',
  roles: { A: 'Bottom — sweeping', B: 'Top — in the guard' }, review: 'draft', camera: 'iso',
  keys: keys([0, SS0], [0.8, null], [1.3, SS0b], [1.9, SS1], [2.7, SS2], [3.05, SS2b], [3.6, SS3], [3.95, SS3b], [4.3, SS4], [4.7, SS4b], [4.95, SS4c], [5.3, SS5], [5.95, SS6], [6.35, SS6b], [6.75, SS7], [7.6, null]),
  steps: [
    // from the side: a camera behind the bottom player's head filled the frame with it and hid the guard
    { title: 'Grips in closed guard', from: 0, to: 0.8, cue: 'Cross-collar grip and the same-side sleeve. The sleeve side is the side they will fall to.', camera: 'left',
      grips: [{ who: 'A', hand: 'R', label: 'Cross collar' }, { who: 'A', hand: 'L', label: 'Sleeve' }] },
    { title: 'Open, hip out, shin across', from: 0.8, to: 2.6, cue: 'Open the guard, turn onto your hip and lay your shin across the belt line. Bottom leg flat beside their knee.', camera: 'right', highlight: { A: ['legR', 'legL'] },
      details: ['Knee of the top leg points at their far shoulder', 'Bottom leg is flat on the mat against the outside of their knee'] },
    { title: 'Load their weight', from: 2.6, to: 3.5, cue: 'Pull with both grips so their weight comes forward onto your shin.', camera: 'left', highlight: { A: ['armL', 'armR'] },
      details: ['If their weight stays back, the sweep will not work — pull first'],
      arrows: [{ who: 'B', from: on('self:sternum') }] },
    { title: 'Scissor', from: 3.5, to: 5, cue: 'Top knee drives across them while the bottom leg chops back under their knees: the legs work like scissor blades.', camera: 'right', highlight: { A: ['legR', 'legL'] },
      arrows: [{ who: 'A', from: on('self:footL') }, { who: 'A', from: on('self:kneeR') }] },
    { title: 'Come up to mount', from: 5, to: 7.6, cue: 'Follow them over with the collar in hand, landing with your knees wide and hips heavy.', camera: 'iso', highlight: { A: ['hips'] },
      details: ['Hold the sleeve until they can no longer post on that hand', 'Then put your free hand on the mat and come up on it'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 5. Hip escape (shrimp) — solo fundamental movement
const guardArms = { armL: { t: on('self:spine2', 0.13, 0.1, 0.3), hand: 'relaxed' as const }, armR: { t: on('self:spine2', -0.13, 0.1, 0.3), hand: 'relaxed' as const } };
const SH_B = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] } });
const SH0: Pair = { A: supine({ ...guardArms, head: [-4, 0, 0] }), B: SH_B };
const SH1: Pair = {
  A: supine({
    root: { p: [0, 0.2, 0], r: [0, -90, 0], spin: 55 }, spine: [10, 0, 0], head: [16, 0, 0],
    armL: { t: on('self:spine2', 0.0, 0.16, 0.36), hand: 'open', palm: [0, 0, 1] }, armR: { t: on('self:spine2', 0.02, -0.12, 0.4), hand: 'open', palm: [0, 0, 1] },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [-0.2, 1, 0.2], poleWorld: true },
    legL: { t: w(0.14, 0.06, 0.74), pole: [1, 0.15, 0.2], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
// the hips go straight back and the body folds around them: the shoulders stay close to where they were
const SH2: Pair = {
  A: supine({
    root: { p: [-0.38, 0.2, -0.06], r: [-34, -90, 0], spin: 78 }, spine: [40, 0, 0], head: [14, 0, 0],
    armL: { t: on('self:spine2', 0.1, 0.38, 0.36), hand: 'open' }, armR: { t: on('self:spine2', -0.06, 0.2, 0.42), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [0.3, 1, -0.1], poleWorld: true },
    legL: { t: w(0.12, 0.07, 0.16), pole: [1, 0.2, -0.4], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
// coming back: the lower shoulder stays on the mat and the planted foot stays planted while the free knee comes in first
const SH2b: Pair = {
  A: supine({
    root: { p: [-0.4, 0.185, -0.08], r: [-18, -90, 0], spin: 46 }, spine: [10, 0, 0], head: [8, 0, 0],
    armL: { t: on('self:spine2', 0.06, 0.1, 0.36), hand: 'open' }, armR: { t: on('self:spine2', -0.08, 0.14, 0.4), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [0.05, 1, 0], poleWorld: true },
    legL: { t: w(0.1, 0.085, 0.5), pole: [0.4, 1, 0], poleWorld: true },
  }), B: SH_B,
};
// then the feet step across one after the other, never both at once
const SH2c: Pair = {
  A: supine({
    root: { p: [-0.38, 0.17, -0.09], r: [-6, -90, 0], spin: 14 }, spine: [2, 0, 0], head: [0, 0, 0], ...guardArms,
    legR: { t: w(-0.54, 0.085, 0.54) }, legL: { t: w(0.1, 0.085, 0.5) },
  }), B: SH_B,
};
const SH3: Pair = {
  A: supine({ ...guardArms, root: { p: [-0.36, 0.165, -0.1], r: [0, -90, 0] }, head: [-4, 0, 0], legL: { t: w(-0.16, 0.085, 0.56) }, legR: { t: w(-0.56, 0.085, 0.56) } }),
  B: SH_B,
};
export const SHRIMP: TechniqueDemo = {
  id: 'tech-hip-escape', name: 'Hip escape (shrimp)', techniqueId: 'hip-escape', kind: 'technique', attire: 'both', solo: true,
  roles: { A: 'Solo drill', B: '' }, review: 'draft', camera: 'iso',
  keys: keys([0, SH0], [0.6, null], [1.6, SH1], [1.75, null], [2.5, SH2], [2.7, null], [3.25, SH2b], [3.8, SH2c], [4.35, SH3], [4.8, null]),
  steps: [
    { title: 'Guard posture', from: 0, to: 0.6, cue: 'On your back, knees up, elbows in, hands up.', camera: 'iso' },
    { title: 'Turn and plant', from: 0.6, to: 1.6, cue: 'Turn onto one hip and plant the top foot close to your seat.', camera: 'iso', highlight: { A: ['legR'] },
      details: ['You are on your side, never flat', 'Hands frame as if pushing a partner’s hip and shoulder'] },
    { title: 'Drive the hips back', from: 1.6, to: 2.6, cue: 'Push off the planted foot and shoot your hips away. The foot stays where it is.', camera: 'top', highlight: { A: ['hips', 'legR'] },
      details: ['Hips travel back and toward your head', 'Finish folded, knees and elbows close together'],
      arrows: [{ who: 'A', from: on('self:pelvis') }] },
    { title: 'Recover guard', from: 2.6, to: 4.8, cue: 'Bring the knees back between you and your partner and square up.', camera: 'iso', highlight: { A: ['legL', 'legR'] },
      details: ['Repeat on the other side — use Mirror to see it'] },
  ],
};

export const TECHNIQUE_DEMOS: TechniqueDemo[] = [SHRIMP, SIDE_TO_MOUNT, AMERICANA, RNC, SCISSOR_SWEEP];
