import { describe, expect, it } from 'vitest';
import { parseLog, unusedSentences } from './voiceParse';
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
    expect(p('').pending).toEqual([]);
  });

  it('never proposes a session longer than the form accepts', () => {
    expect(p('500 hours of no-gi').patch.durationMin).toBeUndefined();
    expect(p('trained 481 minutes').patch.durationMin).toBeUndefined();
    expect(p('8 hours of class').patch.durationMin).toBe(480);
    expect(p('1.5 hours, six 5 minute rounds').patch).toMatchObject({ durationMin: 90, rounds: 6 });
    expect(p('6 x 5 minute rounds').patch.rounds).toBe(6);
  });

  it('counts taps, not sweeps and passes, as submissions against', () => {
    expect(p('got caught in a scissor sweep').patch.subsAgainst).toBeUndefined();
    expect(p('got my guard passed with a knee slice').patch.subsAgainst).toBeUndefined();
    expect(p('tapped to an armbar twice and a kimura').patch.subsAgainst).toBe(3);
    expect(p('tapped 4 times').patch.subsAgainst).toBe(4);
    expect(p('did not tap once today').patch.subsAgainst).toBeUndefined();
  });

  it('does not read a session type out of a passing word', () => {
    expect(p('trained at my gym, worked on armbar from mount').patch.type).toBeUndefined();
    expect(p('preparing for a competition, drilled guard pulls').patch.type).toBeUndefined();
    expect(p('competed today, hit a triangle').patch.type).toBe('competition');
    expect(p('lifting at the gym').patch.type).toBe('conditioning');
  });

  it('uses the clock it is given for "yesterday"', () => {
    expect(parseLog('yesterday, 60 minutes', TECHNIQUES, new Date(2027, 0, 1, 9, 30)).patch.date).toBe('2026-12-31T09:30:00');
  });

  it('puts nothing undecided into the patch', () => {
    const r = p('Triangle choke today. Tapped to an armbar.');
    expect(r.patch.techniques).toBeUndefined();
    const armbar = r.pending.find((x) => x.text === 'armbar')!;
    expect(armbar.outcome).toBe('got-caught');
    expect(armbar.candidates).toEqual(expect.arrayContaining(['armbar-from-closed-guard', 'armbar-from-mount']));
    expect(r.pending.find((x) => x.text === 'Triangle Choke')).toMatchObject({ candidates: ['triangle-choke'], outcome: null });
  });
});

describe('unusedSentences', () => {
  it('returns whole sentences that gave nothing, as written, and none that were read or asked about', () => {
    expect(unusedSentences('90 minutes no-gi. Swept twice. Hit a triangle choke!\nMy Knee was sore; tried a kimura. Worked berimbolo.', TECHNIQUES)).toEqual(['Swept twice.', 'My Knee was sore;']);
    expect(unusedSentences('', TECHNIQUES)).toEqual([]);
  });
});

// Found by the release review: a sentence saying nothing happened was logged as a tap, and ordinary ways of
// giving rounds and time lost or swapped the numbers.
describe('parseLog: "nobody" is a no', () => {
  it.each([
    'nobody submitted me',
    'no one tapped me',
    'Nobody tapped me today.',
    'i tapped nobody',
    'I submitted no one',
    'nobody tapped me and I tapped nobody',
    'no one was able to tap me',
    'nobody could submit me',
    'none of them tapped me',
  ])('%s counts no submission either way', (text) => {
    const r = p(text);
    expect(r.patch.subsAgainst).toBeUndefined();
    expect(r.patch.subsFor).toBeUndefined();
  });

  it('records no outcome for a technique nobody managed', () => {
    const r = p('nobody caught me with a triangle choke');
    expect(r.patch.techniques).toBeUndefined();
    expect(r.patch.subsAgainst).toBeUndefined();
  });

  it('does not credit me with an escape when nobody escaped', () => {
    expect(p('nobody escaped my mount').patch.positionOutcomes).toBeUndefined();
  });

  it('still counts the tap in the next clause', () => {
    expect(p('nobody passed my guard but I got caught in an armbar').patch.subsAgainst).toBe(1);
    expect(p('no one tapped me yesterday, today I tapped to a kimura').patch.subsAgainst).toBe(1);
  });
});

describe('parseLog: rounds and time in ordinary words', () => {
  it.each([
    ['gi class 90 minutes, 5 rounds', 90, 5],
    ['90 minutes 5 rounds', 90, 5],
    ['rolled 5 rounds of 5 minutes', undefined, 5],
    ['6 rounds of 6 min', undefined, 6],
    ['5 rounds 5 minutes each', undefined, 5],
    ['did 5x5 min rounds', undefined, 5],
    ['six 5 minute rounds', undefined, 6],
    ['6 five-minute rounds', undefined, 6],
    ['1 hour class, 4 rounds of 5 minutes', 60, 4],
    ['rolled 5 rounds. 90 minutes total', 90, 5],
    ['Hour and a half no-gi open mat', 90, undefined],
    ['one and a half hours of open mat', 90, undefined],
    ['rolled 5 minute rounds', undefined, undefined],
    ['rolled 5rounds', undefined, 5],
    ['10 rounds for 60 minutes', 60, 10],
  ])('%s', (text, mins, rounds) => {
    const r = p(text as string);
    expect(r.patch.durationMin).toBe(mins);
    expect(r.patch.rounds).toBe(rounds);
  });
});
