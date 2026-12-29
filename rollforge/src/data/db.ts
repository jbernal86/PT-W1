// Local-first storage. Everything lives in IndexedDB on this device; nothing is sent anywhere.
import Dexie, { liveQuery, type Table } from 'dexie';
import { useEffect, useRef, useState } from 'react';
import { LOOK_A, LOOK_B, upgradeProfileLooks } from '../engine/looks';
import { IS_ARTIFACT } from '../app/env';
import { openStorage, reportStorageFailure, StaleWriteError, useStorageStatus } from './storage';
import type {
  CurriculumMark, CustomDemo, DayOff, GamePlan, KV, MatchRecord, Profile, ReviewCollection, ReviewLog, Session, StudyNote, TechniqueProgress, Tournament,
} from './types';

export const SCHEMA_VERSION = 3;

export class RollforgeDB extends Dexie {
  profile!: Table<Profile, string>;
  sessions!: Table<Session, string>;
  progress!: Table<TechniqueProgress, string>;
  reviews!: Table<ReviewLog, string>;
  gamePlans!: Table<GamePlan, string>;
  tournaments!: Table<Tournament, string>;
  matches!: Table<MatchRecord, string>;
  curriculumMarks!: Table<CurriculumMark, string>;
  customDemos!: Table<CustomDemo, string>;
  kv!: Table<KV, string>;
  notes!: Table<StudyNote, string>;
  collections!: Table<ReviewCollection, string>;
  daysOff!: Table<DayOff, string>;

  constructor(name = 'rollforge') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      sessions: 'id, date, type',
      progress: 'techniqueId, due, state',
      reviews: 'id, techniqueId, date',
      gamePlans: 'id, updatedAt',
      tournaments: 'id, date',
      matches: 'id, tournamentId, date',
      curriculumMarks: 'id, stageId',
      customDemos: 'id',
      kv: 'key',
    });
    // Version 2: study notes and review collections. The new fields on sessions and game plans are optional and not
    // indexed, so no stored row has to be rewritten; the upgrade step is where one would go.
    this.version(2).stores({
      notes: 'id, status, techniqueId, sessionId',
      collections: 'id',
    }).upgrade(() => undefined);
    // Version 3: days without training, marked by the user.
    this.version(3).stores({ daysOff: 'id' });
  }
}

export const db = new RollforgeDB();

// Profiles saved before the athletes had faces still hold the old grey mannequin defaults. Every read of the profile
// (getProfile, useProfile, direct table reads, a restored backup) maps an untouched old default to the new one;
// a look the user customised is left alone. Nothing is rewritten until the profile is next saved.
db.profile.hook('reading', (p) => upgradeProfileLooks(p));

export const TABLES = ['profile', 'sessions', 'progress', 'reviews', 'gamePlans', 'tournaments', 'matches', 'curriculumMarks', 'customDemos', 'kv', 'notes', 'collections', 'daysOff'] as const;
export type TableName = (typeof TABLES)[number];

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Local ISO date-time without timezone suffix (journal entries are "wall clock" times). */
export function localIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
export const localDate = (d = new Date()) => localIso(d).slice(0, 10);

export function defaultProfile(): Profile {
  return {
    id: 'me', name: '', rank: { system: 'adult', belt: 'white', stripes: 0 }, dominantSide: 'right', attire: 'both', goals: [], weeklyTarget: 3, competes: false,
    look: { ...LOOK_A, belt: 'white', stripes: 0 }, opponentLook: { ...LOOK_B }, environment: 'forge', quality: 'auto', reduceMotion: false,
    createdAt: localIso(), onboarded: false,
  };
}

export async function getProfile(): Promise<Profile> {
  return (await db.profile.get('me')) ?? defaultProfile();
}
/** Change some fields of the profile. Read and write happen in one transaction, so a change made in another tab is kept. */
export async function saveProfile(patch: Partial<Profile>): Promise<Profile> {
  return db.transaction('rw', db.profile, async () => {
    const next = { ...(await getProfile()), ...patch, id: 'me' as const };
    await db.profile.put(next);
    return next;
  });
}

/**
 * Save an edited row only if nobody else changed it since it was opened. `opened` is the row as it was read when the
 * form opened (null or undefined for a new row). Throws StaleWriteError when it was changed or deleted meanwhile, for
 * example in a second tab, so an old form can neither overwrite a newer edit nor bring a deleted row back.
 * Rows without `updatedAt` are compared whole. Can be called inside a wider transaction that covers `table`.
 */
