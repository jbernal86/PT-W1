import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ALL_DEMOS, AUTHORED_DEMOS, AVATAR_IDLE, DEMO_TECHNIQUE_IDS, POSITION_DEMOS, REMOVED_DEMOS, TECHNIQUE_DEMOS, demoById, demoForTechnique } from './index';
import { BODY_PAIRS } from './bodies';
import { HOLDS } from './holds';
import type { TechniqueDemo } from '../engine/demo';
import { bakeDemo, sampleClip } from '../engine/motion';
import { newSolved, type SolvedAthlete } from '../engine/pose';
import { BONE_INDEX, DEFAULT_BODY, buildRig } from '../engine/skeleton';
import { validateDemo } from '../engine/validate';
import { techniqueById } from '../data/techniques';

describe('3D demonstrations', () => {
  // Until 1 January 2027 this asked for five technique demos in the app. The owner's rule since then is that a demo that is not
  // good enough is taken out, not labelled, so the five are now asked of what is authored, and the app is asked to show
  // exactly the rest.
  it('covers the five foundation positions, and has at least five technique demos authored', () => {
    for (const id of ['pos-stance', 'pos-closed-guard', 'pos-side-control', 'pos-mount', 'pos-back-control']) expect(POSITION_DEMOS.some((d) => d.id === id), id).toBe(true);
    expect(AUTHORED_DEMOS.filter((d) => d.kind !== 'position').length).toBeGreaterThanOrEqual(5);
    expect(ALL_DEMOS).toEqual(AUTHORED_DEMOS.filter((d) => !(d.id in REMOVED_DEMOS)));
    expect([...POSITION_DEMOS, ...TECHNIQUE_DEMOS]).toEqual(ALL_DEMOS);
  });

  it('gives no way to a demo that was taken out, and no notice for one that is shown', () => {
    for (const id of Object.keys(REMOVED_DEMOS)) {
      const d = AUTHORED_DEMOS.find((x) => x.id === id);
      expect(d, id).toBeDefined();
      expect(demoById(id), id).toBeUndefined();
      if (d!.techniqueId) { expect(demoForTechnique(d!.techniqueId), id).toBeUndefined(); expect(DEMO_TECHNIQUE_IDS.has(d!.techniqueId), id).toBe(false); }
    }
    for (const d of ALL_DEMOS) expect([d.id, d.beingCorrected, d.withheld]).toEqual([d.id, undefined, undefined]);
  });

  it('has unique ids and links only to real encyclopedia records', () => {
    expect(new Set(ALL_DEMOS.map((d) => d.id)).size).toBe(ALL_DEMOS.length);
    for (const d of ALL_DEMOS) if (d.techniqueId) expect(techniqueById(d.techniqueId), `${d.id} → ${d.techniqueId}`).toBeDefined();
  });

  it('marks every demo as a draft (none is instructor reviewed)', () => {
    for (const d of ALL_DEMOS) expect(d.review, d.id).toBe('draft');
  });

  // the whole movement, 30 times a second: reach, bodies passing through each other, mat, joints, jerks, feet, grips, contacts
  const errorsOf = (d: TechniqueDemo, bodyA = DEFAULT_BODY, bodyB = DEFAULT_BODY) =>
    validateDemo(d, { bodyA, bodyB, holds: HOLDS[d.id] }).filter((w) => w.severity === 'error').map((e) => e.message);
  it.each([...ALL_DEMOS, AVATAR_IDLE].map((d) => [d.id, d] as const))('%s moves without mechanical errors', (_id, demo) => {
    expect(errorsOf(demo)).toEqual([]);
  }, 30_000);

  // default pair is above; the pairs that differ least from it are left to `npm run check:demos -- --bodies`
  const hard = BODY_PAIRS.filter(([n]) => ['small on big', 'big on small', 'both small', 'both big'].includes(n));
  it.each(TECHNIQUE_DEMOS.flatMap((d) => hard.map(([n, a, b]) => [d.id, n, d, a, b] as const)))('%s also works for %s', (_id, _n, demo, a, b) => {
    expect(errorsOf(demo, a, b)).toEqual([]);
  }, 30_000);

  it('names real demos and times inside them in the contact list', () => {
    // the contacts of a demo that was taken out stay with it: they are what its repair is checked against
    for (const [id, list] of Object.entries(HOLDS)) {
      const d = AUTHORED_DEMOS.find((x) => x.id === id);
      expect(d, id).toBeDefined();
      for (const h of list) { expect(h.from).toBeLessThan(h.to); expect(h.to).toBeLessThanOrEqual(d!.keys[d!.keys.length - 1].t); }
    }
  });

  it('keeps steps inside the timeline and in order', () => {
    for (const d of ALL_DEMOS) {
      const end = d.keys[d.keys.length - 1].t;
      let prev = -1;
      for (const s of d.steps) { expect(s.from, d.id).toBeGreaterThanOrEqual(prev); expect(s.to, d.id).toBeLessThanOrEqual(end + 1e-6); expect(s.to, d.id).toBeGreaterThan(s.from); prev = s.from; }
    }
  });

  // Nothing collides when both arms of a seatbelt go under the armpits, so the other checks passed it for weeks. The over
  // arm has to cross the top of the shoulder, the under arm pass below the other armpit, and the head sit on the over side.
  it.each(BODY_PAIRS)('back control is a seatbelt: one arm over the shoulder, one under the other (%s)', (_label, bodyA, bodyB) => {
    const d = demoById('pos-back-control')!, clip = bakeDemo(d, { bodyA, bodyB });
    const A = newSolved(buildRig(bodyA)), B = newSolved(buildRig(bodyB));
    sampleClip(clip, 0, A, B);
    const at = (s: SolvedAthlete, bone: string) => s.pos[BONE_INDEX[bone]];
    // the point of A's arm (shoulder to hand) that is closest, seen from above, to a point on B
    const crossing = (side: 'L' | 'R', q: Vector3) => {
      const joints = ['upperArm', 'forearm', 'hand'].map((b) => at(A, b + side));
      const path = [0, 1].flatMap((i) => Array.from({ length: 21 }, (_, k) => new Vector3().lerpVectors(joints[i], joints[i + 1], k / 20)));
      const off = (p: Vector3) => Math.hypot(p.x - q.x, p.z - q.z);
      const p = path.reduce((a, b) => (off(b) < off(a) ? b : a));
      return { above: p.y - q.y, off: off(p) };
    };
    const over = crossing('R', new Vector3().lerpVectors(at(B, 'neck'), at(B, 'upperArmR'), 0.62));
    const under = crossing('L', at(B, 'upperArmL'));
    expect(over.off).toBeLessThan(0.09);
    expect(over.above).toBeGreaterThan(0.02);
    expect(under.off).toBeLessThan(0.1);
    expect(under.above).toBeLessThan(-0.05);
    expect(at(A, 'head').x).toBeLessThan(at(B, 'head').x - 0.02); // B's right side is −X
  }, 30_000);
});
