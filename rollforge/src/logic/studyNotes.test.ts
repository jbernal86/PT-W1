import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TECHNIQUES } from '../data/techniques';
import type { Session, StudyNote } from '../data/types';
import { blankSession } from '../data/actions';
import { addNote, addToCollection, createCollection, deleteCollection, deleteNote, queueForReview, removeFromCollection, reopenNote, resolveNote, restoreNote, snoozeNote, updateCollection } from '../data/notes';
import { db, exportBackup } from '../data/db';
import { validateBackup, wipeAll, type CheckedBackup } from '../data/backup';
import { bookmarksFor, instructorQuestions, nextFocusFromText, notesFor, previousSessions, resurface, STALE_AFTER_DAYS } from './studyNotes';
import { dueQueue } from './srs';

const NOW = new Date(2026, 4, 20, 12);
const at = (daysAgo: number) => `2026-05-${String(20 - daysAgo).padStart(2, '0')}T10:00:00`;
const session = (id: string, daysAgo: number, patch: Partial<Session> = {}): Session => ({ ...blankSession(), id, date: at(daysAgo), ...patch });
const note = (id: string, patch: Partial<StudyNote> = {}): StudyNote => ({ id, kind: 'note', text: id, status: 'open', createdAt: at(3), updatedAt: at(3), ...patch });
const ask = (notes: StudyNote[], sessions: Session[], next?: Parameters<typeof resurface>[0]['next']) => resurface({ notes, sessions, techniques: TECHNIQUES, now: NOW, ...(next ? { next } : {}) });

describe('bringing notes back before the next relevant session', () => {
  const last = session('s1', 2, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'attempted' }], positionOutcomes: [{ position: 'side-control', outcome: 'stuck' }] });

  it('shows what is linked to the last session, with the reason, ahead of general notes', () => {
    const r = ask([note('general'), note('sweep', { techniqueId: 'scissor-sweep' }), note('pin', { position: 'side-control', kind: 'question' }), note('other', { techniqueId: 'armbar-from-mount' })], [last]);
    expect(r.items.map((i) => i.note.id)).toEqual(['pin', 'sweep', 'general']);
    expect(r.items[0].reasons.join()).toMatch(/side control.*last time/i);
    expect(r.items[1].reasons.join()).toMatch(/last time/i);
    expect(r.waiting).toBe(1);
  });

  it('follows what you say you will train next', () => {
    const r = ask([note('other', { techniqueId: 'armbar-from-mount' }), note('plan', { planId: 'p1' })], [last], { planId: 'p1', techniqueIds: ['armbar-from-mount'] });
    expect(r.items.map((i) => i.note.id).sort()).toEqual(['other', 'plan']);
    expect(r.waiting).toBe(0);
  });

  it('puts due notes first, holds back the ones dated later, and drops finished ones', () => {
    const r = ask([note('later', { due: '2026-06-01T00:00:00' }), note('due', { due: at(1), techniqueId: 'armbar-from-mount' }), note('done', { status: 'done' }), note('pin', { position: 'side-control' })], [last]);
    expect(r.items.map((i) => i.note.id)).toEqual(['due', 'pin']);
    expect(r.items[0].due).toBe(true);
    expect(r.waiting).toBe(1);
  });

  it('does not let an unrelated note wait for ever', () => {
    const old = note('old', { techniqueId: 'armbar-from-mount', createdAt: '2026-04-01T10:00:00' });
    const r = ask([old], [last]);
    expect(r.items[0].reasons.join()).toContain('49 days');
    expect(STALE_AFTER_DAYS).toBeLessThan(49);
  });
});

describe('finding notes', () => {
  const all = [note('a', { kind: 'bookmark', moment: { demoId: 'tech-scissor-sweep', step: 2 }, techniqueId: 'scissor-sweep' }), note('b', { kind: 'bookmark', moment: { demoId: 'tech-scissor-sweep', step: 0, time: 0.4 } }), note('q', { kind: 'question', planId: 'p1' }), note('answered', { kind: 'question', status: 'done', answer: 'Yes', resolvedAt: at(1) })];

  it('lists bookmarks of a demonstration in step order', () => {
    expect(bookmarksFor(all, 'tech-scissor-sweep').map((n) => n.id)).toEqual(['b', 'a']);
  });
  it('finds the notes about a technique, a plan or a session', () => {
    expect(notesFor(all, { techniqueId: 'scissor-sweep' }).map((n) => n.id)).toEqual(['a']);
    expect(notesFor(all, { planId: 'p1' }).map((n) => n.id)).toEqual(['q']);
    expect(notesFor(all, {})).toEqual([]);
  });
  it('keeps questions to ask apart from answered ones', () => {
    expect(instructorQuestions(all).open.map((n) => n.id)).toEqual(['q']);
    expect(instructorQuestions(all).answered.map((n) => n.id)).toEqual(['answered']);
  });
});

