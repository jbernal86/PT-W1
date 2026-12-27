import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, defaultProfile, exportBackup, importBackup, saveProfile, validateBackup, wipeAll } from './db';
import { blankSession, gradeReview, patchProgress, saveSession, setProficiency } from './actions';

beforeEach(async () => { await wipeAll(); });

describe('local data layer', () => {
  it('saves a profile and keeps unrelated fields on a partial update', async () => {
    await saveProfile({ ...defaultProfile(), name: 'A', onboarded: true });
    await saveProfile({ weeklyTarget: 5 });
    const p = await db.profile.get('me');
    expect(p?.name).toBe('A');
    expect(p?.weeklyTarget).toBe(5);
    expect(p?.onboarded).toBe(true);
  });

  it('logging a session records mat evidence on its techniques', async () => {
    await saveSession(blankSession({ techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }, { techniqueId: 'hip-escape', outcome: 'learned' }] }), true);
    expect(await db.sessions.count()).toBe(1);
    const sweep = await db.progress.get('scissor-sweep');
    const shrimp = await db.progress.get('hip-escape');
    expect(sweep && sweep.state).not.toBe('unseen');
    expect(shrimp && shrimp.state).not.toBe('unseen');
    expect(sweep?.due).toBeTruthy();
  });

  it('never marks a technique reliable from a single log entry', async () => {
    await saveSession(blankSession({ techniques: [{ techniqueId: 'triangle-choke', outcome: 'hit' }] }), true);
    expect((await db.progress.get('triangle-choke'))?.state).not.toBe('reliable');
  });

  it('grading a review writes a log and schedules the next one', async () => {
    await setProficiency('kimura-from-closed-guard', 'drilling');
    await gradeReview('kimura-from-closed-guard', 'good', 'recall');
    const p = await db.progress.get('kimura-from-closed-guard');
    expect(await db.reviews.count()).toBe(1);
    expect(p?.reps).toBeGreaterThan(0);
    expect(new Date(p!.due!).getTime()).toBeGreaterThan(Date.now());
  });

  it('round-trips a backup through export, wipe and restore', async () => {
    await saveProfile({ ...defaultProfile(), name: 'Backup Test', onboarded: true });
    await saveSession(blankSession({ notes: 'first', techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] }), true);
    await patchProgress('scissor-sweep', { inGame: true, note: 'collar grip deep' });
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    const v = validateBackup(file);
    expect(v.ok).toBe(true);
    await wipeAll();
    expect(await db.sessions.count()).toBe(0);
    if (v.ok) await importBackup(v.file, 'replace');
    expect((await db.profile.get('me'))?.name).toBe('Backup Test');
    expect((await db.sessions.toArray())[0].notes).toBe('first');
    expect((await db.progress.get('scissor-sweep'))?.note).toBe('collar grip deep');
  });

  it('merge keeps existing records and adds new ones', async () => {
    await saveSession(blankSession({ notes: 'in backup' }), true);
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await wipeAll();
    await saveSession(blankSession({ notes: 'already here' }), true);
    const v = validateBackup(file);
    if (v.ok) await importBackup(v.file, 'merge');
    expect((await db.sessions.toArray()).map((s) => s.notes).sort()).toEqual(['already here', 'in backup']);
  });

  it('rejects files that are not ROLLFORGE backups', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup({ app: 'something-else', data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'rollforge', schema: 999, exportedAt: 'x', data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'rollforge', schema: 1, exportedAt: 'x', data: { sessions: 'nope' } }).ok).toBe(false);
  });
});
