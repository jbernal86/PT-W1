import { describe, expect, it } from 'vitest';
import { CURRICULUM } from './curriculum';
import { RULESETS } from './rulesets';
import { TECHNIQUES, searchTechniques } from './techniques';
import { ALL_DEMOS } from '../demos';
import { GOALS, goalLabel, RULES } from '../logic/coach';

// The owner and the text are American. Titles of sources stay as published, so they are left out.
const BRITISH = /\b(defences?|offences?|practis\w+|favourit\w+|colour\w*|centred?\b|organis\w+|recognis\w+|customis\w+|specialis\w+|penalis\w+|analys(?:e|ed|ing)|behaviour\w*|judgement|metres?|learnt|modelled|cancelled)\b/i;
const found = (o: unknown): string[] => (JSON.stringify(o, (k, v) => (k === 'sources' ? undefined : v)).match(new RegExp(BRITISH, 'gi')) ?? []);

describe('spelling', () => {
  it('is American in techniques, study plan, rules, demos and coach', () => {
    expect(found(TECHNIQUES)).toEqual([]);
    expect(found(CURRICULUM)).toEqual([]);
    expect(found(RULESETS)).toEqual([]);
    expect(found(ALL_DEMOS)).toEqual([]);
    expect(found(RULES)).toEqual([]);
    expect(found(GOALS.map(goalLabel))).toEqual([]);
  });
  it('finds the same techniques for either spelling', () => {
    const a = searchTechniques({ q: 'triangle defense' }).map((t) => t.id);
    expect(a.length).toBeGreaterThan(0);
    expect(searchTechniques({ q: 'triangle defence' }).map((t) => t.id)).toEqual(a);
  });
});
