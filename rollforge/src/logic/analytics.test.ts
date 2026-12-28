import { describe, expect, it } from 'vitest';
import type { Session, SessionTechnique, Technique, TechniqueProgress } from '../data/types';
import { addDays, toLocalIso } from './dates';
import {
  LOW_DATA_MIN_SESSIONS,
  attireSplit, beltLevel, categoryCoverage, feelTrend, focusCategoriesForBelt, intensityTrend, matTime, outcomeByTechnique,
  positionExposure, positionRecords, positionStruggles, proficiencyBreakdown, streaks, strengthsAndWeaknesses, submissionBalance, typeSplit, weeklyVolume,
} from './analytics';
import { newProgress } from './srs';

// Wednesday 30 Dec 2026, 10:00 local. Its week starts Monday 28 Dec; the week before starts Monday 21 Dec.
const NOW = new Date(2026, 11, 30, 10, 0);
const daysAgo = (n: number, h = 19, min = 0) => {
  const d = addDays(NOW, -n);
  return toLocalIso(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, min));
};

let seq = 0;
function session(date: string, over: Partial<Session> = {}): Session {
  seq += 1;
  return {
    id: `s${seq}`, date, type: 'class', attire: 'gi', durationMin: 60, rounds: 4, intensity: 3, feel: 3, techniques: [], positions: [],
    subsFor: 0, subsAgainst: 0, notes: '', tags: [], createdAt: date, updatedAt: date, ...over,
  };
}
const st = (techniqueId: string, outcome: SessionTechnique['outcome'], count?: number): SessionTechnique => ({ techniqueId, outcome, count });

function tech(id: string, over: Partial<Technique> = {}): Technique {
  return {
    id, name: id.replace(/-/g, ' '), category: 'escape', position: 'mount', role: 'bottom', attire: 'both', level: 'white', difficulty: 1,
    summary: `${id} summary`, objective: `${id} objective`, steps: ['one', 'two', 'three'], keyDetails: [`${id} detail`], commonMistakes: [`${id} mistake`],
    tags: [], reviewStatus: 'draft', ...over,
  };
}
const TECHNIQUES: Technique[] = [
  tech('hip-escape', { category: 'movement', position: 'solo', role: 'neutral' }),
  tech('upa-escape', { category: 'escape', position: 'mount' }),
  tech('elbow-knee-escape', { category: 'escape', position: 'mount' }),
  tech('side-control-escape', { category: 'escape', position: 'side-control' }),
  tech('closed-guard-posture', { category: 'position', position: 'closed-guard' }),
  tech('armbar', { category: 'submission', position: 'closed-guard', level: 'blue', difficulty: 2 }),
  tech('triangle', { category: 'submission', position: 'closed-guard', level: 'blue', difficulty: 3 }),
  tech('berimbolo', { category: 'transition', position: 'de-la-riva', level: 'purple', difficulty: 5 }),
];
const prog = (techniqueId: string, state: TechniqueProgress['state']): TechniqueProgress => ({ ...newProgress(techniqueId, NOW), state });

describe('weeklyVolume', () => {
  it('buckets by Monday-start local weeks across a week boundary', () => {
    const sessions = [
      session('2026-12-27T23:30', { durationMin: 90, rounds: 6 }), // Sunday night → week of 21 Dec
      session('2026-12-28T00:30', { durationMin: 45, rounds: 2 }), // 60 minutes later → week of 28 Dec
      session('2026-12-28', { durationMin: 30, rounds: 0 }), // date-only string is local Monday, not UTC
      session('2026-12-14T18:00'), // three weeks back: outside a 2-week window
    ];
    const v = weeklyVolume(sessions, NOW, 2);
    expect(v.weeks).toEqual([
      { weekStart: '2026-12-21', isoWeek: '2026-W52', sessions: 1, minutes: 90, rounds: 6 },
      { weekStart: '2026-12-28', isoWeek: '2026-W53', sessions: 2, minutes: 75, rounds: 2 },
    ]);
    expect(v.n).toBe(3);
  });

  it('returns empty buckets (not missing ones) for weeks without training, oldest first', () => {
    const v = weeklyVolume([session('2026-12-08T19:00')], NOW, 4);
    expect(v.weeks.map((w) => [w.weekStart, w.sessions])).toEqual([['2026-12-07', 1], ['2026-12-14', 0], ['2026-12-21', 0], ['2026-12-28', 0]]);
    expect(weeklyVolume([], NOW, 3)).toMatchObject({ n: 0 });
    expect(weeklyVolume([], NOW, 0).weeks).toEqual([]);
  });

  it('ignores future weeks and unreadable dates', () => {
    const v = weeklyVolume([session('2027-01-05T19:00'), session('garbage')], NOW, 4);
    expect(v.n).toBe(0);
  });
});

