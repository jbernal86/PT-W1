import { describe, expect, it } from 'vitest';
import { parseLog } from './voiceParse';
import { TECHNIQUES } from '../data/techniques';

const p = (text: string) => parseLog(text, TECHNIQUES);

describe('parseLog', () => {
  it('reads duration, attire, type and rounds', () => {
    const r = p('Ninety minutes of no-gi open mat, 6 rounds, felt great');
    expect(r.patch.durationMin).toBe(90);
    expect(r.patch.attire).toBe('nogi');
    expect(r.patch.type).toBe('open-mat');
    expect(r.patch.rounds).toBe(6);
    expect(r.patch.feel).toBe(4);
  });

  it('reads hours and minutes', () => {
    expect(p('trained an hour and a half in the gi').patch.durationMin).toBe(90);
    expect(p('2 hours of class').patch.durationMin).toBe(120);
    expect(p('1 hour and 15 minutes').patch.durationMin).toBe(75);
    expect(p('half an hour of drilling').patch.durationMin).toBe(30);
  });

  it('does not mistake round length for session length', () => {
    const r = p('five 5 minute rounds');
    expect(r.patch.durationMin).toBeUndefined();
  });

  it('finds techniques with the outcome said about them', () => {
    const r = p('Drilled the scissor sweep, then hit a triangle choke in rolling but got caught in a rear naked choke');
    const by = Object.fromEntries((r.patch.techniques ?? []).map((t) => [t.techniqueId, t.outcome]));
    expect(by['scissor-sweep']).toBe('drilled');
    expect(by['triangle-choke']).toBe('hit');
    expect(by['rear-naked-choke']).toBe('got-caught');
    expect(r.patch.subsAgainst).toBe(1);
  });

  it('prefers the longest technique name', () => {
    const ids = (p('worked on armbar from mount').patch.techniques ?? []).map((t) => t.techniqueId);
    expect(ids).toContain('armbar-from-mount');
    expect(ids).not.toContain('mount-position');
  });

  it('invents nothing when the text has no training content', () => {
    const r = p('picked up the kids and made dinner');
    expect(r.patch.techniques).toBeUndefined();
    expect(r.patch.durationMin).toBeUndefined();
    expect(r.understood).toEqual([]);
  });

  it('handles empty input', () => {
    expect(p('').understood).toEqual([]);
  });
});
