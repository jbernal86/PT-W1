// What the movement check does not catch on its own: it only warns when one leg goes through the other, and the first
// version of the guard closing took the bottom player's left shin 7 cm into the top player's right thigh and out again.
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { demoById } from './index';
import { BODY_PAIRS } from './bodies';
import { bakeDemo, sampleClip } from '../engine/motion';
import { closestSegSegN, newCapsules, updateCapsules } from '../engine/collide';
import { newSolved } from '../engine/pose';
import { buildRig } from '../engine/skeleton';

const LEG = ['thighL', 'thighR', 'shinL', 'shinR'];

describe('elbow-knee mount escape', () => {
  it.each(BODY_PAIRS)('no leg goes into a leg of the other athlete (%s)', (_label, bodyA, bodyB) => {
    const clip = bakeDemo(demoById('tech-mount-escape')!, { bodyA, bodyB });
    const A = newSolved(buildRig(bodyA)), B = newSolved(buildRig(bodyB)), ca = newCapsules(), cb = newCapsules();
    const p = new Vector3(), q = new Vector3();
    let worst = { depth: 0, where: '' };
    for (let t = 0; t <= clip.duration; t += 1 / 20) {
      sampleClip(clip, t, A, B);
      updateCapsules(A, ca);
      updateCapsules(B, cb);
      for (const x of ca.filter((c) => LEG.includes(c.part))) for (const y of cb.filter((c) => LEG.includes(c.part))) {
        const depth = x.r + y.r - Math.sqrt(closestSegSegN(x, y, p, q));
        if (depth > worst.depth) worst = { depth, where: `top ${x.part} in bottom ${y.part} at ${t.toFixed(2)} s` };
      }
    }
    // cloth on cloth sits a few centimetres deep where one leg lies on another; more than this reads as going through
    expect(worst.depth, worst.where).toBeLessThan(0.05);
  }, 30_000);
});
