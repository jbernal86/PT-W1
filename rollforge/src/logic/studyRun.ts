// A review or quiz in progress. Plain data and pure steps, kept outside the screens so that opening a technique record and
// coming back finds the run where it was, and so a double tap cannot grade a card twice.
import type { ReviewGrade } from '../data/types';
import type { QuizQuestion } from './quiz';

/** A run nobody touched for this long is over: the due list will have changed. */
export const RUN_MAX_AGE_MS = 6 * 3600_000;
export const isLive = (run: { at: number } | null, now: number): boolean => run !== null && now - run.at >= 0 && now - run.at < RUN_MAX_AGE_MS;

// ------------------------------------------------------------------------------------------------
// Review

export interface ReviewRun { at: number; queue: string[]; i: number; shown: boolean; done: number; good: number }

export const startReview = (queue: string[], at: number): ReviewRun => ({ at, queue: [...queue], i: 0, shown: false, done: 0, good: 0 });
export const reviewCard = (r: ReviewRun | null): string | undefined => r?.queue[r.i];
export const showAnswer = (r: ReviewRun, at: number): ReviewRun => ({ ...r, at, shown: true });

/** Move past the current card. Returns null when there is nothing to grade: the answer is hidden, or the card already went. */
export function gradeCard(r: ReviewRun | null, id: string, g: ReviewGrade, at: number): ReviewRun | null {
  if (!r || !r.shown || r.queue[r.i] !== id) return null;
  return { ...r, at, i: r.i + 1, shown: false, done: r.done + 1, good: r.good + (g === 'good' || g === 'easy' ? 1 : 0) };
}

// ------------------------------------------------------------------------------------------------
// Quiz

export interface QuizRun {
  at: number;
  questions: QuizQuestion[];
  i: number;
  /** picked option per question */
  picks: (number | undefined)[];
  /** techniques the user tracked when the quiz started: only these move in the review schedule */
  tracked: string[];
  /** the one grade each technique got from this quiz */
  graded: Record<string, ReviewGrade>;
}

export const startQuiz = (questions: QuizQuestion[], tracked: string[], at: number): QuizRun => ({ at, questions, i: 0, picks: [], tracked, graded: {} });

/**
 * Answer the current question. `grade` is set when this answer should move the technique's review date: only for a tracked
 * technique, and only the first time it comes up. Later questions about it follow an explanation the user has just read, so
 * they say little about recall, and several in a row must not push the next review weeks away.
 */
export function answerQuiz(r: QuizRun | null, k: number, at: number): { run: QuizRun; grade?: { techniqueId: string; grade: ReviewGrade } } | null {
  const q = r?.questions[r.i];
  if (!r || !q || r.picks[r.i] !== undefined) return null;
  const picks = [...r.picks];
  picks[r.i] = k;
  const id = q.techniqueId;
  if (!r.tracked.includes(id) || r.graded[id]) return { run: { ...r, at, picks } };
  const grade: ReviewGrade = k === q.answerIndex ? 'good' : 'again';
  return { run: { ...r, at, picks, graded: { ...r.graded, [id]: grade } }, grade: { techniqueId: id, grade } };
}
export const nextQuestion = (r: QuizRun, at: number): QuizRun => (r.picks[r.i] === undefined ? r : { ...r, at, i: r.i + 1 });
