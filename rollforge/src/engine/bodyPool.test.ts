import { afterEach, describe, expect, it, vi } from 'vitest';

const body = { sex: 'm' as const, height: 1.8, build: 0 };
const outfit = { attire: 'nogi' as const, sleeves: 'long' as const, bottoms: 'spats' as const, hair: 'none' as const };

/** a worker that answers only when told to */
class FakeWorker {
  static made: FakeWorker[] = [];
  jobs: { id: number }[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  constructor() { FakeWorker.made.push(this); }
  postMessage(job: { id: number }) { this.jobs.push(job); }
  terminate() { this.terminated = true; }
  answer() { const j = this.jobs.shift()!; this.onmessage!({ data: { id: j.id, mesh: { id: j.id } } }); }
}

describe('the body workers', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); FakeWorker.made = []; });
  const load = async (cores: number) => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: cores });
    return (await import('./athlete')).requestBodyMesh;
  };

  it('builds a pair side by side on a device with cores to spare, and reuses the workers', async () => {
    const request = await load(8);
    const a = request(body, outfit, 0.01), b = request(body, outfit, 0.011), c = request(body, outfit, 0.012);
    expect(FakeWorker.made.map((w) => w.jobs.length)).toEqual([2, 1]);
    FakeWorker.made[0].answer(); FakeWorker.made[1].answer(); FakeWorker.made[0].answer();
    await Promise.all([a, b, c]);
    request(body, outfit, 0.013);
    expect(FakeWorker.made).toHaveLength(2);
  });

  it('keeps to one worker on a small device', async () => {
    const request = await load(2);
    request(body, outfit, 0.01); request(body, outfit, 0.011);
    expect(FakeWorker.made.map((w) => w.jobs.length)).toEqual([2]);
  });
});
