// Spaced repetition for the technique library.
//
// This is an "SM-2 style" scheduler: a per-card ease factor, an interval that grows by that factor, and a
// reset on a lapse — the family of algorithm SuperMemo 2 and classic Anki use. It is NOT FSRS and does not
// model memory stability or retrievability; do not describe it as such in the UI.
//
// Pure module: no storage, no clock. Every function takes `now` and returns new objects.
// Every timestamp it writes (due, lastReviewed, updatedAt, log date) is a local ISO string without a zone
// suffix — the same format as `localIso` in data/db.ts — so stored strings sort and compare consistently.

import type { Proficiency, ReviewGrade, ReviewLog, TechniqueOutcome, TechniqueProgress } from '../data/types';
import { PROFICIENCY_ORDER } from '../data/types';
import { addDays, dayDiff, isValidDate, isWithinLastDays, parseDate, startOfDay, toLocalIso } from './dates';

// ------------------------------------------------------------------------------------------------
// Tunables (exported so the UI can explain the schedule and tests can assert against them)

export const SRS_ALGORITHM = 'SM-2 style';
export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL_DAYS = 180;
/** successful review #1 and #2 use fixed steps, after that the interval is multiplied */
export const FIRST_INTERVAL_DAYS = 1;
export const SECOND_INTERVAL_DAYS = 3;
export const HARD_INTERVAL_FACTOR = 1.2;
export const EASY_BONUS = 1.3;
export const AGAIN_EASE_PENALTY = 0.2;
export const HARD_EASE_PENALTY = 0.15;
export const EASY_EASE_BONUS = 0.15;
/** an 'attempted' outcome pulls the next review to within this many days */
export const ATTEMPTED_DUE_WITHIN_DAYS = 3;

/**
 * HONESTY RULE — 'reliable' is never set by this module.
 *
 * 'reliable' means "works on resisting partners at my level". No flashcard grade and no single logged
 * outcome can establish that: a card graded 'easy' shows recall, and one 'hit' shows it worked once.
 * Promoting automatically would let the app flatter the user's self-assessment, and everything built on
 * proficiency (coverage, the coach) would inherit the inflation. So the engine tops out at 'live', and a
 * record only becomes 'reliable' when the user sets it by hand. A lapsed 'reliable' record comes back as
 * 'live' after a good review — the user has to re-affirm 'reliable' themselves.
 */
export const RELIABLE_POLICY =
  "'Reliable' is only ever set by you. Reviews and logged sessions can raise a technique as far as 'Hitting live'; they never mark it reliable.";

// ------------------------------------------------------------------------------------------------
// Proficiency helpers

/**
 * Position of a state on the ladder unseen(0) … reliable(5).
 * 'needs-review' is a flag on a technique that had reached live rolling, so it ranks with 'live'.
 */
export function proficiencyRank(state: Proficiency): number {
  return PROFICIENCY_ORDER.indexOf(state === 'needs-review' ? 'live' : state);
}

/** True when the state is at or above `floor` on the ladder ('needs-review' counts as 'live'). */
export function isAtLeast(state: Proficiency, floor: Exclude<Proficiency, 'needs-review'>): boolean {
  return proficiencyRank(state) >= proficiencyRank(floor);
}

/** Raise `state` to `floor` if it is below it. Never lowers, never clears 'needs-review', never yields 'reliable' from below. */
function raiseTo(state: Proficiency, floor: 'introduced' | 'drilling' | 'situational' | 'live'): Proficiency {
  return isAtLeast(state, floor) ? state : floor;
}

// ------------------------------------------------------------------------------------------------
// Records

export function newProgress(techniqueId: string, now: Date): TechniqueProgress {
  return {
    techniqueId,
    state: 'unseen',
    inGame: false,
    favourite: false,
    intervalDays: 0,
    ease: DEFAULT_EASE,
    reps: 0,
    lapses: 0,
    updatedAt: toLocalIso(now),
  };
}

