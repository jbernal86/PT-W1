// Pure aggregations over the training journal and technique records.
//
// Rules for everything in here:
// - no storage, no clock: plain arrays in, plain objects out, `now` passed in where a window is involved;
// - every result carries its sample size `n`, so the UI can show "based on n sessions" and stay honest;
// - nothing is estimated or smoothed beyond what the function name says.
//
// "Mat sessions" are every session type except 'conditioning' (S&C). Volume and streaks count all
// sessions (training is training); mat time, attire and position numbers count mat sessions only.

import type {
  AdultBelt,
  PositionId,
  Proficiency,
  Rank,
  Session,
  SessionType,
  Technique,
  TechniqueCategory,
  TechniqueOutcome,
  TechniqueProgress,
} from '../data/types';
import { ADULT_BELTS, CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, SESSION_LABEL } from '../data/types';
import { addDays, dayDiff, isValidDate, isWithinLastDays, isoDate, isoWeekKey, parseDate, startOfWeek } from './dates';
import { isAtLeast } from './srs';

// ------------------------------------------------------------------------------------------------
// Shared helpers

const ALL_POSITIONS = Object.keys(POSITION_LABEL) as PositionId[];
const ALL_CATEGORIES = Object.keys(CATEGORY_LABEL) as TechniqueCategory[];
const ALL_SESSION_TYPES = Object.keys(SESSION_LABEL) as SessionType[];
const ALL_STATES = Object.keys(PROFICIENCY_LABEL) as Proficiency[];
const ALL_OUTCOMES: TechniqueOutcome[] = ['learned', 'drilled', 'hit', 'attempted', 'got-caught', 'defended'];

function num(x: number): number {
  return Number.isFinite(x) ? Math.max(0, x) : 0;
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
}

/** Everything except S&C counts as time on the mat. */
export function isMatSession(s: Session): boolean {
  return s.type !== 'conditioning';
}

export function sessionDate(s: Session): Date {
  return parseDate(s.date);
}

/** Sessions with a readable date, oldest first. */
export function sortedSessions(sessions: Session[]): Session[] {
  return sessions
    .filter((s) => isValidDate(sessionDate(s)))
    .sort((a, b) => sessionDate(a).getTime() - sessionDate(b).getTime() || a.id.localeCompare(b.id));
}

/** Sessions on the last `days` calendar days ending today (today counts). */
export function sessionsInLastDays(sessions: Session[], now: Date, days: number): Session[] {
  return sessions.filter((s) => isWithinLastDays(sessionDate(s), now, days));
}

function outcomeCount(count: number | undefined): number {
  return count !== undefined && Number.isFinite(count) && count >= 1 ? Math.floor(count) : 1;
}

// ------------------------------------------------------------------------------------------------
// Belt heuristics (shared with the coach)

/**
 * Adult-level equivalent used ONLY to pick which encyclopedia material is "at the user's level".
 * Youth mapping is a ROLLFORGE heuristic (white/grey/yellow → white-level material, orange/green →
 * blue-level material), not a rule of any federation.
 */
export function beltLevel(rank: Pick<Rank, 'system' | 'belt'>): AdultBelt {
  if (rank.system === 'adult') {
    return (ADULT_BELTS as string[]).includes(rank.belt) ? (rank.belt as AdultBelt) : 'white';
  }
  return rank.belt.startsWith('orange') || rank.belt.startsWith('green') ? 'blue' : 'white';
}

export function isAtOrBelowLevel(techniqueLevel: AdultBelt, level: AdultBelt): boolean {
  return ADULT_BELTS.indexOf(techniqueLevel) <= ADULT_BELTS.indexOf(level);
}

/** Categories each belt ADDS to the list the coach treats as important. A study heuristic, not a requirement. */
export const CATEGORY_FOCUS_ADDED_AT: Record<AdultBelt, TechniqueCategory[]> = {
  white: ['movement', 'position', 'escape'],
  blue: ['sweep', 'pass', 'submission', 'defense'],
  purple: ['guard-retention', 'transition', 'takedown'],
  brown: ['control'],
  black: [],
};

