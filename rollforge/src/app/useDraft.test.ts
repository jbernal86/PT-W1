import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveDraft } from './drafts';
import { newLogKey, openDraft } from './useDraft';

const stored = { name: 'Blue belt open', date: '2026-06-01' };
const draft = (base: object, value: object) => saveDraft('form', { base: JSON.stringify(base), value });

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; }, clear: () => m.clear() });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('openDraft', () => {
  it('opens the stored record when nothing was left unsaved', () => {
    expect(openDraft('form', stored)).toEqual({ value: stored, restored: false, stale: false });
  });
  it('brings back what was typed', () => {
    draft(stored, { ...stored, name: 'Typed name' });
    expect(openDraft('form', stored)).toEqual({ value: { ...stored, name: 'Typed name' }, restored: true, stale: false });
  });
  it('keeps the typing but says so when the record changed since', () => {
    draft(stored, { ...stored, name: 'Typed name' });
    const now = { ...stored, date: '2026-07-01' };
    expect(openDraft('form', now)).toMatchObject({ value: { name: 'Typed name' }, restored: true, stale: true });
  });
  it('fills fields an older draft does not have, and ignores a damaged one', () => {
    draft(stored, { name: 'Typed name' });
    expect(openDraft('form', stored).value).toEqual({ ...stored, name: 'Typed name' });
    saveDraft('form', { base: '', value: null });
    expect(openDraft('form', stored).value).toBe(stored);
  });
});

describe('newLogKey', () => {
  it('keeps the typing for a picked day apart from the LOG button and from other days', () => {
    draft(stored, { ...stored, name: 'Typed on the LOG button' });
    expect(newLogKey()).toBe('log:new');
    expect(newLogKey('2026-12-29T18:00:00')).toBe('log:new:2026-12-29');
    expect(newLogKey('2026-12-27T18:00:00')).not.toBe(newLogKey('2026-12-29T18:00:00'));
  });
});
