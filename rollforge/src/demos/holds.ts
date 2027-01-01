// Contacts each movement depends on. The check fails when one is lost, whatever the size of the athletes:
// numbers about bodies not overlapping say nothing about a choke that has left the neck.
import type { HoldSpec } from '../engine/motionCheck';

/**
 * Back-control hooks, the same while the attacker is on the back: each foot down the inner side of the thigh on its own side
 * (ankle and toes, so feet on the belly or crossed fail) and each knee beside that hip.
 */
const hooks = (from: number, to: number): HoldSpec[] => (['L', 'R'] as const).flatMap((s) => {
  const x = s === 'L' ? 1 : -1;
  return [
    { who: 'A', part: 'foot' + s, on: 'opp:thigh' + s, at: [-0.1 * x, -0.21, 0.066], from, to, gap: 0.06 },
    { who: 'A', part: 'toe' + s, on: 'opp:thigh' + s, at: [-0.131 * x, -0.202, -0.069], from, to, gap: 0.08 },
    { who: 'A', part: 'shin' + s, on: 'opp:hip' + s, at: [0.285 * x, 0.182, -0.009], from, to, gap: 0.14 },
  ];
});

export const HOLDS: Record<string, HoldSpec[]> = {
  'pos-back-control': hooks(0, 2),
  // the ankles are crossed at the small of the back (not up between the shoulders, not under the seat), and the grips are on
  'pos-closed-guard': [
    ...(['L', 'R'] as const).map((s): HoldSpec => ({ who: 'A', part: 'foot' + s, on: 'opp:beltBack', at: [0, 0, -0.06], from: 0, to: 2, gap: 0.12 })),
    { who: 'A', part: 'footL', on: 'self:ankleR', from: 0, to: 2, gap: 0.12 },
    { who: 'A', part: 'handL', on: 'opp:sleeveR', from: 0, to: 2, gap: 0.07 },
  ],
  // the frames the cues name: on the hip side at the start, on the knee during the first shrimp, on the other hip for the second
  'tech-mount-escape': [
    { who: 'B', part: 'handL', on: 'thighR', from: 1.5, to: 3.0, gap: 0.04 },
    { who: 'B', part: 'forearmL', on: 'thighR', from: 3.8, to: 5.0, gap: 0.04 },
    { who: 'B', part: 'handR', on: 'thighL', from: 10.5, to: 12.5, gap: 0.04 },
    // the guard is closed at the end: both shins round the top player, both hands still on their chest
    { who: 'B', part: 'shinL', on: 'waist', from: 19.0, to: 19.8, gap: 0.03 },
    { who: 'B', part: 'shinR', on: 'hips', from: 19.0, to: 19.8, gap: 0.03 },
    { who: 'B', part: 'handL', on: 'chest', from: 19.0, to: 19.8, gap: 0.04 },
    { who: 'B', part: 'handR', on: 'chest', from: 19.0, to: 19.8, gap: 0.04 },
  ],
  // the chest stays heavy on the partner until the knee is through
  'tech-side-to-mount': [{ who: 'A', part: 'chest', on: 'chest', from: 0, to: 5, gap: 0.08 }, { who: 'A', part: 'handR', on: 'mat', from: 0, to: 0.6, gap: 0.05 },
    // it is a knee slide, not a step over: the crossing shin rides on the bottom athlete's hips all the way across
    { who: 'A', part: 'shinR', on: 'hips', from: 2.4, to: 4.0, gap: 0.03 }],
  // the hand under the arm is on the own wrist while the lock is on
  'tech-americana-mount': [
    { who: 'A', part: 'handL', on: 'forearmR', from: 2.0, to: 10.8, gap: 0.04 },
    // the threading arm crosses under the trapped upper arm and closes on the own wrist
    { who: 'A', part: 'forearmR', on: 'upperArmR', from: 4.15, to: 9.55, under: true },
    { who: 'A', part: 'handR', on: 'self:wristL', from: 4.55, to: 9.15, gap: 0.07 },
    // the pinning elbow is on the head side of the arm, not outside it
    { who: 'A', part: 'forearmL', on: 'head', from: 2.6, to: 9.15, gap: 0.22 },
    // the free hand is on the top player's thigh, where they can feel it, all through the lock: it hangs in no empty air.
    // It strikes there twice (7.72 s and 8.24 s) and rests there while the lock comes undone
    { who: 'B', part: 'handL', on: 'thighR', from: 2.6, to: 7.2, gap: 0.02 },
    { who: 'B', part: 'handL', on: 'thighR', from: 7.71, to: 7.73, gap: 0.02 },
    { who: 'B', part: 'handL', on: 'thighR', from: 8.24, to: 12.2, gap: 0.02 },
    // the wrist is pinned to the mat, and the top player has both knees down while pinning it
    { who: 'B', part: 'handR', on: 'mat', from: 2.6, to: 10.8, gap: 0.07 },
    { who: 'A', part: 'shinL', on: 'mat', from: 2.6, to: 10.8, gap: 0.12 },
    { who: 'A', part: 'shinR', on: 'mat', from: 2.6, to: 10.8, gap: 0.14 },
  ],
  // the shin stays on the belt line until the partner is over
  'tech-scissor-sweep': [{ who: 'A', part: 'shinR', on: 'waist', from: 2.8, to: 4.3, gap: 0.05 },
    // and the bottom leg lies along the outside of the knee it is going to take
    { who: 'A', part: 'shinL', on: 'shinR', from: 2.7, to: 4.2, gap: 0.06 },
    // the sleeve is held until the partner is down, and the landing is a mount: both knees on the mat
    { who: 'A', part: 'handL', on: 'handR', from: 0, to: 4.9, gap: 0.1 },
    { who: 'A', part: 'shinL', on: 'mat', from: 6.8, to: 7.6, gap: 0.04 },
    { who: 'A', part: 'shinR', on: 'mat', from: 6.8, to: 7.6, gap: 0.04 },
    // the bottom leg is flat on the mat through the set-up and the pull
    { who: 'A', part: 'shinL', on: 'mat', from: 2.7, to: 3.5, gap: 0.05 },
    // the top leg comes down as they land: it is never left sticking up in the air
    { who: 'A', part: 'footR', on: 'mat', from: 5.3, to: 7.6, gap: 0.26 }],
  'tech-rnc': [
    // both hooks stay in from the first frame to the last
    ...hooks(0, 8.1),
    // the crook of the elbow is in front of the throat, so the pressure goes to the sides of the neck and not onto the windpipe
    { who: 'A', part: 'forearmR', on: 'opp:throat', at: [0, 0, 0.055], from: 3.2, to: 5.9, gap: 0.04 },
    { who: 'A', part: 'forearmR', on: 'neck', from: 3.2, to: 5.9, gap: 0.03 },
    { who: 'A', part: 'upperArmR', on: 'neck', from: 4.7, to: 5.9, gap: 0.05 },
    // figure-four: hand on the own biceps, second hand behind the partner's head
    { who: 'A', part: 'handR', on: 'self:bicepL', from: 4.5, to: 6.1, gap: 0.06 },
    { who: 'A', part: 'handL', on: 'head', from: 4.4, to: 6.1, gap: 0.04 },
    // the taps land on the knee
    { who: 'B', part: 'handR', on: 'shinR', from: 5.73, to: 5.77, gap: 0.02 },
    { who: 'B', part: 'handR', on: 'shinR', from: 6.13, to: 6.17, gap: 0.02 },
  ],
};
