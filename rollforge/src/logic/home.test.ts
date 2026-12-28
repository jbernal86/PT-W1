import { describe, expect, it } from 'vitest';
import { RULESETS, rulesetShortName } from '../data/rulesets';
import { LIBRARY_COUNTS, varied } from './home';
import { TECHNIQUES } from '../data/techniques';
import { DEMO_TECHNIQUE_IDS } from '../demos';

describe('varied', () => {
  const r = (id: string, kind: string) => ({ id, kind });
  const recs = [r('c1', 'competition'), r('c2', 'competition'), r('g1', 'gap'), r('c3', 'competition'), r('d1', 'load'), r('g2', 'gap')];
  const ids = (x: { id: string }[]) => x.map((i) => i.id);
  it('shows one of each kind before a second of any', () => {
    expect(ids(varied(recs, 3))).toEqual(['c1', 'g1', 'd1']);
    expect(ids(varied(recs, 6))).toEqual(['c1', 'g1', 'd1', 'c2', 'c3', 'g2']);
  });
  it('counts the kind that is already on screen, and still fills the list when there is nothing else', () => {
    expect(ids(varied(recs, 3, ['competition']))).toEqual(['g1', 'd1', 'c1']);
    expect(ids(varied(recs.slice(0, 2), 3, ['competition']))).toEqual(['c1', 'c2']);
  });
});

describe('ruleset names inside a sentence', () => {
  it('every ruleset has a short name that is not its id', () => {
    for (const x of RULESETS) { expect(rulesetShortName(x.id)).not.toBe(x.id); expect(rulesetShortName(x.id).length).toBeLessThan(24); }
  });
});

describe('the counts shown on the welcome screen', () => {
  it('match the library and the authored demos', () => {
    expect(LIBRARY_COUNTS).toEqual({ techniques: TECHNIQUES.length, in3D: TECHNIQUES.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id)).length });
  });
});
