import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VIEW_PREFS, loadViewPrefs, saveViewPrefs, VIEW_PREFS_KEY } from './viewPrefs';

describe('view preferences', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('remembers how the athletes are drawn', () => {
    expect(loadViewPrefs().visual).toBe('performance');
    for (const visual of ['technical', 'anatomy', 'performance'] as const) {
      saveViewPrefs({ ...DEFAULT_VIEW_PREFS, visual });
      expect(loadViewPrefs().visual).toBe(visual);
    }
  });

  it('reads preferences stored before there was a choice, keeping the rest', () => {
    store.set(VIEW_PREFS_KEY, JSON.stringify({ follow: false, cutaway: true }));
    expect(loadViewPrefs()).toEqual({ follow: false, cutaway: true, visual: 'performance' });
  });

  it('falls back to the athletes as they look on anything it does not know', () => {
    for (const bad of ['{"visual":"x-ray"}', '{"visual":2}', 'null', 'not json']) {
      store.set(VIEW_PREFS_KEY, bad);
      expect(loadViewPrefs().visual).toBe('performance');
    }
  });
});
