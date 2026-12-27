import { describe, expect, it } from 'vitest';
import { ALL_DEMOS, AVATAR_IDLE, POSITION_DEMOS, TECHNIQUE_DEMOS } from './index';
import type { TechniqueDemo } from '../engine/demo';
import { DEFAULT_BODY } from '../engine/skeleton';
import { validateDemo, type ValidateOptions } from '../engine/validate';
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

  // the whole movement, 30 times a second: reach, bodies passing through each other, mat, joints, jerks, feet, grips
  const errorsOf = (d: TechniqueDemo, o?: ValidateOptions) => validateDemo(d, o).filter((w) => w.severity === 'error').map((e) => e.message);
  it.each([...ALL_DEMOS, AVATAR_IDLE].map((d) => [d.id, d] as const))('%s moves without mechanical errors', (_id, demo) => {
    expect(errorsOf(demo)).toEqual([]);
  }, 30_000);

  it.each(TECHNIQUE_DEMOS.filter((d) => !d.solo).map((d) => [d.id, d] as const))('%s also works for a short and a tall athlete', (_id, demo) => {
    expect(errorsOf(demo, { bodyA: { sex: 'f', height: 1.58, build: -0.6 }, bodyB: DEFAULT_BODY })).toEqual([]);
    expect(errorsOf(demo, { bodyA: { sex: 'm', height: 1.95, build: 0.6 }, bodyB: DEFAULT_BODY })).toEqual([]);
  }, 30_000);

  it('keeps steps inside the timeline and in order', () => {
    for (const d of ALL_DEMOS) {
      const end = d.keys[d.keys.length - 1].t;
      let prev = -1;
      for (const s of d.steps) { expect(s.from, d.id).toBeGreaterThanOrEqual(prev); expect(s.to, d.id).toBeLessThanOrEqual(end + 1e-6); expect(s.to, d.id).toBeGreaterThan(s.from); prev = s.from; }
    }
  });
});
