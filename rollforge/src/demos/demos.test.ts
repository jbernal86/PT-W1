import { describe, expect, it } from 'vitest';
import { ALL_DEMOS, AVATAR_IDLE, POSITION_DEMOS, TECHNIQUE_DEMOS } from './index';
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

  it.each([...ALL_DEMOS, AVATAR_IDLE].map((d) => [d.id, d] as const))('%s solves without reach or ground errors', (_id, demo) => {
    const errors = validateDemo(demo).filter((w) => w.severity === 'error');
    expect(errors.map((e) => e.message)).toEqual([]);
  });

  it('keeps steps inside the timeline and in order', () => {
    for (const d of ALL_DEMOS) {
      const end = d.keys[d.keys.length - 1].t;
      let prev = -1;
      for (const s of d.steps) { expect(s.from, d.id).toBeGreaterThanOrEqual(prev); expect(s.to, d.id).toBeLessThanOrEqual(end + 1e-6); expect(s.to, d.id).toBeGreaterThan(s.from); prev = s.from; }
    }
  });
});
