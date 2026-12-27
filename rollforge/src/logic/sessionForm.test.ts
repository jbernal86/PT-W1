import { describe, expect, it } from 'vitest';
import type { Session, TechniqueCategory } from '../data/types';
import type { PendingTechnique } from './voiceParse';
import { clampToNow, countSubs, effectiveSubs, mergeParsed, newSpeech, parseTags, resolvePending, sessionDateProblem, sessionToSave, stepDuration, subsTouchedIn, togglePosition } from './sessionForm';

const CAT: Record<string, TechniqueCategory> = { armbar: 'submission', triangle: 'submission', scissor: 'sweep', slice: 'pass' };
const cat = (id: string) => CAT[id];
const NOW = new Date(2026, 11, 27, 18, 30);

describe('submission counts', () => {
  it('counts being submitted, not being swept or passed', () => {
    expect(countSubs([{ techniqueId: 'scissor', outcome: 'got-caught' }, { techniqueId: 'slice', outcome: 'got-caught' }], cat)).toEqual({ subsFor: 0, subsAgainst: 0 });
    expect(countSubs([{ techniqueId: 'armbar', outcome: 'got-caught', count: 2 }, { techniqueId: 'scissor', outcome: 'got-caught' }, { techniqueId: 'triangle', outcome: 'hit' }], cat)).toEqual({ subsFor: 1, subsAgainst: 2 });
  });

  it('gives the same count whether or not the extra fields were ever opened, and lets a number set by hand win', () => {
    const s = { subsFor: 0, subsAgainst: 0, techniques: [{ techniqueId: 'triangle', outcome: 'hit' as const }] };
    expect(effectiveSubs(s, { subsFor: false, subsAgainst: false }, cat)).toEqual({ subsFor: 1, subsAgainst: 0 });
    expect(effectiveSubs({ ...s, subsFor: 0 }, { subsFor: true, subsAgainst: false }, cat).subsFor).toBe(0);
    expect(effectiveSubs({ ...s, subsFor: 4 }, { subsFor: true, subsAgainst: false }, cat).subsFor).toBe(4);
  });

  it('keeps a stored number that does not follow from the techniques when the session is edited', () => {
    expect(subsTouchedIn({ subsFor: 1, subsAgainst: 3, techniques: [{ techniqueId: 'triangle', outcome: 'hit' }] }, cat)).toEqual({ subsFor: false, subsAgainst: true });
  });
});

describe('session date', () => {
  it('refuses the future, the distant past and nonsense', () => {
    expect(sessionDateProblem('2031-01-01T19:00:00', NOW)).toMatch(/future/);
    expect(sessionDateProblem('2026-12-28T06:00:00', NOW)).toMatch(/future/);
    expect(sessionDateProblem('1950-05-05T19:00:00', NOW)).toMatch(/year/);
    expect(sessionDateProblem('', NOW)).not.toBeNull();
    expect(sessionDateProblem('T19:00:00', NOW)).not.toBeNull();
  });
  it('accepts today and earlier', () => {
    expect(sessionDateProblem('2026-12-27T19:00:00', NOW)).toBeNull();
    expect(sessionDateProblem('2019-02-03T07:00:00', NOW)).toBeNull();
  });
  it('brings a later time today back to now and leaves other days alone', () => {
    expect(clampToNow('2026-12-27T22:00:00', NOW)).toBe('2026-12-27T18:30:00');
    expect(clampToNow('2026-12-26T22:00:00', NOW)).toBe('2026-12-26T22:00:00');
  });
});

describe('tags', () => {
  it('keeps several tags and tags of several words', () => {
    expect(parseTags('guard, open mat')).toEqual(['guard', 'open mat']);
    expect(parseTags(' guard ,, Guard,  open   mat , ')).toEqual(['guard', 'open mat']);
    expect(parseTags('')).toEqual([]);
  });
});

describe('duration steps', () => {
  it('walks round quarters of an hour from any value', () => {
    const up = [5]; while (up.length < 5) up.push(stepDuration(up[up.length - 1], true));
    expect(up).toEqual([5, 15, 30, 45, 60]);
    expect(stepDuration(50, true)).toBe(60);
    expect(stepDuration(50, false)).toBe(45);
    expect(stepDuration(15, false)).toBe(5);
    expect(stepDuration(5, false)).toBe(5);
    expect(stepDuration(480, true)).toBe(480);
  });
});

