import { describe, expect, it } from 'vitest';
import type { Proficiency, ReviewGrade, ReviewLog, TechniqueOutcome, TechniqueProgress } from '../data/types';
import { addDays, isoDate, toLocalIso } from './dates';
import {
  DEFAULT_EASE, MAX_INTERVAL_DAYS, MIN_EASE, RELIABLE_POLICY, SRS_ALGORITHM,
  applyMatEvidence, daysOverdue, dueQueue, matEvidenceGrade, newProgress, proficiencyRank, retention, review,
} from './srs';

const NOW = new Date(2026, 11, 27, 21, 15); // Sunday 27 Dec 2026, 21:15 local
const dueOn = (days: number) => `${isoDate(addDays(NOW, days))}T00:00:00`;

const ALL_STATES: Proficiency[] = ['unseen', 'introduced', 'drilling', 'situational', 'live', 'reliable', 'needs-review'];
const ALL_OUTCOMES: TechniqueOutcome[] = ['learned', 'drilled', 'hit', 'attempted', 'got-caught', 'defended'];

function prog(over: Partial<TechniqueProgress> = {}): TechniqueProgress {
  return { ...newProgress('armbar', NOW), ...over };
}

function grades(start: TechniqueProgress, ...gs: ReviewGrade[]): TechniqueProgress {
  return gs.reduce((p, g) => review(p, g, NOW, 'recall').progress, start);
}

describe('newProgress', () => {
  it('starts unseen with SM-2 defaults', () => {
    expect(newProgress('hip-escape', NOW)).toEqual({
      techniqueId: 'hip-escape', state: 'unseen', inGame: false, favourite: false,
      intervalDays: 0, ease: 2.5, reps: 0, lapses: 0, updatedAt: toLocalIso(NOW),
    });
  });

  it('is named honestly', () => {
    expect(SRS_ALGORITHM).toBe('SM-2 style');
    expect(SRS_ALGORITHM).not.toMatch(/fsrs/i);
  });
});

describe('review — interval growth', () => {
  it('goes 1 → 3 → interval × ease on good, with ease unchanged', () => {
    const a = grades(prog({ state: 'drilling' }), 'good');
    expect([a.intervalDays, a.reps, a.ease]).toEqual([1, 1, 2.5]);
    const b = grades(a, 'good');
    expect([b.intervalDays, b.reps]).toEqual([3, 2]);
    const c = grades(b, 'good');
    expect(c.intervalDays).toBe(8); // 3 × 2.5 = 7.5 → 8
    expect(grades(c, 'good').intervalDays).toBe(20);
  });

  it('sets due to local midnight of now + interval, and stamps lastReviewed', () => {
    const { progress } = review(prog({ state: 'drilling', reps: 1, intervalDays: 1 }), 'good', NOW, 'recall');
    expect(progress.due).toBe(dueOn(3));
    expect(progress.lastReviewed).toBe(toLocalIso(NOW));
    expect(progress.updatedAt).toBe(toLocalIso(NOW));
  });

  it("'easy' adds 0.15 ease and a 1.3 bonus", () => {
    const first = grades(prog({ state: 'drilling' }), 'easy');
    expect([first.intervalDays, first.ease]).toEqual([2, 2.65]); // ceil(1 × 1.3)
    const later = grades(prog({ state: 'drilling', reps: 3, intervalDays: 10, ease: 2.5 }), 'easy');
    expect([later.intervalDays, later.ease]).toEqual([33, 2.65]); // ceil(25 × 1.3) = 33
  });

  it("'hard' multiplies by 1.2, always grows by at least a day, and lowers ease by 0.15", () => {
    const later = grades(prog({ state: 'drilling', reps: 3, intervalDays: 10, ease: 2.5 }), 'hard');
    expect([later.intervalDays, later.ease, later.reps]).toEqual([12, 2.35, 4]);
    const early = grades(prog({ state: 'drilling', reps: 1, intervalDays: 1 }), 'hard');
    expect(early.intervalDays).toBe(2);
    expect(grades(prog({ state: 'drilling' }), 'hard').intervalDays).toBe(1);
  });

  it('grows monotonically under repeated good reviews and caps at 180 days', () => {
    let p = prog({ state: 'drilling' });
    let previous = 0;
    for (let i = 0; i < 12; i++) {
      p = grades(p, 'good');
      expect(p.intervalDays).toBeGreaterThanOrEqual(previous);
      expect(p.intervalDays).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
      previous = p.intervalDays;
    }
    expect(p.intervalDays).toBe(MAX_INTERVAL_DAYS);
    expect(grades(prog({ reps: 6, intervalDays: 170, ease: 2.5 }), 'easy').intervalDays).toBe(180);
  });

  it('never lets ease fall below 1.3', () => {
    const p = grades(prog({ state: 'drilling' }), 'again', 'again', 'again', 'again', 'again', 'again', 'again', 'hard', 'hard');
    expect(p.ease).toBe(MIN_EASE);
  });

  it('recovers from corrupt numbers instead of producing NaN', () => {
    const p = grades(prog({ state: 'drilling', ease: Number.NaN, intervalDays: Number.NaN, reps: 4 }), 'good');
    expect(p.ease).toBe(DEFAULT_EASE);
    expect(Number.isFinite(p.intervalDays)).toBe(true);
    expect(p.due).toBeDefined();
  });
});

