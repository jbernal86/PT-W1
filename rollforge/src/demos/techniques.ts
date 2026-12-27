// Animated technique demonstrations (authored keyframes).
// Content status: written by the dev team from widely taught fundamentals. NOT reviewed by a qualified instructor.
import type { TechniqueDemo } from '../engine/demo';
import type { AthletePose, PairPose } from '../engine/pose';
import { BACK_CONTROL, CLOSED_GUARD, MOUNT, SIDE_CONTROL, on, supine, w } from './positions';

type AP = Partial<Omit<AthletePose, 'root'>> & { root?: Partial<AthletePose['root']> };
export const mod = (base: PairPose, A: AP = {}, B: AP = {}): PairPose => ({
  A: { ...base.A, ...A, root: { ...base.A.root, ...A.root } } as AthletePose,
  B: { ...base.B, ...B, root: { ...base.B.root, ...B.root } } as AthletePose,
});

// ------------------------------------------------------------------------------------------------
// 1. Side control -> mount (knee slide)
const SM0 = SIDE_CONTROL;
const SM1 = mod(SM0, {
  root: { p: [-0.25, 0.36, -0.2], r: [100, 62, 0] },
  legR: { t: w(-0.36, 0.15, 0.16), pole: [1, 0.6, 0.1], poleWorld: true, foot: 'free' },
  legL: { t: w(-0.96, 0.09, -0.22), pole: [0.2, -1, 0], poleWorld: true, foot: 'ball' },
});
const SM2 = mod(SM1, {
  root: { a: 'opp:spine1', p: [-0.05, 0.0, 0.32], r: [140, 46, 0] },
  spine: [12, 0, 0],
  legR: { t: on('opp:pelvis', -0.02, -0.14, 0.12), pole: [1, -0.25, -0.6], poleWorld: true, foot: 'free' },
  legL: { t: w(-0.44, 0.06, 0.2), pole: [-0.4, -0.6, -0.8], poleWorld: true },
  armL: { t: on('opp:sternum', 0.1, 0.08, 0.03), hand: 'open', palm: [0, -1, 0], pole: [0.8, 0.1, -0.5] },
  armR: { t: on('opp:sternum', -0.1, 0.08, 0.03), hand: 'open', palm: [0, -1, 0], pole: [-0.8, 0.1, -0.5] },
});
const SM3: PairPose = {
  A: { ...MOUNT.A, legL: { ...MOUNT.A.legL, pole: [-0.5, -0.5, -1], poleWorld: true }, legR: { ...MOUNT.A.legR, pole: [0.5, -0.5, -1], poleWorld: true } },
  B: MOUNT.B,
};

