// Backup files: writing them, checking every row of one before it is trusted, and putting one back without ever losing
// what is already on the device. No React in here.
import Dexie, { type Table } from 'dexie';
import { BELT_COLORS } from '../engine/looks';
import { clearAllDrafts } from '../app/drafts';
import { forgetAllUndo } from '../app/undo';
import { db, SCHEMA_VERSION, TABLES, type RollforgeDB, type TableName } from './db';
import {
  OUTCOME_LABEL, PROFICIENCY_LABEL, SESSION_LABEL,
  type BackupFile,
} from './types';

// ------------------------------------------------------------------------------------------------
// Row checks

type Row = Record<string, unknown>;
const isObj = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isText = (x: unknown) => isStr(x) && x.length > 0;
const isBool = (x: unknown) => typeof x === 'boolean';
const num = (lo: number, hi: number) => (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const int = (lo: number, hi: number) => (x: unknown) => Number.isInteger(x) && num(lo, hi)(x);
const oneOf = (list: readonly string[]) => (x: unknown) => isStr(x) && list.includes(x);
const listOf = (f: (x: unknown) => boolean) => (x: unknown) => Array.isArray(x) && x.every(f);

const DATE = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
/** a real calendar date, with or without a time. "2026-02-31" is not one. */
export function isDateText(x: unknown): x is string {
  const m = isStr(x) ? DATE.exec(x) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const c = new Date(2000, mo - 1, d);
  c.setFullYear(y, mo - 1, d);
  return c.getMonth() === mo - 1 && c.getDate() === d && !Number.isNaN(new Date(x as string).getTime());
}

const ATTIRE = oneOf(['gi', 'nogi', 'both']);
const GI = oneOf(['gi', 'nogi']);
const ADULT = ['white', 'blue', 'purple', 'brown', 'black'];
const YOUTH = ['white', ...['grey', 'yellow', 'orange', 'green'].flatMap((b) => [`${b}-white`, b, `${b}-black`])];
/** the training spaces this version can draw (src/engine/environments.ts; not imported, it would pull the 3D code in) */
const SPACES = ['forge', 'washitsu', 'arena', 'grid', 'academy', 'contrast'];
const isRank = (x: unknown) => isObj(x)
  && (x.system === 'adult' ? oneOf(ADULT)(x.belt) : x.system === 'youth' && oneOf(YOUTH)(x.belt))
  && int(0, 12)(x.stripes) && (x.degree === undefined || int(0, 10)(x.degree));
const HEX = /^#[0-9a-f]{3,8}$/i;
const isLook = (x: unknown) => isObj(x)
  && isObj(x.body) && isStr(x.body.sex) && num(0.5, 3)(x.body.height) && num(-10, 10)(x.body.build)
  && isObj(x.outfit) && isStr(x.outfit.attire)
  && ['skin', 'top', 'bottom', 'trim', 'hair'].every((k) => isStr(x[k]) && HEX.test(x[k] as string))
  && oneOf(Object.keys(BELT_COLORS))(x.belt) && int(0, 12)(x.stripes);
const isSessionTechnique = (x: unknown) => isObj(x) && isText(x.techniqueId) && oneOf(Object.keys(OUTCOME_LABEL))(x.outcome) && (x.count === undefined || num(0, 10000)(x.count));
const isPositionOutcome = (x: unknown) => isObj(x) && isText(x.position) && isText(x.outcome) && (x.count === undefined || num(0, 10000)(x.count));
const isNode = (x: unknown) => isObj(x) && isText(x.id) && oneOf(['position', 'technique', 'reaction', 'goal', 'note'])(x.kind) && isStr(x.label) && num(-1e7, 1e7)(x.x) && num(-1e7, 1e7)(x.y);
const isEdge = (x: unknown) => isObj(x) && isText(x.id) && isText(x.from) && isText(x.to) && oneOf(['then', 'if-defended', 'if-success', 'counter'])(x.kind);
const isPose = (x: unknown) => isObj(x) && isObj(x.A) && isObj(x.B);
const isDemo = (x: unknown) => isObj(x) && isText(x.id) && isStr(x.name) && Array.isArray(x.steps) && x.steps.every(isObj)
  && Array.isArray(x.keys) && x.keys.length > 0 && x.keys.every((k) => isObj(k) && num(0, 36000)(k.t) && isPose(k.pose));
const isCustomItem = (x: unknown) => isObj(x) && isText(x.id) && oneOf(['official', 'legality', 'suggested', 'academy', 'personal'])(x.origin);
const isMoment = (x: unknown) => isObj(x) && isText(x.demoId) && int(0, 1000)(x.step) && (x.time === undefined || num(0, 36000)(x.time));

type Check = [test: (x: unknown) => boolean, name: string];
interface Rule {
  /** a row that fails one of these is left out */
  need: Record<string, Check>;
  /** a field that fails one of these is left out, the row stays */
  may?: Record<string, Check>;
}
const id: Check = [isText, 'id'];
const text = (name: string): Check => [isStr, name];
const date = (name: string): Check => [isDateText, name];

const RULES: Record<TableName, Rule> = {
  profile: {
    need: {
      id: [(x) => x === 'me', 'id'], name: text('name'), rank: [isRank, 'rank'], look: [isLook, 'athlete look'], opponentLook: [isLook, 'partner look'],
      dominantSide: [oneOf(['right', 'left']), 'dominant side'], attire: [ATTIRE, 'gi or no-gi'], goals: [listOf(isStr), 'goals'], weeklyTarget: [num(0, 100), 'weekly target'],
      competes: [isBool, 'competition setting'], environment: [isText, 'training space'], quality: [oneOf(['auto', 'low', 'medium', 'high']), 'graphics quality'],
      reduceMotion: [isBool, 'motion setting'], createdAt: date('creation date'), onboarded: [isBool, 'setup status'],
    },
    may: { beltSince: date('belt date'), startedTraining: date('training start date'), academy: text('academy') },
  },
  sessions: {
    need: {
      id, date: date('date'), type: [oneOf(Object.keys(SESSION_LABEL)), 'session type'], attire: [GI, 'gi or no-gi'], durationMin: [num(0, 10080), 'duration'], rounds: [num(0, 1000), 'rounds'],
      intensity: [num(0, 5), 'intensity'], feel: [num(0, 5), 'feeling score'], techniques: [listOf(isSessionTechnique), 'techniques'], positions: [listOf(isStr), 'positions'],
      subsFor: [num(0, 10000), 'submissions'], subsAgainst: [num(0, 10000), 'submissions'], notes: text('notes'), tags: [listOf(isStr), 'tags'],
      createdAt: date('creation date'), updatedAt: date('last change'),
    },
    may: {
      wins: text('went well'), struggles: text('struggled with'), instructor: text('instructor'), positionOutcomes: [listOf(isPositionOutcome), 'position results'],
      problems: [listOf(isStr), 'what went wrong'], next: text('next focus'), nextTechniqueIds: [listOf(isStr), 'next techniques'], planId: text('game plan link'),
      previousSessionId: text('earlier session link'),
    },
  },
  progress: {
    need: {
      techniqueId: id, state: [oneOf(Object.keys(PROFICIENCY_LABEL)), 'proficiency'], inGame: [isBool, 'game mark'], favourite: [isBool, 'favorite mark'], intervalDays: [num(0, 100000), 'review interval'],
      ease: [num(0, 100), 'review ease'], reps: [num(0, 1e6), 'review count'], lapses: [num(0, 1e6), 'review count'], updatedAt: date('last change'),
    },
    may: { note: text('note'), due: date('review date'), lastReviewed: date('last review date') },
  },
  reviews: { need: { id, techniqueId: [isText, 'technique'], date: date('date'), grade: [oneOf(['again', 'hard', 'good', 'easy']), 'grade'], source: [oneOf(['recall', 'quiz', 'mat']), 'source'] } },
  gamePlans: {
    need: { id, name: text('name'), attire: [ATTIRE, 'gi or no-gi'], nodes: [listOf(isNode), 'steps'], edges: [listOf(isEdge), 'links'], createdAt: date('creation date'), updatedAt: date('last change') },
    may: { description: text('description'), context: [oneOf(['general', 'competition', 'open-mat', 'objective']), 'plan purpose'], objective: text('objective') },
  },
  tournaments: {
    need: { id, name: text('name'), date: date('date'), rulesetId: [isText, 'ruleset'], attire: [GI, 'gi or no-gi'], status: [oneOf(['planned', 'done', 'withdrawn']), 'status'], createdAt: date('creation date') },
    may: Object.fromEntries(['division', 'weightClass', 'location', 'placing', 'notes', 'gamePlanId'].map((k) => [k, text(k)])),
  },
  matches: {
    need: {
      id, date: date('date'), result: [oneOf(['win', 'loss', 'draw']), 'result'], method: [oneOf(['submission', 'points', 'advantages', 'decision', 'dq', 'walkover']), 'method'],
      pointsFor: [num(-10000, 10000), 'points'], pointsAgainst: [num(-10000, 10000), 'points'], createdAt: date('creation date'),
    },
    may: { tournamentId: text('tournament'), finish: text('finish'), durationSec: [num(0, 1e6), 'duration'], notes: text('notes') },
  },
  curriculumMarks: {
    need: { id, stageId: [isText, 'stage'], itemId: [isText, 'item'], done: [isBool, 'tick'], updatedAt: date('last change') },
    may: { hidden: [isBool, 'hidden mark'], custom: [isCustomItem, 'your own item'] },
  },
  customDemos: { need: { id, demo: [isDemo, 'animation'], updatedAt: date('last change') } },
  kv: { need: { key: id } },
  notes: {
    need: { id, kind: [oneOf(['note', 'question', 'bookmark']), 'kind of note'], text: text('text'), status: [oneOf(['open', 'done']), 'status'], createdAt: date('creation date'), updatedAt: date('last change') },
    may: {
      ...Object.fromEntries(['answer', 'techniqueId', 'position', 'planId', 'nodeId', 'sessionId', 'problemId'].map((k) => [k, text(k === 'answer' ? 'answer' : 'link')])),
      moment: [isMoment, 'place in the animation'], due: date('reminder date'), resolvedAt: date('closing date'),
    },
  },
  daysOff: { need: { id: date('day'), reason: [oneOf(['rest', 'hurt', 'sick', 'busy', 'skipped']), 'reason'], updatedAt: date('last change') } },
  collections: {
    need: { id, name: text('name'), techniqueIds: [listOf(isStr), 'techniques'], createdAt: date('creation date'), updatedAt: date('last change') },
    may: { description: text('description'), noteIds: [listOf(isStr), 'notes in the collection'] },
  },
};

export const TABLE_LABEL: Record<TableName, [one: string, many: string]> = {
  profile: ['profile', 'profiles'], sessions: ['session', 'sessions'], progress: ['technique record', 'technique records'], reviews: ['review', 'reviews'], gamePlans: ['game plan', 'game plans'],
  tournaments: ['tournament', 'tournaments'], matches: ['match', 'matches'], curriculumMarks: ['study plan mark', 'study plan marks'], customDemos: ['custom demo', 'custom demos'], kv: ['setting', 'settings'],
  notes: ['note', 'notes'], collections: ['review collection', 'review collections'], daysOff: ['day off', 'days off'],
};
export const tableCount = (t: TableName, n: number) => `${n} ${TABLE_LABEL[t][n === 1 ? 0 : 1]}`;

export interface Skipped { table: TableName; n: number; /** plain words, for example "date missing or not valid" */ reason: string }

export interface CheckedBackup {
  ok: true;
  /** only the rows that passed */
  file: BackupFile;
  counts: Record<TableName, number>;
  /** rows that will not be restored, and why */
  skipped: Skipped[];
  /** optional details that were unreadable: the row is kept without them */
  trimmed: Skipped[];
  /** set when this file must not replace what is on the device */
  noReplace?: string;
}
export type BackupCheck = CheckedBackup | { ok: false; error: string };

const bump = (list: Skipped[], table: TableName, reason: string, n = 1) => {
  const hit = list.find((s) => s.table === table && s.reason === reason);
  if (hit) hit.n += n; else list.push({ table, n, reason });
};

function checkTable(t: TableName, rows: unknown[], skipped: Skipped[], trimmed: Skipped[]): Row[] {
  const { need, may = {} } = RULES[t];
  const key = t === 'progress' ? 'techniqueId' : t === 'kv' ? 'key' : 'id';
  const out = new Map<string, Row>();
  for (const row of rows) {
    if (!isObj(row)) { bump(skipped, t, 'not a record'); continue; }
    const bad = Object.entries(need).find(([k, [test]]) => !test(row[k]));
    if (bad) { bump(skipped, t, `${bad[1][1]} missing or not valid`); continue; }
    let keep = row;
    for (const [k, [test, name]] of Object.entries(may)) {
      if (row[k] === undefined || test(row[k])) continue;
      const { [k]: _drop, ...rest } = keep;
      keep = rest;
      if (row[k] !== null) bump(trimmed, t, `${name} not readable`);
    }
    if (t === 'profile' && !SPACES.includes(keep.environment as string)) { keep = { ...keep, environment: 'forge' }; bump(trimmed, t, 'training space not known'); }
    if (t === 'gamePlans') {
      const ids = new Set((keep.nodes as Row[]).map((n) => n.id));
      const edges = (keep.edges as Row[]).filter((e) => ids.has(e.from) && ids.has(e.to));
      const lost = (keep.edges as Row[]).length - edges.length;
      if (lost) { keep = { ...keep, edges }; bump(trimmed, t, 'links to steps that do not exist', lost); }
    }
    const rk = row[key] as string;
    if (out.has(rk)) bump(skipped, t, 'the same record appears twice');
    out.set(rk, keep);
  }
  return [...out.values()];
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
/** From schema n to n + 1. Add one here with every SCHEMA_VERSION bump, so older files stay readable. */
export const MIGRATIONS: Record<number, Migration> = {
  // 1 → 2: notes and review collections were added. Everything else is unchanged.
  1: (data) => ({ notes: [], collections: [], ...data }),
  // 2 → 3: days off were added.
  2: (data) => ({ daysOff: [], ...data }),
};

/** Check a parsed file. Nothing is written. `current` and `migrations` are parameters only so the tests can use them. */
export function validateBackup(x: unknown, current = SCHEMA_VERSION, migrations = MIGRATIONS): BackupCheck {
  if (!isObj(x) || x.app !== 'rollforge') return { ok: false, error: 'This is not a ROLLFORGE backup file.' };
  if (typeof x.schema !== 'number' || !Number.isInteger(x.schema) || x.schema < 1) return { ok: false, error: 'This backup does not say which version made it, so it cannot be restored safely.' };
  if (x.schema > current) return { ok: false, error: 'This backup was made by a newer version of ROLLFORGE. Update the app, then try again.' };
  if (!isObj(x.data)) return { ok: false, error: 'This backup has no data in it.' };
  let data: Record<string, unknown> = x.data;
  for (let v = x.schema; v < current; v++) {
    if (!migrations[v]) return { ok: false, error: 'This backup was made by a version that is too old to restore.' };
    data = migrations[v](data);
  }
  const clean = {} as Record<TableName, Row[]>;
  const counts = {} as Record<TableName, number>;
  const skipped: Skipped[] = [];
  const trimmed: Skipped[] = [];
  for (const t of TABLES) {
    const rows = Object.hasOwn(data, t) ? data[t] : undefined;
    if (rows !== undefined && !Array.isArray(rows)) return { ok: false, error: `This backup is damaged: its list of ${TABLE_LABEL[t][1]} cannot be read.` };
    clean[t] = rows ? checkTable(t, rows, skipped, trimmed) : [];
    counts[t] = clean[t].length;
  }
  if (TABLES.every((t) => counts[t] === 0)) {
    return { ok: false, error: skipped.length ? 'This backup is damaged: none of its records can be read.' : 'This backup is empty: there is nothing in it to restore.' };
  }
  const noReplace = counts.profile ? undefined : 'It has no readable profile, so it cannot replace what is on this device. You can still merge its records in.';
  return {
    ok: true, counts, skipped, trimmed, noReplace,
    file: { app: 'rollforge', schema: current, exportedAt: isDateText(x.exportedAt) ? x.exportedAt : '', data: clean as unknown as BackupFile['data'] },
  };
}

/** Far beyond any real history (10,000 long sessions are about 50 MB); a larger file would only run the phone out of memory. */
export const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

/** Check the text of a file, with a reason the user can act on when it is not usable. */
export function readBackupText(text: string): BackupCheck {
  const s = text.trim();
  if (!s) return { ok: false, error: 'This file is empty.' };
  let x: unknown;
  try { x = JSON.parse(s); } catch {
    return { ok: false, error: s.startsWith('{') && !s.endsWith('}')
      ? 'This backup is cut off: the file ends in the middle. Copy or download it again.'
      : 'This is not a ROLLFORGE backup file, or it is damaged.' };
  }
  return validateBackup(x);
}
export async function readBackupFile(f: File): Promise<BackupCheck> {
  if (f.size > MAX_BACKUP_BYTES) return { ok: false, error: 'This file is too large to be a ROLLFORGE backup.' };
  let text: string;
  try { text = await f.text(); } catch { return { ok: false, error: 'The file could not be read. Copy it to this device, then try again.' }; }
  return readBackupText(text);
}

// ------------------------------------------------------------------------------------------------
// Export

export async function exportBackup(source: RollforgeDB = db): Promise<BackupFile> {
  const data = {} as Record<string, unknown[]>;
  // one read transaction: a write from another tab cannot land between two tables
  await source.transaction('r', TABLES.map((t) => source.table(t)), async () => {
    for (const t of TABLES) data[t] = await source.table(t).toArray();
  });
  return { app: 'rollforge', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: data as unknown as BackupFile['data'] };
}

/** For the storage error screen: every table that can still be read. `failed` lists the ones that cannot. */
export async function exportReadable(source: RollforgeDB = db): Promise<{ file: BackupFile; rows: number; failed: string[] }> {
  const data = {} as Record<string, unknown[]>;
  const failed: string[] = [];
  let rows = 0;
  for (const t of TABLES) {
    try {
      const got = await Promise.race([source.table(t).toArray(), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 4000))]);
      data[t] = got; rows += got.length;
    } catch { data[t] = []; failed.push(TABLE_LABEL[t][1]); }
  }
  return { file: { app: 'rollforge', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: data as unknown as BackupFile['data'] }, rows, failed };
}

