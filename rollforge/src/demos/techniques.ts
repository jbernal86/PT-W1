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
// free the hips: weight goes onto the hands and the far foot, hips rise
const SM1 = change(SM0, {
  root: { p: [-0.42, 0.42, -0.2], r: [98, 60, 0] }, spine: [12, 0, 0],
  legR: leg(w(-0.5, 0.1, 0.2), w(-0.34, 0.34, 0.24), 'ball'),
  legL: leg(w(-1.12, 0.09, -0.3), w(-0.74, 0.18, -0.26), 'ball'),
}, { head: [12, 18, 0] });
// knee onto the belt line, shin low across the near hip; B stretches out, near arm pinned below the hip
const bFlat = { legL: leg(w(0.19, 0.085, 0.8)), legR: leg(w(-0.19, 0.085, 0.8)) };
const SM2 = change(SM1, {
  root: { p: [-0.33, 0.47, -0.16], r: [108, 56, 0] },
  legR: leg(w(-0.32, 0.33, 0.14), w(0.08, 0.42, 0.04), 'point'),
  legL: leg(w(-1.0, 0.09, -0.24), w(-0.62, 0.14, -0.2), 'ball'),
}, {
  ...bFlat,
  armR: arm(w(-0.4, 0.12, 0.02), w(-0.4, 0.08, -0.24), 'open'),
  armL: arm(w(0.36, 0.34, -0.42), w(0.42, 0.14, -0.3), 'open'),
});
// the hip hand has done its work: it pins the far shoulder
const post = arm(on('opp:shoulderL', 0.0, 0.0, 0.075), w(0.4, 0.4, -0.4), 'open');
// slide: knee heads for the far-side mat, chest stays low, foot still on the near hip
const SM3 = change(SM2, {
  root: { p: [-0.14, 0.48, -0.14], r: [130, 50, 0] }, head: [-10, -18, 0],
  legR: leg(w(-0.21, 0.37, 0.2), w(0.28, 0.26, -0.06), 'point'),
  legL: leg(w(-0.72, 0.07, -0.02), w(-0.38, 0.08, -0.22), 'ball'),
}, { root: { p: [0.01, 0.17, 0], r: [0, -90, 0], spin: -6 }, head: [14, 8, 0] });
// knee lands, foot rides over the belly toward the far hip
const SM4 = change(SM3, {
  root: { p: [-0.02, 0.49, -0.12], r: [156, 44, 0] }, head: [0, -6, 0],
  legR: leg(w(0.07, 0.39, 0.15), w(0.35, 0.12, -0.2), 'point'),
  legL: leg(w(-0.36, 0.06, 0.12), w(-0.31, 0.08, -0.28), 'point'), armR: post,
});
// foot clears the far hip
const SM5 = change(SM4, {
  root: { p: [0, 0.475, -0.1], r: [172, 42, 0] }, head: [4, 0, 0],
  legR: leg(w(0.29, 0.22, 0.1), w(0.34, 0.08, -0.3), 'point'),
  legL: leg(w(-0.22, 0.055, 0.1), w(-0.3, 0.08, -0.31), 'point'),
}, { root: { p: [0, 0.165, 0], r: [0, -90, 0], spin: 0 }, head: [14, 0, 0] });
// low mount: head still controlled, far hand still posting
const SM6 = change(MOUNT, {
  root: { p: [0, 0.45, -0.1], r: [180, 60, 0] }, head: [-14, 0, 0],
  armL: SM0.A.armL, armR: post,
}, { root: { p: [0, 0.165, 0], r: [0, -90, 0], spin: 0 }, head: [30, 0, 0], ...bFlat });
// the arm slides out from under the head before the chest comes up
const SM7 = change(SM6, {
  root: { r: [180, 54, 0] },
  armL: arm(w(-0.34, 0.05, -0.6), w(-0.42, 0.3, -0.5), 'open'), armR: MOUNT.A.armR,
});
const SM8 = change(SM7, { root: { r: [180, 34, 0] }, armL: arm(w(-0.26, 0.38, -0.52), w(-0.42, 0.5, -0.4), 'open') }, { head: [18, 0, 0] });

