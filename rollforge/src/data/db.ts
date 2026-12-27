// Local-first storage. Everything lives in IndexedDB on this device; nothing is sent anywhere.
import Dexie, { liveQuery, type Table } from 'dexie';
import { useEffect, useRef, useState } from 'react';
import { LOOK_A, LOOK_B, upgradeProfileLooks } from '../engine/looks';
import { IS_ARTIFACT } from '../app/env';
import type {
  BackupFile, CurriculumMark, CustomDemo, GamePlan, KV, MatchRecord, Profile, ReviewLog, Session, TechniqueProgress, Tournament,
} from './types';

export const SCHEMA_VERSION = 1;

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
  }
}

export const db = new RollforgeDB();

// Profiles saved before the athletes had faces still hold the old grey mannequin defaults. Every read of the profile
// (getProfile, useProfile, direct table reads, a restored backup) maps an untouched old default to the new one;
// a look the user customised is left alone. Nothing is rewritten until the profile is next saved.
db.profile.hook('reading', (p) => upgradeProfileLooks(p));

export const TABLES = ['profile', 'sessions', 'progress', 'reviews', 'gamePlans', 'tournaments', 'matches', 'curriculumMarks', 'customDemos', 'kv'] as const;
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
export async function saveProfile(patch: Partial<Profile>): Promise<Profile> {
  const next = { ...(await getProfile()), ...patch, id: 'me' as const };
  await db.profile.put(next);
  return next;
}

// ------------------------------------------------------------------------------------------------
// Live queries (re-render when the underlying tables change)

export function useLive<T>(query: () => Promise<T> | T, deps: unknown[], initial: T): T;
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[]): T | undefined;
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[], initial?: T): T | undefined {
  const [value, setValue] = useState<T | undefined>(initial);
  const q = useRef(query);
  q.current = query;
  useEffect(() => {
    const sub = liveQuery(() => q.current()).subscribe({ next: (v) => setValue(v), error: (e) => console.error('[db]', e) });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

export const useProfile = () => useLive(() => db.profile.get('me').then((p) => p ?? null), []);
export const useSessions = () => useLive(() => db.sessions.orderBy('date').reverse().toArray(), [], [] as Session[]);
export const useProgress = () => useLive(() => db.progress.toArray(), [], [] as TechniqueProgress[]);
export const useReviews = () => useLive(() => db.reviews.toArray(), [], [] as ReviewLog[]);

export function progressMap(list: TechniqueProgress[]): Map<string, TechniqueProgress> {
  return new Map(list.map((p) => [p.techniqueId, p]));
}

// ------------------------------------------------------------------------------------------------
// Backup / restore

export async function exportBackup(): Promise<BackupFile> {
  const data = {} as BackupFile['data'];
  for (const t of TABLES) (data as Record<string, unknown[]>)[t] = await db.table(t).toArray();
  return { app: 'rollforge', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

export function validateBackup(x: unknown): { ok: true; file: BackupFile; counts: Record<string, number> } | { ok: false; error: string } {
  if (!x || typeof x !== 'object') return { ok: false, error: 'Not a ROLLFORGE backup file.' };
  const f = x as Partial<BackupFile>;
  if (f.app !== 'rollforge') return { ok: false, error: 'Not a ROLLFORGE backup file.' };
  if (typeof f.schema !== 'number' || f.schema > SCHEMA_VERSION) return { ok: false, error: 'This backup was made by a newer version of ROLLFORGE.' };
  if (!f.data || typeof f.data !== 'object') return { ok: false, error: 'The backup has no data section.' };
  const counts: Record<string, number> = {};
  for (const t of TABLES) {
    const rows = (f.data as Record<string, unknown>)[t];
    if (rows !== undefined && !Array.isArray(rows)) return { ok: false, error: `Backup table "${t}" is damaged.` };
    counts[t] = Array.isArray(rows) ? rows.length : 0;
  }
  return { ok: true, file: f as BackupFile, counts };
}

/** replace = wipe then load; merge = keep existing rows, overwrite rows with the same key. */
export async function importBackup(file: BackupFile, mode: 'replace' | 'merge', target: RollforgeDB = db): Promise<void> {
  await target.transaction('rw', TABLES.map((t) => target.table(t)), async () => {
    for (const t of TABLES) {
      const rows = ((file.data as Record<string, unknown[]>)[t] ?? []) as object[];
      if (mode === 'replace') await target.table(t).clear();
      if (rows.length) await target.table(t).bulkPut(rows);
    }
  });
}

export async function wipeAll(): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
}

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