describe('streaks', () => {
  // weeks ago:            0 (this)  1   2   3   4   5   6
  // sessions per week:    1         2   3   0   2   2   2
  const sessions = [
    session(daysAgo(1)),
    session(daysAgo(7)), session(daysAgo(8)),
    session(daysAgo(14)), session(daysAgo(15)), session(daysAgo(16)),
    session(daysAgo(28)), session(daysAgo(29)),
    session(daysAgo(35)), session(daysAgo(36)),
    session(daysAgo(42)), session(daysAgo(43)),
  ];

  it('does not break the current streak while this week is still in progress', () => {
    expect(streaks(sessions, NOW, 2)).toEqual({ current: 2, best: 3, thisWeek: 1, target: 2, weeksConsidered: 7, n: 12 });
  });

  it('includes this week once the target is met', () => {
    const more = [...sessions, session(daysAgo(0, 7))];
    expect(streaks(more, NOW, 2)).toMatchObject({ current: 3, best: 3, thisWeek: 2 });
  });

  it('handles an empty log and a nonsense target', () => {
    expect(streaks([], NOW, 3)).toEqual({ current: 0, best: 0, thisWeek: 0, target: 3, weeksConsidered: 0, n: 0 });
    expect(streaks(sessions, NOW, 0).target).toBe(1);
    expect(streaks(sessions, NOW, 1)).toMatchObject({ current: 3, best: 3 }); // week 3 had none
  });
});

describe('matTime', () => {
  it('totals mat sessions and leaves S&C out', () => {
    const sessions = [
      session('2026-11-02T19:00', { durationMin: 90, rounds: 5 }),
      session('2026-10-01T07:00', { durationMin: 60, rounds: 3 }),
      session('2026-09-01T07:00', { type: 'conditioning', durationMin: 45, rounds: 0 }),
    ];
    expect(matTime(sessions)).toEqual({ hours: 2.5, minutes: 150, sessions: 2, rounds: 8, firstSession: '2026-10-01', offMatSessions: 1, n: 2 });
    expect(matTime([])).toMatchObject({ hours: 0, sessions: 0, firstSession: null, n: 0 });
  });
});

describe('splits', () => {
  const sessions = [
    session(daysAgo(1), { attire: 'gi', type: 'class', positions: ['closed-guard', 'mount'] }),
    session(daysAgo(2), { attire: 'nogi', type: 'open-mat', positions: ['closed-guard', 'closed-guard'] }),
    session(daysAgo(3), { attire: 'gi', type: 'class', positions: [], techniques: [st('side-control-escape', 'drilled')] }),
    session(daysAgo(4), { attire: 'gi', type: 'conditioning', positions: ['standing'] }),
  ];

  it('attireSplit counts mat sessions', () => {
    const a = attireSplit(sessions);
    expect([a.gi, a.nogi, a.n]).toEqual([2, 1, 3]);
    expect(a.giShare).toBeCloseTo(2 / 3);
    expect(attireSplit([])).toEqual({ gi: 0, nogi: 0, giShare: null, nogiShare: null, n: 0 });
  });

  it('typeSplit counts every type, including zeros', () => {
    const t = typeSplit(sessions);
    expect(t.n).toBe(4);
    expect(t.counts).toMatchObject({ class: 2, 'open-mat': 1, conditioning: 1, private: 0, competition: 0 });
  });

  it('positionExposure counts sessions touching each position, once per session', () => {
    const e = positionExposure(sessions);
    expect(e.counts['closed-guard']).toBe(2);
    expect(e.counts.mount).toBe(1);
    expect(e.counts['side-control']).toBe(0);
    expect(e.counts.standing).toBe(0); // S&C is not mat time
    expect(e.ranked[0]).toEqual({ position: 'closed-guard', sessions: 2 });
    expect([e.entries, e.sessionsWithPositions, e.n]).toEqual([3, 2, 3]);
  });

  it('positionExposure can also read the start position of logged techniques', () => {
    const e = positionExposure(sessions, TECHNIQUES);
    expect(e.counts['side-control']).toBe(1);
    expect(e.sessionsWithPositions).toBe(3);
  });
});