/** Cumulative list: a blue belt's focus is white's plus blue's, and so on. */
export function focusCategoriesForBelt(level: AdultBelt): TechniqueCategory[] {
  const out: TechniqueCategory[] = [];
  for (const belt of ADULT_BELTS) {
    out.push(...CATEGORY_FOCUS_ADDED_AT[belt]);
    if (belt === level) break;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Volume and consistency

export interface WeekBucket {
  /** Monday of the week, local "YYYY-MM-DD" */
  weekStart: string;
  /** e.g. "2026-W52" */
  isoWeek: string;
  sessions: number;
  minutes: number;
  rounds: number;
}
export interface WeeklyVolume {
  /** oldest week first; the last entry is the current week */
  weeks: WeekBucket[];
  /** sessions that fell inside the window */
  n: number;
}

export function weeklyVolume(sessions: Session[], now: Date, weeks: number): WeeklyVolume {
  const count = Math.max(0, Math.floor(weeks));
  const thisWeek = startOfWeek(now);
  const buckets: WeekBucket[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    buckets.push({ weekStart: isoDate(start), isoWeek: isoWeekKey(start), sessions: 0, minutes: 0, rounds: 0 });
  }
  let n = 0;
  for (const s of sessions) {
    const d = sessionDate(s);
    if (!isValidDate(d)) continue;
    const weeksAgo = dayDiff(startOfWeek(d), thisWeek) / 7;
    if (weeksAgo < 0 || weeksAgo >= count) continue;
    const bucket = buckets[count - 1 - weeksAgo];
    bucket.sessions += 1;
    bucket.minutes += num(s.durationMin);
    bucket.rounds += num(s.rounds);
    n += 1;
  }
  return { weeks: buckets, n };
}

export interface Streaks {
  /** consecutive weeks at or above target, ending this week (or last week while this week is still in progress) */
  current: number;
  best: number;
  thisWeek: number;
  /** the target actually used (at least 1) */
  target: number;
  /** weeks examined, from the first logged session's week to this week */
  weeksConsidered: number;
  /** sessions examined */
  n: number;
}

export function streaks(sessions: Session[], now: Date, weeklyTarget: number): Streaks {
  const target = Math.max(1, Math.floor(num(weeklyTarget)) || 1);
  const thisWeek = startOfWeek(now);
  const perWeek = new Map<number, number>(); // weeks ago → sessions
  let oldest = 0;
  let n = 0;
  for (const s of sessions) {
    const d = sessionDate(s);
    if (!isValidDate(d)) continue;
    const weeksAgo = dayDiff(startOfWeek(d), thisWeek) / 7;
    if (weeksAgo < 0) continue; // future-dated
    perWeek.set(weeksAgo, (perWeek.get(weeksAgo) ?? 0) + 1);
    oldest = Math.max(oldest, weeksAgo);
    n += 1;
  }
  const met = (weeksAgo: number) => (perWeek.get(weeksAgo) ?? 0) >= target;

  let best = 0;
  let run = 0;
  for (let w = oldest; w >= 0; w--) {
    run = met(w) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  // The current week is still in progress: missing the target so far does not break the streak.
  let current = 0;
  for (let w = met(0) ? 0 : 1; w <= oldest && met(w); w++) current += 1;

  return { current, best, thisWeek: perWeek.get(0) ?? 0, target, weeksConsidered: n === 0 ? 0 : oldest + 1, n };
}

export interface MatTime {
  hours: number;
  minutes: number;
  /** mat sessions (everything except S&C) */
  sessions: number;
  rounds: number;
  /** local "YYYY-MM-DD" of the earliest mat session */
  firstSession: string | null;
  /** S&C sessions left out of the totals above */
  offMatSessions: number;
  n: number;
}

export function matTime(sessions: Session[]): MatTime {
  const mat = sortedSessions(sessions).filter(isMatSession);
  const minutes = mat.reduce((sum, s) => sum + num(s.durationMin), 0);
  return {
    hours: minutes / 60,
    minutes,
    sessions: mat.length,
    rounds: mat.reduce((sum, s) => sum + num(s.rounds), 0),
    firstSession: mat.length > 0 ? isoDate(sessionDate(mat[0])) : null,
    offMatSessions: sessions.filter((s) => !isMatSession(s)).length,
    n: mat.length,
  };
}

// ------------------------------------------------------------------------------------------------
// Splits

export interface AttireSplit {
  gi: number;
  nogi: number;
  /** 0–1, null when n is 0 */
  giShare: number | null;
  nogiShare: number | null;
  /** mat sessions counted */
  n: number;
}

export function attireSplit(sessions: Session[]): AttireSplit {
  const mat = sessions.filter(isMatSession);
  const gi = mat.filter((s) => s.attire === 'gi').length;
  const nogi = mat.length - gi;
  return { gi, nogi, giShare: mat.length ? gi / mat.length : null, nogiShare: mat.length ? nogi / mat.length : null, n: mat.length };
}

export interface TypeSplit {
  counts: Record<SessionType, number>;
  n: number;
}

export function typeSplit(sessions: Session[]): TypeSplit {
  const counts = Object.fromEntries(ALL_SESSION_TYPES.map((t) => [t, 0])) as Record<SessionType, number>;
  for (const s of sessions) counts[s.type] = (counts[s.type] ?? 0) + 1;
  return { counts, n: sessions.length };
}

export interface PositionExposure {
  /** mat sessions that touched each position (a session counts once per position) */
  counts: Record<PositionId, number>;
  /** positions with at least one session, most-logged first */
  ranked: { position: PositionId; sessions: number }[];
  /** sum of `counts` — the denominator for "share of position entries" */
  entries: number;
  /** mat sessions that touched at least one position */
  sessionsWithPositions: number;
  /** mat sessions examined */
  n: number;
}

/**
 * Sessions touching each position. By default only `session.positions` is read. Pass the encyclopedia
 * as `techniques` to also count the start position of every technique logged in the session.
 */
export function positionExposure(sessions: Session[], techniques?: Technique[]): PositionExposure {
  const counts = Object.fromEntries(ALL_POSITIONS.map((p) => [p, 0])) as Record<PositionId, number>;
  const byId = techniques ? new Map(techniques.map((t) => [t.id, t])) : null;
  const mat = sessions.filter(isMatSession);
  let sessionsWithPositions = 0;
  for (const s of mat) {
    const touched = new Set<PositionId>(s.positions);
    if (byId) {
      for (const st of s.techniques) {
        const t = byId.get(st.techniqueId);
        if (t) touched.add(t.position);
      }
    }
    if (touched.size > 0) sessionsWithPositions += 1;
    for (const p of touched) if (p in counts) counts[p] += 1;
  }
  const ranked = ALL_POSITIONS.filter((p) => counts[p] > 0)
    .map((position) => ({ position, sessions: counts[position] }))
    .sort((a, b) => b.sessions - a.sessions || a.position.localeCompare(b.position));
  return { counts, ranked, entries: ranked.reduce((sum, r) => sum + r.sessions, 0), sessionsWithPositions, n: mat.length };
}

// ------------------------------------------------------------------------------------------------
// Outcomes

export type OutcomeCounts = Record<TechniqueOutcome, number> & {
  /** all outcome events for this technique */
  total: number;
  /** sessions in which the technique appears with any outcome */
  sessions: number;
};
export interface OutcomeByTechnique {
  byTechnique: Record<string, OutcomeCounts>;
  /** total outcome events (an entry with `count: 3` is 3 events; a missing count is 1) */
  n: number;
}

export function outcomeByTechnique(sessions: Session[]): OutcomeByTechnique {
  const byTechnique: Record<string, OutcomeCounts> = {};
  let n = 0;
  for (const s of sessions) {
    const seen = new Set<string>();
    for (const st of s.techniques) {
      let row = byTechnique[st.techniqueId];
      if (!row) {
        row = { learned: 0, drilled: 0, hit: 0, attempted: 0, 'got-caught': 0, defended: 0, total: 0, sessions: 0 };
        byTechnique[st.techniqueId] = row;
      }
      if (!ALL_OUTCOMES.includes(st.outcome)) continue;
      const c = outcomeCount(st.count);
      row[st.outcome] += c;
      row.total += c;
      n += c;
      if (!seen.has(st.techniqueId)) {
        seen.add(st.techniqueId);
        row.sessions += 1;
      }
    }
  }
  return { byTechnique, n };
}

export interface SubmissionBalance {
  subsFor: number;
  subsAgainst: number;
  /** submissions per live round; null when no rounds were logged */
  forPerRound: number | null;
  againstPerRound: number | null;
  rounds: number;
  sessions: number;
  days: number;
  /** sample size = live rounds in the window */
  n: number;
}

export function submissionBalance(sessions: Session[], days: number, now: Date): SubmissionBalance {
  const inWindow = sessionsInLastDays(sessions, now, days).filter(isMatSession);
  const subsFor = inWindow.reduce((sum, s) => sum + num(s.subsFor), 0);
  const subsAgainst = inWindow.reduce((sum, s) => sum + num(s.subsAgainst), 0);
  const rounds = inWindow.reduce((sum, s) => sum + num(s.rounds), 0);
  return {
    subsFor,
    subsAgainst,
    forPerRound: rounds > 0 ? subsFor / rounds : null,
    againstPerRound: rounds > 0 ? subsAgainst / rounds : null,
    rounds,
    sessions: inWindow.length,
    days,
    n: rounds,
  };
}

// ------------------------------------------------------------------------------------------------
// Proficiency

function emptyStateCounts(): Record<Proficiency, number> {
  return Object.fromEntries(ALL_STATES.map((s) => [s, 0])) as Record<Proficiency, number>;
}

export interface ProficiencyBreakdown {
  overall: Record<Proficiency, number>;
  byCategory: Record<TechniqueCategory, Record<Proficiency, number>>;
  /** encyclopedia records counted (a technique with no progress record is 'unseen') */
  n: number;
}

export function proficiencyBreakdown(progress: TechniqueProgress[], techniques: Technique[]): ProficiencyBreakdown {
  const state = new Map(progress.map((p) => [p.techniqueId, p.state]));
  const overall = emptyStateCounts();
  const byCategory = Object.fromEntries(ALL_CATEGORIES.map((c) => [c, emptyStateCounts()])) as Record<TechniqueCategory, Record<Proficiency, number>>;
  for (const t of techniques) {
    const s = state.get(t.id) ?? 'unseen';
    overall[s] += 1;
    byCategory[t.category][s] += 1;
  }
  return { overall, byCategory, n: techniques.length };
}

export interface CategoryCoverageRow {
  /** encyclopedia records in the category (after the optional level filter) */
  total: number;
  /** at 'drilling' or better ('needs-review' counts — it had reached live rolling) */
  drilling: number;
  /** at 'live' or better */
  live: number;
  /** drilling / total, null when total is 0 */
  drillingShare: number | null;
  liveShare: number | null;
}
export interface CategoryCoverage {
  categories: Record<TechniqueCategory, CategoryCoverageRow>;
  /** encyclopedia records counted */
  n: number;
}

/**
 * Pass `maxLevel` to count only techniques usually introduced at or below that belt ("at your level"). Pass `startedOnly` to
 * count only what the user has marked or logged: the library is not a list of what someone should know, so anything said
 * about the user must use this.
 */
export function categoryCoverage(progress: TechniqueProgress[], techniques: Technique[], opts: { maxLevel?: AdultBelt; startedOnly?: boolean } = {}): CategoryCoverage {
  const state = new Map(progress.map((p) => [p.techniqueId, p.state]));
  const categories = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, { total: 0, drilling: 0, live: 0, drillingShare: null, liveShare: null } satisfies CategoryCoverageRow]),
  ) as Record<TechniqueCategory, CategoryCoverageRow>;
  let n = 0;
  for (const t of techniques) {
    if (opts.maxLevel && !isAtOrBelowLevel(t.level, opts.maxLevel)) continue;
    const row = categories[t.category];
    const s = state.get(t.id) ?? 'unseen';
    if (opts.startedOnly && !isAtLeast(s, 'introduced')) continue;
    row.total += 1;
    if (isAtLeast(s, 'drilling')) row.drilling += 1;
    if (isAtLeast(s, 'live')) row.live += 1;
    n += 1;
  }
  for (const c of ALL_CATEGORIES) {
    const row = categories[c];
    row.drillingShare = row.total ? row.drilling / row.total : null;
    row.liveShare = row.total ? row.live / row.total : null;
  }
  return { categories, n };
}

