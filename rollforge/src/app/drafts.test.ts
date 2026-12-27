import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllDrafts, clearDraft, DRAFT_MAX_AGE_DAYS, loadDraft, saveDraft } from './drafts';

const RAW = 'rollforge:draft:';
/** The part of the Storage interface the module uses (the unit tests run without a DOM). */
class MemoryStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('drafts', () => {
  it('round-trips a value and clears it', () => {
    expect(loadDraft('log')).toBeNull();
    saveDraft('log', { notes: 'half guard', minutes: 60, tags: ['gi'] });
    expect(loadDraft('log')).toEqual({ notes: 'half guard', minutes: 60, tags: ['gi'] });
    clearDraft('log');
    expect(loadDraft('log')).toBeNull();
  });

  it('keeps falsy values that are real content, and treats null as nothing to keep', () => {
    saveDraft('a', ''); expect(loadDraft('a')).toBe('');
    saveDraft('b', 0); expect(loadDraft('b')).toBe(0);
    saveDraft('a', null); expect(loadDraft('a')).toBeNull();
    expect(localStorage.getItem(RAW + 'a')).toBeNull();
  });

  it('ignores and removes corrupt, foreign and future-version data', () => {
    for (const bad of ['{oops', 'null', '5', '[]', '{}', JSON.stringify({ v: 99, at: Date.now(), value: 1 }), JSON.stringify({ v: 1, at: 'x', value: 1 })]) {
      localStorage.setItem(RAW + 'k', bad);
      expect(loadDraft('k')).toBeNull();
      expect(localStorage.getItem(RAW + 'k')).toBeNull();
    }
  });

  it('ignores a stale draft but keeps one inside the limit', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T12:00:00Z') });
    saveDraft('k', 'text');
    vi.setSystemTime(Date.now() + (DRAFT_MAX_AGE_DAYS - 1) * 86_400_000);
    expect(loadDraft('k')).toBe('text');
    vi.setSystemTime(Date.now() + 2 * 86_400_000);
    expect(loadDraft('k')).toBeNull();
  });

  it('never throws when storage is blocked, full or the value cannot be serialised', () => {
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(() => saveDraft('k', loop)).not.toThrow();
    for (const m of ['getItem', 'setItem', 'removeItem', 'key'] as const) vi.spyOn(MemoryStorage.prototype, m).mockImplementation(() => { throw new Error('SecurityError'); });
    expect(() => { saveDraft('k', 1); clearDraft('k'); clearAllDrafts(); }).not.toThrow();
    expect(loadDraft('k')).toBeNull();
  });

  it('never throws when localStorage does not exist at all', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => { saveDraft('k', 1); clearDraft('k'); clearAllDrafts(); }).not.toThrow();
    expect(loadDraft('k')).toBeNull();
  });

  it('erases every draft and nothing else', () => {
    saveDraft('a', 1); saveDraft('b', 2); localStorage.setItem('other', 'x');
    clearAllDrafts();
    expect(loadDraft('a')).toBeNull(); expect(loadDraft('b')).toBeNull();
    expect(localStorage.getItem('other')).toBe('x');
  });
});
