// Competition record: pure sums over MatchRecord rows. No rates are computed here without the sample
// size next to them; the UI always shows `n`.
import type { MatchMethod, MatchRecord, Tournament } from '../../data/types';

export const METHODS: MatchMethod[] = ['submission', 'points', 'advantages', 'decision', 'dq', 'walkover'];
export const METHOD_LABEL: Record<MatchMethod, string> = {
  submission: 'Submission', points: 'Points', advantages: 'Advantages', decision: 'Decision', dq: 'DQ', walkover: 'Walkover',
};
export const RESULT_LABEL: Record<MatchRecord['result'], string> = { win: 'Win', loss: 'Loss', draw: 'Draw' };
export const RESULT_LETTER: Record<MatchRecord['result'], string> = { win: 'W', loss: 'L', draw: 'D' };

export interface MethodRow {
  method: MatchMethod;
  wins: number;
  losses: number;
  draws: number;
  total: number;
}
export interface FinishCount {
  /** technique id or the free text the user typed */
  finish: string;
  count: number;
}
export interface CompetitionRecord {
  /** number of matches the record is built from */
  n: number;
  wins: number;
  losses: number;
  draws: number;
  /** every method, in display order, including methods with no matches */
  byMethod: MethodRow[];
  /** wins by submission */
  subsFor: number;
  /** losses by submission */
  subsAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
  /** finishes in wins by submission, most frequent first */
  finishesFor: FinishCount[];
  /** finishes in losses by submission, most frequent first */
  finishesAgainst: FinishCount[];
}

export function competitionRecord(matches: MatchRecord[]): CompetitionRecord {
  const byMethod = new Map<MatchMethod, MethodRow>(METHODS.map((m) => [m, { method: m, wins: 0, losses: 0, draws: 0, total: 0 }]));
  const forMap = new Map<string, number>();
  const againstMap = new Map<string, number>();
  const rec: CompetitionRecord = {
    n: matches.length, wins: 0, losses: 0, draws: 0, byMethod: [], subsFor: 0, subsAgainst: 0, pointsFor: 0, pointsAgainst: 0, finishesFor: [], finishesAgainst: [],
  };
  for (const m of matches) {
    const row = byMethod.get(m.method);
    if (m.result === 'win') { rec.wins++; if (row) row.wins++; }
    else if (m.result === 'loss') { rec.losses++; if (row) row.losses++; }
    else { rec.draws++; if (row) row.draws++; }
    if (row) row.total++;
    rec.pointsFor += num(m.pointsFor);
    rec.pointsAgainst += num(m.pointsAgainst);
    if (m.method === 'submission' && m.result !== 'draw') {
      const finish = m.finish?.trim();
      if (m.result === 'win') { rec.subsFor++; if (finish) forMap.set(finish, (forMap.get(finish) ?? 0) + 1); }
      else { rec.subsAgainst++; if (finish) againstMap.set(finish, (againstMap.get(finish) ?? 0) + 1); }
    }
  }
  rec.byMethod = METHODS.map((m) => byMethod.get(m)!);
  rec.finishesFor = rank(forMap);
  rec.finishesAgainst = rank(againstMap);
  return rec;
}

/** "3-1-0" */
export const recordLine = (r: Pick<CompetitionRecord, 'wins' | 'losses' | 'draws'>): string => `${r.wins}-${r.losses}-${r.draws}`;

/** Newest first; ties broken by creation time so two matches on one day keep the order they were entered in reverse. */
export function sortMatches(matches: MatchRecord[]): MatchRecord[] {
  return [...matches].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export interface TournamentBuckets {
  /** planned and not yet past, soonest first */
  upcoming: Tournament[];
  /** planned with a date before today: needs a result or a withdrawal */
  overdue: Tournament[];
  /** done or withdrawn, newest first */
  past: Tournament[];
  /** the soonest upcoming tournament */
  next: Tournament | null;
}

/** `today` is a local "YYYY-MM-DD". */
export function bucketTournaments(list: Tournament[], today: string): TournamentBuckets {
  const day = (t: Tournament) => t.date.slice(0, 10);
  const upcoming = list.filter((t) => t.status === 'planned' && day(t) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const overdue = list.filter((t) => t.status === 'planned' && day(t) < today).sort((a, b) => b.date.localeCompare(a.date));
  const past = list.filter((t) => t.status !== 'planned').sort((a, b) => b.date.localeCompare(a.date));
  return { upcoming, overdue, past, next: upcoming[0] ?? null };
}

/** Whole calendar days from `today` to `date` (both local "YYYY-MM-DD"); negative when the date has passed. */
export function daysUntil(date: string, today: string): number {
  const utc = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  return Math.round((utc(date) - utc(today)) / 86_400_000);
}

/** "12:05" from seconds; empty string when unknown. */
export function fmtDuration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec) || sec < 0) return '';
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const rank = (m: Map<string, number>): FinishCount[] =>
  [...m.entries()].map(([finish, count]) => ({ finish, count })).sort((a, b) => b.count - a.count || a.finish.localeCompare(b.finish));

/** The parts of the match form that decide the result. Result and method start empty: neither is ever assumed. */
export interface MatchOutcome { result: MatchRecord['result'] | ''; method: MatchMethod | ''; pointsFor: number; pointsAgainst: number }

/** Why this outcome cannot be recorded yet, or null. Keeps an untouched form from becoming a 0-0 win on points. */
export function matchOutcomeProblem(m: MatchOutcome): string | null {
  if (!m.result) return 'Choose the result: win, loss or draw.';
  if (!m.method) return 'Choose how it was decided.';
  if (m.method === 'points') {
    if (m.result === 'win' && m.pointsFor <= m.pointsAgainst) return 'A win on points needs more points for you than against you. Enter the score, or choose another way it was decided.';
    if (m.result === 'loss' && m.pointsFor >= m.pointsAgainst) return 'A loss on points needs more points against you than for you. Enter the score, or choose another way it was decided.';
  }
  return null;
}