describe('outcomeByTechnique', () => {
  it('sums counts per outcome and reports events as n', () => {
    const sessions = [
      session(daysAgo(1), { techniques: [st('armbar', 'hit', 2), st('armbar', 'attempted', 3), st('triangle', 'got-caught')] }),
      session(daysAgo(2), { techniques: [st('armbar', 'hit'), st('triangle', 'got-caught', 2), st('triangle', 'defended', 0)] }),
    ];
    const o = outcomeByTechnique(sessions);
    expect(o.byTechnique.armbar).toEqual({ learned: 0, drilled: 0, hit: 3, attempted: 3, 'got-caught': 0, defended: 0, total: 6, sessions: 2 });
    expect(o.byTechnique.triangle).toMatchObject({ 'got-caught': 3, defended: 1, total: 4, sessions: 2 });
    expect(o.n).toBe(10);
    expect(outcomeByTechnique([])).toEqual({ byTechnique: {}, n: 0 });
  });
});

describe('submissionBalance', () => {
  it('reports totals and per-round rates inside the window, with rounds as n', () => {
    const sessions = [
      session(daysAgo(2), { rounds: 5, subsFor: 2, subsAgainst: 1 }),
      session(daysAgo(20), { rounds: 5, subsFor: 1, subsAgainst: 3 }),
      session(daysAgo(45), { rounds: 10, subsFor: 9, subsAgainst: 9 }), // outside 30 days
    ];
    expect(submissionBalance(sessions, 30, NOW)).toEqual({
      subsFor: 3, subsAgainst: 4, forPerRound: 0.3, againstPerRound: 0.4, rounds: 10, sessions: 2, days: 30, n: 10,
    });
  });

  it('gives null rates when no rounds were logged', () => {
    const b = submissionBalance([session(daysAgo(1), { rounds: 0, subsFor: 1 })], 30, NOW);
    expect([b.forPerRound, b.againstPerRound, b.n]).toEqual([null, null, 0]);
  });
});

describe('proficiency', () => {
  const progress = [
    prog('hip-escape', 'reliable'),
    prog('upa-escape', 'drilling'),
    prog('elbow-knee-escape', 'introduced'),
    prog('armbar', 'needs-review'),
    prog('not-in-encyclopedia', 'live'),
  ];

  it('proficiencyBreakdown counts every encyclopedia record, missing progress as unseen', () => {
    const b = proficiencyBreakdown(progress, TECHNIQUES);
    expect(b.n).toBe(8);
    expect(b.overall).toEqual({ unseen: 4, introduced: 1, drilling: 1, situational: 0, live: 0, reliable: 1, 'needs-review': 1 });
    expect(b.byCategory.escape).toMatchObject({ unseen: 1, introduced: 1, drilling: 1 });
    expect(b.byCategory.submission).toMatchObject({ unseen: 1, 'needs-review': 1 });
    expect(Object.values(b.overall).reduce((a, c) => a + c, 0)).toBe(b.n);
  });

  it('categoryCoverage counts records at drilling+ and live+', () => {
    const c = categoryCoverage(progress, TECHNIQUES);
    expect(c.n).toBe(8);
    expect(c.categories.escape).toEqual({ total: 3, drilling: 1, live: 0, drillingShare: 1 / 3, liveShare: 0 });
    expect(c.categories.movement).toEqual({ total: 1, drilling: 1, live: 1, drillingShare: 1, liveShare: 1 });
    expect(c.categories.submission).toMatchObject({ total: 2, drilling: 1, live: 1 }); // needs-review had reached live
    expect(c.categories.takedown).toEqual({ total: 0, drilling: 0, live: 0, drillingShare: null, liveShare: null });
  });

  it('categoryCoverage can be limited to the user’s level', () => {
    const c = categoryCoverage(progress, TECHNIQUES, { maxLevel: 'white' });
    expect(c.n).toBe(5);
    expect(c.categories.submission.total).toBe(0);
    expect(categoryCoverage(progress, TECHNIQUES, { maxLevel: 'blue' }).n).toBe(7);
  });

  it('belt heuristics', () => {
    expect(focusCategoriesForBelt('white')).toEqual(['movement', 'position', 'escape']);
    expect(focusCategoriesForBelt('blue')).toEqual(['movement', 'position', 'escape', 'sweep', 'pass', 'submission', 'defense']);
    expect(focusCategoriesForBelt('black')).toHaveLength(11);
    expect(beltLevel({ system: 'adult', belt: 'purple' })).toBe('purple');
    expect(beltLevel({ system: 'youth', belt: 'grey-white' })).toBe('white');
    expect(beltLevel({ system: 'youth', belt: 'green' })).toBe('blue');
  });
});

