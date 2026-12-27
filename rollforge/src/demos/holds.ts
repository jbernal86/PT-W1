// Contacts each movement depends on. The check fails when one is lost, whatever the size of the athletes:
// numbers about bodies not overlapping say nothing about a choke that has left the neck.
import type { HoldSpec } from '../engine/motionCheck';

export const HOLDS: Record<string, HoldSpec[]> = {
  // the chest stays heavy on the partner until the knee is through
  'tech-side-to-mount': [{ who: 'A', part: 'chest', on: 'chest', from: 0, to: 5, gap: 0.08 }],
  // the hand under the arm is on the own wrist while the lock is on
  'tech-americana-mount': [
    { who: 'A', part: 'handL', on: 'forearmR', from: 2.4, to: 6.2, gap: 0.04 },
    // the pinning elbow is tight to the head, then the figure-four arm goes under the trapped upper arm
    // (a forearm lying straight from the pinned wrist toward the ear still leaves about 11 cm)
    { who: 'A', part: 'forearmL', on: 'head', from: 2.5, to: 2.6, gap: 0.2 },
    { who: 'A', part: 'forearmR', on: 'upperArmR', from: 3.4, to: 6.2, under: true },
  ],
  // the shin stays on the belt line until the partner is over
  'tech-scissor-sweep': [{ who: 'A', part: 'shinR', on: 'waist', from: 2.8, to: 4.3, gap: 0.05 },
    // and the bottom leg lies along the outside of the knee it is going to take
    { who: 'A', part: 'shinL', on: 'shinR', from: 2.7, to: 3.5, gap: 0.05 }],
  'tech-rnc': [
    { who: 'A', part: 'forearmR', on: 'neck', from: 3.2, to: 5.9, gap: 0.03 },
    { who: 'A', part: 'upperArmR', on: 'neck', from: 4.7, to: 5.9, gap: 0.05 },
    // the second hand is behind the partner's head, and the taps land on the choking arm
    { who: 'A', part: 'handL', on: 'head', from: 4.4, to: 6, gap: 0.04 },
    { who: 'B', part: 'handR', on: 'forearmR', from: 5.68, to: 5.72, gap: 0.02 },
    { who: 'B', part: 'handR', on: 'forearmR', from: 6.08, to: 6.12, gap: 0.02 },
  ],
};