// ------------------------------------------------------------------------------------------------
// Import

export interface ImportReport { added: number; updated: number; kept: number }

const changedAt = (r: Row) => String(r.updatedAt ?? r.createdAt ?? '');
/** lists the user builds up inside one setting: a merge joins them instead of picking one */
const LIST_KEYS = ['editor.poseLibrary', 'compete.sim.notes'];
const joinLists = (mine: unknown, theirs: unknown) => {
  if (!Array.isArray(mine) || !Array.isArray(theirs)) return mine;
  const have = new Set(mine.map((x) => (isObj(x) ? x.id : x)));
  return [...mine, ...theirs.filter((x) => isObj(x) && isText(x.id) && !have.has(x.id))];
};

/**
 * All or nothing: everything happens in one transaction, so a failure leaves the device exactly as it was.
 *  - replace: the tables become what is in the file
 *  - merge:   records that are only in the file are added; where both have one, the later change wins. The profile (rank,
 *             look, targets) and the settings already on this device are never changed by a merge.
 */
export async function importBackup(file: BackupFile, mode: 'replace' | 'merge', target: RollforgeDB = db): Promise<ImportReport> {
  const report: ImportReport = { added: 0, updated: 0, kept: 0 };
  await target.transaction('rw', TABLES.map((t) => target.table(t)), async () => {
    for (const t of TABLES) {
      const table = target.table(t) as Table<Row, string>;
      const rows = ((file.data as unknown as Record<string, Row[] | undefined>)[t] ?? []);
      if (mode === 'replace') {
        await table.clear();
        if (rows.length) await table.bulkPut(rows);
        report.added += rows.length;
        continue;
      }
      if (!rows.length) continue;
      if (t === 'profile') { if (await table.count()) { report.kept += 1; } else { await table.bulkPut(rows); report.added += 1; } continue; }
      const key = table.schema.primKey.keyPath as string;
      const mine = await table.bulkGet(rows.map((r) => r[key] as string));
      const write: Row[] = [];
      rows.forEach((r, i) => {
        const cur = mine[i];
        if (!cur) { write.push(r); report.added++; return; }
        if (t === 'kv') {
          if (LIST_KEYS.includes(cur.key as string)) write.push({ ...cur, value: joinLists(cur.value, r.value) });
          report.kept++;
        } else if (changedAt(r) > changedAt(cur)) { write.push(r); report.updated++; } else report.kept++;
      });
      if (write.length) await table.bulkPut(write);
    }
  });
  if (mode === 'replace' && target === db) forgetAllUndo(); // what was deleted from the old data does not belong in the new
  return report;
}

