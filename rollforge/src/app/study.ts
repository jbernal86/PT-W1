// What the Train screens remember while the app is open: the review or quiz in progress, and the journal search. Opening a
// technique record or a session replaces the screen, so this cannot live inside it. Not persisted.
import { create } from 'zustand';
import type { SessionType } from '../data/types';
import type { QuizRun, ReviewRun } from '../logic/studyRun';

interface StudyState {
  review: ReviewRun | null;
  quiz: QuizRun | null;
  journal: { q: string; type: SessionType | 'all' };
}
export const useStudy = create<StudyState>(() => ({ review: null, quiz: null, journal: { q: '', type: 'all' } }));