export async function putIfUnchanged<T extends object>(table: Table<T, string>, next: T, opened: T | null | undefined): Promise<void> {
  await db.transaction('rw', table, async () => {
    if (opened) {
      const key = (opened as Record<string, unknown>)[table.schema.primKey.keyPath as string] as string;
      const cur = await table.get(key);
      if (!cur) throw new StaleWriteError('deleted');
      if (!sameVersion(cur, opened)) throw new StaleWriteError('changed');
    }
    await table.put(next);
  });
}
function sameVersion(a: object, b: object): boolean {
  const x = (a as { updatedAt?: string }).updatedAt, y = (b as { updatedAt?: string }).updatedAt;
  if ((x || y) && x !== y) return false;
  // clocks count whole seconds here, so two edits inside one second can carry the same stamp: compare the content too
  const flat = (o: object) => JSON.stringify(Object.entries(o).filter(([, v]) => v !== undefined).sort(([m], [n]) => (m < n ? -1 : 1)));
  return flat(a) === flat(b);
}

// ------------------------------------------------------------------------------------------------
// Live queries (re-render when the underlying tables change)

export function useLive<T>(query: () => Promise<T> | T, deps: unknown[], initial: T): T;
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[]): T | undefined;
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[], initial?: T): T | undefined {
  const [value, setValue] = useState<T | undefined>(initial);
  const q = useRef(query);
  q.current = query;
  const { epoch } = useStorageStatus();
  useEffect(() => {
    let sub: { unsubscribe(): void } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const start = () => {
      sub = liveQuery(() => q.current()).subscribe({
        next: (v) => { tries = 0; setValue(v); },
        error: (e) => {
          // the browser may close the database under us (another tab upgrades it, storage is cleared): it reopens by
          // itself, so try twice more before telling the user. A query that fails for good is never shown as "empty".
          if (tries < RETRY_MS.length) { timer = setTimeout(start, RETRY_MS[tries++]); return; }
          reportStorageFailure(e, true);
        },
      });
    };
    start();
    return () => { clearTimeout(timer); sub?.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, epoch]);
  return value;
}
const RETRY_MS = [150, 600];

let opening: Promise<unknown> | null = null;
/** Open the database at start-up, or again after "Try again". The result is in `useStorageStatus()`. */
export const openDatabase = () => openStorage(async () => {
  if (db.isOpen()) return db.profile.count();
  // an earlier attempt may still be hanging, and Dexie would hand back that same one: cancel it and ask again
  if (opening) { db.close(); await opening; }
  const p = db.open();
  opening = Promise.resolve(p).then(() => { opening = null; }, () => { opening = null; });
  return p;
});

export const useProfile = () => useLive(() => db.profile.get('me').then((p) => p ?? null), []);
export const useSessions = () => useLive(() => db.sessions.orderBy('date').reverse().toArray(), [], [] as Session[]);
export const useProgress = () => useLive(() => db.progress.toArray(), [], [] as TechniqueProgress[]);
export const useReviews = () => useLive(() => db.reviews.toArray(), [], [] as ReviewLog[]);
export const useDaysOff = () => useLive(() => db.daysOff.toArray(), [], [] as DayOff[]);

export function progressMap(list: TechniqueProgress[]): Map<string, TechniqueProgress> {
  return new Map(list.map((p) => [p.techniqueId, p]));
}

// ------------------------------------------------------------------------------------------------
// Backup / restore: see backup.ts

export {
  dropSafetyCopy, exportBackup, exportReadable, importBackup, readBackupFile, readBackupText, restoreBackup, restoredFrom, safetyCopy, tableCount, TABLE_LABEL,
  undoRestore, validateBackup, wipeAll, type BackupCheck, type CheckedBackup, type ImportReport, type SafetyCopy,
} from './backup';
export { isStorageError, saveErrorText, StaleWriteError } from './storage';

type SaveFn = (r: { filename: string; data: string }) => Promise<{ status: string }>;
/**
 * Offer a JSON file to the user. In a normal browser this is a download link. Inside the Claude app the frame refuses
 * downloads, so the file goes through the app's own save prompt; resolves false if it was declined or is unavailable.
 */
export async function downloadJson(name: string, obj: unknown): Promise<boolean> {
  const text = JSON.stringify(obj, null, 2);
  if (IS_ARTIFACT) {
    try {
      const claude = (window as unknown as { claude?: { use: (n: string) => Promise<{ save: SaveFn } | null> } }).claude;
      const dl = claude ? await Promise.race([claude.use('downloads'), new Promise<null>((r) => setTimeout(() => r(null), 8000))]) : null;
      if (!dl) return false;
      await dl.save({ filename: name, data: text });
      return true;
    } catch { return false; }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

/** Ask the browser not to evict our data under storage pressure. Returns whether it is persistent. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch { /* unsupported */ }
  return false;
}

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}
export const kvSet = (key: string, value: unknown) => db.kv.put({ key, value });
