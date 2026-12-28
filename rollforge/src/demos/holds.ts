// Contacts each movement depends on. The check fails when one is lost, whatever the size of the athletes:
// numbers about bodies not overlapping say nothing about a choke that has left the neck.
import type { HoldSpec } from '../engine/motionCheck';

export const HOLDS: Record<string, HoldSpec[]> = {
  // the chest stays heavy on the partner until the knee is through
  'tech-side-to-mount': [{ who: 'A', part: 'chest', on: 'chest', from: 0, to: 5, gap: 0.08 }],
  // the hand under the arm is on the own wrist while the lock is on
  'tech-americana-mount': [
    { who: 'A', part: 'handL', on: 'forearmR', from: 2.4, to: 5.7, gap: 0.04 },
    // the threading arm crosses under the trapped upper arm and closes on the own wrist
    { who: 'A', part: 'forearmR', on: 'upperArmR', from: 3.5, to: 6.2, under: true },
    { who: 'A', part: 'handR', on: 'self:wristL', from: 4.1, to: 6.1, gap: 0.07 },
    // the pinning elbow is on the head side of the arm, not outside it
    { who: 'A', part: 'forearmL', on: 'head', from: 2.5, to: 5.7, gap: 0.2 },
    // the wrist is pinned to the mat, and the top player has both knees down while pinning it
    { who: 'B', part: 'handR', on: 'mat', from: 2.5, to: 5.7, gap: 0.07 },
    { who: 'A', part: 'shinL', on: 'mat', from: 2.5, to: 6.2, gap: 0.12 },
    { who: 'A', part: 'shinR', on: 'mat', from: 2.5, to: 6.2, gap: 0.14 },
  ],
  // the shin stays on the belt line until the partner is over
  'tech-scissor-sweep': [{ who: 'A', part: 'shinR', on: 'waist', from: 2.8, to: 4.3, gap: 0.05 },
    // and the bottom leg lies along the outside of the knee it is going to take
    { who: 'A', part: 'shinL', on: 'shinR', from: 2.7, to: 4.2, gap: 0.06 },
    // the sleeve is held until the partner is down, and the landing is a mount: both knees on the mat
    { who: 'A', part: 'handL', on: 'handR', from: 0, to: 4.9, gap: 0.1 },
    { who: 'A', part: 'shinL', on: 'mat', from: 6.8, to: 7.6, gap: 0.04 },
    { who: 'A', part: 'shinR', on: 'mat', from: 6.8, to: 7.6, gap: 0.04 }],
  'tech-rnc': [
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