export const SIDE_TO_MOUNT: TechniqueDemo = {
  id: 'tech-side-to-mount', name: 'Side control to mount — knee slide', techniqueId: 'side-control-to-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — advancing', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: keys([0, SM0], [0.8, null], [1.6, SM1], [2.4, SM2], [3.2, SM3], [3.9, SM4], [4.5, SM5], [5.1, SM6], [5.8, SM7], [6.3, SM8], [6.9, MOUNT], [7.6, null]),
  steps: [
    { title: 'Settle side control', from: 0, to: 0.8, cue: 'Chest heavy, cross-face in, far hip blocked.', camera: 'iso', highlight: { A: ['armL', 'armR'] },
      details: ['Do not move until the hips and head are controlled'], contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] },
    { title: 'Knee to the belly line', from: 0.8, to: 2.4, cue: 'Walk the hips up and bring the near knee tight across the belt line.', camera: 'top', highlight: { A: ['legR'] },
      details: ['Keep the far hip blocked with your hand', 'Your shin stays low so a knee cannot slip underneath'],
      arrows: [{ who: 'A', from: on('self:kneeR'), to: on('opp:beltFront', 0, 0, 0.06), lift: 0.12 }] },
    { title: 'Slide across', from: 2.4, to: 4.5, cue: 'Slide the knee to the far-side mat. Your foot is the last thing to clear the hip.', camera: 'left', highlight: { A: ['legR', 'hips'] },
      details: ['Stay chest-down while the knee travels', 'Hook the near hip with your foot until the knee lands'],
      arrows: [{ who: 'A', from: on('self:kneeR'), to: on('opp:hipL', 0.12, 0, -0.1), lift: 0.16 }] },
    { title: 'Settle the mount', from: 4.5, to: 7.6, cue: 'Both knees pinched, feet tucked, hips heavy, hands ready.', camera: 'iso', highlight: { A: ['hips', 'legL', 'legR'] },
      details: ['Squeeze the knees before you sit up', 'Expect the elbow-knee escape immediately'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 2. Americana (keylock) from mount, attacking B's right arm
const AM0 = MOUNT;
// B's arm drifts away from the ribs; A leans in and takes the wrist with the same-side hand
const AM0b = change(AM0, { root: { r: [180, 38, 0] }, armL: arm(w(-0.32, 0.46, -0.48), w(-0.36, 0.56, -0.36), 'open') }, { armR: arm(w(-0.44, 0.3, -0.5), w(-0.42, 0.12, -0.4), 'open') });
const AM1 = change(AM0, {
  root: { p: [-0.02, 0.45, -0.12], r: [180, 48, 0] }, spine: [20, 0, 0], head: [8, 0, 0],
  armL: arm(on('opp:wristR', 0, 0.03, 0.02), w(-0.36, 0.42, -0.5), 'grip', { palm: [0, -1, 0] }),
}, { head: [12, -14, 0], armR: arm(w(-0.46, 0.2, -0.62), w(-0.42, 0.1, -0.42), 'open') });
// wrist pinned to the mat, elbow bent to an L, chest low, weight over the trapped arm
const AM2 = change(AM1, {
  root: { p: [-0.08, 0.42, -0.08], r: [182, 66, 0] }, spine: [16, 0, 6], head: [-14, 0, 0],
  armL: arm(on('opp:wristR', 0, 0.03, 0.02), w(-0.24, 0.24, -0.72), 'grip', { palm: [0, -1, 0] }),
  armR: arm(w(-0.27, 0.32, -0.16), w(0.02, 0.48, -0.22), 'open'),
}, { armR: arm(w(-0.49, 0.05, -0.7), w(-0.46, 0.15, -0.44), 'relaxed') });
// free hand threads under the upper arm from the hip side, elbow down by the ribs
const AM3 = change(AM2, {
  root: { p: [-0.23, 0.42, -0.02], r: [190, 76, 0] }, spine: [8, 0, 10], head: [-20, 0, 0],
  armR: arm(w(-0.4, 0.045, -0.5), w(-0.3, 0.12, -0.28), 'open'),
});
// figure-four: own wrist
const AM4 = change(AM3, {
  armR: arm(on('self:wristL', 0, 0, -0.01), w(-0.3, 0.12, -0.3), 'grip'),
});
// paint: the hand slides toward the hip past the elbow line, the elbow rises a little, the hand stays on the mat
const AM5 = change(AM4, {}, { armR: arm(w(-0.55, 0.05, -0.56), w(-0.47, 0.13, -0.38), 'relaxed'), head: [6, -20, 0] });
const AM6 = change(AM5, {}, { armR: arm(w(-0.55, 0.05, -0.44), w(-0.44, 0.2, -0.36), 'relaxed'), head: [2, -24, 0] });
// tap, both hands off
const AM7 = change(AM6, {
  root: { p: [-0.06, 0.44, -0.08], r: [182, 56, 0] }, spine: [16, 0, 0], head: [0, 0, 0],
  armL: arm(w(-0.34, 0.3, -0.72), w(-0.38, 0.44, -0.52), 'open'),
  armR: arm(w(-0.34, 0.28, -0.16), w(-0.1, 0.46, -0.2), 'open'),
}, { armR: arm(w(-0.5, 0.05, -0.6), w(-0.46, 0.09, -0.4), 'relaxed'), head: [10, -10, 0] });
export const AMERICANA: TechniqueDemo = {
  id: 'tech-americana-mount', name: 'Americana from mount', techniqueId: 'americana-from-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — attacking', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: keys([0, AM0], [0.8, null], [1.2, AM0b], [1.7, AM1], [2.4, AM2], [3.2, AM3], [4.0, AM4], [4.8, AM5], [5.6, AM6], [6.0, null], [6.8, AM7], [7.4, null]),
  steps: [
    { title: 'Stable mount', from: 0, to: 0.8, cue: 'Hips heavy, knees pinched. Wait for an arm to drift away from the ribs.', camera: 'iso' },
    { title: 'Pin the wrist', from: 0.8, to: 2.4, cue: 'Drive the wrist to the mat with your same-side hand, elbow tight to the head.', camera: 'top', highlight: { A: ['armL'], B: ['armR'] },
      details: ['Use body weight, not arm strength', 'Their arm should make an “L” on the mat'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }] },
    { title: 'Figure-four', from: 2.4, to: 4, cue: 'Thread your other hand under the upper arm and grab your own wrist.', camera: 'top', highlight: { A: ['armR', 'armL'] },
      details: ['Thumbs alongside the fingers', 'Keep your head low so you cannot be bridged'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'Paint the mat', from: 4, to: 7.4, cue: 'Slide their hand toward the hip, then lift the elbow slowly.', camera: 'right', highlight: { B: ['armR'] },
      details: ['Apply slowly and release on the tap', 'The knuckles stay on the mat while the elbow rises'],
      arrows: [{ who: 'B', from: on('self:handR'), to: on('self:handR', 0, -0.2, 0), lift: 0.02 }, { who: 'B', from: on('self:elbowR'), to: on('self:elbowR', 0, 0, 0.2), lift: 0.03 }] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 3. Rear naked choke from back control
const RN0 = BACK_CONTROL;
// under-arm hand strips B's top hand down
const RN1 = change(RN0, {
  root: { p: [0.02, 0.165, -0.2], r: [0, -16, 0] }, spine: [18, 0, 10],
  armL: arm(on('opp:wristL', 0, 0.02, 0.03), w(0.34, 0.36, 0.06), 'grip'),
}, {
  root: { p: [0, 0.15, 0.14], r: [0, -28, 0] }, head: [10, 0, 0],
  armL: arm(w(0.15, 0.4, 0.3), w(0.34, 0.36, 0.2), 'relaxed'),
  armR: arm(on('opp:wristR', -0.03, -0.03, 0.06), w(-0.34, 0.36, 0.24), 'grip'),
});
// over arm travels up to the far shoulder in front of the collarbones
const RN2 = change(RN1, {
  spine: [18, 0, 18],
  armR: arm(on('opp:shoulderL', -0.05, 0.02, 0.08), on('opp:throat', -0.1, -0.05, 0.08), 'open'),
}, { head: [-8, 0, 0] });
// elbow crook under the chin, hand over the back of the far shoulder
const RN3 = change(RN2, {
  root: { p: [0.03, 0.17, -0.16], r: [0, -14, 0] }, spine: [18, 0, 26], head: [6, -6, -6],
  armR: arm(on('opp:shoulderL', 0.0, 0.07, -0.06), on('opp:throat', 0, -0.01, 0.06), 'open'),
  armL: arm(w(0.44, 0.5, 0.08), w(0.42, 0.42, -0.14), 'relaxed'),
}, {
  root: { p: [0, 0.15, 0.16], r: [0, -32, 0] }, head: [0, 0, 0],
  armR: arm(on('opp:elbowR', 0, -0.03, 0.08), w(-0.3, 0.42, 0.24), 'grip'),
});
// free arm comes up outside the shoulder: choking hand takes its biceps
const RN3b = change(RN3, { armL: arm(w(0.24, 0.94, 0.04), w(0.36, 0.72, 0.04), 'open') });
const RN4 = change(RN3b, { armR: arm(on('self:bicepL', 0, 0.01, 0.0), on('opp:throat', 0, -0.01, 0.06), 'grip') });
// second hand slides behind the head
const RN5 = change(RN4, {
  armL: arm(on('opp:nape', 0.0, 0.14, -0.03), w(0.34, 0.74, 0.04), 'open', { palm: [0, 0, 1] }),
  head: [12, -10, -6],
});
// squeeze: elbows together, chest expands, hips hold
const RN6 = change(RN5, { root: { r: [0, -20, 0] }, spine: [10, 0, 26] }, { root: { r: [0, -36, 0] }, head: [4, 0, 0] });
// tap, then both arms open at once
const RN6b = change(RN6, {}, { armR: arm(w(-0.3, 0.5, 0.32), w(-0.38, 0.42, 0.14), 'open') });
const RN7 = change(RN6b, {}, { armR: arm(on('opp:kneeR', 0.02, 0.05, 0.05), w(-0.34, 0.52, 0.22), 'open') });
const RN7b = change(RN7, {
  armR: arm(w(-0.06, 0.64, 0.34), w(-0.26, 0.7, 0.16), 'open'),
  armL: arm(w(0.32, 0.86, 0.16), w(0.4, 0.68, 0.04), 'open'),
});
const RN8 = change(RN7b, {
  root: { r: [0, -16, 0] }, spine: [18, 0, 8], head: [0, 0, 0],
  armR: arm(w(-0.3, 0.56, 0.24), w(-0.4, 0.5, 0.02), 'open'),
  armL: arm(w(0.36, 0.6, 0.22), w(0.44, 0.5, 0.0), 'open'),
}, { head: [14, 0, 0], armL: arm(w(0.14, 0.34, 0.36), w(0.34, 0.34, 0.24), 'relaxed') });
export const RNC: TechniqueDemo = {
  id: 'tech-rnc', level: true, name: 'Rear naked choke', techniqueId: 'rear-naked-choke', kind: 'technique', attire: 'both',
  roles: { A: 'On the back — attacking', B: 'Defending' }, review: 'draft', camera: 'front',
  keys: keys([0, RN0], [0.8, null], [1.6, RN1], [2.4, RN2], [3.2, RN3], [3.8, RN3b], [4.3, RN4], [4.9, RN5], [5.5, RN6], [5.95, RN6b], [6.35, RN7], [6.7, null], [7.2, RN7b], [7.8, RN8], [8.4, null]),
  steps: [
    { title: 'Seatbelt and hooks', from: 0, to: 0.8, cue: 'Chest to back, hooks in, hands locked.', camera: 'iso', grips: [{ who: 'A', hand: 'R', label: 'Over' }, { who: 'A', hand: 'L', label: 'Under' }] },
    { title: 'Clear the hand', from: 0.8, to: 1.6, cue: 'Your under-arm hand peels their top hand down before you go for the neck.', camera: 'front', highlight: { A: ['armL'], B: ['armL'] },
      details: ['Two of their hands on your choking arm is a stalemate. Win one hand first', 'Your chest stays glued to their back'], grips: [{ who: 'A', hand: 'L', label: 'Wrist' }] },
    { title: 'Elbow under the chin', from: 1.6, to: 3.2, cue: 'Slide the choking arm across until your elbow points straight down from their chin.', camera: 'front', highlight: { A: ['armR'] },
      details: ['Hand reaches over the far shoulder', 'The crook of the elbow sits at the front, so the pressure goes to the sides of the neck'] },
    { title: 'Lock the figure-four', from: 3.2, to: 4.9, cue: 'Choking hand to your own biceps. The free hand slides behind their head.', camera: 'left', highlight: { A: ['armR', 'armL'] },
      details: ['Hide the second hand quickly, it is the one being attacked', 'Head tight beside theirs'], grips: [{ who: 'A', hand: 'R', label: 'Biceps' }] },
    { title: 'Finish and release', from: 4.9, to: 8.4, cue: 'Draw the elbows together and expand the chest. Release the instant they tap.', camera: 'front', highlight: { A: ['armR', 'armL', 'torso'] },
      details: ['It works in seconds: let go with both arms on the tap', 'Never crank across the jaw or face in training'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 4. Scissor sweep from closed guard. B falls toward +X, the side of the controlled right sleeve.
const SS0 = CLOSED_GUARD;
const grips = (elbowR = w(-0.3, 0.26, -0.16)): Pick<Body, 'armL' | 'armR'> => ({
  armR: arm(on('opp:lapelR', 0.02, 0.02, 0.02), elbowR, 'grip'),
  armL: arm(on('opp:sleeveR', 0, 0, 0), w(0.36, 0.2, -0.16), 'grip'),
});
// ankles uncross, the left leg swings out around B's knee
const SS0b = change(SS0, {
  root: { p: [-0.06, 0.18, -0.03], r: [0, -90, 0], spin: 12 },
  legL: leg(w(0.56, 0.42, 0.44), w(0.36, 0.48, 0.24), 'flex'),
  legR: leg(w(-0.42, 0.42, 0.6), w(-0.34, 0.5, 0.28), 'flex'),
});
// open the guard, foot on the mat, hips escape to the side
const SS1 = change(SS0, {
  ...grips(), root: { p: [-0.13, 0.19, -0.1], r: [0, -88, 0], spin: 34 }, spine: [30, 0, 0], head: [20, 0, 0],
  legL: leg(w(0.46, 0.085, 0.24), w(0.3, 0.38, 0.06)),
  legR: leg(w(-0.36, 0.16, 0.62), w(-0.28, 0.44, 0.24), 'flex'),
}, { root: { p: [0, 0.4, 0.5], r: [180, 36, 0] }, spine: [20, 0, 0] });
// shin across the belt line, bottom leg flat beside the knee
const SS2 = change(SS1, {
  root: { p: [-0.2, 0.2, -0.12], r: [0, -88, 0], spin: 60 }, spine: [32, 0, 0],
  legR: leg(on('opp:hipL', 0.08, -0.02, 0.06), w(0.06, 0.48, 0.18), 'flex'),
  legL: leg(w(0.6, 0.055, 0.38), w(0.33, 0.07, 0.03), 'flex'),
}, { root: { r: [180, 42, 0] } });
// B lets go to post: the hand lifts over the shin
const SS2b = change(SS2, {}, { armL: arm(w(-0.18, 0.64, -0.06), w(-0.34, 0.66, 0.12), 'open') });
// pull: weight comes forward onto the shin
const SS3 = change(SS2, {
  root: { p: [-0.18, 0.2, -0.16], r: [0, -88, 0], spin: 64 }, spine: [26, 0, 0], head: [10, 0, 0],
}, {
  root: { p: [0.02, 0.46, 0.4], r: [180, 58, 6] }, spine: [14, 0, 0], head: [-20, 0, 0],
  armL: arm(w(-0.34, 0.03, -0.12), w(-0.36, 0.36, 0.0), 'flat', { dir: [-0.3, 0, -1] }),
  armR: arm(w(0.26, 0.4, -0.16), w(0.4, 0.42, 0.06), 'relaxed'),
});
// the post knee is chopped out first, the hips follow
const SS3b = change(SS3, {
  root: { p: [-0.12, 0.205, -0.12], r: [6, -82, 0], spin: 62 }, spine: [30, 0, 0],
  legL: leg(w(0.52, 0.055, 0.42), w(0.33, 0.07, 0.0), 'flex'),
}, {
  root: { p: [0.09, 0.5, 0.46], r: [180, 56, 20] },
  armL: arm(w(-0.2, 0.42, -0.26), w(-0.26, 0.6, 0.02), 'open'),
  legR: leg(w(0.08, 0.1, 0.78), w(0.13, 0.09, 0.32)),
  legL: leg(w(-0.16, 0.12, 0.78), w(-0.3, 0.16, 0.4)),
});
// scissor: top leg kicks across, bottom leg chops the knee
const SS4 = change(SS3, {
  root: { p: [-0.06, 0.21, -0.08], r: [12, -76, 0], spin: 60 }, spine: [34, 0, 0],
  legR: leg(on('opp:hipL', 0.08, -0.02, 0.06), w(0.28, 0.5, 0.12), 'flex'),
  legL: leg(w(0.42, 0.055, 0.5), w(0.29, 0.07, 0.07), 'flex'),
}, {
  root: { p: [0.18, 0.43, 0.45], r: [180, 42, 36] },
  armL: arm(on('opp:shoulderR', -0.02, 0.06, 0.06), w(-0.1, 0.72, 0.1), 'open'),
  armR: arm(w(0.44, 0.24, -0.06), w(0.56, 0.3, 0.12), 'relaxed'),
  legL: leg(w(-0.16, 0.24, 0.84), w(-0.14, 0.34, 0.42)),
  legR: leg(w(-0.02, 0.07, 0.84), w(-0.06, 0.07, 0.41)),
});
// the bottom leg folds back in, clear of B's thigh
const SS4b = change(SS4, {
  root: { p: [0.08, 0.28, -0.05], r: [40, -26, 0], spin: 22 }, spine: [30, 0, 0],
  legL: leg(w(0.34, 0.11, 0.18), w(0.38, 0.24, -0.12), 'flex'),
}, {
  root: { p: [0.32, 0.31, 0.43], r: [188, 26, 60] },
  legL: leg(w(-0.16, 0.26, 0.76), w(-0.02, 0.38, 0.4)), legR: leg(w(-0.08, 0.07, 0.76), w(-0.04, 0.07, 0.34)),
});
// B is on the side, A comes up over the bottom knee and follows
const SS5 = change(SS4, {
  root: { p: [0.14, 0.34, -0.06], r: [58, 8, 0], spin: 0 }, spine: [28, 0, 0], head: [-6, 0, 0],
  legR: leg(w(0.44, 0.5, 0.42), w(0.32, 0.62, 0.14), 'flex'),
  legL: leg(w(-0.04, 0.06, -0.08), w(0.36, 0.07, 0.04), 'point'),
}, {
  root: { p: [0.44, 0.24, 0.4], r: [196, 8, 82] }, spine: [8, 0, 0], head: [0, 0, 0],
  armL: arm(on('opp:shoulderR', -0.02, 0.04, 0.07), w(0.6, 0.62, 0.2), 'open'),
  armR: arm(w(0.5, 0.2, -0.02), w(0.72, 0.1, 0.1), 'relaxed'),
  legL: leg(w(-0.12, 0.22, 0.62), w(0.1, 0.36, 0.36)),
  legR: leg(w(-0.18, 0.08, 0.58), w(0.06, 0.07, 0.3)),
});
// over the top on the knees
const SS7: Pair = {
  A: { ...turn(MOUNT.A, -90, 0.62, 0.36), ...grips(w(0.9, 0.5, 0.7)) },
  B: { ...turn(MOUNT.B, -90, 0.62, 0.36), armR: arm(w(0.9, 0.3, 0.06), w(0.86, 0.12, 0.06), 'relaxed') },
};
const SS6 = change(SS7, {
  root: { p: [0.5, 0.5, 0.2], r: [70, 34, 0] },
  legR: leg(w(0.52, 0.3, 0.66), w(0.86, 0.3, 0.62), 'point'),
  legL: leg(w(0.3, 0.06, 0.16), w(0.7, 0.08, 0.05), 'point'),
}, {
  root: { p: [0.6, 0.18, 0.37], r: [270, -84, 0], spin: -24 },
  armL: arm(w(1.02, 0.46, 0.82), w(1.16, 0.3, 0.84), 'open'),
});
export const SCISSOR_SWEEP: TechniqueDemo = {
  id: 'tech-scissor-sweep', name: 'Scissor sweep', techniqueId: 'scissor-sweep', kind: 'technique', attire: 'gi',
  roles: { A: 'Bottom — sweeping', B: 'Top — in the guard' }, review: 'draft', camera: 'iso',
  keys: keys([0, SS0], [0.8, null], [1.3, SS0b], [1.9, SS1], [2.7, SS2], [3.05, SS2b], [3.55, SS3], [3.9, SS3b], [4.25, SS4], [4.7, SS4b], [5.2, SS5], [5.9, SS6], [6.7, SS7], [7.6, null]),
  steps: [
    { title: 'Grips in closed guard', from: 0, to: 0.8, cue: 'Cross-collar grip and the same-side sleeve. The sleeve side is the side they will fall to.', camera: 'iso',
      grips: [{ who: 'A', hand: 'R', label: 'Cross collar' }, { who: 'A', hand: 'L', label: 'Sleeve' }] },
    { title: 'Open, hip out, shin across', from: 0.8, to: 2.6, cue: 'Open the guard, turn onto your hip and lay your shin across the belt line. Bottom leg flat beside their knee.', camera: 'top', highlight: { A: ['legR', 'legL'] },
      details: ['Knee of the top leg points at their far shoulder', 'Bottom leg is on the mat, calf touching their knee'] },
    { title: 'Load their weight', from: 2.6, to: 3.5, cue: 'Pull with both grips so their weight comes forward onto your shin.', camera: 'left', highlight: { A: ['armL', 'armR'] },
      details: ['If their weight stays back, the sweep will not work — pull first'],
      arrows: [{ who: 'B', from: on('self:sternum'), to: on('self:sternum', 0, 0, 0.28), lift: 0.1 }] },
    { title: 'Scissor', from: 3.5, to: 5, cue: 'Top leg kicks across, bottom leg chops back — the legs move like scissor blades.', camera: 'top', highlight: { A: ['legR', 'legL'] },
      arrows: [{ who: 'A', from: on('self:footL'), to: on('self:footL', -0.3, 0, 0), lift: 0.05 }, { who: 'A', from: on('self:kneeR'), to: on('self:kneeR', 0.3, 0, 0), lift: 0.08 }] },
    { title: 'Come up to mount', from: 5, to: 7.6, cue: 'Keep the grips and follow them over, landing with your knees wide and hips heavy.', camera: 'iso', highlight: { A: ['hips'] },
      details: ['Do not let go of the sleeve until you are settled'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 5. Hip escape (shrimp) — solo fundamental movement
const guardArms = { armL: { t: on('self:spine2', 0.13, 0.1, 0.3), hand: 'relaxed' as const }, armR: { t: on('self:spine2', -0.13, 0.1, 0.3), hand: 'relaxed' as const } };
const SH_B = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] } });
const SH0: Pair = { A: supine({ ...guardArms, head: [18, 0, 0] }), B: SH_B };
const SH1: Pair = {
  A: supine({
    root: { p: [0, 0.2, 0], r: [0, -90, 0], spin: 55 }, spine: [10, 0, 0], head: [16, 0, 0],
    armL: { t: on('self:spine2', 0.06, 0.02, 0.4), hand: 'open' }, armR: { t: on('self:spine2', -0.06, 0.1, 0.44), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [-0.2, 1, 0.2], poleWorld: true },
    legL: { t: w(0.14, 0.06, 0.74), pole: [1, 0.15, 0.2], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
const SH2: Pair = {
  A: supine({
    root: { p: [-0.3, 0.2, -0.24], r: [0, -90, 0], spin: 78 }, spine: [34, 0, 0], head: [22, 0, 0],
    armL: { t: on('self:spine2', 0.1, -0.16, 0.42), hand: 'open' }, armR: { t: on('self:spine2', -0.02, -0.1, 0.48), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [0.3, 1, -0.1], poleWorld: true },
    legL: { t: w(0.12, 0.07, 0.16), pole: [1, 0.2, -0.4], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
const SH3: Pair = {
  A: supine({ ...guardArms, root: { p: [-0.3, 0.165, -0.3], r: [0, -90, 0] }, head: [18, 0, 0], legL: { t: w(-0.1, 0.085, 0.36) }, legR: { t: w(-0.5, 0.085, 0.36) } }),
  B: SH_B,
};
export const SHRIMP: TechniqueDemo = {
  id: 'tech-hip-escape', name: 'Hip escape (shrimp)', techniqueId: 'hip-escape', kind: 'technique', attire: 'both', solo: true,
  roles: { A: 'Solo drill', B: '' }, review: 'draft', camera: 'iso',
  keys: keys([0, SH0], [0.6, null], [1.6, SH1], [2.6, SH2], [3.8, SH3], [4.6, null]),
  steps: [
    { title: 'Guard posture', from: 0, to: 0.6, cue: 'On your back, knees up, elbows in, hands up.', camera: 'iso' },
    { title: 'Turn and plant', from: 0.6, to: 1.6, cue: 'Turn onto one hip and plant the top foot close to your seat.', camera: 'iso', highlight: { A: ['legR'] },
      details: ['You are on your side, never flat', 'Hands frame as if pushing a partner’s hip and shoulder'] },
    { title: 'Drive the hips back', from: 1.6, to: 2.6, cue: 'Push off the planted foot and shoot your hips away. The foot stays where it is.', camera: 'top', highlight: { A: ['hips', 'legR'] },
      details: ['Hips travel back and toward your head', 'Finish folded, knees and elbows close together'],
      arrows: [{ who: 'A', from: on('self:pelvis'), to: on('self:pelvis', 0, 0.2, -0.28), lift: 0.04 }] },
    { title: 'Recover guard', from: 2.6, to: 4.6, cue: 'Bring the knees back between you and your partner and square up.', camera: 'iso', highlight: { A: ['legL', 'legR'] },
      details: ['Repeat on the other side — use Mirror to see it'] },
  ],
};

export const TECHNIQUE_DEMOS: TechniqueDemo[] = [SHRIMP, SIDE_TO_MOUNT, AMERICANA, RNC, SCISSOR_SWEEP];
