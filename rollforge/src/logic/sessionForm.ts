// The rules behind the log sheet, kept out of the component so they can be tested: what gets counted, which dates make sense,
// how tags are read. Pure: no storage, no clock.
import type { PositionId, PositionOutcome, Session, SessionPositionOutcome, SessionTechnique, TechniqueCategory, TechniqueOutcome } from '../data/types';
import { isValidDate, isoDate, parseDate, toLocalIso } from './dates';
import type { PendingTechnique } from './voiceParse';

// ------------------------------------------------------------------------------------------------
// Submissions

export interface SubCounts { subsFor: number; subsAgainst: number }

/** Submissions named in the technique list. Being swept, passed or taken down is "got caught" too, but it is not a tap. */
export function countSubs(techniques: SessionTechnique[], categoryOf: (id: string) => TechniqueCategory | undefined): SubCounts {
  let subsFor = 0;
  let subsAgainst = 0;
  for (const t of techniques) {
    if (categoryOf(t.techniqueId) !== 'submission') continue;
    const n = t.count !== undefined && Number.isFinite(t.count) && t.count >= 1 ? Math.floor(t.count) : 1;
    if (t.outcome === 'hit') subsFor += n;
    if (t.outcome === 'got-caught') subsAgainst += n;
  }
  return { subsFor, subsAgainst };
}

/** Which of the two counts the user set by hand. Those stand; the others follow the technique list. */
export interface SubsTouched { subsFor: boolean; subsAgainst: boolean }

export function effectiveSubs(s: Pick<Session, 'subsFor' | 'subsAgainst' | 'techniques'>, touched: SubsTouched, categoryOf: (id: string) => TechniqueCategory | undefined): SubCounts {
  const counted = countSubs(s.techniques, categoryOf);
  return { subsFor: touched.subsFor ? s.subsFor : counted.subsFor, subsAgainst: touched.subsAgainst ? s.subsAgainst : counted.subsAgainst };
}

/** For a stored session: a number that differs from the technique list must have been entered, so editing keeps it. */
export function subsTouchedIn(s: Pick<Session, 'subsFor' | 'subsAgainst' | 'techniques'>, categoryOf: (id: string) => TechniqueCategory | undefined): SubsTouched {
  const counted = countSubs(s.techniques, categoryOf);
  return { subsFor: s.subsFor !== counted.subsFor, subsAgainst: s.subsAgainst !== counted.subsAgainst };
}

// ------------------------------------------------------------------------------------------------
// Date

export const EARLIEST_SESSION = '1980-01-01';

/** Why this date cannot be saved, or null. */
export function sessionDateProblem(iso: string, now: Date): string | null {
  const d = parseDate(iso);
  if (!iso || !isValidDate(d)) return 'That is not a date.';
  if (isoDate(d) > isoDate(now)) return 'That date is in the future. A session can be logged from the day it happened.';
  if (isoDate(d) < EARLIEST_SESSION) return 'That date is too far back. Check the year.';
  return null;
}

/** A session today cannot have happened later than now: keep the day, use the current time. */
export function clampToNow(iso: string, now: Date): string {
  const d = parseDate(iso);
  return isValidDate(d) && isoDate(d) === isoDate(now) && d.getTime() > now.getTime() ? toLocalIso(now) : iso;
}

// ------------------------------------------------------------------------------------------------
// Tags and duration