// ------------------------------------------------------------------------------------------------
// Safety copy and undo. Kept in a database of its own so that it is never part of an export or of the tables above.

interface Snapshot { id: string; reason: 'replace' | 'merge' | 'undo'; data: BackupFile }
class SafetyDB extends Dexie {
  copies!: Table<Snapshot, string>;
  constructor() { super('rollforge-safety'); this.version(1).stores({ copies: 'id' }); }
}
const safety = new SafetyDB();
/** One copy is not enough: restoring the wrong file twice would lose the data from before the first. */
export const SAFETY_COPIES_KEPT = 3;

/** Thrown when the copy of the current data could not be made. The restore was not started. */
export class SafetyCopyError extends Error {
  constructor(cause: unknown) {
    super('A safety copy of your current data could not be made, so nothing was restored. Free some space on this device, then try again.', { cause });
    this.name = 'SafetyCopyError';
  }
}

const hasData = (f: BackupFile) => TABLES.some((t) => t !== 'kv' && (f.data[t] as unknown[]).length > 0);

/** `used` is the copy being put back: its data is live again afterwards, so it does not need to take up a place. */
async function withSafetyCopy<T>(reason: Snapshot['reason'], work: () => Promise<T>, used?: string): Promise<T> {
  const before = await exportBackup();
  const snap: Snapshot = { id: before.exportedAt, reason, data: before };
  const keep = hasData(before);
  if (keep) {
    try {
      // the id is the time the copy was made; two in the same millisecond must not overwrite each other
      while (await safety.copies.get(snap.id)) snap.id = new Date(Date.parse(snap.id) + 1).toISOString();
      await safety.copies.put(snap);
    } catch (e) { throw new SafetyCopyError(e); }
  }
  try {
    const out = await work();
    try {
      if (used) await safety.copies.delete(used);
      const ids = await safety.copies.orderBy('id').primaryKeys();
      await safety.copies.bulkDelete(ids.slice(0, -SAFETY_COPIES_KEPT));
    } catch { /* an older copy stays: harmless */ }
    return out;
  } catch (e) {
    if (keep) { try { await safety.copies.delete(snap.id); } catch { /* harmless */ } }
    throw e;
  }
}