describe('dictation', () => {
  const res = (...t: [string, boolean][]) => t.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal }));
  it('adds each phrase once although every event repeats what came before', () => {
    let done = 0;
    const notes: string[] = [];
    for (const e of [
      { resultIndex: 0, results: res(['a', true]) },
      { resultIndex: 1, results: res(['a', true], ['b', true]) },
      { resultIndex: 0, results: res(['a', true], ['b', true], ['c', true]) }, // some browsers never move the index
    ]) { const r = newSpeech(e, done); done = r.done; if (r.text) notes.push(r.text); }
    expect(notes.join(' ')).toBe('a b c');
  });
  it('waits for interim words to become final', () => {
    expect(newSpeech({ resultIndex: 0, results: res(['dril', false]) }, 0)).toEqual({ text: '', done: 0 });
    expect(newSpeech({ resultIndex: 0, results: res(['drilled', true]) }, 0)).toEqual({ text: 'drilled', done: 1 });
  });
});

const SESSION: Session = {
  id: 's', date: '2026-12-27T18:00:00', type: 'class', attire: 'gi', durationMin: 60, rounds: 3, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0, notes: '', tags: [],
  createdAt: '2026-12-27T18:00:00', updatedAt: '2026-12-27T18:00:00',
};
const NONE = { subsFor: false, subsAgainst: false };

describe('stuck in and escaped', () => {
  it('is one tap to set and the same tap to take back, and a position can be both', () => {
    const one = togglePosition(undefined, 'mount', 'stuck');
    expect(one).toEqual([{ position: 'mount', outcome: 'stuck' }]);
    const both = togglePosition(one, 'mount', 'escaped');
    expect(both).toHaveLength(2);
    expect(togglePosition(both, 'mount', 'stuck')).toEqual([{ position: 'mount', outcome: 'escaped' }]);
  });
});

describe('unclear mentions', () => {
  const pending: PendingTechnique[] = [
    { key: 'a', text: 'choke', candidates: ['triangle', 'armbar'], outcome: 'got-caught' },
    { key: 'b', text: 'scissor sweep', candidates: ['scissor'], outcome: null },
  ];
  it('stay open until the user picks the technique and what happened, or skips them', () => {
    expect(resolvePending(pending, {})).toEqual({ techniques: [], open: 2 });
    expect(resolvePending(pending, { a: { techniqueId: 'triangle' } })).toEqual({ techniques: [{ techniqueId: 'triangle', outcome: 'got-caught' }], open: 1 });
    expect(resolvePending(pending, { a: { techniqueId: 'triangle' }, b: { outcome: 'attempted' } })).toMatchObject({ open: 0, techniques: [{}, { techniqueId: 'scissor', outcome: 'attempted' }] });
    expect(resolvePending(pending, { a: { skip: true }, b: { skip: true } })).toEqual({ techniques: [], open: 0 });
  });
});

describe('mergeParsed', () => {
  it('updates a technique that is already on the form instead of ignoring what the notes say', () => {
    const r = mergeParsed({ ...SESSION, techniques: [{ techniqueId: 'triangle', outcome: 'drilled' }], positions: ['mount'] }, NONE, { techniques: [{ techniqueId: 'triangle', outcome: 'got-caught' }], positions: ['mount', 'turtle'], positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] }, [], cat);
    expect(r.s.techniques).toEqual([{ techniqueId: 'triangle', outcome: 'got-caught' }]);
    expect(r.s.positions).toEqual(['mount', 'turtle']);
    expect(r.s.positionOutcomes).toEqual([{ position: 'mount', outcome: 'stuck' }]);
  });
  it('lets the count follow the list, unless the notes give a number of their own', () => {
    const answered = [{ techniqueId: 'armbar', outcome: 'got-caught' as const }];
    const follows = mergeParsed(SESSION, NONE, { techniques: [{ techniqueId: 'triangle', outcome: 'got-caught' }], subsAgainst: 1 }, answered, cat);
    expect(follows.touched.subsAgainst).toBe(false);
    expect(effectiveSubs(follows.s, follows.touched, cat).subsAgainst).toBe(2);
    const stated = mergeParsed(SESSION, NONE, { techniques: [{ techniqueId: 'triangle', outcome: 'got-caught' }], subsAgainst: 4 }, [], cat);
    expect(effectiveSubs(stated.s, stated.touched, cat).subsAgainst).toBe(4);
  });
});

describe('sessionToSave', () => {
  it('reads the tags that were still being typed, counts only submissions, and never stores a time later than now', () => {
    const r = sessionToSave({
      s: { ...SESSION, date: '2026-12-27T23:00:00', techniques: [{ techniqueId: 'triangle', outcome: 'hit' }, { techniqueId: 'scissor', outcome: 'got-caught' }], positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] },
      tags: 'open mat, no gi,', touched: NONE,
    }, NOW, cat);
    expect(r).toMatchObject({ tags: ['open mat', 'no gi'], subsFor: 1, subsAgainst: 0, date: '2026-12-27T18:30:00', positions: ['mount'] });
  });
  it('leaves the stored shape alone when no position was tapped', () => {
    expect('positionOutcomes' in sessionToSave({ s: { ...SESSION, positionOutcomes: [] }, tags: '', touched: NONE }, NOW, cat)).toBe(false);
  });
});
