// Keeps planned movements on the device so each is worked out once per pair of bodies. It holds nothing personal and
// can be thrown away at any time: every failure simply means the movement is planned again.
import type { TechniqueDemo } from './demo';
import type { MotionClip } from './motion';

/** Bump when the planner or the skeleton changes, or old movements keep playing. */
export const PLANNER_VERSION = 10;
export const CLIP_DB = 'rollforge-motion';
const STORE = 'clips', MAX_CLIPS = 60;

let db: Promise<IDBDatabase | null> | undefined;
const open = () => (db ??= new Promise((done) => {
  if (typeof indexedDB === 'undefined') return done(null);
  try {
    const r = indexedDB.open(CLIP_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); done(r.result); };
    r.onerror = r.onblocked = () => done(null);
  } catch { done(null); }
}));

/** FNV-1a over everything the plan depends on. */
export function clipId(demo: TechniqueDemo, bodies: string) {
  const s = JSON.stringify([demo.keys, !!demo.solo, !!demo.level]);
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b + c, 0x85ebca6b) ^ (b >>> 13); }
  return `${PLANNER_VERSION}|${demo.id}|${bodies}|${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

export async function readClip(demo: TechniqueDemo, bodies: string): Promise<MotionClip | null> {
  const d = await open();
  if (!d) return null;
  return new Promise((done) => {
    try {
      const r = d.transaction(STORE).objectStore(STORE).get(clipId(demo, bodies));
      r.onsuccess = () => done((r.result as MotionClip | undefined) ?? null);
      r.onerror = () => done(null);
    } catch { done(null); }
  });
}

export function writeClip(demo: TechniqueDemo, bodies: string, clip: MotionClip) {
  // demos under edit change every few seconds: not worth keeping
  if (demo.id.startsWith('custom')) return;
  void open().then((d) => {
    if (!d) return;
    try {
      const s = d.transaction(STORE, 'readwrite').objectStore(STORE), keys = s.getAllKeys();
      keys.onsuccess = () => {
        const old = keys.result.filter((k) => !String(k).startsWith(`${PLANNER_VERSION}|`));
        for (const k of keys.result.length - old.length >= MAX_CLIPS ? keys.result : old) s.delete(k);
        s.put(clip, clipId(demo, bodies));
      };
    } catch { /* planned again next time */ }
  });
}
