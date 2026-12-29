// Version 2 of the stored data: notes, review collections and a few optional fields. Old devices and old backups must keep
// everything they had.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, defaultProfile, exportBackup, RollforgeDB, SCHEMA_VERSION } from './db';
import { importBackup, MIGRATIONS, validateBackup, wipeAll, type CheckedBackup } from './backup';
import type { BackupFile, ReviewCollection, Session, StudyNote } from './types';
import { parsePlanFile, planToFile } from '../logic/gametree';

class MemoryStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
beforeEach(async () => { vi.stubGlobal('localStorage', new MemoryStorage()); await wipeAll(); });

const T = '2026-05-01T18:30:00';

/** The first release's tables, exactly as version 1 declared them. */
const V1 = {
  profile: 'id', sessions: 'id, date, type', progress: 'techniqueId, due, state', reviews: 'id, techniqueId, date', gamePlans: 'id, updatedAt', tournaments: 'id, date',
  matches: 'id, tournamentId, date', curriculumMarks: 'id, stageId', customDemos: 'id', kv: 'key',
};
const oldSession = {
  id: 's-old', date: T, type: 'class', attire: 'gi', durationMin: 90, rounds: 5, intensity: 3, feel: 4, techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }], positions: ['mount'],
  positionOutcomes: [{ position: 'mount', outcome: 'stuck' }], subsFor: 0, subsAgainst: 1, notes: 'old note', wins: 'w', struggles: 's', tags: ['a'], createdAt: T, updatedAt: T,
};
const oldPlan = { id: 'g-old', name: 'Old plan', attire: 'gi', nodes: [{ id: 'a', kind: 'position', label: 'Guard', x: 0, y: 0 }], edges: [], createdAt: T, updatedAt: T };

const note = (id: string, patch: Partial<StudyNote> = {}): StudyNote => ({ id, kind: 'note', text: 'n', status: 'open', createdAt: T, updatedAt: T, ...patch });
const fullNote = note('n-full', {
  kind: 'bookmark', text: 'Where does my elbow go here?', status: 'done', answer: 'On the ribs', techniqueId: 'scissor-sweep', moment: { demoId: 'tech-scissor-sweep', step: 2, time: 2.9 },
  position: 'closed-guard', planId: 'g-old', nodeId: 'a', sessionId: 's-old', problemId: 'guard-passed', due: '2026-05-09', resolvedAt: T,
});
const collection: ReviewCollection = { id: 'c1', name: 'Before comp', description: 'd', techniqueIds: ['scissor-sweep'], noteIds: ['n-full'], createdAt: T, updatedAt: T };

describe('a device with version 1 data', () => {
  it('opens with everything it had, and can use the new tables', async () => {
    const name = 'rollforge-upgrade-test';
    await Dexie.delete(name);
    const old = new Dexie(name);
    old.version(1).stores(V1);
    await old.open();
    await old.table('profile').put({ ...defaultProfile(), name: 'Old', onboarded: true });
    await old.table('sessions').put(oldSession);
    await old.table('progress').put({ techniqueId: 'scissor-sweep', state: 'live', inGame: true, favourite: false, intervalDays: 3, ease: 2.5, reps: 1, lapses: 0, updatedAt: T });
    await old.table('gamePlans').put(oldPlan);
    await old.table('kv').put({ key: 'voice.enabled', value: true });
    old.close();

    const next = new RollforgeDB(name);
    await next.open();
    expect(next.verno).toBe(SCHEMA_VERSION);
    expect(await next.daysOff.count()).toBe(0);
    expect(await next.sessions.get('s-old')).toEqual(oldSession);
    expect(await next.gamePlans.get('g-old')).toEqual(oldPlan);
    expect((await next.profile.get('me'))?.name).toBe('Old');
    expect((await next.progress.get('scissor-sweep'))?.state).toBe('live');
    expect((await next.kv.get('voice.enabled'))?.value).toBe(true);
    expect(await next.notes.count()).toBe(0);
    await next.notes.put(note('n1', { sessionId: 's-old', techniqueId: 'scissor-sweep' }));
    await next.collections.put(collection);
    expect(await next.notes.where('sessionId').equals('s-old').count()).toBe(1);
    expect(await next.notes.where('techniqueId').equals('scissor-sweep').count()).toBe(1);
    expect(await next.notes.where('status').equals('open').count()).toBe(1);
    next.close();
    await Dexie.delete(name);
  });
});