export const SIDE_TO_MOUNT: TechniqueDemo = {
  id: 'tech-side-to-mount', name: 'Side control to mount — knee slide', techniqueId: 'side-control-to-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — advancing', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: [{ t: 0, pose: SM0 }, { t: 0.8, pose: SM0 }, { t: 2.2, pose: SM1 }, { t: 3.8, pose: SM2 }, { t: 5.0, pose: SM3 }, { t: 6.0, pose: SM3 }],
  steps: [
    { title: 'Settle side control', from: 0, to: 0.8, cue: 'Chest heavy, cross-face in, far hip blocked.', camera: 'iso', highlight: { A: ['armL', 'armR'] },
      details: ['Do not move until the hips and head are controlled'], contacts: [{ who: 'A', at: on('self:spine2', 0, 0.05, 0.12), label: 'Chest pressure' }] },
    { title: 'Knee to the belly line', from: 0.8, to: 2.2, cue: 'Walk the hips up and bring the near knee tight across the belt line.', camera: 'top', highlight: { A: ['legR'] },
      details: ['Keep the far hip blocked with your hand', 'Your shin stays low so a knee cannot slip underneath'],
      arrows: [{ who: 'A', from: on('self:kneeR'), to: on('opp:beltFront', 0, 0, 0.06), lift: 0.12 }] },
    { title: 'Slide across', from: 2.2, to: 3.8, cue: 'Slide the knee to the far-side mat. Your foot is the last thing to clear the hip.', camera: 'left', highlight: { A: ['legR', 'hips'] },
      details: ['Stay chest-down while the knee travels', 'Hook the near hip with your foot until the knee lands'],
      arrows: [{ who: 'A', from: on('self:kneeR'), to: on('opp:hipL', 0.12, 0, -0.1), lift: 0.16 }] },
    { title: 'Settle the mount', from: 3.8, to: 6.0, cue: 'Both knees pinched, feet tucked, hips heavy, hands ready.', camera: 'iso', highlight: { A: ['hips', 'legL', 'legR'] },
      details: ['Squeeze the knees before you sit up', 'Expect the elbow-knee escape immediately'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 2. Americana (keylock) from mount, attacking B's right arm
const AM0 = mod(MOUNT, {}, { armR: { ...MOUNT.B.armR, pole: [-1, 0.3, 0.2], poleWorld: true } });
const AM1 = mod(AM0, {
  root: { r: [180, 50, 0] }, spine: [22, 0, 0], head: [16, 10, 0],
  armL: { t: on('opp:wristR', 0, 0.0, 0.02), hand: 'grip', palm: [0, -1, 0], pole: [0.6, 0.5, -0.6] },
  armR: { t: on('opp:sternum', -0.1, 0.04, 0.025), hand: 'open', palm: [0, -1, 0], pole: [-0.8, 0.1, -0.5] },
}, {
  head: [10, -20, 0],
  armR: { t: w(-0.5, 0.05, -0.7), hand: 'relaxed', pole: [-1, 0.25, 0.45], poleWorld: true },
});
const AM2 = mod(AM1, {
  root: { p: [-0.05, 0.02, 0.29], r: [180, 60, 0] }, spine: [26, 0, 10],
  armR: { t: on('self:wristL', 0, 0, 0), hand: 'grip', pole: [0.1, -1, 0.6], poleWorld: true },
});
const AM3 = mod(AM2, {}, {
  armR: { t: w(-0.52, 0.05, -0.5), hand: 'relaxed', pole: [-1, 0.75, 0.3], poleWorld: true },
  head: [4, -25, 0],
});
export const AMERICANA: TechniqueDemo = {
  id: 'tech-americana-mount', name: 'Americana from mount', techniqueId: 'americana-from-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — attacking', B: 'Bottom' }, review: 'draft', camera: 'iso',
  keys: [{ t: 0, pose: AM0 }, { t: 0.8, pose: AM0 }, { t: 2.2, pose: AM1 }, { t: 3.6, pose: AM2 }, { t: 5.0, pose: AM3 }, { t: 6.0, pose: AM3 }],
  steps: [
    { title: 'Stable mount', from: 0, to: 0.8, cue: 'Hips heavy, knees pinched. Wait for an arm to drift away from the ribs.', camera: 'iso' },
    { title: 'Pin the wrist', from: 0.8, to: 2.2, cue: 'Drive the wrist to the mat with your same-side hand, elbow tight to the head.', camera: 'top', highlight: { A: ['armL'], B: ['armR'] },
      details: ['Use body weight, not arm strength', 'Their arm should make an “L” on the mat'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }] },
    { title: 'Figure-four', from: 2.2, to: 3.6, cue: 'Thread your other hand under the upper arm and grab your own wrist.', camera: 'top', highlight: { A: ['armR', 'armL'] },
      details: ['Thumbs alongside the fingers', 'Keep your head low so you cannot be bridged'], grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'Paint the mat', from: 3.6, to: 6.0, cue: 'Slide their hand toward the hip, then lift the elbow slowly.', camera: 'right', highlight: { B: ['armR'] },
      details: ['Apply slowly and release on the tap', 'The knuckles stay on the mat while the elbow rises'],
      arrows: [{ who: 'B', from: on('self:handR'), to: on('self:handR', 0, -0.2, 0), lift: 0.02 }, { who: 'B', from: on('self:elbowR'), to: on('self:elbowR', 0, 0, 0.2), lift: 0.03 }] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 3. Rear naked choke from back control
const RN0 = BACK_CONTROL;
const RN1 = mod(RN0, {
  armR: { t: on('opp:shoulderL', -0.05, 0.02, -0.03), hand: 'grip', pole: [0.15, 0.2, 1], poleWorld: true },
  root: { p: [0, 0.16, -0.17] },
  head: [12, 24, 0],
}, { head: [24, 0, 0] });
const RN2 = mod(RN1, {
  armR: { t: on('self:bicepL', 0, 0, 0), hand: 'grip', pole: [0.15, 0.2, 1], poleWorld: true },
  armL: { t: on('opp:nape', -0.02, 0.09, -0.03), hand: 'open', pole: [0.8, -0.7, -0.2], poleWorld: true, palm: [0, 0, 1] },
}, {
  armL: { t: on('opp:elbowR', 0, 0, 0.04), hand: 'grip', pole: [0.8, -0.6, 0] },
  armR: { t: on('opp:wristR', 0, 0.06, 0.03), hand: 'grip', pole: [-0.8, -0.6, 0] },
});
const RN3 = mod(RN2, { root: { r: [0, -26, 0] }, spine: [12, 0, 0], head: [16, 28, 0] }, { root: { r: [0, -32, 0] }, spine: [20, 0, 0], head: [10, 0, 0] });
const RN4 = mod(RN3, {}, { armR: { t: on('opp:kneeR', 0, 0.02, 0.03), hand: 'open', pole: [-0.8, -0.6, 0] } });
export const RNC: TechniqueDemo = {
  id: 'tech-rnc', name: 'Rear naked choke', techniqueId: 'rear-naked-choke', kind: 'technique', attire: 'both',
  roles: { A: 'On the back — attacking', B: 'Defending' }, review: 'draft', camera: 'front',
  keys: [{ t: 0, pose: RN0 }, { t: 0.8, pose: RN0 }, { t: 2.2, pose: RN1 }, { t: 3.6, pose: RN2 }, { t: 4.8, pose: RN3 }, { t: 5.4, pose: RN4 }, { t: 6.2, pose: RN4 }],
  steps: [
    { title: 'Seatbelt and hooks', from: 0, to: 0.8, cue: 'Chest to back, hooks in, hands locked.', camera: 'iso', grips: [{ who: 'A', hand: 'R', label: 'Over' }, { who: 'A', hand: 'L', label: 'Under' }] },
    { title: 'Elbow under the chin', from: 0.8, to: 2.2, cue: 'Slide the choking arm across until your elbow points straight down from their chin.', camera: 'front', highlight: { A: ['armR'] },
      details: ['Hand reaches the far shoulder', 'The crook of the elbow sits on the windpipe line, pressure goes to the sides of the neck'] },
    { title: 'Lock the figure-four', from: 2.2, to: 3.6, cue: 'Choking hand to your own bicep. Free hand slides behind their head.', camera: 'left', highlight: { A: ['armR', 'armL'] },
      details: ['Hide the second hand quickly — it is the one being attacked', 'Head tight beside theirs'], grips: [{ who: 'A', hand: 'R', label: 'Bicep' }] },
    { title: 'Finish', from: 3.6, to: 6.2, cue: 'Squeeze the elbows together and expand the chest. Release the instant they tap.', camera: 'front', highlight: { A: ['armR', 'armL', 'torso'] },
      details: ['A blood choke works in seconds — release immediately on the tap', 'Never crank across the jaw or face in training'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 4. Scissor sweep from closed guard (sweeping toward B's controlled right sleeve)
const SS0 = CLOSED_GUARD;
const SS1 = mod(SS0, {
  root: { p: [-0.1, 0.2, 0.04], r: [0, -90, 0], spin: 60 }, spine: [10, 0, 0], head: [18, 0, 0],
  legR: { t: on('opp:hipL', 0.03, 0.03, 0.08), pole: [0.9, 0.55, -0.2], poleWorld: true, foot: 'flex' },
  legL: { t: w(0.37, 0.06, 0.42), pole: [1, 0.1, -0.3], poleWorld: true, foot: 'flex' },
  armL: { t: on('opp:sleeveR', 0, 0, 0), hand: 'grip', pole: [0.4, 1, 0.2], poleWorld: true },
}, { root: { p: [0, 0.4, 0.48] } });
const SS2 = mod(SS1, { root: { p: [-0.13, 0.2, 0.0], r: [0, -90, 0], spin: 70 } }, {
  root: { p: [0.05, 0.43, 0.36], r: [180, 46, 8] }, spine: [18, 0, 0],
  armR: { t: on('opp:spine2', 0.2, 0.02, 0.2), hand: 'relaxed', pole: [1, -0.2, 0.2], poleWorld: true },
  legL: { t: w(-0.15, 0.055, 0.63), pole: [-0.4, -0.4, -1], poleWorld: true },
  legR: { t: w(0.15, 0.055, 0.63), pole: [0.4, -0.4, -1], poleWorld: true },
});
const SS3 = mod(SS2, {
  root: { p: [0.24, 0.33, 0.22], r: [60, -24, 0], spin: 30 }, spine: [18, 0, 0],
  legR: { t: on('opp:hipL', 0.03, 0.03, 0.08), pole: [0.6, 0.8, -0.2], poleWorld: true, foot: 'flex' },
  legL: { t: w(0.04, 0.06, 0.5), pole: [1, 0.1, -0.3], poleWorld: true, foot: 'flex' },
}, {
  root: { p: [0.4, 0.32, 0.4], r: [180, 30, 72] }, spine: [10, 0, 0], head: [0, 0, 0],
  armL: { t: on('self:spine2', 0.2, -0.05, 0.35), hand: 'open' },
  armR: { t: on('opp:spine2', 0.24, -0.06, 0.3), hand: 'relaxed', pole: [1, 0.2, 0.2], poleWorld: true },
  legR: { t: w(0.2, 0.06, 0.7), pole: [1, 1, -0.3], poleWorld: true },
  legL: { t: w(-0.05, 0.3, 0.78), pole: [0.2, 0.8, -0.6], poleWorld: true, foot: 'free' },
});
const SS4: PairPose = {
  A: {
    ...MOUNT.A,
    root: { a: 'opp:spine1', p: [0, 0.0, 0.3], r: [90, 30, 0] },
    armR: SS0.A.armR, armL: SS0.A.armL,
    legL: { ...MOUNT.A.legL, pole: [1, -0.5, -0.5], poleWorld: true },
    legR: { ...MOUNT.A.legR, pole: [1, -0.5, 0.5], poleWorld: true },
  },
  B: supine({
    root: { p: [0.64, 0.165, 0.36], r: [-90, -90, 0] },
    armL: { t: on('opp:hipR', 0, 0.03, 0.04), hand: 'open', pole: [0.8, -0.5, 0.1] },
    armR: { t: on('self:spine2', -0.3, 0.02, 0.2), hand: 'relaxed', pole: [0, 1, 0.3], poleWorld: true },
    legL: { t: w(-0.02, 0.085, 0.56), pole: [0, 1, 0], poleWorld: true },
    legR: { t: w(-0.02, 0.085, 0.16), pole: [0, 1, 0], poleWorld: true },
  }),
};
export const SCISSOR_SWEEP: TechniqueDemo = {
  id: 'tech-scissor-sweep', name: 'Scissor sweep', techniqueId: 'scissor-sweep', kind: 'technique', attire: 'gi',
  roles: { A: 'Bottom — sweeping', B: 'Top — in the guard' }, review: 'draft', camera: 'iso',
  keys: [{ t: 0, pose: SS0 }, { t: 0.8, pose: SS0 }, { t: 2.2, pose: SS1 }, { t: 3.4, pose: SS2 }, { t: 4.3, pose: SS3, ease: 'in' }, { t: 5.4, pose: SS4, ease: 'out' }, { t: 6.4, pose: SS4 }],
  steps: [
    { title: 'Grips in closed guard', from: 0, to: 0.8, cue: 'Cross-collar grip and the same-side sleeve. The sleeve side is the side they will fall to.', camera: 'iso',
      grips: [{ who: 'A', hand: 'R', label: 'Cross collar' }, { who: 'A', hand: 'L', label: 'Sleeve' }] },
    { title: 'Open, hip out, shin across', from: 0.8, to: 2.2, cue: 'Open the guard, turn onto your hip and lay your shin across the belt line. Bottom leg flat beside their knee.', camera: 'top', highlight: { A: ['legR', 'legL'] },
      details: ['Knee of the top leg points at their far shoulder', 'Bottom leg is on the mat, calf touching their knee'] },
    { title: 'Load their weight', from: 2.2, to: 3.4, cue: 'Pull with both grips so their weight comes forward onto your shin.', camera: 'left', highlight: { A: ['armL', 'armR'] },
      details: ['If their weight stays back, the sweep will not work — pull first'],
      arrows: [{ who: 'B', from: on('self:sternum'), to: on('self:sternum', 0, 0, 0.28), lift: 0.1 }] },
    { title: 'Scissor', from: 3.4, to: 4.3, cue: 'Top leg kicks across, bottom leg chops back — the legs move like scissor blades.', camera: 'top', highlight: { A: ['legR', 'legL'] },
      arrows: [{ who: 'A', from: on('self:footL'), to: on('self:footL', -0.3, 0, 0), lift: 0.05 }] },
    { title: 'Come up to mount', from: 4.3, to: 6.4, cue: 'Keep the grips and follow them over, landing with your knees wide and hips heavy.', camera: 'iso', highlight: { A: ['hips'] },
      details: ['Do not let go of the sleeve until you are settled'] },
  ],
};

// ------------------------------------------------------------------------------------------------
// 5. Hip escape (shrimp) — solo fundamental movement
const guardArms = { armL: { t: on('self:spine2', 0.13, 0.1, 0.3), hand: 'relaxed' as const }, armR: { t: on('self:spine2', -0.13, 0.1, 0.3), hand: 'relaxed' as const } };
const SH_B: AthletePose = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] } });
const SH0: PairPose = { A: supine({ ...guardArms, head: [18, 0, 0] }), B: SH_B };
const SH1: PairPose = {
  A: supine({
    root: { p: [0, 0.2, 0], r: [0, -90, 0], spin: 55 }, spine: [10, 0, 0], head: [16, 0, 0],
    armL: { t: on('self:spine2', 0.06, 0.02, 0.4), hand: 'open' }, armR: { t: on('self:spine2', -0.06, 0.1, 0.44), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [-0.2, 1, 0.2], poleWorld: true },
    legL: { t: w(0.14, 0.06, 0.74), pole: [1, 0.15, 0.2], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
const SH2: PairPose = {
  A: supine({
    root: { p: [-0.3, 0.2, -0.24], r: [0, -90, 0], spin: 78 }, spine: [34, 0, 0], head: [22, 0, 0],
    armL: { t: on('self:spine2', 0.1, -0.16, 0.42), hand: 'open' }, armR: { t: on('self:spine2', -0.02, -0.1, 0.48), hand: 'open' },
    legR: { t: w(-0.1, 0.085, 0.42), pole: [0.3, 1, -0.1], poleWorld: true },
    legL: { t: w(0.12, 0.07, 0.16), pole: [1, 0.2, -0.4], poleWorld: true, foot: 'flex' },
  }), B: SH_B,
};
const SH3: PairPose = {
  A: supine({ ...guardArms, root: { p: [-0.3, 0.165, -0.3], r: [0, -90, 0] }, head: [18, 0, 0], legL: { t: w(-0.1, 0.085, 0.36) }, legR: { t: w(-0.5, 0.085, 0.36) } }),
  B: SH_B,
};
export const SHRIMP: TechniqueDemo = {
  id: 'tech-hip-escape', name: 'Hip escape (shrimp)', techniqueId: 'hip-escape', kind: 'technique', attire: 'both', solo: true,
  roles: { A: 'Solo drill', B: '' }, review: 'draft', camera: 'iso',
  keys: [{ t: 0, pose: SH0 }, { t: 0.6, pose: SH0 }, { t: 1.6, pose: SH1 }, { t: 2.6, pose: SH2 }, { t: 3.8, pose: SH3 }, { t: 4.6, pose: SH3 }],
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
