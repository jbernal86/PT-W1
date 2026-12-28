import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TechniqueDemo } from './demo';
import { DEFAULT_BODY } from './skeleton';

/** a planner that finishes only when the test says so */
class FakeWorker {
  static all: FakeWorker[] = [];
  static get live() { return FakeWorker.all.filter((w) => !w.dead); }
  dead = false;
  job: { id: number; demo: TechniqueDemo } | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() { FakeWorker.all.push(this); }
  postMessage(m: { id: number; demo: TechniqueDemo }) { expect(this.job, 'one job at a time').toBeNull(); this.job = m; }
  terminate() { this.dead = true; }
  finish() { const j = this.job!; this.job = null; this.onmessage?.({ data: { id: j.id, clip: { of: j.demo.id } } }); }
}
vi.mock('./clipStore', () => ({ readClip: () => Promise.resolve(null), writeClip: () => {} }));
const demo = (id: string) => ({ id } as unknown as TechniqueDemo), o = { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY };
const tick = () => new Promise((r) => setTimeout(r, 0));
const busy = () => FakeWorker.live[0]?.job?.demo.id;

describe('the queue of movements to plan', () => {
  let requestClip: typeof import('./clips').requestClip;
  beforeEach(async () => { FakeWorker.all = []; vi.stubGlobal('Worker', FakeWorker); vi.resetModules(); ({ requestClip } = await import('./clips')); });
  afterEach(() => vi.unstubAllGlobals());

  it('plans the newest edit before outdated ones', async () => {
    const done: string[] = [];
    for (const id of ['a', 'b', 'c', 'd']) { void requestClip(demo(id), o).then((c) => done.push((c as unknown as { of: string }).of)); await tick(); }
    for (let i = 0; i < 4; i++) { FakeWorker.live[0].finish(); await tick(); }
    expect(done).toEqual(['a', 'd', 'c', 'b']);
  });

  it('drops work done ahead of time for what the person opens, and finishes it later', async () => {
    const ahead = requestClip(demo('ahead'), o, false, true); await tick();
    expect(busy()).toBe('ahead');
    const opened = requestClip(demo('opened'), o); await tick();
    expect(busy()).toBe('opened');
    expect(FakeWorker.live).toHaveLength(1);
    FakeWorker.live[0].finish(); await opened; await tick();
    expect(busy()).toBe('ahead');
    FakeWorker.live[0].finish();
    await expect(ahead).resolves.toEqual({ of: 'ahead' });
  });

  it('does not start over when the person opens exactly what is being prepared', async () => {
    const d = demo('same');
    void requestClip(d, o, false, true); await tick();
    const p = requestClip(d, o); await tick();
    expect(FakeWorker.all).toHaveLength(1);
    void requestClip(demo('other'), o); await tick();
    expect(busy()).toBe('same'); // now somebody waits for it: it is not dropped
    FakeWorker.live[0].finish();
    await expect(p).resolves.toEqual({ of: 'same' });
  });
});
