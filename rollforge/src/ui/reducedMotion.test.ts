import { afterEach, describe, expect, it, vi } from 'vitest';
import { reducedMotion } from './StageView';

// The player does not start by itself when this is true (StageView passes it to loadDemo).
describe('reduced motion', () => {
  afterEach(() => vi.unstubAllGlobals());
  const device = (system: boolean, setting: boolean) => {
    vi.stubGlobal('matchMedia', () => ({ matches: system }));
    vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => setting && c === 'reduce-motion' } } });
  };
  it('follows the device, and the setting in the app', () => {
    device(false, false); expect(reducedMotion()).toBe(false);
    device(true, false); expect(reducedMotion()).toBe(true);
    device(false, true); expect(reducedMotion()).toBe(true);
  });
});