// ------------------------------------------------------------------------------------------------
// Strengths and weaknesses

/** Below this many sessions in the window nothing is ranked. */
export const LOW_DATA_MIN_SESSIONS = 5;
/** A focus category is a weakness when fewer than this share of its records are at 'drilling' or better. */
export const LOW_COVERAGE_SHARE = 0.3;
/** …and only when the user has started at least this many of them. */
export const MIN_STARTED_FOR_GAP = 2;
export const STRENGTHS_WINDOW_DAYS = 180;

export interface Insight {
  kind: 'technique' | 'position' | 'category';
  /** technique id, position id or category */
  id: string;
  label: string;
  /** the numbers behind the claim, ready to show */
  evidence: string;
  /** sample size behind this single insight */
  n: number;
}
export interface StrengthsAndWeaknesses {
  /** true when there are fewer than LOW_DATA_MIN_SESSIONS mat sessions in the window; both lists are then empty */
  lowData: boolean;
  /** mat sessions in the window */
  n: number;
  windowDays: number;
  strengths: Insight[];
  weaknesses: Insight[];
}

export interface PositionRecord {
  position: PositionId;
  /** hits + successful defences logged on techniques that start in this position */
  for: number;
  /** times caught by techniques that start in this position */
  against: number;
  n: number;
}

