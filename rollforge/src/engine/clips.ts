// Planned clips, computed off the main thread and kept in memory while the demo object is alive.
import type { TechniqueDemo } from './demo';
import { readClip, writeClip } from './clipStore';
import { bakeDemo, mirrorClip, type BakeOptions, type MotionClip } from './motion';

/** clips somebody waits for, as opposed to clips prepared ahead of time */
const wanted = new WeakMap<TechniqueDemo, Set<string>>();
const cache = new WeakMap<TechniqueDemo, Map<string, Promise<MotionClip>>>();
interface Job { id: number; demo: TechniqueDemo; o: BakeOptions; done: (c: MotionClip) => void; idle: boolean }
let worker: Worker | null | undefined;
let seq = 0;
/** waiting jobs; the last one asked for goes first, because that is what the person is looking at */
let queue: Job[] = [];
let current: Job | null = null;

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') return (worker = null);
  try {
    const w = new Worker(new URL('./clipWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; clip: MotionClip }>) => {
      const job = current;
      if (job?.id !== e.data.id) return;
      current = null;
      job.done(e.data.clip);
      next();
    };
    w.onerror = w.onmessageerror = () => {
      // a browser that refuses the worker still gets its clips, just on the main thread
      worker = null;
      const jobs = current ? [...queue, current] : queue;
      queue = [];
      current = null;
      for (const p of jobs) p.done(bakeDemo(p.demo, p.o));
    };
    return (worker = w);
  } catch {
    return (worker = null);
  }
}

function next() {
  if (current || !queue.length) return;
  const w = getWorker();
  if (!w) return;
  let i = queue.length - 1;
  while (i > 0 && queue[i].idle) i--;
  if (queue[i].idle) i = queue.length - 1;
  current = queue.splice(i, 1)[0];
  w.postMessage({ id: current.id, demo: current.demo, o: current.o });
}

/** Somebody waits for this clip now: it goes before everything else, also before work that was only done ahead of time. */
function hurry(demo: TechniqueDemo, key: string) {
  if (current?.demo === demo && clipKey(current.o) === key) { current.idle = false; return; }
  const i = queue.findIndex((j) => j.demo === demo && clipKey(j.o) === key);
  if (i < 0) return;
  const [job] = queue.splice(i, 1);
  job.idle = false;
  queue.push(job);
  if (current?.idle && worker) {
    worker.terminate();
    worker = undefined;
    queue.unshift(current);
    current = null;
    next();
  }
}

export const clipKey = (o: BakeOptions) => [o.bodyA.sex, o.bodyA.height, o.bodyA.build, o.bodyB.sex, o.bodyB.height, o.bodyB.build].join('|');

export function requestClip(demo: TechniqueDemo, o: BakeOptions, mirror = false, idle = false): Promise<MotionClip> {
  let m = cache.get(demo);
  if (!m) cache.set(demo, (m = new Map()));
  if (mirror) {
    const k = clipKey(o) + '|mirror';
    let q = m.get(k);
    if (!q) m.set(k, (q = requestClip(demo, o, false, idle).then(mirrorClip)));
    return q;
  }
  const key = clipKey(o);
  let p = m.get(key);
  if (!idle) {
    let w = wanted.get(demo);
    if (!w) wanted.set(demo, (w = new Set()));
    w.add(key);
    if (p) hurry(demo, key);
  }
  if (!p) {
    p = readClip(demo, key).then((saved) => saved ?? plan(demo, o, wanted.get(demo)?.has(key) ? false : idle).then((clip) => { writeClip(demo, key, clip); return clip; }));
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
      await requestClip(d, o, false, true);
    }
  })();
  return () => { stop = true; };
}

function plan(demo: TechniqueDemo, o: BakeOptions, idle: boolean): Promise<MotionClip> {
  if (!getWorker()) return Promise.resolve().then(() => bakeDemo(demo, o));
  return new Promise<MotionClip>((done) => {
    queue.push({ id: ++seq, demo, o, done, idle });
    if (idle) next(); else hurry(demo, clipKey(o));
    next();
  });
}
