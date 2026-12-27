import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, StaleWriteError } from './db';
import { blankSession, deleteSession, patchProgress, restoreSession, saveSession, setProficiency } from './actions';
import { localIso } from './db';

beforeEach(async () => { await Promise.all([db.sessions.clear(), db.progress.clear(), db.reviews.clear()]); });

const ago = (days: number, hour = 19) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, 0, 0, 0); return localIso(d); };
const day = (iso: string | undefined) => iso?.slice(0, 10);

describe('saveSession evidence', () => {
  it('counts a session once however many times Save is tapped', async () => {
    const s = blankSession({ date: ago(1), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] });
    await Promise.all([saveSession(s, true), saveSession(s, true), saveSession(s, true)]);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.reviews.count()).toBe(1);
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ reps: 1, intervalDays: 1, state: 'drilling' });
  });

  it('counts a technique that is added by editing the session, and leaves the others alone', async () => {
    const s = blankSession({ date: ago(2), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] });
    await saveSession(s, true);
    const edited = { ...s, techniques: [...s.techniques, { techniqueId: 'triangle-choke', outcome: 'hit' as const }] };
    await saveSession(edited, false);
    await saveSession(edited, false);
    expect(await db.progress.get('triangle-choke')).toMatchObject({ reps: 1, state: 'live' });
    expect((await db.progress.get('triangle-choke'))!.due).toBeTruthy();
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ reps: 1 });
    expect(await db.reviews.count()).toBe(2);
  });

  it('does not count again when a technique is taken out and put back', async () => {
    const s = blankSession({ date: ago(2), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] });
    await saveSession(s, true);
    await saveSession({ ...s, techniques: [] }, false);
    await saveSession(s, false);
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ reps: 1 });
    expect(await db.reviews.count()).toBe(1);
  });

  it('raises the state when an outcome is corrected from drilled to hit, without a second review', async () => {
    const s = blankSession({ date: ago(1), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] });
    await saveSession(s, true);
    await saveSession({ ...s, techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }] }, false);
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ reps: 1, state: 'live' });
    expect(await db.reviews.count()).toBe(1);
  });

  it('schedules a backdated session from the day it happened', async () => {
    await saveSession(blankSession({ date: '2026-06-01T19:00:00', techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] }), true);
    const p = (await db.progress.get('scissor-sweep'))!;
    expect(day(p.lastReviewed)).toBe('2026-06-01');
    expect(day(p.due)).toBe('2026-06-02');
    expect(day((await db.reviews.toArray())[0].date)).toBe('2026-06-01');
    // but the row itself was written now, which is what a merge compares
    expect(day(p.updatedAt)).toBe(day(localIso()));
  });

  it('never moves a newer review back when an old class is logged late', async () => {
    await saveSession(blankSession({ date: ago(2), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] }), true);
    const before = (await db.progress.get('scissor-sweep'))!;
    await saveSession(blankSession({ date: ago(40), techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }] }), true);
    const after = (await db.progress.get('scissor-sweep'))!;
    expect(after).toMatchObject({ lastReviewed: before.lastReviewed, due: before.due, reps: before.reps, intervalDays: before.intervalDays });
    expect(after.state).toBe('live'); // it is still evidence of what the user can do
  });

  it('never stamps evidence in the future', async () => {
    await saveSession(blankSession({ date: '2031-01-01T19:00:00', techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] }), true);
    expect(day((await db.progress.get('scissor-sweep'))!.lastReviewed)).toBe(day(localIso()));
  });
});

describe('deleting a session', () => {
  it('can be undone exactly, without counting it twice', async () => {
    const s = blankSession({ date: ago(1), notes: 'keep me', techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] });
    await saveSession(s, true);
    const stored = (await db.sessions.get(s.id))!;
    await deleteSession(s.id);
    expect(await db.sessions.count()).toBe(0);
    await restoreSession(stored);
    expect(await db.sessions.get(s.id)).toEqual(stored);
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ reps: 1 });
    expect(await db.reviews.count()).toBe(1);
  });
});

describe('saveSession on an edit', () => {
  it('refuses to overwrite a newer edit or bring back a deleted session, and changes nothing', async () => {
    const s = blankSession({ date: ago(1) });
    await saveSession(s, true);
    const opened = (await db.sessions.get(s.id))!;
    await saveSession({ ...opened, notes: 'from the other tab' }, false, opened);
    const late = { ...opened, notes: 'from the old form', techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' as const }] };
    await expect(saveSession(late, false, opened)).rejects.toBeInstanceOf(StaleWriteError);
    expect((await db.sessions.get(s.id))!.notes).toBe('from the other tab');
    await deleteSession(s.id);
    await expect(saveSession(late, false, opened)).rejects.toBeInstanceOf(StaleWriteError);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.progress.count()).toBe(0);
  });
});

describe('two quick changes to one technique', () => {
  it('keeps both', async () => {
    await Promise.all([setProficiency('scissor-sweep', 'drilling'), patchProgress('scissor-sweep', { note: 'sleeve first' }), patchProgress('scissor-sweep', { favourite: true })]);
    expect(await db.progress.get('scissor-sweep')).toMatchObject({ state: 'drilling', note: 'sleeve first', favourite: true });
  });
});