/** For/against evidence per position, from the start position of each logged technique. */
export function positionRecords(sessions: Session[], techniques: Technique[]): PositionRecord[] {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const rows = new Map<PositionId, PositionRecord>();
  const outcomes = outcomeByTechnique(sessions).byTechnique;
  for (const [id, c] of Object.entries(outcomes)) {
    const t = byId.get(id);
    if (!t) continue;
    const f = c.hit + c.defended;
    const a = c['got-caught'];
    if (f + a === 0) continue;
    const row = rows.get(t.position) ?? { position: t.position, for: 0, against: 0, n: 0 };
    row.for += f;
    row.against += a;
    row.n += f + a;
    rows.set(t.position, row);
  }
  return [...rows.values()];
}

export interface PositionStruggle {
  position: PositionId;
  /** times logged as stuck there */
  stuck: number;
  /** times logged as getting out */
  escaped: number;
  /** sessions that logged either */
  sessions: number;
  n: number;
}

/** What the user logged as "stuck in" or "escaped", per position, most stuck first. */
export function positionStruggles(sessions: Session[]): PositionStruggle[] {
  const rows = new Map<PositionId, PositionStruggle>();
  for (const s of sessions) {
    const seen = new Set<PositionId>();
    for (const o of s.positionOutcomes ?? []) {
      if (!ALL_POSITIONS.includes(o.position) || (o.outcome !== 'stuck' && o.outcome !== 'escaped')) continue;
      const row = rows.get(o.position) ?? { position: o.position, stuck: 0, escaped: 0, sessions: 0, n: 0 };
      const c = outcomeCount(o.count);
      row[o.outcome] += c;
      row.n += c;
      if (!seen.has(o.position)) { seen.add(o.position); row.sessions += 1; }
      rows.set(o.position, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.stuck - a.stuck || a.escaped - b.escaped || a.position.localeCompare(b.position));
}

function times(n: number): string {
  return n === 1 ? '1 time' : `${n} times`;
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/**
 * Ranked strengths and weaknesses from logged evidence in the last `windowDays` (default 180).
 * - strengths: techniques hit live most; positions where hits + defences outnumber times caught (min. 2 "for")
 * - weaknesses: techniques the user was caught by most; positions they logged being stuck in more often than getting out;
 *   focus categories for the belt where fewer than 30% of the techniques THEY STARTED are at 'drilling' or better
 * Something that was never logged is not a weakness: the app cannot tell "never trained" from "never written down".
 * With fewer than 5 mat sessions in the window it returns `lowData: true` and ranks nothing.
 * `belt` is the adult-level equivalent (see `beltLevel`); it defaults to 'white'.
 */
export function strengthsAndWeaknesses(
  sessions: Session[],
  progress: TechniqueProgress[],
  techniques: Technique[],
  now: Date,
  opts: { belt?: AdultBelt; windowDays?: number } = {},
): StrengthsAndWeaknesses {
  const windowDays = opts.windowDays ?? STRENGTHS_WINDOW_DAYS;
  const level = opts.belt ?? 'white';
  const recent = sessionsInLastDays(sessions, now, windowDays).filter(isMatSession);
  const n = recent.length;
  if (n < LOW_DATA_MIN_SESSIONS) return { lowData: true, n, windowDays, strengths: [], weaknesses: [] };

  const byId = new Map(techniques.map((t) => [t.id, t]));
  const name = (id: string) => byId.get(id)?.name ?? id;
  const outcomes = Object.entries(outcomeByTechnique(recent).byTechnique);
  const span = `your ${n} sessions in the last ${windowDays} days`;

  const strengths: Insight[] = [];
  const weaknesses: Insight[] = [];

  for (const [id, c] of outcomes.filter(([, c]) => c.hit > 0).sort((a, b) => b[1].hit - a[1].hit || a[0].localeCompare(b[0])).slice(0, 3)) {
    strengths.push({ kind: 'technique', id, label: name(id), evidence: `Hit live ${times(c.hit)} in ${span}.`, n: c.hit });
  }
  const records = positionRecords(recent, techniques);
  for (const r of records
    .filter((r) => r.for >= 2 && r.for > r.against)
    .sort((a, b) => b.for - b.against - (a.for - a.against) || b.n - a.n || a.position.localeCompare(b.position))
    .slice(0, 2)) {
    strengths.push({
      kind: 'position',
      id: r.position,
      label: POSITION_LABEL[r.position],
      evidence: `${r.for} hits or successful defenses against ${times(r.against)} caught, from ${r.n} logged outcomes in ${span}.`,
      n: r.n,
    });
  }

  for (const [id, c] of outcomes
    .filter(([, c]) => c['got-caught'] > 0)
    .sort((a, b) => b[1]['got-caught'] - a[1]['got-caught'] || a[0].localeCompare(b[0]))
    .slice(0, 3)) {
    weaknesses.push({ kind: 'technique', id, label: name(id), evidence: `Caught by it ${times(c['got-caught'])} in ${span}.`, n: c['got-caught'] });
  }

  const struggles = positionStruggles(recent);
  for (const p of struggles.filter((x) => x.stuck >= 2 && x.stuck > x.escaped).slice(0, 3)) {
    weaknesses.push({
      kind: 'position', id: p.position, label: POSITION_LABEL[p.position], evidence: `Stuck there ${times(p.stuck)} and out ${times(p.escaped)} in ${span}.`, n: p.n,
    });
  }
  for (const p of struggles.filter((x) => x.escaped >= 2 && x.escaped > x.stuck && !strengths.some((y) => y.kind === 'position' && y.id === x.position)).slice(0, 2)) {
    strengths.push({
      kind: 'position', id: p.position, label: POSITION_LABEL[p.position], evidence: `Got out ${times(p.escaped)} and stuck ${times(p.stuck)} in ${span}.`, n: p.n,
    });
  }

  const coverage = categoryCoverage(progress, techniques, { maxLevel: level, startedOnly: true }).categories;
  const lowCategories = focusCategoriesForBelt(level)
    .map((category) => ({ category, row: coverage[category] }))
    .filter(({ row }) => row.total >= MIN_STARTED_FOR_GAP && row.drillingShare !== null && row.drillingShare < LOW_COVERAGE_SHARE)
    .sort((a, b) => (a.row.drillingShare ?? 0) - (b.row.drillingShare ?? 0) || b.row.total - a.row.total || a.category.localeCompare(b.category))
    .slice(0, 3);
  for (const { category, row } of lowCategories) {
    weaknesses.push({
      kind: 'category',
      id: category,
      label: CATEGORY_LABEL[category],
      evidence: `${row.drilling} of the ${row.total} ${CATEGORY_LABEL[category].toLowerCase()} techniques you have started are at drilling or better (${pct(row.drillingShare ?? 0)}).`,
      n: row.total,
    });
  }

  return { lowData: false, n, windowDays, strengths, weaknesses };
}

// ------------------------------------------------------------------------------------------------
// Trends

export interface TrendPoint {
  /** local "YYYY-MM-DD" */
  date: string;
  value: number;
  /** mean of this session and the `window − 1` sessions before it */
  rolling: number;
}
export interface Trend {
  /** the last N sessions, oldest first */
  points: TrendPoint[];
  /** mean over those N sessions */
  mean: number | null;
  /** mean over the N sessions before them (null when there are none) */
  previousMean: number | null;
  /** mean − previousMean */
  delta: number | null;
  /** sessions in `points` */
  n: number;
}

function trend(sessions: Session[], pick: (s: Session) => number, lastN: number, window: number): Trend {
  const all = sortedSessions(sessions).filter((s) => Number.isFinite(pick(s)));
  const take = Math.max(0, Math.floor(lastN));
  const w = Math.max(1, Math.floor(window));
  const start = Math.max(0, all.length - take);
  const points: TrendPoint[] = [];
  for (let i = start; i < all.length; i++) {
    const slice = all.slice(Math.max(0, i - w + 1), i + 1).map(pick);
    points.push({ date: isoDate(sessionDate(all[i])), value: pick(all[i]), rolling: mean(slice) ?? pick(all[i]) });
  }
  const current = mean(all.slice(start).map(pick));
  const previous = mean(all.slice(Math.max(0, start - take), start).map(pick));
  return {
    points,
    mean: current,
    previousMean: previous,
    delta: current !== null && previous !== null ? current - previous : null,
    n: points.length,
  };
}

/** Rolling mean of session intensity (1–5) over the last `lastN` sessions (default 10, rolling window 3). */
export function intensityTrend(sessions: Session[], lastN = 10, window = 3): Trend {
  return trend(sessions, (s) => s.intensity || NaN, lastN, window);
}

/** Rolling mean of how sessions felt (1–5) over the last `lastN` sessions (default 10, rolling window 3). */
export function feelTrend(sessions: Session[], lastN = 10, window = 3): Trend {
  return trend(sessions, (s) => s.feel || NaN, lastN, window);
}
