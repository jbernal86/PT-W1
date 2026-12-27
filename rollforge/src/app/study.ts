// What the Train screens remember while the app is open: the review or quiz in progress, and the journal search. Opening a
// technique record or a session replaces the screen, so this cannot live inside it. Not persisted.
import { create } from 'zustand';
import type { Session, SessionType } from '../data/types';
import type { QuizRun, ReviewRun } from '../logic/studyRun';

interface StudyState {
  review: ReviewRun | null;
  quiz: QuizRun | null;
  journal: { q: string; type: SessionType | 'all' };
  /** the session deleted last, so it can be put back */
  deleted: { s: Session; at: number } | null;
}
export const useStudy = create<StudyState>(() => ({ review: null, quiz: null, journal: { q: '', type: 'all' }, deleted: null }));
/** How long "Undo" stays in the journal after a session was deleted. */
export const UNDO_MS = 10 * 60_000;
