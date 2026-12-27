import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SHRIMP } from '../demos/techniques';
import { clipId, readClip, writeClip } from './clipStore';
import type { MotionClip } from './motion';

const clip: MotionClip = { fps: 30, frames: 2, duration: 0.03, A: new Float32Array([1, 2]), B: new Float32Array([3]), issues: [] };

describe('saved movements', () => {
  it('come back as they were, per body and per version of the demo', async () => {
    expect(await readClip(SHRIMP, 'a')).toBeNull();
    writeClip(SHRIMP, 'a', clip);
    await expect.poll(() => readClip(SHRIMP, 'a')).toEqual(clip);
    expect(await readClip(SHRIMP, 'b')).toBeNull();
    const edited = { ...SHRIMP, keys: SHRIMP.keys.map((k, i) => (i === 1 ? { ...k, t: k.t + 0.01 } : k)) };
    expect(clipId(edited, 'a')).not.toBe(clipId(SHRIMP, 'a'));
    expect(await readClip(edited, 'a')).toBeNull();
  });
  it('does not keep demos that are being edited', async () => {
    writeClip({ ...SHRIMP, id: 'custom-1' }, 'a', clip);
    await new Promise((r) => setTimeout(r, 30));
    expect(await readClip({ ...SHRIMP, id: 'custom-1' }, 'a')).toBeNull();
  });
});