/** Restore a checked file. The current data is copied first, so `undoRestore` can put it back. */
export async function restoreBackup(file: BackupFile, mode: 'replace' | 'merge'): Promise<ImportReport> {
  if (mode === 'replace' && !file.data.profile?.length) throw new Error('This backup has no profile, so it cannot replace what is on this device.');
  const report = await withSafetyCopy(mode, () => importBackup(file, mode));
  if (mode === 'replace') markRestored(file.exportedAt);
  return report;
}

export interface SafetyCopy { /** ISO instant the copy was made */ at: string; reason: Snapshot['reason']; sessions: number }
/** Every safety copy on this device, newest first. */
export async function safetyCopies(): Promise<SafetyCopy[]> {
  try {
    const all = await safety.copies.orderBy('id').reverse().toArray();
    return all.map((s) => ({ at: s.id, reason: s.reason, sessions: s.data.data.sessions.length }));
  } catch { return []; }
}
/** The newest one. */
export async function safetyCopy(): Promise<SafetyCopy | null> { return (await safetyCopies())[0] ?? null; }
/**
 * Put back a safety copy: the newest, or the one made at `at`. The data it replaces becomes the new safety copy, so this
 * can be undone too.
 */
export async function undoRestore(at?: string): Promise<void> {
  const s = at ? await safety.copies.get(at) : await safety.copies.orderBy('id').last();
  if (!s) throw new Error('There is no safety copy to go back to.');
  await withSafetyCopy('undo', () => importBackup(s.data, 'replace'), s.id);
  clearRestored();
}
export async function dropSafetyCopy(): Promise<void> { await safety.copies.clear(); }