describe('review — lapses', () => {
  it("'again' resets to 1 day, counts a lapse, lowers ease and resets reps", () => {
    const p = grades(prog({ state: 'drilling', reps: 4, intervalDays: 30, ease: 2.5 }), 'again');
    expect([p.intervalDays, p.lapses, p.reps, p.ease]).toEqual([1, 1, 0, 2.3]);
    expect(p.due).toBe(dueOn(1));
    expect(p.state).toBe('drilling'); // only live / reliable get flagged
  });

  it("flags 'live' and 'reliable' as needs-review on a lapse", () => {
    expect(grades(prog({ state: 'live' }), 'again').state).toBe('needs-review');
    expect(grades(prog({ state: 'reliable' }), 'again').state).toBe('needs-review');
    for (const s of ['introduced', 'drilling', 'situational'] as const) expect(grades(prog({ state: s }), 'again').state).toBe(s);
  });

  it('restarts the 1 → 3 ladder after a lapse', () => {
    const p = grades(prog({ state: 'live', reps: 5, intervalDays: 60 }), 'again', 'good', 'good');
    expect([p.intervalDays, p.reps, p.lapses]).toEqual([3, 2, 1]);
  });

  it("clears needs-review to 'live' on good/easy but not on hard — and never back to 'reliable'", () => {
    const lapsed = grades(prog({ state: 'reliable', reps: 5, intervalDays: 60 }), 'again');
    expect(grades(lapsed, 'hard').state).toBe('needs-review');
    expect(grades(lapsed, 'good').state).toBe('live');
    expect(grades(lapsed, 'easy').state).toBe('live');
  });

  it("moves 'unseen' to 'introduced' on any review so the card enters the cycle", () => {
    for (const g of ['again', 'hard', 'good', 'easy'] as const) expect(grades(prog(), g).state).toBe('introduced');
  });

  it('never produces reliable from any other state, whatever the grades', () => {
    for (const s of ALL_STATES.filter((x) => x !== 'reliable')) {
      let p = prog({ state: s });
      for (let i = 0; i < 20; i++) {
        p = grades(p, 'easy');
        expect(p.state).not.toBe('reliable');
      }
    }
  });
});

describe('review — log', () => {
  it('returns a log entry for the store and does not mutate the input', () => {
    const before = prog({ state: 'drilling' });
    const frozen = JSON.stringify(before);
    const { log } = review(before, 'good', NOW, 'quiz');
    expect(log).toEqual({ id: `rv-armbar-${NOW.getTime()}-quiz-good`, techniqueId: 'armbar', date: toLocalIso(NOW), grade: 'good', source: 'quiz' });
    expect(JSON.stringify(before)).toBe(frozen);
  });
});

describe('applyMatEvidence', () => {
  it("'learned' → at least introduced, due tomorrow at the latest", () => {
    const p = applyMatEvidence(prog(), 'learned', NOW);
    expect(p.state).toBe('introduced');
    expect(p.due).toBe(dueOn(1));
    expect([p.reps, p.intervalDays, p.ease]).toEqual([0, 0, 2.5]); // not a review
    // pulls a far-off review forward, but never pushes an overdue one back
    expect(applyMatEvidence(prog({ state: 'drilling', due: dueOn(40) }), 'learned', NOW).due).toBe(dueOn(1));
    expect(applyMatEvidence(prog({ state: 'drilling', due: dueOn(-5) }), 'learned', NOW).due).toBe(dueOn(-5));
  });

  it("'drilled' → at least drilling and counts as a good review", () => {
    const p = applyMatEvidence(prog(), 'drilled', NOW);
    expect([p.state, p.reps, p.intervalDays, p.ease]).toEqual(['drilling', 1, 1, 2.5]);
    expect(p.lastReviewed).toBe(toLocalIso(NOW));
    expect(applyMatEvidence(prog({ state: 'live' }), 'drilled', NOW).state).toBe('live');
  });

  it("'attempted' → at least situational, due within 3 days, schedule otherwise untouched", () => {
    const p = applyMatEvidence(prog({ state: 'drilling', reps: 2, intervalDays: 8, due: dueOn(8) }), 'attempted', NOW);
    expect([p.state, p.reps, p.intervalDays, p.due]).toEqual(['situational', 2, 8, dueOn(3)]);
    expect(applyMatEvidence(prog({ state: 'drilling', due: dueOn(2) }), 'attempted', NOW).due).toBe(dueOn(2));
  });

  it("'hit' → at least live and counts as an easy review", () => {
    const p = applyMatEvidence(prog({ state: 'drilling' }), 'hit', NOW);
    expect([p.state, p.reps, p.intervalDays, p.ease]).toEqual(['live', 1, 2, 2.65]);
    expect(applyMatEvidence(prog({ state: 'needs-review' }), 'hit', NOW).state).toBe('live');
  });

  it("'defended' and 'got-caught' say nothing about performing the technique: record returned untouched", () => {
    const before = prog({ state: 'situational', due: dueOn(4) });
    expect(applyMatEvidence(before, 'defended', NOW)).toBe(before);
    expect(applyMatEvidence(before, 'got-caught', NOW)).toBe(before);
  });

  it('never demotes and never sets reliable, for every state × outcome', () => {
    for (const state of ALL_STATES) {
      for (const outcome of ALL_OUTCOMES) {
        const next = applyMatEvidence(prog({ state }), outcome, NOW);
        expect(proficiencyRank(next.state), `${state} + ${outcome}`).toBeGreaterThanOrEqual(proficiencyRank(state));
        if (state !== 'reliable') expect(next.state, `${state} + ${outcome}`).not.toBe('reliable');
        if (state === 'reliable') expect(next.state).toBe('reliable');
      }
    }
  });

  it('never reaches reliable however many hits are logged', () => {
    let p = prog();
    for (let i = 0; i < 50; i++) p = applyMatEvidence(p, 'hit', addDays(NOW, i));
    expect(p.state).toBe('live');
    expect(RELIABLE_POLICY).toMatch(/only ever set by you/i);
  });

  it('maps outcomes to review grades for callers that keep a mat log', () => {
    expect(ALL_OUTCOMES.map(matEvidenceGrade)).toEqual([null, 'good', 'easy', null, null, null]);
  });
});

