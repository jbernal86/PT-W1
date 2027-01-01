import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, defaultProfile, exportBackup, kvSet, putIfUnchanged, saveProfile, TABLES } from './db';
import {
  dropSafetyCopy, exportReadable, importBackup, isDateText, MAX_BACKUP_BYTES, MIGRATIONS, readBackupFile, readBackupText, restoreBackup, restoredFrom, safetyCopies, safetyCopy, SAFETY_COPIES_KEPT, undoRestore,
  validateBackup, wipeAll, type CheckedBackup,
} from './backup';
import { loadDraft, saveDraft } from '../app/drafts';
import { isStorageError, openStorage, saveErrorText, StaleWriteError, storageStatus } from './storage';
import { POSITION_DEMOS } from '../demos';
import type { BackupFile, Session } from './types';

class MemoryStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
beforeEach(async () => { vi.restoreAllMocks(); vi.stubGlobal('localStorage', new MemoryStorage()); await wipeAll(); });

const T = '2026-05-01T18:30:00';
const session = (id: string, patch: Partial<Session> = {}): Session => ({
  id, date: T, type: 'class', attire: 'gi', durationMin: 90, rounds: 5, intensity: 3, feel: 4, techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit', count: 2 }], positions: ['mount'],
  subsFor: 1, subsAgainst: 0, notes: 'Olá 柔術 🥋\n"quotes" <b>tags</b>', wins: 'w', struggles: 's', instructor: 'Coach', tags: ['a'], createdAt: T, updatedAt: T, ...patch,
});
/** at least one full row, with every optional field, in every table */
const full = (): BackupFile['data'] => ({
  profile: [{ ...defaultProfile(), name: 'Tester', rank: { system: 'adult', belt: 'black', stripes: 0, degree: 2 }, beltSince: '2024-02-29', startedTraining: '2010-01-01', academy: 'Gym', goals: ['Escapes'], onboarded: true, createdAt: T }],
  sessions: [session('s1'), session('s2', { wins: undefined, techniques: [], positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] } as Partial<Session>)],
  progress: [{ techniqueId: 'scissor-sweep', state: 'live', inGame: true, favourite: false, note: 'n', due: '2026-06-01', intervalDays: 7, ease: 2.35, reps: 3, lapses: 1, lastReviewed: T, updatedAt: T }],
  reviews: [{ id: 'r1', techniqueId: 'a-technique-from-a-later-version', date: T, grade: 'easy', source: 'mat' }],
  gamePlans: [{ id: 'g1', name: 'Plan', description: 'd', attire: 'both', nodes: [{ id: 'a', kind: 'position', label: 'Guard', x: -4.5, y: 0 }, { id: 'b', kind: 'note', label: '', x: 1, y: 2 }], edges: [{ id: 'e', from: 'a', to: 'b', kind: 'then', label: 'x' }], createdAt: T, updatedAt: T }],
  tournaments: [{ id: 't1', name: 'Open', date: '2026-07-01', rulesetId: 'ibjjf', division: 'd', weightClass: 'w', location: 'l', attire: 'gi', status: 'planned', placing: 'p', notes: 'n', gamePlanId: 'g1', createdAt: T }],
  matches: [{ id: 'm1', tournamentId: 't1', date: T, result: 'win', method: 'points', pointsFor: 4, pointsAgainst: 0, finish: 'x', durationSec: 300, notes: 'n', createdAt: T }],
  curriculumMarks: [{ id: 'adult:white:0:x', stageId: 'adult:white:0', itemId: 'x', done: true, hidden: false, custom: { id: 'x', text: 'mine', origin: 'personal' }, updatedAt: T }],
  customDemos: [{ id: 'c1', demo: structuredClone(POSITION_DEMOS[0]), updatedAt: T }],
  kv: [{ key: 'nested', value: { a: [1, { b: null }], u: '柔術' } }, { key: 'voice.enabled', value: false }],
  notes: [{ id: 'n1', kind: 'question', text: 'Q?', status: 'done', answer: 'A', techniqueId: 'scissor-sweep', moment: { demoId: 'tech-scissor-sweep', step: 1, time: 1.5 }, position: 'mount', planId: 'g1', nodeId: 'a', sessionId: 's1', problemId: 'guard-passed', due: '2026-06-01', resolvedAt: T, createdAt: T, updatedAt: T }],
  collections: [{ id: 'col1', name: 'Set', description: 'd', techniqueIds: ['scissor-sweep'], noteIds: ['n1'], createdAt: T, updatedAt: T }],
  daysOff: [{ id: '2026-04-30', reason: 'hurt', updatedAt: T }],
});
const file = (data: Partial<BackupFile['data']> = full(), over: object = {}) => JSON.parse(JSON.stringify({ app: 'rollforge', schema: 1, exportedAt: '2026-05-02T10:00:00.000Z', data, ...over }));
const load = (data: BackupFile['data']) => importBackup(file(data), 'replace');
const contents = async () => { const f = await exportBackup(); return JSON.parse(JSON.stringify(f.data)); };
const checked = (x: unknown) => { const v = validateBackup(x); if (!v.ok) throw new Error(v.error); return v as CheckedBackup; };
const withRow = (patch: (d: BackupFile['data']) => void) => { const f = file(); patch(f.data); return f; };

