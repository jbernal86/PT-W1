// A form value that survives being left: a stray tap, Back, a refresh or the app being killed.
import { useCallback, useEffect, useRef, useState } from 'react';
import { clearDraft, loadDraft, saveDraft } from './drafts';

interface Stored<T> { base: string; value: T }

/**
 * The draft of a new journal entry. A day that was picked (on the calendar) has a draft of its own, so typing left over
 * for another day is never opened in its place and saved on the wrong date.
 */
export const newLogKey = (date?: string): string => (date ? `log:new:${date.slice(0, 10)}` : 'log:new');

/** What to show when a form opens: the stored record, or the typing left over from last time on top of it. */
export function openDraft<T extends object>(key: string, initial: T): { value: T; restored: boolean; stale: boolean } {
  const d = loadDraft<Stored<T>>(key);
  if (!d || typeof d.value !== 'object' || d.value === null) return { value: initial, restored: false, stale: false };
  return { value: { ...initial, ...d.value }, restored: true, stale: d.base !== JSON.stringify(initial) };
}

/**
 * Like useState for a whole form, but anything that differs from `initial` is kept as a draft under `key` until
 * `done()` (saved) or `discard()`. `initial` may change while the form is open: an untouched form follows it, a form
 * the user has typed in does not.
 */
export function useDraftState<T extends object>(key: string, initial: T) {
  const [opened] = useState(() => openDraft(key, initial));
  const [value, setValue] = useState<T>(opened.value);
  const [note, setNote] = useState<'restored' | 'stale' | null>(opened.stale ? 'stale' : opened.restored ? 'restored' : null);
  const initialJson = JSON.stringify(initial);
  const valueJson = JSON.stringify(value);
  const dirty = valueJson !== initialJson;
  // the version the user's typing is based on
  const base = useRef(opened.stale ? '' : initialJson);
  const latest = useRef(initial);
  latest.current = initial;
  const typed = useRef(value);
  typed.current = value;
  useEffect(() => {
    if (base.current === initialJson) return;
    if (valueJson === base.current) { base.current = initialJson; setValue(latest.current); }
  }, [initialJson, valueJson]);
  useEffect(() => {
    if (valueJson === base.current || !dirty) { clearDraft(key); if (!dirty) { base.current = initialJson; setNote(null); } } else saveDraft(key, { base: base.current, value: JSON.parse(valueJson) as T } satisfies Stored<T>);
  }, [key, valueJson, initialJson, dirty]);
  /** Write the draft again. For a refused save: the other tab that saved the same record removed the draft they shared. */
  const keep = useCallback(() => saveDraft(key, { base: base.current, value: typed.current } satisfies Stored<T>), [key]);
  /** Saved: forget the draft. What is on screen stays. */
  const done = useCallback(() => { clearDraft(key); base.current = ''; setNote(null); }, [key]);
  /** Go back to the stored record. */
  const discard = useCallback(() => { clearDraft(key); base.current = JSON.stringify(latest.current); setNote(null); setValue(latest.current); }, [key]);
  return { value, setValue, dirty, note, keep, done, discard };
}
