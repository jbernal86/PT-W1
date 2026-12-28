// Write operations that touch more than one table. Keeps screens thin and the rules in one place.
import { db, kvGet, kvSet, localIso, putIfUnchanged, uid } from './db';
import type { CurriculumItem, CurriculumSection, Proficiency, ReviewGrade, Session, Technique, TechniqueProgress } from './types';
import { CURRICULUM } from './curriculum';
import { applyMatEvidence, matEvidenceGrade, newProgress, raiseFromMat, review } from '../logic/srs';
import { isValidDate, parseDate } from '../logic/dates';
import { MY_GAME_KEY, normalizeMyGame, type MyGame } from '../logic/myGame';

export async function getProgress(techniqueId: string): Promise<TechniqueProgress> {
  return (await db.progress.get(techniqueId)) ?? newProgress(techniqueId, new Date());
}

export async function patchProgress(techniqueId: string, patch: Partial<TechniqueProgress>): Promise<void> {
  // read and write in one transaction: two quick taps must not overwrite each other
  await db.transaction('rw', db.progress, async () => {
    await db.progress.put({ ...(await getProgress(techniqueId)), ...patch, techniqueId, updatedAt: localIso() });
  });
}

/** Manual self-assessment. Moving off 'unseen' schedules a first review for tomorrow. */
export async function setProficiency(techniqueId: string, state: Proficiency): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const cur = await getProgress(techniqueId);
    const next: TechniqueProgress = { ...cur, state, updatedAt: localIso() };
    if (state !== 'unseen' && !cur.due) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      next.due = localIso(d);
    }
    if (state === 'unseen') next.due = undefined;
    await db.progress.put(next);
  });
}

export async function gradeReview(techniqueId: string, grade: ReviewGrade, source: 'recall' | 'quiz'): Promise<void> {
  await db.transaction('rw', db.progress, db.reviews, async () => {
    const { progress, log } = review(await getProgress(techniqueId), grade, new Date(), source);
    await db.progress.put(progress);
    await db.reviews.put(log);
  });
}

/** When the training happened: the session's own date, but never later than now. */
function trainedAt(s: Session, now: Date): Date {
  const d = parseDate(s.date);
  return isValidDate(d) && d.getTime() < now.getTime() ? d : now;
}
/** One review entry per technique per session, so the same session can never count twice. */
const matLogId = (sessionId: string, techniqueId: string) => `mat-${sessionId}-${techniqueId}`;

/**
 * Save a journal entry and fold its technique outcomes into proficiency + the review schedule.
 *
 * Evidence counts once per technique per session, whatever happens around it (a double tap on Save, saving an edit again):
 * - a technique this session did not have before counts, whether the session is new or being edited;
 * - one that was already there counts only if its new outcome is a review and its old one was not; otherwise the state may
 *   still go up (drilled, corrected to hit) but the schedule is left alone;
 * - `isNew: false` for a session that is no longer stored (deleted in another tab) saves it without counting it again.
 *
 * `opened` is the stored row an edit started from. With it, an edit that would overwrite a newer one (made in another tab)
 * or bring back a deleted session fails with StaleWriteError and changes nothing.
 */
export async function saveSession(s: Session, isNew: boolean, opened?: Session): Promise<void> {
  const now = new Date();
  const at = trainedAt(s, now);
  await db.transaction('rw', db.sessions, db.progress, db.reviews, async () => {
    const before = (await db.sessions.get(s.id)) ?? (isNew ? null : s);
    await putIfUnchanged(db.sessions, { ...s, updatedAt: localIso(now) }, opened);
    for (const st of s.techniques) {
      const old = before?.techniques.find((t) => t.techniqueId === st.techniqueId);
      if (old && old.outcome === st.outcome) continue;
      const cur = (await db.progress.get(st.techniqueId)) ?? newProgress(st.techniqueId, now);
      const grade = matEvidenceGrade(st.outcome);
      const logId = matLogId(s.id, st.techniqueId);
      const counted = (!!old && (matEvidenceGrade(old.outcome) !== null || grade === null)) || (await db.reviews.get(logId)) !== undefined;
      const next = counted ? raiseFromMat(cur, st.outcome) : applyMatEvidence(cur, st.outcome, at);
      if (next !== cur) await db.progress.put({ ...next, updatedAt: localIso(now) });
      if (grade && !counted) await db.reviews.put({ id: logId, techniqueId: st.techniqueId, date: localIso(at), grade, source: 'mat' });
    }
  });
}

export const deleteSession = (id: string) => db.sessions.delete(id);
/** Put a session back exactly as it was. Its evidence was never taken away, so nothing is counted again. */
export const restoreSession = (s: Session) => db.sessions.put(s);

export function blankSession(defaults: Partial<Session> = {}): Session {
  const now = localIso();
  return {
    id: uid(), date: now, type: 'class', attire: 'gi', durationMin: 60, rounds: 0, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0,
    notes: '', tags: [], createdAt: now, updatedAt: now, ...defaults,
  };
}

/** The user's own choices about their game. Kept as one setting, so it travels with backups. */
export async function loadMyGame(techniques: Technique[]): Promise<MyGame> {
  return normalizeMyGame(await kvGet<unknown>(MY_GAME_KEY, null), techniques);
}
export async function saveMyGame(game: MyGame): Promise<void> {
  await kvSet(MY_GAME_KEY, { ...game, updatedAt: localIso() });
}

// ------------------------------------------------------------------------------------------------
// Making the study plan your own, or your academy's

/** Add your own line or technique to a level. Returns the item id. */
export async function addOwnItem(stageId: string, item: { text?: string; techniqueId?: string; origin: 'academy' | 'personal'; section?: CurriculumSection }): Promise<string> {
  const text = item.text?.trim();
  if (!!text === !!item.techniqueId) throw new Error('Give either a text or a technique.');
  const id = `c-${uid()}`;
  const custom: CurriculumItem = { id, origin: item.origin, ...(text ? { text } : { techniqueId: item.techniqueId }), ...(item.section ? { section: item.section } : {}) };
  await db.curriculumMarks.put({ id: `${stageId}:${id}`, stageId, itemId: id, done: false, custom, updatedAt: localIso() });
  return id;
}

/** Set a suggested or added item aside, or bring it back. Federation and competition facts cannot be set aside. */
export async function setItemHidden(stageId: string, itemId: string, hidden: boolean): Promise<void> {
  const builtIn = CURRICULUM.find((s) => s.id === stageId)?.items.find((i) => i.id === itemId);
  if (builtIn && (builtIn.origin === 'official' || builtIn.origin === 'legality')) throw new Error('This is a rule, not a suggestion. It cannot be set aside.');
  await db.transaction('rw', db.curriculumMarks, async () => {
    const key = `${stageId}:${itemId}`;
    const cur = await db.curriculumMarks.get(key);
    if (!builtIn && !cur?.custom) throw new Error('There is no such item.');
    // a mark that only ever hid a built-in item is dropped again, so the automatic tick keeps working
    if (!hidden && cur && !cur.custom && !cur.done) await db.curriculumMarks.delete(key);
    else await db.curriculumMarks.put({ ...(cur ?? { id: key, stageId, itemId, done: false }), hidden, updatedAt: localIso() });
  });
}