describe('round trip', () => {
  it('export, erase, restore gives identical data for every table', async () => {
    await load(full());
    const before = await contents();
    for (const t of TABLES) expect(before[t].length, t).toBeGreaterThan(0);
    const text = JSON.stringify(await exportBackup(), null, 2);
    await wipeAll();
    for (const t of TABLES) expect(await db.table(t).count(), t).toBe(0);
    const v = readBackupText(text);
    expect(v.ok && v.skipped).toEqual([]);
    expect(v.ok && v.trimmed).toEqual([]);
    if (v.ok) await restoreBackup(v.file, 'replace');
    const after = await contents();
    for (const t of TABLES) expect(after[t], t).toEqual(before[t]);
  });
});

describe('what a file must be', () => {
  const error = (x: unknown) => { const v = typeof x === 'string' ? readBackupText(x) : validateBackup(x); return v.ok ? null : v.error; };
  it('explains files that are not usable at all', () => {
    expect(error('')).toMatch(/empty/);
    expect(error('hello')).toMatch(/not a ROLLFORGE backup/);
    expect(error(JSON.stringify(file()).slice(0, 900))).toMatch(/cut off/);
    expect(error('null')).toMatch(/not a ROLLFORGE backup/);
    expect(error('[]')).toMatch(/not a ROLLFORGE backup/);
    expect(error(file(full(), { app: 'other' }))).toMatch(/not a ROLLFORGE backup/);
    expect(error(file(full(), { schema: 99 }))).toMatch(/newer version/);
    for (const schema of ['1', 0, -5, 1.5, null]) expect(error(file(full(), { schema })), String(schema)).toMatch(/which version/);
    expect(error(file({}))).toMatch(/empty/);
    expect(error({ app: 'rollforge', schema: 1 })).toMatch(/no data/);
    expect(error(file({ ...full(), sessions: {} as never }))).toMatch(/sessions cannot be read/);
  });

  it('refuses a file too large to be a backup without reading it', async () => {
    const text = vi.fn();
    const v = await readBackupFile({ size: MAX_BACKUP_BYTES + 1, text } as unknown as File);
    expect(v.ok).toBe(false);
    expect(text).not.toHaveBeenCalled();
  });

  it('upgrades an older file step by step, and says so when it cannot', () => {
    expect(Object.keys(MIGRATIONS)).toEqual(['1', '2']); // one step per schema version before this one
    const up = { 1: (d: Record<string, unknown>) => ({ ...d, sessions: (d.sessions as object[]).map((s) => ({ ...s, feel: 5 })) }) };
    const v = validateBackup(file(), 2, up);
    expect(v.ok && v.file.data.sessions[0].feel).toBe(5);
    expect(validateBackup(file(), 2, {})).toMatchObject({ ok: false, error: expect.stringMatching(/too old/) });
  });
});

