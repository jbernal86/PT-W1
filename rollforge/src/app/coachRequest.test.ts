import { describe, expect, it } from 'vitest';
import { untilStopped } from './coachRequest';

describe('waiting for the coach', () => {
  it('ends when stopped even if the request never settles', async () => {
    const stop = new AbortController();
    const waiting = untilStopped(new Promise<string>(() => {}), stop.signal);
    stop.abort();
    await expect(waiting).rejects.toThrow('stopped');
  });
  it('passes the answer through', async () => {
    await expect(untilStopped(Promise.resolve('ok'), new AbortController().signal)).resolves.toBe('ok');
  });
});