describe('backups', () => {
  const extras = { problems: ['getting-mounted'], next: 'Frames first', nextTechniqueIds: ['elbow-knee-mount-escape'], planId: 'g-old', previousSessionId: 's-before' } as const;

  it('are written as the current version and keep every new field through a round trip', async () => {
    expect(SCHEMA_VERSION).toBe(3);
    await db.profile.put(defaultProfile());
    await db.sessions.put({ ...(oldSession as unknown as Session), ...extras, problems: ['getting-mounted'], nextTechniqueIds: ['elbow-knee-mount-escape'] });
    await db.gamePlans.put({ ...(oldPlan as never as BackupFile['data']['gamePlans'][number]), context: 'open-mat', objective: 'Start from half guard' });
    await db.curriculumMarks.put({ id: 'adult:white:0:c-1', stageId: 'adult:white:0', itemId: 'c-1', done: false, custom: { id: 'c-1', text: 'Stand up safely', origin: 'academy', section: 'movement' }, updatedAt: T });
    await db.notes.bulkPut([fullNote, note('n-bare')]);
    await db.collections.put(collection);
    await db.daysOff.put({ id: '2026-05-01', reason: 'sick', updatedAt: T });
    const before = JSON.parse(JSON.stringify((await exportBackup()).data));
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    expect(file.schema).toBe(3);
    await wipeAll();
    expect(await db.notes.count()).toBe(0);
    expect(await db.collections.count()).toBe(0);
    const v = validateBackup(file) as CheckedBackup;
    expect(v.ok).toBe(true);
    expect(v.skipped).toEqual([]);
    expect(v.trimmed).toEqual([]);
    await importBackup(v.file, 'replace');
    expect(JSON.parse(JSON.stringify((await exportBackup()).data))).toEqual(before);
  });

  it('from version 1 are still restored, with empty new tables', async () => {
    const data = { profile: [defaultProfile()], sessions: [oldSession], gamePlans: [oldPlan] };
    const v = validateBackup(JSON.parse(JSON.stringify({ app: 'rollforge', schema: 1, exportedAt: '2026-05-02T10:00:00.000Z', data })));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.skipped).toEqual([]);
    expect(v.trimmed).toEqual([]);
    expect(v.counts).toMatchObject({ sessions: 1, gamePlans: 1, notes: 0, collections: 0 });
    await importBackup(v.file, 'replace');
    expect(await db.sessions.get('s-old')).toEqual(oldSession);
    expect(Object.keys(MIGRATIONS)).toEqual(['1', '2']);
    expect(v.counts.daysOff).toBe(0);
  });

  it('keep a row and drop only an unreadable new detail', () => {
    const v = validateBackup({
      app: 'rollforge', schema: 2, exportedAt: '', data: {
        sessions: [{ ...oldSession, problems: 'mounted', next: 5, nextTechniqueIds: [1], planId: 3, previousSessionId: {} }],
        gamePlans: [{ ...oldPlan, context: 'beach', objective: 7 }],
        notes: [{ ...note('ok'), moment: { demoId: 4 }, position: 9, due: 'soon' }, { id: 'no-text', kind: 'note', status: 'open', createdAt: T, updatedAt: T }, note('bad-kind', { kind: 'poem' as never })],
        collections: [{ ...collection, noteIds: 'x' }, { id: 'c2', name: 'no list', createdAt: T, updatedAt: T }],
      },
    }) as CheckedBackup;
    expect(v.ok).toBe(true);
    expect(v.file.data.sessions[0]).not.toHaveProperty('problems');
    expect(v.file.data.sessions[0]).not.toHaveProperty('next');
    expect(v.file.data.gamePlans[0]).not.toHaveProperty('context');
    expect(v.file.data.notes.map((n) => n.id)).toEqual(['ok']);
    expect(v.file.data.notes[0]).not.toHaveProperty('moment');
    expect(v.file.data.collections.map((c) => c.id)).toEqual(['c1']);
    expect(v.skipped.map((s) => [s.table, s.n])).toEqual([['notes', 1], ['notes', 1], ['collections', 1]]);
  });

  it('merge adds notes and collections, and the later change wins', async () => {
    await db.notes.put(note('n1', { text: 'mine, newer', updatedAt: '2026-06-01T10:00:00' }));
    const report = await importBackup({
      app: 'rollforge', schema: 2, exportedAt: '', data: {
        profile: [], sessions: [], progress: [], reviews: [], gamePlans: [], tournaments: [], matches: [], curriculumMarks: [], customDemos: [], kv: [],
        notes: [note('n1', { text: 'older' }), note('n2')], collections: [collection], daysOff: [],
      },
    }, 'merge');
    expect(report).toEqual({ added: 2, updated: 0, kept: 1 });
    expect((await db.notes.get('n1'))?.text).toBe('mine, newer');
  });
});

describe('a shared plan file', () => {
  it('keeps what the plan is for, and ignores a purpose it does not know', () => {
    const ctx = { uid: () => 'new', now: T };
    const file = JSON.parse(JSON.stringify(planToFile({ ...(oldPlan as never as BackupFile['data']['gamePlans'][number]), context: 'competition', objective: 'Score first' }, T)));
    const read = parsePlanFile(file, ctx);
    expect(read.ok && [read.plan.context, read.plan.objective]).toEqual(['competition', 'Score first']);
    const odd = parsePlanFile({ ...file, plan: { ...file.plan, context: 'beach', objective: 4 } }, ctx);
    expect(odd.ok && odd.plan).not.toHaveProperty('context');
    expect(odd.ok && odd.plan).not.toHaveProperty('objective');
  });
});