describe('row checks', () => {
  const cases: [string, (d: BackupFile['data']) => void, string, RegExp][] = [
    ['session without techniques', (d) => { delete (d.sessions[0] as Partial<Session>).techniques; }, 'sessions', /techniques/],
    ['session without tags', (d) => { delete (d.sessions[0] as Partial<Session>).tags; }, 'sessions', /tags/],
    ['session without an id', (d) => { delete (d.sessions[0] as Partial<Session>).id; }, 'sessions', /id/],
    ['numeric date', (d) => { d.sessions[0].date = 5 as never; }, 'sessions', /date/],
    ['impossible date', (d) => { d.sessions[0].date = '2026-02-31'; }, 'sessions', /date/],
    ['null duration', (d) => { d.sessions[0].durationMin = null as never; }, 'sessions', /duration/],
    ['1e308 minutes', (d) => { d.sessions[0].durationMin = 1e308; }, 'sessions', /duration/],
    ['text duration', (d) => { d.sessions[0].durationMin = '90' as never; }, 'sessions', /duration/],
    ['unknown session type', (d) => { d.sessions[0].type = 'zzz' as never; }, 'sessions', /type/],
    ['unknown proficiency', (d) => { d.progress[0].state = 'zzz' as never; }, 'progress', /proficiency/],
    ['plan without steps', (d) => { delete (d.gamePlans[0] as { nodes?: unknown }).nodes; }, 'gamePlans', /steps/],
    ['match without a result', (d) => { delete (d.matches[0] as { result?: unknown }).result; }, 'matches', /result/],
    ['demo without keyframes', (d) => { d.customDemos[0].demo.keys = []; }, 'customDemos', /animation/],
    ['not a record', (d) => { d.reviews[0] = 'x' as never; }, 'reviews', /not a record/],
  ];
  it.each(cases)('leaves out a %s and says why', (_n, patch, table, reason) => {
    const v = checked(withRow(patch));
    expect(v.skipped).toHaveLength(1);
    expect(v.skipped[0]).toMatchObject({ table, n: 1 });
    expect(v.skipped[0].reason).toMatch(reason);
    expect(v.counts[table as 'sessions']).toBe(full()[table as 'sessions'].length - 1);
  });

  it('counts rows with the same problem together, and repeated records once', () => {
    const v = checked(withRow((d) => { d.sessions = [session('a'), session('a', { notes: 'later' }), session('b', { date: 'x' }), session('c', { date: 'y' })]; }));
    expect(v.skipped).toEqual([{ table: 'sessions', n: 1, reason: 'the same record appears twice' }, { table: 'sessions', n: 2, reason: 'date missing or not valid' }]);
    expect(v.file.data.sessions.map((s) => s.notes)).toEqual(['later']);
  });

  it('keeps a row whose optional detail is unreadable, without that detail', () => {
    const v = checked(withRow((d) => { d.profile[0].beltSince = 'soon'; d.sessions[0].wins = 5 as never; d.gamePlans[0].edges.push({ id: 'z', from: 'a', to: 'gone', kind: 'then' }); d.profile[0].environment = 'moon' as never; }));
    expect(v.skipped).toEqual([]);
    expect(v.trimmed.map((t) => t.table).sort()).toEqual(['gamePlans', 'profile', 'profile', 'sessions']);
    expect('beltSince' in v.file.data.profile[0]).toBe(false);
    expect('wins' in v.file.data.sessions[0]).toBe(false);
    expect(v.file.data.gamePlans[0].edges).toHaveLength(1);
    expect(v.file.data.profile[0].environment).toBe('forge');
  });

  it('will not offer Replace without a readable profile', async () => {
    const bad: ((p: Record<string, unknown>) => void)[] = [(p) => { delete p.rank; }, (p) => { delete p.look; }, (p) => { p.rank = { system: 'adult', belt: 'rainbow', stripes: 0 }; }, (p) => { p.id = 'you'; }];
    for (const patch of bad) expect(checked(withRow((d) => patch(d.profile[0] as never))).noReplace).toBeTruthy();
    const none = checked(withRow((d) => { delete (d as Partial<BackupFile['data']>).profile; }));
    expect(none.noReplace).toBeTruthy();
    await load(full());
    const before = await contents();
    await expect(restoreBackup(none.file, 'replace')).rejects.toThrow(/no profile/);
    expect(await contents()).toEqual(before);
    expect(checked(file()).noReplace).toBeUndefined();
  });

  it('ignores unknown tables and hostile keys', () => {
    const f = JSON.parse(JSON.stringify(file()).replace('"data":{', '"__proto__":{"polluted":1},"data":{"__proto__":{"sessions":[1]},"evil":[{"id":1}],'));
    const v = checked(f);
    expect('evil' in v.file.data).toBe(false);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
    expect(v.counts.sessions).toBe(2);
  });

  it('knows a real date', () => {
    for (const ok of ['2026-01-01', '2024-02-29', T, '2026-05-02T10:00:00.000Z', '0002-01-01']) expect(isDateText(ok), ok).toBe(true);
    for (const no of ['2023-02-29', '2026-13-01', '', 'x', 5, null, '2026-1-1', '2026-01-01T99:99']) expect(isDateText(no), String(no)).toBe(false);
  });
});