// A restored device has a backup: the file it was restored from. Kept outside the tables so a restore equals its file.
const RESTORED_KEY = 'rollforge:restored-from';
function markRestored(exportedAt: string) { try { if (exportedAt) localStorage.setItem(RESTORED_KEY, exportedAt); else localStorage.removeItem(RESTORED_KEY); } catch { /* storage unavailable */ } }
function clearRestored() { try { localStorage.removeItem(RESTORED_KEY); } catch { /* storage unavailable */ } }
/** When the backup this device was restored from was made, or null. */
export function restoredFrom(): string | null {
  try { const v = localStorage.getItem(RESTORED_KEY); return isDateText(v) ? v : null; } catch { return null; }
}

// ------------------------------------------------------------------------------------------------
// Erase

/** Erase everything ROLLFORGE keeps on this device: the tables, half-written drafts and the safety copies. */
export async function wipeAll(): Promise<void> {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) await db.table(t).clear();
  });
  clearAllDrafts();
  forgetAllUndo();
  clearRestored();
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
    for (const k of keys) if (k.startsWith('rollforge.editor.pending:')) localStorage.removeItem(k);
  } catch { /* storage unavailable */ }
  // "Erase everything" has to mean it: if this copy cannot be removed the caller must hear about it
  await safety.copies.clear();
}