describe('dueQueue', () => {
  const list: TechniqueProgress[] = [
    prog({ techniqueId: 'not-due', state: 'drilling', due: dueOn(2) }),
    prog({ techniqueId: 'overdue-3', state: 'drilling', due: dueOn(-3) }),
    prog({ techniqueId: 'unseen-overdue', state: 'unseen', due: dueOn(-30) }),
    prog({ techniqueId: 'overdue-10-easy', state: 'live', due: dueOn(-10), ease: 2.8 }),
    prog({ techniqueId: 'overdue-10-shaky', state: 'needs-review', due: dueOn(-10), ease: 1.4 }),
    prog({ techniqueId: 'due-today', state: 'introduced', due: dueOn(0) }),
    prog({ techniqueId: 'no-due-date', state: 'drilling' }),
  ];

  it('orders most overdue first, then lowest ease, and excludes unseen and not-yet-due', () => {
    expect(dueQueue(list, NOW).map((p) => p.techniqueId)).toEqual(['overdue-10-shaky', 'overdue-10-easy', 'overdue-3', 'due-today', 'no-due-date']);
  });

  it('honours the limit and leaves the input untouched', () => {
    const order = list.map((p) => p.techniqueId);
    expect(dueQueue(list, NOW, 2).map((p) => p.techniqueId)).toEqual(['overdue-10-shaky', 'overdue-10-easy']);
    expect(dueQueue(list, NOW, 0)).toEqual([]);
    expect(list.map((p) => p.techniqueId)).toEqual(order);
  });

  it('is due all day on the due date, but not the evening before', () => {
    const card = [prog({ state: 'drilling', due: dueOn(1) })];
    expect(dueQueue(card, NOW)).toHaveLength(0);
    expect(dueQueue(card, new Date(2026, 11, 28, 0, 0))).toHaveLength(1);
  });

  it('reports days overdue', () => {
    expect(daysOverdue(list[1], NOW)).toBe(3);
    expect(daysOverdue(list[0], NOW)).toBe(-2);
    expect(daysOverdue(list[6], NOW)).toBe(0);
  });
});

describe('retention', () => {
  const log = (daysAgo: number, grade: ReviewGrade, source: ReviewLog['source']): ReviewLog => ({
    id: `${daysAgo}-${grade}-${source}`, techniqueId: 'armbar', date: toLocalIso(addDays(NOW, -daysAgo)), grade, source,
  });

  it('is the share of recall/quiz reviews graded good or easy in the window, with the sample size', () => {
    const logs = [
      log(0, 'good', 'recall'), log(1, 'easy', 'quiz'), log(2, 'hard', 'recall'), log(3, 'again', 'quiz'),
      log(1, 'easy', 'mat'), // mat evidence is not a recall test
      log(40, 'good', 'recall'), // outside the window
    ];
    expect(retention(logs, NOW, 30)).toEqual({ rate: 0.5, good: 2, n: 4, days: 30 });
    expect(retention(logs, NOW, 60).n).toBe(5);
  });

  it('returns a null rate, not 0 or 100%, when there is nothing to measure', () => {
    expect(retention([], NOW, 30)).toEqual({ rate: null, good: 0, n: 0, days: 30 });
  });
});