export interface ReviewResult {
  progress: TechniqueProgress;
  log: ReviewLog;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function saneEase(ease: number): number {
  return Number.isFinite(ease) ? Math.max(MIN_EASE, ease) : DEFAULT_EASE;
}

/** `due` is day-granular: local midnight of the due day, so a card is due all day whatever time it was last reviewed. */
function dueIn(now: Date, days: number): string {
  return toLocalIso(startOfDay(addDays(now, days)));
}

/**
 * Grade one review and return the updated record plus the log entry to store.
 *
 * - again: interval back to 1 day, lapses +1, reps reset, ease −0.2 (floor 1.3); a 'live' or 'reliable'
 *          technique is flagged 'needs-review'.
 * - hard:  counts as a (shaky) success — interval ×1.2 (always at least +1 day), ease −0.15.
 * - good:  1 day → 3 days → interval × ease.
 * - easy:  as good, then ×1.3 bonus (rounded up), ease +0.15.
 * The interval is multiplied by the ease the card had BEFORE this review, and is capped at 180 days.
 *
 * State side effects: any review moves 'unseen' to 'introduced' (the card is now in the cycle), and a
 * good/easy review clears 'needs-review' back to 'live'. Nothing here ever produces 'reliable'.
 *
 * `log.id` is deterministic (`rv-<technique>-<ms>-<source>-<grade>`); overwrite it if the store wants its own ids.
 */
export function review(progress: TechniqueProgress, grade: ReviewGrade, now: Date, source: ReviewLog['source']): ReviewResult {
  const prevEase = saneEase(progress.ease);
  const prevInterval = Number.isFinite(progress.intervalDays) ? Math.max(0, progress.intervalDays) : 0;
  const prevReps = Number.isFinite(progress.reps) ? Math.max(0, progress.reps) : 0;
  const prevLapses = Number.isFinite(progress.lapses) ? Math.max(0, progress.lapses) : 0;

  let ease = prevEase;
  let interval: number;
  let reps = prevReps;
  let lapses = prevLapses;
  let state: Proficiency = progress.state === 'unseen' ? 'introduced' : progress.state;

  if (grade === 'again') {
    interval = FIRST_INTERVAL_DAYS;
    reps = 0;
    lapses += 1;
    ease = prevEase - AGAIN_EASE_PENALTY;
    if (state === 'live' || state === 'reliable') state = 'needs-review';
  } else {
    // base step for a plain 'good'
    let base: number;
    if (prevReps === 0) base = FIRST_INTERVAL_DAYS;
    else if (prevReps === 1) base = SECOND_INTERVAL_DAYS;
    else base = Math.max(prevInterval + 1, Math.round(Math.max(1, prevInterval) * prevEase));

    if (grade === 'hard') {
      interval = prevReps === 0 ? FIRST_INTERVAL_DAYS : Math.max(prevInterval + 1, Math.round(Math.max(1, prevInterval) * HARD_INTERVAL_FACTOR));
      ease = prevEase - HARD_EASE_PENALTY;
    } else if (grade === 'easy') {
      interval = Math.ceil(base * EASY_BONUS);
      ease = prevEase + EASY_EASE_BONUS;
    } else {
      interval = base;
    }
    reps += 1;
    if (state === 'needs-review' && grade !== 'hard') state = 'live';
  }

  interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, interval));
  ease = round2(Math.max(MIN_EASE, ease));
  const stamp = toLocalIso(now);

  return {
    progress: {
      ...progress,
      state,
      ease,
      intervalDays: interval,
      reps,
      lapses,
      due: dueIn(now, interval),
      lastReviewed: stamp,
      updatedAt: stamp,
    },
    log: {
      id: `rv-${progress.techniqueId}-${now.getTime()}-${source}-${grade}`,
      techniqueId: progress.techniqueId,
      date: stamp,
      grade,
      source,
    },
  };
}

function earlierDue(existing: string | undefined, candidate: string): string {
  if (!existing) return candidate;
  const a = parseDate(existing);
  if (!isValidDate(a)) return candidate;
  return a.getTime() <= parseDate(candidate).getTime() ? existing : candidate;
}

/**
 * The review grade a logged outcome counts as, or null when it is not a review.
 * 'drilled' → 'good', 'hit' → 'easy'. Callers that keep a ReviewLog for mat evidence (source 'mat') use this.
 */
export function matEvidenceGrade(outcome: TechniqueOutcome): ReviewGrade | null {
  if (outcome === 'drilled') return 'good';
  if (outcome === 'hit') return 'easy';
  return null;
}

/** Raise the state to what a logged outcome shows, leaving the review schedule alone. Never lowers a state. */
export function raiseFromMat(progress: TechniqueProgress, outcome: TechniqueOutcome): TechniqueProgress {
  const floor = outcome === 'learned' ? 'introduced' : outcome === 'drilled' ? 'drilling' : outcome === 'attempted' ? 'situational' : outcome === 'hit' ? 'live' : null;
  if (!floor) return progress;
  const state = raiseTo(progress.state, floor);
  return state === progress.state ? progress : { ...progress, state };
}

