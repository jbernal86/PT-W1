import { describe, expect, it } from 'vitest';
import type { MatchRecord, Tournament } from '../../data/types';
import { bucketTournaments, competitionRecord, daysUntil, fmtDuration, recordLine, sortMatches, matchOutcomeProblem } from './record';

let seq = 0;
const match = (p: Partial<MatchRecord>): MatchRecord => ({
  id: `m${++seq}`, date: '2026-11-01', result: 'win', method: 'points', pointsFor: 0, pointsAgainst: 0, createdAt: `2026-11-01T10:00:${String(seq).padStart(2, '0')}`, ...p,
});
const tournament = (p: Partial<Tournament>): Tournament => ({
  id: `t${++seq}`, name: 'Open', date: '2027-01-10', rulesetId: 'ibjjf', attire: 'gi', status: 'planned', createdAt: '2026-12-01T09:00:00', ...p,
});

describe('competitionRecord', () => {
  it('is all zeroes for no matches', () => {
    const r = competitionRecord([]);
    expect(r).toMatchObject({ n: 0, wins: 0, losses: 0, draws: 0, subsFor: 0, subsAgainst: 0 });
    expect(r.byMethod.every((m) => m.total === 0)).toBe(true);
    expect(recordLine(r)).toBe('0-0-0');
  });

  it('counts results, methods and submissions for and against', () => {
    const r = competitionRecord([
      match({ result: 'win', method: 'submission', finish: 'armbar-from-guard', pointsFor: 2, pointsAgainst: 0 }),
      match({ result: 'win', method: 'submission', finish: 'armbar-from-guard' }),
      match({ result: 'win', method: 'points', pointsFor: 9, pointsAgainst: 2 }),
      match({ result: 'loss', method: 'submission', finish: 'Bow and arrow' }),
      match({ result: 'loss', method: 'advantages', pointsFor: 2, pointsAgainst: 2 }),
      match({ result: 'draw', method: 'decision' }),
    ]);
    expect(r).toMatchObject({ n: 6, wins: 3, losses: 2, draws: 1, subsFor: 2, subsAgainst: 1, pointsFor: 13, pointsAgainst: 4 });
    expect(recordLine(r)).toBe('3-2-1');
    const by = Object.fromEntries(r.byMethod.map((m) => [m.method, m]));
    expect(by.submission).toMatchObject({ wins: 2, losses: 1, draws: 0, total: 3 });
    expect(by.points).toMatchObject({ wins: 1, losses: 0, total: 1 });
    expect(by.advantages).toMatchObject({ wins: 0, losses: 1, total: 1 });
    expect(by.decision).toMatchObject({ draws: 1, total: 1 });
    expect(by.dq.total + by.walkover.total).toBe(0);
    expect(r.finishesFor).toEqual([{ finish: 'armbar-from-guard', count: 2 }]);
    expect(r.finishesAgainst).toEqual([{ finish: 'Bow and arrow', count: 1 }]);
    expect(r.byMethod.reduce((n, m) => n + m.total, 0)).toBe(r.n);
  });

  it('survives rows with missing numbers', () => {
    const r = competitionRecord([match({ pointsFor: undefined as unknown as number, pointsAgainst: Number.NaN })]);
    expect(r.pointsFor).toBe(0);
    expect(r.pointsAgainst).toBe(0);
  });
});

describe('sortMatches', () => {
  it('puts the newest first and breaks ties by entry order', () => {
    const a = match({ date: '2026-10-01' });
    const b = match({ date: '2026-12-01' });
    const c = match({ date: '2026-12-01' });
    expect(sortMatches([a, b, c]).map((m) => m.id)).toEqual([c.id, b.id, a.id]);
  });
});

describe('tournaments', () => {
  it('buckets by status and date', () => {
    const soon = tournament({ date: '2027-01-10' });
    const later = tournament({ date: '2027-03-02' });
    const today = tournament({ date: '2026-12-27' });
    const missed = tournament({ date: '2026-12-01' });
    const done = tournament({ date: '2026-09-09', status: 'done' });
    const withdrawn = tournament({ date: '2026-11-11', status: 'withdrawn' });
    const b = bucketTournaments([later, done, soon, withdrawn, missed, today], '2026-12-27');
    expect(b.upcoming.map((t) => t.id)).toEqual([today.id, soon.id, later.id]);
    expect(b.next?.id).toBe(today.id);
    expect(b.overdue.map((t) => t.id)).toEqual([missed.id]);
    expect(b.past.map((t) => t.id)).toEqual([withdrawn.id, done.id]);
    expect(bucketTournaments([done], '2026-12-27').next).toBeNull();
  });

  it('counts days out on the calendar', () => {
    expect(daysUntil('2026-12-27', '2026-12-27')).toBe(0);
    expect(daysUntil('2026-12-28', '2026-12-27')).toBe(1);
    expect(daysUntil('2027-01-10', '2026-12-27')).toBe(14);
    expect(daysUntil('2026-12-20', '2026-12-27')).toBe(-7);
    // across a daylight-saving change in most zones
    expect(daysUntil('2027-04-01', '2027-03-01')).toBe(31);
  });
});

describe('fmtDuration', () => {
  it('formats seconds as m:ss', () => {
    expect(fmtDuration(0)).toBe('0:00');
    expect(fmtDuration(65)).toBe('1:05');
    expect(fmtDuration(600)).toBe('10:00');
    expect(fmtDuration(undefined)).toBe('');
  });
});

describe('matchOutcomeProblem', () => {
  const m = { result: 'win', method: 'points', pointsFor: 4, pointsAgainst: 2 } as const;
  it('never lets an untouched form count as a result', () => {
    expect(matchOutcomeProblem({ result: '', method: '', pointsFor: 0, pointsAgainst: 0 })).toMatch(/Choose the result/);
    expect(matchOutcomeProblem({ result: 'win', method: '', pointsFor: 0, pointsAgainst: 0 })).toMatch(/how it was decided/);
  });
  it('checks the score against a result on points', () => {
    expect(matchOutcomeProblem(m)).toBeNull();
    expect(matchOutcomeProblem({ ...m, pointsFor: 0, pointsAgainst: 0 })).toMatch(/more points for you/);
    expect(matchOutcomeProblem({ ...m, pointsFor: 1 })).toMatch(/more points for you/);
    expect(matchOutcomeProblem({ ...m, result: 'loss' })).toMatch(/more points against you/);
    expect(matchOutcomeProblem({ ...m, result: 'loss', pointsFor: 0 })).toBeNull();
  });
  it('leaves the score alone for any other way of deciding a match', () => {
    expect(matchOutcomeProblem({ ...m, method: 'submission', pointsFor: 0, pointsAgainst: 9 })).toBeNull();
    expect(matchOutcomeProblem({ ...m, result: 'draw' })).toBeNull();
  });
});
