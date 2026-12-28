// Unsaved typing, kept on this device until it is saved or discarded. localStorage rather than IndexedDB because it is
// synchronous: the text survives a refresh, a stray tap or the app being killed a moment after the last key.
// Nothing here throws. A blocked or full localStorage only means there is no draft to come back to.

import { VIEW_PREFS_KEY } from './viewPrefs';

const PREFIX = 'rollforge:draft:';
const VERSION = 1;
/** Drafts older than this are ignored and removed. */
export const DRAFT_MAX_AGE_DAYS = 14;
const MAX_AGE = DRAFT_MAX_AGE_DAYS * 86_400_000;

interface Envelope { v: number; at: number; value: unknown }

function readEnvelope(raw: string | null): Envelope | null {
  if (raw === null) return null;
  try {
    const e = JSON.parse(raw) as Partial<Envelope> | null;
    if (!e || typeof e !== 'object' || e.v !== VERSION || typeof e.at !== 'number' || e.value === undefined || e.value === null) return null;
    const age = Date.now() - e.at;
    if (!(age <= MAX_AGE && age >= -86_400_000)) return null; // stale, or stamped by a clock that was badly wrong
    return e as Envelope;
  } catch { return null; }
}

/** The saved draft, or null when there is none, or it is corrupt, stale or from another version of the app. */
export function loadDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    const e = readEnvelope(raw);
    if (!e) { localStorage.removeItem(PREFIX + key); return null; }
    return e.value as T;
  } catch { return null; }
}

/** Save a JSON-safe value. `null` and `undefined` clear the draft. */
export function saveDraft(key: string, value: unknown): void {
  if (value === undefined || value === null) { clearDraft(key); return; }
  try { localStorage.setItem(PREFIX + key, JSON.stringify({ v: VERSION, at: Date.now(), value } satisfies Envelope)); } catch { /* blocked, full or not serialisable */ }
}

export function clearDraft(key: string): void {
  try { localStorage.removeItem(PREFIX + key); } catch { /* blocked */ }
}

/** Remove every draft, and the player's view choices. Part of "erase all data". Leaves other localStorage keys alone. */
export function clearAllDrafts(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(PREFIX) || k === VIEW_PREFS_KEY) keys.push(k); }
    for (const k of keys) localStorage.removeItem(k);
  } catch { /* blocked */ }
}