/** "guard, open mat" → ["guard", "open mat"]. Read when leaving the field, never while typing. */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(',')) {
    const tag = raw.replace(/\s+/g, ' ').trim();
    if (tag && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  return out;
}

export const DURATION_STEP = 15;
export const MIN_DURATION = 5;
export const MAX_DURATION = 480;

/** Next quarter of an hour in either direction, so the values stay round: 5, 15, 30, 45… and 50 goes to 45 or 60. */
export function stepDuration(current: number, up: boolean): number {
  const q = up ? Math.floor(current / DURATION_STEP) + 1 : Math.ceil(current / DURATION_STEP) - 1;
  return Math.max(MIN_DURATION, Math.min(MAX_DURATION, q * DURATION_STEP));
}

// ------------------------------------------------------------------------------------------------
// Dictation

/** One browser speech result event. `results` holds everything heard so far; only entries from `resultIndex` on are new. */
export interface SpeechResults { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }

/**
 * The new, final words in this event. `done` is how many results have already been used: some browsers re-send finished ones
 * with an old `resultIndex`, so the index alone is not enough.
 */
export function newSpeech(e: SpeechResults, done: number): { text: string; done: number } {
  let text = '';
  let next = done;
  for (let i = Math.max(done, e.resultIndex ?? 0); i < e.results.length; i++) {
    if (e.results[i].isFinal === false) break;
    text += ` ${e.results[i][0].transcript}`;
    next = i + 1;
  }
  return { text: text.replace(/\s+/g, ' ').trim(), done: next };
}

// ------------------------------------------------------------------------------------------------
// Positions: stuck in, escaped

/** One tap sets it, the same tap again takes it away. A position can be both: stuck there, and got out later. */
export function togglePosition(list: SessionPositionOutcome[] | undefined, position: PositionId, outcome: PositionOutcome): SessionPositionOutcome[] {
  const cur = list ?? [];
  const same = (o: SessionPositionOutcome) => o.position === position && o.outcome === outcome;
  return cur.some(same) ? cur.filter((o) => !same(o)) : [...cur, { position, outcome }];
}

// ------------------------------------------------------------------------------------------------
// "Fill from notes"

/** What the user decided about one unclear mention. */
export interface PendingAnswer { techniqueId?: string; outcome?: TechniqueOutcome; skip?: boolean }

/** The record a mention stands for: the user's choice, or the only one it can be. */
export const pendingTechnique = (p: PendingTechnique, a: PendingAnswer | undefined): string | undefined => a?.techniqueId ?? (p.candidates.length === 1 ? p.candidates[0] : undefined);
export const pendingOutcome = (p: PendingTechnique, a: PendingAnswer | undefined): TechniqueOutcome | undefined => a?.outcome ?? p.outcome ?? undefined;

/** The answered mentions, and how many still need an answer. A skipped one stays in the notes only. */
export function resolvePending(pending: PendingTechnique[], answers: Record<string, PendingAnswer>): { techniques: SessionTechnique[]; open: number } {
  const techniques: SessionTechnique[] = [];
  let open = 0;
  for (const p of pending) {
    const a = answers[p.key];
    if (a?.skip) continue;
    const techniqueId = pendingTechnique(p, a);
    const outcome = pendingOutcome(p, a);
    if (!techniqueId || !outcome) { open += 1; continue; }
    if (!techniques.some((t) => t.techniqueId === techniqueId)) techniques.push({ techniqueId, outcome, ...(p.count && p.count > 1 ? { count: p.count } : {}) });
  }
  return { techniques, open };
}

/** Put what the notes say into the form. Runs only after the user has seen the proposal and pressed Apply. */
export function mergeParsed(
  s: Session, touched: SubsTouched, patch: Partial<Session>, answered: SessionTechnique[], categoryOf: (id: string) => TechniqueCategory | undefined,
): { s: Session; touched: SubsTouched } {
  const techniques = [...s.techniques];
  for (const t of [...(patch.techniques ?? []), ...answered]) {
    const i = techniques.findIndex((x) => x.techniqueId === t.techniqueId);
    if (i < 0) techniques.push(t); else techniques[i] = { ...techniques[i], ...t };
  }
  const positions = [...s.positions, ...(patch.positions ?? []).filter((p) => !s.positions.includes(p))];
  const outcomes = [...(s.positionOutcomes ?? [])];
  for (const o of patch.positionOutcomes ?? []) {
    const i = outcomes.findIndex((x) => x.position === o.position && x.outcome === o.outcome);
    if (i < 0) outcomes.push(o); else outcomes[i] = o;
  }
  // a number that only repeats the technique list keeps following that list; one the notes state on its own stands
  const listed = countSubs(patch.techniques ?? [], categoryOf);
  const states = (k: 'subsFor' | 'subsAgainst') => patch[k] !== undefined && patch[k] !== listed[k];
  return {
    s: { ...s, ...patch, techniques, positions, ...(outcomes.length ? { positionOutcomes: outcomes } : {}) },
    touched: { subsFor: touched.subsFor || states('subsFor'), subsAgainst: touched.subsAgainst || states('subsAgainst') },
  };
}

// ------------------------------------------------------------------------------------------------
// The row to store

export interface SessionForm { s: Session; tags: string; touched: SubsTouched }

/** The form as it will be stored. The same for a routine class and a full entry: nothing depends on which fields were on screen. */
export function sessionToSave(f: SessionForm, now: Date, categoryOf: (id: string) => TechniqueCategory | undefined): Session {
  const outcomes = f.s.positionOutcomes ?? [];
  const positions = [...f.s.positions];
  for (const o of outcomes) if (!positions.includes(o.position)) positions.push(o.position);
  const { positionOutcomes: _drop, ...rest } = f.s;
  return { ...rest, ...(outcomes.length ? { positionOutcomes: outcomes } : {}), positions, date: clampToNow(f.s.date, now), tags: parseTags(f.tags), ...effectiveSubs(f.s, f.touched, categoryOf) };
}
