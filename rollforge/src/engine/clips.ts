// Planned clips, computed off the main thread and kept in memory while the demo object is alive.
import type { TechniqueDemo } from './demo';
import { readClip, writeClip } from './clipStore';
import { bakeDemo, mirrorClip, type BakeOptions, type MotionClip } from './motion';

const cache = new WeakMap<TechniqueDemo, Map<string, Promise<MotionClip>>>();
let worker: Worker | null | undefined;
let seq = 0;
const pending = new Map<number, { demo: TechniqueDemo; o: BakeOptions; done: (c: MotionClip) => void }>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') return (worker = null);
  try {
    const w = new Worker(new URL('./clipWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; clip: MotionClip }>) => {
      pending.get(e.data.id)?.done(e.data.clip);
      pending.delete(e.data.id);
    };
    w.onerror = w.onmessageerror = () => {
      // a browser that refuses the worker still gets its clips, just on the main thread
      worker = null;
      for (const p of pending.values()) p.done(bakeDemo(p.demo, p.o));
      pending.clear();
    };
    return (worker = w);
  } catch {
    return (worker = null);
  }
}

export const clipKey = (o: BakeOptions) => [o.bodyA.sex, o.bodyA.height, o.bodyA.build, o.bodyB.sex, o.bodyB.height, o.bodyB.build].join('|');

export function requestClip(demo: TechniqueDemo, o: BakeOptions, mirror = false): Promise<MotionClip> {
  let m = cache.get(demo);
  if (!m) cache.set(demo, (m = new Map()));
  if (mirror) {
    const k = clipKey(o) + '|mirror';
    let q = m.get(k);
    if (!q) m.set(k, (q = requestClip(demo, o).then(mirrorClip)));
    return q;
  }
  const key = clipKey(o);
  let p = m.get(key);
  if (!p) {
    p = readClip(demo, key).then((saved) => saved ?? plan(demo, o).then((clip) => { writeClip(demo, key, clip); return clip; }));
    m.set(key, p);
  }
  return p;
}

/** Work out clips nobody has asked for yet, one at a time while the app is idle, so they open at once later. Returns a stop function. */
export function prepareClips(demos: TechniqueDemo[], o: BakeOptions): () => void {
  let stop = false;
  const idle = (f: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));
  void (async () => {
    for (const d of demos) {
      await new Promise<void>((f) => idle(f));
      if (stop || (typeof document !== 'undefined' && document.hidden)) return;
      if (!getWorker()) return; // never on the main thread
      await requestClip(d, o);
    }
  })();
  return () => { stop = true; };
}

function plan(demo: TechniqueDemo, o: BakeOptions): Promise<MotionClip> {
  const w = getWorker();
  if (!w) return Promise.resolve().then(() => bakeDemo(demo, o));
  return new Promise<MotionClip>((done) => {
    const id = ++seq;
    pending.set(id, { demo, o, done });
    w.postMessage({ id, demo, o });
  });
}
