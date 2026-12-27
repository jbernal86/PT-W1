// Contacts each movement depends on. The check fails when one is lost, whatever the size of the athletes:
// numbers about bodies not overlapping say nothing about a choke that has left the neck.
import type { HoldSpec } from '../engine/motionCheck';

export const HOLDS: Record<string, HoldSpec[]> = {
  // the chest stays heavy on the partner until the knee is through
  'tech-side-to-mount': [{ who: 'A', part: 'chest', on: 'chest', from: 0, to: 5, gap: 0.08 }],
  // the hand under the arm is on the own wrist while the lock is on
  'tech-americana-mount': [
    { who: 'A', part: 'handL', on: 'forearmR', from: 2.4, to: 6.2, gap: 0.04 },
  ],
  // the shin stays on the belt line until the partner is over
  'tech-scissor-sweep': [{ who: 'A', part: 'shinR', on: 'waist', from: 2.8, to: 4.3, gap: 0.05 }],
  'tech-rnc': [
    { who: 'A', part: 'forearmR', on: 'neck', from: 3.2, to: 5.9, gap: 0.03 },
    { who: 'A', part: 'upperArmR', on: 'neck', from: 4.4, to: 5.9, gap: 0.05 },
  ],
};
