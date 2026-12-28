// Writes for notes, questions, bookmarks, review collections and the review queue.
import { db, localIso, uid } from './db';
import type { ReviewCollection, StudyNote } from './types';
import { demoById } from '../demos';
import { getProgress } from './actions';

export type NewNote = Pick<StudyNote, 'kind' | 'text'> &
  Partial<Pick<StudyNote, 'techniqueId' | 'moment' | 'position' | 'planId' | 'nodeId' | 'sessionId' | 'problemId' | 'due'>>;

/** Returns the new note's id. A bookmark may be left without words; a note or a question may not. */
export async function addNote(input: NewNote): Promise<string> {
  const text = input.text.trim();
  if (!text && !(input.kind === 'bookmark' && input.moment)) throw new Error('Write something first.');
  const now = localIso();
  const techniqueId = input.techniqueId ?? (input.moment ? demoById(input.moment.demoId)?.techniqueId : undefined);
  const note: StudyNote = { ...input, ...(techniqueId ? { techniqueId } : {}), id: uid(), text, status: 'open', createdAt: now, updatedAt: now };
  await db.notes.put(note);
  return note.id;
}

async function changeNote(id: string, change: (n: StudyNote) => StudyNote): Promise<void> {
  await db.transaction('rw', db.notes, async () => {
    const cur = await db.notes.get(id);
    if (!cur) throw new Error('That note is not there any more.');
    await db.notes.put({ ...change(cur), updatedAt: localIso() });
  });
}

export const editNote = (id: string, text: string) => changeNote(id, (n) => ({ ...n, text: text.trim() || n.text }));
/** Done. For a question, keep what the instructor said. */
export const resolveNote = (id: string, answer?: string) => changeNote(id, (n) => ({ ...n, status: 'done', resolvedAt: localIso(), ...(answer?.trim() ? { answer: answer.trim() } : {}) }));
export const reopenNote = (id: string) => changeNote(id, ({ resolvedAt: _closed, ...n }) => ({ ...n, status: 'open' }));
/** Hold a note back until a date. Without one it comes back before the next relevant session again. */
export const snoozeNote = (id: string, due?: string) => changeNote(id, ({ due: _old, ...n }) => ({ ...n, ...(due ? { due } : {}) }));
export const deleteNote = (id: string) => db.notes.delete(id);
export const restoreNote = (note: StudyNote) => db.notes.put(note);

export async function createCollection(name: string, techniqueIds: string[] = [], description?: string): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new Error('Give the collection a name.');
  const now = localIso();
  const row: ReviewCollection = { id: uid(), name: clean, techniqueIds: [...new Set(techniqueIds)], ...(description?.trim() ? { description: description.trim() } : {}), createdAt: now, updatedAt: now };
  await db.collections.put(row);
  return row.id;
}

async function changeCollection(id: string, change: (c: ReviewCollection) => ReviewCollection): Promise<void> {
  await db.transaction('rw', db.collections, async () => {
    const cur = await db.collections.get(id);
    if (!cur) throw new Error('That collection is not there any more.');
    await db.collections.put({ ...change(cur), updatedAt: localIso() });
  });
}

export const updateCollection = (id: string, patch: { name?: string; description?: string }) =>
  changeCollection(id, (c) => ({ ...c, ...(patch.name?.trim() ? { name: patch.name.trim() } : {}), ...(patch.description !== undefined ? { description: patch.description.trim() } : {}) }));

type Entry = { techniqueId?: string; noteId?: string };
export const addToCollection = (id: string, { techniqueId, noteId }: Entry) =>
  changeCollection(id, (c) => ({
    ...c,
    ...(techniqueId ? { techniqueIds: [...new Set([...c.techniqueIds, techniqueId])] } : {}),
    ...(noteId ? { noteIds: [...new Set([...(c.noteIds ?? []), noteId])] } : {}),
  }));
export const removeFromCollection = (id: string, { techniqueId, noteId }: Entry) =>
  changeCollection(id, (c) => ({
    ...c,
    techniqueIds: c.techniqueIds.filter((t) => t !== techniqueId),
    ...(c.noteIds ? { noteIds: c.noteIds.filter((n) => n !== noteId) } : {}),
  }));
export const deleteCollection = (id: string) => db.collections.delete(id);
export const restoreCollection = (row: ReviewCollection) => db.collections.put(row);

/** Bring a technique into today's review. It does not count as a review and leaves your own rating alone. */
export async function queueForReview(techniqueId: string): Promise<void> {
  await db.transaction('rw', db.progress, async () => {
    const cur = await getProgress(techniqueId);
    const now = localIso();
    // 'unseen' is never queued, so asking to review something marks it introduced
    await db.progress.put({ ...cur, state: cur.state === 'unseen' ? 'introduced' : cur.state, due: now, updatedAt: now });
  });
}