describe('restoring', () => {
  it('is all or nothing: a failure half way leaves the device as it was', async () => {
    await load(full());
    const before = await contents();
    for (const mode of ['replace', 'merge'] as const) {
      const spy = vi.spyOn(db.matches, 'bulkPut').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
      const table = vi.spyOn(db, 'table').mockImplementation(((n: string) => (n === 'matches' ? db.matches : (db as unknown as Record<string, unknown>)[n])) as never);
      const next = full();
      next.sessions = [session('new')];
      next.matches[0] = { ...next.matches[0], id: 'other' };
      await expect(restoreBackup(file(next), mode)).rejects.toThrow();
      spy.mockRestore(); table.mockRestore();
      expect(await contents(), mode).toEqual(before);
    }
    expect(await safetyCopy()).toBeNull();
  });

  it('keeps a safety copy, and undo puts everything back (and can itself be undone)', async () => {
    await load(full());
    const mine = await contents();
    const other = full();
    other.sessions = [session('only')];
    other.profile[0].name = 'Someone else';
    await restoreBackup(file(other), 'replace');
    const theirs = await contents();
    expect(theirs.sessions).toHaveLength(1);
    expect(await safetyCopy()).toMatchObject({ reason: 'replace', sessions: 2 });
    await undoRestore();
    expect(await contents()).toEqual(mine);
    expect(await safetyCopy()).toMatchObject({ reason: 'undo', sessions: 1 });
    await undoRestore();
    expect(await contents()).toEqual(theirs);
    await dropSafetyCopy();
    expect(await safetyCopy()).toBeNull();
    await expect(undoRestore()).rejects.toThrow(/no safety copy/);
  });

  it('two restores later, the original data is still there to go back to', async () => {
    await load(full());
    const mine = await contents();
    for (const name of ['first wrong file', 'second wrong file']) {
      const other = full();
      other.sessions = [session(name)];
      other.profile[0].name = name;
      await restoreBackup(file(other), 'replace');
    }
    const copies = await safetyCopies();
    expect(copies.map((c) => c.sessions)).toEqual([1, 2]); // newest first
    expect(await safetyCopy()).toEqual(copies[0]);
    await undoRestore(copies[1].at);
    expect(await contents()).toEqual(mine);
  });

  it('keeps the newest three safety copies and no more', async () => {
    await load(full());
    for (let i = 1; i <= SAFETY_COPIES_KEPT + 2; i++) {
      const other = full();
      other.sessions = Array.from({ length: i + 2 }, (_, n) => session(`r${i}-${n}`));
      await restoreBackup(file(other), 'replace');
    }
    expect((await safetyCopies()).map((c) => c.sessions)).toEqual([6, 5, 4]);
    await expect(undoRestore('2000-01-01T00:00:00.000Z')).rejects.toThrow(/no safety copy/);
  });

  it('an empty device needs no safety copy', async () => {
    await restoreBackup(file(), 'replace');
    expect(await safetyCopy()).toBeNull();
  });

  it('remembers which backup the device was restored from', async () => {
    expect(restoredFrom()).toBeNull();
    await restoreBackup(checked(file()).file, 'replace');
    expect(restoredFrom()).toBe('2026-05-02T10:00:00.000Z');
  });
});

