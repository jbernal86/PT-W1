import { useMemo } from 'react';
import { db, useLive, useProgress, useReviews, useSessions } from '../data/db';
import type { CurriculumMark, Profile, Tournament } from '../data/types';
import { TECHNIQUES } from '../data/techniques';
import { CURRICULUM } from '../data/curriculum';
import { recommend, type CoachInput, type Recommendation } from '../logic/coach';

export function useCoachInput(profile: Profile | null | undefined): CoachInput | null {
  const sessions = useSessions();
  const progress = useProgress();
  const reviews = useReviews();
  const marks = useLive(() => db.curriculumMarks.toArray(), [], [] as CurriculumMark[]);
  const tournaments = useLive(() => db.tournaments.toArray(), [], [] as Tournament[]);
  return useMemo(
    () => (profile ? { profile, sessions, progress, reviews, techniques: TECHNIQUES, curriculum: CURRICULUM, marks, tournaments } : null),
    [profile, sessions, progress, reviews, marks, tournaments],
  );
}

export function useCoach(profile: Profile | null | undefined): { recs: Recommendation[]; input: CoachInput | null } {
  const input = useCoachInput(profile);
  const recs = useMemo(() => (input ? recommend(input, new Date()) : []), [input]);
  return { recs, input };
}

export const KIND_LABEL: Record<Recommendation['kind'], string> = {
  review: 'Review', curriculum: 'Study plan', weakness: 'Gap', balance: 'Balance', consistency: 'Consistency', chain: 'Next link', competition: 'Competition',
  recovery: 'Load', 'getting-started': 'Start here',
};
