import { useMemo } from 'react';
import { db, useLive } from '../data/db';
import type { CurriculumMark, DayOff, Profile, ReviewLog, Session, TechniqueProgress, Tournament } from '../data/types';
import { TECHNIQUES } from '../data/techniques';
import { CURRICULUM, withMovedMarks } from '../data/curriculum';
import { recommend, type CoachInput, type Recommendation } from '../logic/coach';
import type { TrainingInput } from '../logic/training';

// Stored rows, or undefined while they are still being read. "Not read yet" must never look like "nothing logged":
// screens show a skeleton for undefined and an empty state only for [].
export const useStoredSessions = (): Session[] | undefined => useLive(() => db.sessions.orderBy('date').reverse().toArray(), []);
export const useStoredProgress = (): TechniqueProgress[] | undefined => useLive(() => db.progress.toArray(), []);
export const useStoredReviews = (): ReviewLog[] | undefined => useLive(() => db.reviews.toArray(), []);

export interface StoredTraining {
  sessions?: Session[];
  progress?: TechniqueProgress[];
  reviews?: ReviewLog[];
  marks?: CurriculumMark[];
  tournaments?: Tournament[];
  daysOff?: DayOff[];
}

/** What the coach reads, or null until every part of it has been read. Study items that moved to another stage keep their tick. */
export function coachInputOf(profile: Profile | null | undefined, d: StoredTraining): CoachInput | null {
  const { sessions, progress, reviews, marks, tournaments, daysOff } = d;
  if (!profile || !sessions || !progress || !reviews || !marks || !tournaments || !daysOff) return null;
  return { profile, sessions, progress, reviews, techniques: TECHNIQUES, curriculum: CURRICULUM, marks: withMovedMarks(marks), tournaments, daysOff };
}

export function useCoachInput(profile: Profile | null | undefined): CoachInput | null {
  const sessions = useStoredSessions();
  const progress = useStoredProgress();
  const reviews = useStoredReviews();
  const marks = useLive(() => db.curriculumMarks.toArray(), []);
  const tournaments = useLive(() => db.tournaments.toArray(), []);
  const daysOff = useLive(() => db.daysOff.toArray(), []);
  return useMemo(() => coachInputOf(profile, { sessions, progress, reviews, marks, tournaments, daysOff }), [profile, sessions, progress, reviews, marks, tournaments, daysOff]);
}

/** The coach's input with your notes and questions: what the before and after class screens read. */
export function useTrainingInput(profile: Profile | null | undefined): TrainingInput | null {
  const coach = useCoachInput(profile);
  const notes = useLive(() => db.notes.toArray(), []);
  return useMemo(() => (coach && notes ? { ...coach, notes } : null), [coach, notes]);
}

/**
 * `loading` is true until all of the user's data has been read. Until then `recs` is empty because nothing is known, not
 * because there is no advice. Pass the time from useNow() so the advice is worked out again when the day moves on.
 */
export function useCoach(profile: Profile | null | undefined, clock?: Date): { recs: Recommendation[]; input: CoachInput | null; loading: boolean } {
  const input = useCoachInput(profile);
  const recs = useMemo(() => (input ? recommend(input, new Date()) : []), [input, clock]); // eslint-disable-line react-hooks/exhaustive-deps
  return { recs, input, loading: input === null };
}

export const KIND_LABEL: Record<Recommendation['kind'], string> = {
  review: 'Review', curriculum: 'Study plan', weakness: 'Gap', balance: 'Balance', consistency: 'Consistency', chain: 'Next link', competition: 'Competition',
  recovery: 'Load', 'getting-started': 'Start here',
};