describe('merging', () => {
  it('never touches the profile, rank or settings already here', async () => {
    await load(full());
    await saveProfile({ rank: { system: 'adult', belt: 'brown', stripes: 1 }, weeklyTarget: 6 });
    await kvSet('voice.enabled', true);
    const before = await db.profile.get('me');
    await importBackup(file(), 'merge');
    expect(await db.profile.get('me')).toEqual(before);
    expect((await db.kv.get('voice.enabled'))?.value).toBe(true);
  });

  it('keeps the later version of a record, whichever side it is on, and reports it', async () => {
    await db.sessions.bulkPut([session('newer-here', { notes: 'here', updatedAt: '2026-08-01T10:00:00' }), session('newer-there', { notes: 'here' }), session('same', { notes: 'here' }), session('only-here')]);
    const r = await importBackup(file({ sessions: [session('newer-here', { notes: 'file' }), session('newer-there', { notes: 'file', updatedAt: '2026-08-01T10:00:00' }), session('same', { notes: 'file' }), session('only-there')] }), 'merge');
    const notes = Object.fromEntries((await db.sessions.toArray()).map((s) => [s.id, s.notes]));
    expect(notes).toMatchObject({ 'newer-here': 'here', 'newer-there': 'file', same: 'here' });
    expect(Object.keys(notes)).toHaveLength(5);
    expect(r).toEqual({ added: 1, updated: 1, kept: 2 });
  });

  it('joins the saved pose library instead of picking one', async () => {
    await kvSet('editor.poseLibrary', [{ id: 'a' }]);
    await importBackup(file({ kv: [{ key: 'editor.poseLibrary', value: [{ id: 'a', x: 1 }, { id: 'b' }] }] }), 'merge');
    expect((await db.kv.get('editor.poseLibrary'))?.value).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('brings a profile to a device that has none', async () => {
    await importBackup(file(), 'merge');
    expect((await db.profile.get('me'))?.name).toBe('Tester');
  });
});

describe('erasing', () => {
  it('also removes drafts, unsaved editor changes and the safety copy', async () => {
    await load(full());
    await restoreBackup(file(), 'replace');
    saveDraft('log', { notes: 'private' });
    localStorage.setItem('rollforge.editor.pending:x', '{}');
    localStorage.setItem('someone-elses-key', '1');
    await wipeAll();
    expect(loadDraft('log')).toBeNull();
    expect(await safetyCopy()).toBeNull();
    expect((localStorage as unknown as MemoryStorage).m.size).toBe(1);
    expect(restoredFrom()).toBeNull();
  });
});

describe('two tabs', () => {
  it('a stale form neither overwrites a newer edit nor brings a deleted row back', async () => {
    await db.sessions.put(session('s'));
    const opened = await db.sessions.get('s');
    await putIfUnchanged(db.sessions, session('s', { notes: 'tab A', updatedAt: '2026-08-01T10:00:00' }), opened);
    await expect(putIfUnchanged(db.sessions, session('s', { notes: 'tab B' }), opened)).rejects.toMatchObject({ name: 'StaleWriteError', reason: 'changed' });
    expect((await db.sessions.get('s'))?.notes).toBe('tab A');
    const again = await db.sessions.get('s');
    await db.sessions.delete('s');
    await expect(putIfUnchanged(db.sessions, session('s'), again)).rejects.toMatchObject({ reason: 'deleted' });
    expect(await db.sessions.count()).toBe(0);
    await putIfUnchanged(db.sessions, session('new'), null);
    expect(await db.sessions.count()).toBe(1);
  });

  it('notices a change inside the same second, and on rows without a change date', async () => {
    await db.sessions.put(session('s'));
    const opened = await db.sessions.get('s');
    await db.sessions.put(session('s', { notes: 'same second' }));
    await expect(putIfUnchanged(db.sessions, session('s'), opened)).rejects.toBeInstanceOf(StaleWriteError);
    const m = full().matches[0];
    await db.matches.put(m);
    await db.matches.put({ ...m, pointsFor: 9 });
    await expect(putIfUnchanged(db.matches, m, m)).rejects.toBeInstanceOf(StaleWriteError);
  });
});

describe('storage failures', () => {
  it('turns errors into words that start with "Not saved"', () => {
    expect(saveErrorText(new DOMException('x', 'QuotaExceededError'))).toMatch(/^Not saved\..*out of storage space/);
    expect(saveErrorText(Object.assign(new Error('x'), { name: 'AbortError', inner: new DOMException('x', 'QuotaExceededError') }))).toMatch(/out of storage/);
    expect(saveErrorText(new StaleWriteError('deleted'))).toMatch(/^Not saved\. This was deleted in another tab/);
    expect(saveErrorText('?')).toMatch(/^Not saved\./);
    expect(isStorageError(new DOMException('x', 'QuotaExceededError'))).toBe(true);
    expect(isStorageError(new TypeError('x is not a function'))).toBe(false);
  });

  it('reports a database that never opens, and recovers if it opens later', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let release = () => {};
    const ok = await openStorage(() => new Promise<void>((r) => { release = r; }), 20);
    expect(ok).toBe(false);
    expect(storageStatus()).toMatchObject({ state: 'failed', kind: 'blocked' });
    release();
    await new Promise((r) => setTimeout(r, 5));
    expect(storageStatus().state).toBe('ready');
  });

  it('reports blocked and full storage, and "Try again" clears it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await openStorage(() => Promise.reject(Object.assign(new Error('no'), { name: 'MissingAPIError' })));
    expect(storageStatus()).toMatchObject({ state: 'failed', kind: 'unavailable' });
    await openStorage(() => Promise.reject(Object.assign(new Error('no'), { name: 'OpenFailedError', inner: new DOMException('q', 'QuotaExceededError') })));
    expect(storageStatus().kind).toBe('full');
    expect(await openStorage(() => Promise.resolve())).toBe(true);
    expect(storageStatus()).toMatchObject({ state: 'ready', kind: undefined });
  });

  it('exports what can still be read', async () => {
    await load(full());
    const orig = db.sessions.toArray.bind(db.sessions);
    vi.spyOn(db, 'table').mockImplementation(((n: string) => (n === 'sessions' ? { toArray: () => Promise.reject(new Error('bad')) } : (db as unknown as Record<string, unknown>)[n])) as never);
    const r = await exportReadable();
    vi.restoreAllMocks();
    expect(r.failed).toEqual(['sessions']);
    expect(r.rows).toBeGreaterThan(5);
    expect((await orig()).length).toBe(2);
  });
});