/**
 * Fold one logged session outcome into a technique's record and return the updated record.
 *
 * | outcome     | proficiency             | schedule                                   |
 * |-------------|-------------------------|--------------------------------------------|
 * | learned     | at least 'introduced'   | due tomorrow at the latest                 |
 * | drilled     | at least 'drilling'     | counts as a 'good' review                  |
 * | attempted   | at least 'situational'  | due within 3 days at the latest            |
 * | hit         | at least 'live'         | counts as an 'easy' review                 |
 * | defended    | unchanged               | unchanged (the user defended this attack)  |
 * | got-caught  | unchanged               | unchanged (see `defensiveGaps` in coach.ts) |
 *
 * 'defended' and 'got-caught' describe the user's DEFENCE against this technique, so they say nothing
 * about how well the user performs it; for those the same object is returned untouched.
 * Mat evidence never lowers proficiency and never sets 'reliable' (see RELIABLE_POLICY).
 * This function does not create a ReviewLog — use `matEvidenceGrade` if the caller stores one.
 *
 * `now` is when the training happened, not when it was typed in. A session older than the last review (a class logged late)
 * can still raise the state, because it is real evidence, but the schedule already knows about something more recent: `due`,
 * `lastReviewed` and the interval stay as they are, so a late entry never moves them back.
 */
export function applyMatEvidence(progress: TechniqueProgress, outcome: TechniqueOutcome, now: Date): TechniqueProgress {
  const stamp = toLocalIso(now);
  if (progress.lastReviewed) {
    const last = parseDate(progress.lastReviewed);
    if (isValidDate(last) && last.getTime() > now.getTime()) return raiseFromMat(progress, outcome);
  }
  switch (outcome) {
    case 'learned':
      return { ...progress, state: raiseTo(progress.state, 'introduced'), due: earlierDue(progress.due, dueIn(now, 1)), updatedAt: stamp };
    case 'attempted':
      return {
        ...progress,
        state: raiseTo(progress.state, 'situational'),
        due: earlierDue(progress.due, dueIn(now, ATTEMPTED_DUE_WITHIN_DAYS)),
        updatedAt: stamp,
      };
    case 'drilled': {
      const next = review(progress, 'good', now, 'mat').progress;
      return { ...next, state: raiseTo(next.state, 'drilling') };
    }
    case 'hit': {
      // 'easy' is a success, so review() has already cleared a 'needs-review' flag back to 'live'
      const next = review(progress, 'easy', now, 'mat').progress;
      return { ...next, state: raiseTo(next.state, 'live') };
    }
    case 'defended':
    case 'got-caught':
      return progress;
  }
}

// ------------------------------------------------------------------------------------------------
// Queue and retention

function dueTime(p: TechniqueProgress, now: Date): number {
  if (!p.due) return now.getTime();
  const d = parseDate(p.due);
  return isValidDate(d) ? d.getTime() : now.getTime();
}

/** Whole days past due (0 = due today, negative = not due yet). A studied record with no `due` counts as due today. */
export function daysOverdue(p: TechniqueProgress, now: Date): number {
  return dayDiff(new Date(dueTime(p, now)), now);
}

/** Cards in one round of review, and in the first round after a break. */
export const REVIEW_BATCH = 10;
export const REVIEW_BATCH_AFTER_BREAK = 5;
export const REVIEW_BREAK_DAYS = 10;

/** How many of the due cards to put in front of the user at once. A long queue after a break is worked off in rounds. */
export function reviewBatch(due: number, daysAway: number): number {
  return Math.min(due, daysAway >= REVIEW_BREAK_DAYS ? REVIEW_BATCH_AFTER_BREAK : REVIEW_BATCH);
}

/**
 * Everything due now or overdue: most overdue first, then lowest ease (the shakiest card), then id for a
 * stable order. 'unseen' records are never queued. A studied record without a `due` date (e.g. the user
 * marked it 'drilling' by hand) is treated as due today so it enters the cycle instead of being lost.
 */
export function dueQueue(progressList: TechniqueProgress[], now: Date, limit?: number): TechniqueProgress[] {
  const due = progressList
    .filter((p) => p.state !== 'unseen' && dueTime(p, now) <= now.getTime())
    .sort((a, b) => dueTime(a, now) - dueTime(b, now) || a.ease - b.ease || a.techniqueId.localeCompare(b.techniqueId));
  return limit === undefined ? due : due.slice(0, Math.max(0, limit));
}

export interface Retention {
  /** share of recall/quiz reviews graded good or easy, 0–1; null when there were none */
  rate: number | null;
  good: number;
  /** sample size: recall + quiz reviews in the window ('mat' reviews are excluded — they are not recall tests) */
  n: number;
  days: number;
}

export function retention(reviewLogs: ReviewLog[], now: Date, days: number): Retention {
  let n = 0;
  let good = 0;
  for (const log of reviewLogs) {
    if (log.source !== 'recall' && log.source !== 'quiz') continue;
    if (!isWithinLastDays(parseDate(log.date), now, days)) continue;
    n += 1;
    if (log.grade === 'good' || log.grade === 'easy') good += 1;
  }
  return { rate: n === 0 ? null : good / n, good, n, days };
}
