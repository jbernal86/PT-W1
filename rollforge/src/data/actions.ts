// Write operations that touch more than one table. Keeps screens thin and the rules in one place.
import { db, localIso, uid } from './db';
import type { Proficiency, ReviewGrade, Session, TechniqueProgress } from './types';
import { applyMatEvidence, newProgress, review } from '../logic/srs';

export async function getProgress(techniqueId: string): Promise<TechniqueProgress> {
  return (await db.progress.get(techniqueId)) ?? newProgress(techniqueId, new Date());
}

export async function patchProgress(techniqueId: string, patch: Partial<TechniqueProgress>): Promise<void> {
  const cur = await getProgress(techniqueId);
  await db.progress.put({ ...cur, ...patch, techniqueId, updatedAt: localIso() });
}

/** Manual self-assessment. Moving off 'unseen' schedules a first review for tomorrow. */
export async function setProficiency(techniqueId: string, state: Proficiency): Promise<void> {
  const cur = await getProgress(techniqueId);
  const next: TechniqueProgress = { ...cur, state, updatedAt: localIso() };
  if (state !== 'unseen' && !cur.due) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    next.due = localIso(d);
  }
  if (state === 'unseen') next.due = undefined;
  await db.progress.put(next);
}

export async function gradeReview(techniqueId: string, grade: ReviewGrade, source: 'recall' | 'quiz'): Promise<void> {
  const cur = await getProgress(techniqueId);
  const { progress, log } = review(cur, grade, new Date(), source);
  await db.transaction('rw', db.progress, db.reviews, async () => {
    await db.progress.put(progress);
    await db.reviews.put(log);
  });
}

/** Save a journal entry and fold its technique outcomes into proficiency + the review schedule. */
export async function saveSession(s: Session, isNew: boolean): Promise<void> {
  const now = new Date();
  await db.transaction('rw', db.sessions, db.progress, db.reviews, async () => {
    await db.sessions.put({ ...s, updatedAt: localIso(now) });
    if (!isNew) return; // edits do not replay mat evidence
    for (const st of s.techniques) {
      const cur = (await db.progress.get(st.techniqueId)) ?? newProgress(st.techniqueId, now);
      const next = applyMatEvidence(cur, st.outcome, now);
      await db.progress.put(next);
      if (st.outcome === 'drilled' || st.outcome === 'hit') {
        await db.reviews.put({ id: uid(), techniqueId: st.techniqueId, date: localIso(now), grade: st.outcome === 'hit' ? 'easy' : 'good', source: 'mat' });
      }
    }
  });
}

export const deleteSession = (id: string) => db.sessions.delete(id);

export function blankSession(defaults: Partial<Session> = {}): Session {
  const now = localIso();
  return {
    id: uid(), date: now, type: 'class', attire: 'gi', durationMin: 60, rounds: 0, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0,
    notes: '', tags: [], createdAt: now, updatedAt: now, ...defaults,
  };
}
