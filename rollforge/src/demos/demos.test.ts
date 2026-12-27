import { describe, expect, it } from 'vitest';
import { ALL_DEMOS, AVATAR_IDLE, POSITION_DEMOS, TECHNIQUE_DEMOS } from './index';
import { BODY_PAIRS } from './bodies';
import { HOLDS } from './holds';
import type { TechniqueDemo } from '../engine/demo';
import { DEFAULT_BODY } from '../engine/skeleton';
import { validateDemo } from '../engine/validate';
import { techniqueById } from '../data/techniques';

describe('3D demonstrations', () => {
  it('covers the five foundation positions and at least five technique demos', () => {
    for (const id of ['pos-stance', 'pos-closed-guard', 'pos-side-control', 'pos-mount', 'pos-back-control']) expect(POSITION_DEMOS.some((d) => d.id === id), id).toBe(true);
    expect(TECHNIQUE_DEMOS.length).toBeGreaterThanOrEqual(5);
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
    for (const [id, list] of Object.entries(HOLDS)) {
      const d = ALL_DEMOS.find((x) => x.id === id);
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
});