describe('linking a session to earlier ones', () => {
  it('suggests earlier sessions that share something, newest first, and says what', () => {
    const now = session('now', 0, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }], positions: ['closed-guard'], problems: ['no-grips'] });
    const r = previousSessions(now, [now, session('a', 9, { problems: ['no-grips'] }), session('b', 2, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }] }), session('c', 1), session('later', -1, { positions: ['closed-guard'] })], TECHNIQUES);
    expect(r.map((x) => x.session.id)).toEqual(['b', 'a']);
    expect(r[0].shared.join()).toContain('Scissor Sweep');
  });
});

describe('what to work on next, from what was typed or dictated', () => {
  it('takes only sentences that are clearly about next time, and names the techniques in them', () => {
    const r = nextFocusFromText('Drilled armbars today. Next time I want to work on the scissor sweep. Good session.', TECHNIQUES);
    expect(r).toEqual({ text: 'Next time I want to work on the scissor sweep.', techniqueIds: ['scissor-sweep'] });
  });
  it('says nothing when the text says nothing about next time', () => {
    expect(nextFocusFromText('We did work on the scissor sweep.', TECHNIQUES)).toBeNull();
  });
});

describe('writing notes and collections', () => {
  beforeEach(async () => { await wipeAll(); });

  it('saves a bookmark at a step, taking the technique from the demonstration', async () => {
    const id = await addNote({ kind: 'bookmark', text: '  Where does my foot go?  ', moment: { demoId: 'tech-side-to-mount', step: 1 } });
    expect(await db.notes.get(id)).toMatchObject({ kind: 'bookmark', text: 'Where does my foot go?', status: 'open', techniqueId: 'side-control-to-mount' });
  });

  it('refuses an empty note or question, but a bare bookmark is fine', async () => {
    await expect(addNote({ kind: 'question', text: ' ' })).rejects.toThrow();
    await expect(addNote({ kind: 'bookmark', text: '' })).rejects.toThrow();
    await expect(addNote({ kind: 'bookmark', text: '', moment: { demoId: 'tech-rnc', step: 0 } })).resolves.toBeTruthy();
  });

  it('answers, reopens, snoozes, removes and puts back', async () => {
    const id = await addNote({ kind: 'question', text: 'Why does my elbow flare?' });
    await resolveNote(id, ' Keep it on your hip. ');
    expect(await db.notes.get(id)).toMatchObject({ status: 'done', answer: 'Keep it on your hip.' });
    await reopenNote(id);
    expect((await db.notes.get(id))!.status).toBe('open');
    expect((await db.notes.get(id))!.resolvedAt).toBeUndefined();
    await snoozeNote(id, '2026-06-01T00:00:00');
    expect((await db.notes.get(id))!.due).toBe('2026-06-01T00:00:00');
    const row = (await db.notes.get(id))!;
    await deleteNote(id);
    expect(await db.notes.count()).toBe(0);
    await restoreNote(row);
    expect(await db.notes.get(id)).toEqual(row);
  });

  it('keeps review collections, without duplicates, through a backup', async () => {
    const id = await createCollection('  Escapes to revisit ', ['back-escape']);
    await addToCollection(id, { techniqueId: 'hip-escape' });
    await addToCollection(id, { techniqueId: 'hip-escape' });
    await addToCollection(id, { noteId: 'n1' });
    await removeFromCollection(id, { techniqueId: 'back-escape' });
    await updateCollection(id, { description: 'Before competition' });
    expect(await db.collections.get(id)).toMatchObject({ name: 'Escapes to revisit', techniqueIds: ['hip-escape'], noteIds: ['n1'], description: 'Before competition' });
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await deleteCollection(id);
    const checked = validateBackup(file) as CheckedBackup;
    expect([checked.ok, checked.skipped, checked.trimmed]).toEqual([true, [], []]);
    expect(checked.file.data.collections).toHaveLength(1);
    await expect(createCollection(' ')).rejects.toThrow();
  });

  it('puts a technique in the review queue today, without raising or lowering what you rated', async () => {
    await queueForReview('scissor-sweep');
    await db.progress.put({ techniqueId: 'back-escape', state: 'reliable', inGame: false, favourite: false, intervalDays: 30, ease: 2.5, reps: 4, lapses: 0, due: '2026-12-31T00:00:00', updatedAt: at(1) });
    await queueForReview('back-escape');
    const rows = await db.progress.toArray();
    expect(rows.find((p) => p.techniqueId === 'scissor-sweep')!.state).toBe('introduced');
    expect(rows.find((p) => p.techniqueId === 'back-escape')!.state).toBe('reliable');
    expect(dueQueue(rows, new Date()).map((p) => p.techniqueId).sort()).toEqual(['back-escape', 'scissor-sweep']);
    expect(await db.reviews.count()).toBe(0);
  });
});
