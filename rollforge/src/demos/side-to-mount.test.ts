// Side control to mount is a knee slide: these pin down what makes it one rather than a step over, and that the posting hand
// turns with the body instead of flipping.
import { describe, expect, it } from 'vitest';
import { Quaternion } from 'three';
import { ALL_DEMOS } from '.';
import { bakeDemo, sampleClip } from '../engine/motion';
import { newSolved } from '../engine/pose';
import { BONE_INDEX, DEFAULT_BODY, buildRig } from '../engine/skeleton';

const demo = ALL_DEMOS.find((d) => d.id === 'tech-side-to-mount')!;
const clip = bakeDemo(demo, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY });
const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY));

describe('side control to mount', () => {
  it('keeps the crossing foot low, hooked by the near hip, while the knee slides across', () => {
    for (let t = 2.4; t <= 4.0; t += 0.1) {
      sampleClip(clip, t, A, B);
      expect(A.pos[BONE_INDEX.footR].y, `A right foot height at ${t.toFixed(1)}`).toBeLessThan(0.35);
    }
  });

  it('does not flick the posting hand', () => {
    const before = new Quaternion();
    sampleClip(clip, 2.4, A, B);
    before.copy(A.quat[BONE_INDEX.handR]);
    for (let t = 2.45; t <= 4.0; t += 0.05) {
      sampleClip(clip, t, A, B);
      const turned = (before.angleTo(A.quat[BONE_INDEX.handR]) * 180) / Math.PI;
      expect(turned / 0.05, `right hand turn rate at ${t.toFixed(2)} (degrees a second)`).toBeLessThan(450);
      before.copy(A.quat[BONE_INDEX.handR]);
    }
  });
});
