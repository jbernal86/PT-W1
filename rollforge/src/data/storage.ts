// What to do when the on-device database does not cooperate: which kind of failure it is, in words the user can act on,
// and a small shared status the app shell watches. Nothing in here touches the data itself.
import { useSyncExternalStore } from 'react';

export type StorageKind =
  | 'unavailable'   // the browser gives this page no database at all (blocked storage, some private windows)
  | 'blocked'       // another open tab holds the database
  | 'full'          // no space left
  | 'read'          // the database opened but could not be read
  | 'unknown';

/** Thrown by `putIfUnchanged` when another tab changed or deleted the row since it was opened for editing. */
export class StaleWriteError extends Error {
  readonly reason: 'changed' | 'deleted';
  constructor(reason: 'changed' | 'deleted') {
    super(reason === 'deleted'
      ? 'This was deleted in another tab or window while you were editing it.'
      : 'This was changed in another tab or window while you were editing it.');
    this.name = 'StaleWriteError';
    this.reason = reason;
  }
}

const chain = (e: unknown): { name: string; message: string }[] => {
  const out: { name: string; message: string }[] = [];
  let cur = e as { name?: string; message?: string; inner?: unknown } | null | undefined;
  for (let n = 0; cur && typeof cur === 'object' && n < 5; n++) {
    out.push({ name: String(cur.name ?? ''), message: String(cur.message ?? '') });
    cur = cur.inner as typeof cur;
  }
  return out;
};

export function storageKind(e: unknown): StorageKind {
  const c = chain(e);
  const has = (re: RegExp) => c.some((x) => re.test(x.name) || re.test(x.message));
  if (has(/quota/i)) return 'full';
  if (has(/^StorageBlocked/)) return 'blocked';
  if (has(/MissingAPI|SecurityError|InvalidAccess|denied|insecure/i)) return 'unavailable';
  return 'unknown';
}

// AbortError, InvalidStateError and NotFoundError are left out: media, wake lock and DOM calls raise those too
const STORAGE_ERROR = /Quota|MissingAPI|DatabaseClosed|OpenFailed|StaleWrite|StorageBlocked|BulkError|ModifyError|ConstraintError|^DataError|DataClone|ReadOnlyError|TransactionInactive|VersionError|UnknownError/;
/** True when an error came from the database rather than from a bug in a screen. */
export const isStorageError = (e: unknown) => chain(e).some((x) => STORAGE_ERROR.test(x.name));

/** One line for a failed write. It always starts with "Not saved" so the user knows where the change is: nowhere. */
export function saveErrorText(e: unknown): string {
  if (e instanceof StaleWriteError) return `Not saved. ${e.message}`;
  switch (storageKind(e)) {
    case 'full': return 'Not saved. This device is out of storage space. Free some space, then try again.';
    case 'unavailable': return 'Not saved. The browser is not letting ROLLFORGE store data here.';
    default: return 'Not saved. The change could not be stored on this device. Try again.';
  }
}

export const STORAGE_TEXT: Record<StorageKind, { title: string; what: string; steps: string[] }> = {
  unavailable: {
    title: 'Storage is blocked',
    what: 'The browser is not letting ROLLFORGE use on-device storage, so your training data cannot be opened. It has not been changed.',
    steps: ['If this is a private or guest window, open ROLLFORGE in a normal one.', 'Check that the browser allows this site to store data (cookies and site data).', 'Then try again.'],
  },
  blocked: {
    title: 'Another tab is in the way',
    what: 'ROLLFORGE is open somewhere else and is holding the database. Your data has not been changed.',
    steps: ['Close every other ROLLFORGE tab and window.', 'Then try again.'],
  },
  full: {
    title: 'This device is out of space',
    what: 'The browser could not open the database because storage is full. What you saved before has not been removed by ROLLFORGE.',
    steps: ['Free some space on the device.', 'Then try again. Do not clear the browser’s site data: that would erase your training history.'],
  },
  read: {
    title: 'Your data could not be read',
    what: 'The database opened, but reading from it failed. ROLLFORGE has not changed or removed anything.',
    steps: ['Try again, or reload the app.', 'If it keeps happening, save what can still be read as a backup file, then restart the device.'],
  },
  unknown: {
    title: 'Your data could not be opened',
    what: 'The database on this device did not open. ROLLFORGE has not changed or removed anything.',
    steps: ['Try again, or reload the app.', 'If it keeps happening, restart the browser or the device. Do not clear the browser’s site data: that would erase your training history.'],
  },
};

// ------------------------------------------------------------------------------------------------
// Shared status

export interface StorageStatus {
  state: 'opening' | 'ready' | 'failed';
  kind?: StorageKind;
  /** technical text, shown only under "Technical details" */
  detail?: string;
  /** goes up on every retry, so live queries subscribe again */
  epoch: number;
}
let status: StorageStatus = { state: 'opening', epoch: 0 };
const subs = new Set<() => void>();
const set = (next: Partial<StorageStatus>) => { status = { ...status, ...next }; subs.forEach((f) => f()); };

export const storageStatus = () => status;
export const useStorageStatus = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, storageStatus, storageStatus);
const detailOf = (e: unknown) => chain(e).map((x) => `${x.name}: ${x.message}`).join(' / ').slice(0, 400);

export function reportStorageFailure(e: unknown, whileReading = false) {
  if (whileReading && status.state === 'failed') return; // opening already failed; that is the message to show
  const kind = storageKind(e);
  console.error('[storage]', e);
  set({ state: 'failed', kind: whileReading && status.state === 'ready' && kind === 'unknown' ? 'read' : kind, detail: detailOf(e) });
}

/** How long opening may take before the app says so. Another tab can hold an upgrade back for ever. */
export const OPEN_TIMEOUT = 6000;

/** Open the database and keep the shared status up to date. Safe to call again: that is what "Try again" does. */
export async function openStorage(open: () => PromiseLike<unknown>, timeout = OPEN_TIMEOUT): Promise<boolean> {
  set({ state: 'opening', kind: undefined, detail: undefined, epoch: status.epoch + 1 });
  const mine = status.epoch;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = Object.assign(new Error('The database did not open in time.'), { name: 'StorageBlocked' });
  const opened = Promise.resolve().then(open);
  // a slow database that opens after the message was shown still recovers by itself
  opened.then(() => { if (status.epoch === mine && status.state === 'failed') set({ state: 'ready', kind: undefined, detail: undefined, epoch: mine + 1 }); }, () => {});
  try {
    await Promise.race([opened, new Promise((_, reject) => { timer = setTimeout(() => reject(late), timeout); })]);
    if (status.epoch === mine) set({ state: 'ready' });
    return true;
  } catch (e) {
    if (status.epoch === mine) reportStorageFailure(e);
    return false;
  } finally { clearTimeout(timer); }
}