describe('strengthsAndWeaknesses', () => {
  const progress = [prog('hip-escape', 'drilling'), prog('closed-guard-posture', 'drilling')];

  it('writes one time caught as "1 time", not "1 times"', () => {
    const sessions = [1, 2, 3, 4, 5].map((i) => session(daysAgo(i), { techniques: [st('armbar', i === 5 ? 'got-caught' : 'hit')] }));
    const position = strengthsAndWeaknesses(sessions, [], TECHNIQUES, NOW).strengths.find((x) => x.kind === 'position')!;
    expect(position.evidence).toContain('4 hits or successful defenses against 1 time caught,');
  });

  it('refuses to rank on thin evidence', () => {
    const few = Array.from({ length: LOW_DATA_MIN_SESSIONS - 1 }, (_, i) => session(daysAgo(i + 1), { techniques: [st('armbar', 'hit', 5), st('triangle', 'got-caught', 5)] }));
    expect(strengthsAndWeaknesses(few, progress, TECHNIQUES, NOW)).toEqual({ lowData: true, n: 4, windowDays: 180, strengths: [], weaknesses: [] });
    expect(strengthsAndWeaknesses([], [], TECHNIQUES, NOW)).toMatchObject({ lowData: true, n: 0 });
  });

  it('does not count sessions outside the window or S&C toward the threshold', () => {
    const sessions = [
      ...Array.from({ length: 4 }, (_, i) => session(daysAgo(i + 1))),
      session(daysAgo(300)),
      session(daysAgo(2), { type: 'conditioning' }),
    ];
    expect(strengthsAndWeaknesses(sessions, progress, TECHNIQUES, NOW)).toMatchObject({ lowData: true, n: 4 });
  });

  it('ranks strengths and weaknesses with evidence and n once there is enough data', () => {
    const sessions = [
      session(daysAgo(1), { positions: ['closed-guard'], techniques: [st('armbar', 'hit', 2), st('triangle', 'got-caught')] }),
      session(daysAgo(3), { positions: ['closed-guard'], techniques: [st('armbar', 'hit'), st('upa-escape', 'got-caught', 3)] }),
      session(daysAgo(5), { positions: ['closed-guard'], techniques: [st('triangle', 'hit'), st('armbar', 'defended')] }),
      session(daysAgo(8), { positions: ['mount'], techniques: [st('triangle', 'got-caught')] }),
      session(daysAgo(9), { positions: [] }),
    ];
    const r = strengthsAndWeaknesses(sessions, progress, TECHNIQUES, NOW, { belt: 'white' });
    expect(r).toMatchObject({ lowData: false, n: 5, windowDays: 180 });

    expect(r.strengths.map((s) => [s.kind, s.id, s.n])).toEqual([
      ['technique', 'armbar', 3],
      ['technique', 'triangle', 1],
      ['position', 'closed-guard', 7], // for: 3 armbar hits + 1 triangle hit + 1 defended = 5; against: 2 → 7 outcomes
    ]);
    expect(r.strengths[0].evidence).toBe('Hit live 3 times in your 5 sessions in the last 180 days.');
    expect(r.strengths[2].evidence).toContain('5 hits or successful defenses against 2 times caught');

    expect(r.weaknesses.map((w) => [w.kind, w.id, w.n])).toEqual([
      ['technique', 'upa-escape', 3],
      ['technique', 'triangle', 2],
    ]); // never-marked escapes and the never-logged side control are not weaknesses: the app cannot know why they are missing
    for (const i of [...r.strengths, ...r.weaknesses]) {
      expect(i.evidence.length).toBeGreaterThan(0);
      expect(i.label.length).toBeGreaterThan(0);
      expect(i.n).toBeGreaterThan(0);
    }
  });

  it('calls a category thin only from techniques the user started', () => {
    const sessions = Array.from({ length: 5 }, (_, i) => session(daysAgo(i + 1)));
    const none = strengthsAndWeaknesses(sessions, [], TECHNIQUES, NOW, { belt: 'white' });
    expect(none.weaknesses).toEqual([]);
    const escapes = TECHNIQUES.filter((t) => t.category === 'escape' && t.level === 'white').slice(0, 2);
    const some = strengthsAndWeaknesses(sessions, escapes.map((t) => prog(t.id, 'introduced')), TECHNIQUES, NOW, { belt: 'white' });
    expect(some.weaknesses.map((w) => [w.kind, w.id, w.n])).toEqual([['category', 'escape', 2]]);
    expect(some.weaknesses[0].evidence).toBe('0 of the 2 escape techniques you have started are at drilling or better (0%).');
  });

  it('names a position the user keeps getting stuck in, and one they keep getting out of', () => {
    const sessions = [1, 2, 3, 4, 5].map((d) => session(daysAgo(d), {
      positionOutcomes: [{ position: 'side-control', outcome: 'stuck' }, ...(d < 3 ? [{ position: 'mount' as const, outcome: 'escaped' as const }] : [])],
    }));
    expect(positionStruggles(sessions)).toEqual([
      { position: 'side-control', stuck: 5, escaped: 0, sessions: 5, n: 5 },
      { position: 'mount', stuck: 0, escaped: 2, sessions: 2, n: 2 },
    ]);
    const r = strengthsAndWeaknesses(sessions, [], TECHNIQUES, NOW);
    expect(r.weaknesses.map((w) => [w.kind, w.id, w.n, w.evidence])).toEqual([['position', 'side-control', 5, 'Stuck there 5 times and out 0 times in your 5 sessions in the last 180 days.']]);
    expect(r.strengths.map((w) => [w.kind, w.id, w.n])).toEqual([['position', 'mount', 2]]);
  });

  it('positionRecords exposes the for/against numbers behind the position ranking', () => {
    const sessions = [session(daysAgo(1), { techniques: [st('armbar', 'hit', 2), st('triangle', 'got-caught'), st('unknown-id', 'hit', 9)] })];
    expect(positionRecords(sessions, TECHNIQUES)).toEqual([{ position: 'closed-guard', for: 2, against: 1, n: 3 }]);
  });
});

describe('trends', () => {
  const sessions = [1, 2, 3, 4, 5, 5].map((v, i) => session(daysAgo(20 - i), { intensity: v, feel: 6 - v }));

  it('reports the mean of the last N, the N before, and a rolling series', () => {
    const t = intensityTrend(sessions, 3, 2);
    expect(t.n).toBe(3);
    expect(t.points.map((p) => p.value)).toEqual([4, 5, 5]);
    expect(t.points.map((p) => p.rolling)).toEqual([3.5, 4.5, 5]);
    expect(t.mean).toBeCloseTo(14 / 3);
    expect(t.previousMean).toBe(2);
    expect(t.delta).toBeCloseTo(14 / 3 - 2);
    expect(feelTrend(sessions, 3, 2).points.map((p) => p.value)).toEqual([2, 1, 1]);
  });

  it('sorts by date regardless of input order and copes with little data', () => {
    const t = intensityTrend([...sessions].reverse(), 10);
    expect(t.points.map((p) => p.value)).toEqual([1, 2, 3, 4, 5, 5]);
    expect([t.previousMean, t.delta]).toEqual([null, null]);
    expect(intensityTrend([], 10)).toEqual({ points: [], mean: null, previousMean: null, delta: null, n: 0 });
  });
});
