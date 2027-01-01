// Shared helpers for the ROLLFORGE data, performance and security benches.
// Run every script with tsx so it can import the app's own TypeScript:  npx tsx scripts/qa/<script>.mjs
//   ROOT  project directory (default: cwd)      BASE  URL of the app under test (default: npm run dev, :5173)
//   OUT   directory for JSON results (default: qa-out/data, git-ignored)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');

export const ROOT = process.env.ROOT || process.cwd();
export const BASE = (process.env.BASE || 'http://localhost:5173').replace(/\/$/, '') + '/';
export const OUT = process.env.OUT || fileURLToPath(new URL('../../qa-out/data/', import.meta.url));
mkdirSync(OUT, { recursive: true });
export const save = (name, obj) => { writeFileSync(`${OUT}/${name}`, JSON.stringify(obj, null, 1)); console.log('wrote', `${OUT}/${name}`); };

export const TABLES = ['profile', 'sessions', 'progress', 'reviews', 'gamePlans', 'tournaments', 'matches', 'curriculumMarks', 'customDemos', 'notes', 'collections', 'kv', 'daysOff'];
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** webgl:false removes the 3D view, so data timings are not polluted by software rendering. */
export const launch = ({ webgl = true, args = [] } = {}) =>
  chromium.launch({ args: [...(webgl ? GL : ['--disable-3d-apis']), '--enable-precise-memory-info', '--js-flags=--expose-gc', ...args] });

export const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true };

/** New context + page with console/page errors and every non-localhost request collected. */
export async function open(browser, ctxOpts = {}) {
  const ctx = await browser.newContext({ ...PHONE, ...ctxOpts });
  const log = { errors: [], requests: [] };
  ctx.on('request', (r) => log.requests.push({ method: r.method(), url: r.url(), body: !!r.postData() }));
  const page = await ctx.newPage();
  hook(page, log);
  return { ctx, page, log };
}
export function hook(page, log) {
  page.on('console', (m) => { if (m.type() === 'error' || /WebGL contexts/.test(m.text())) log.errors.push(m.text()); });
  page.on('pageerror', (e) => log.errors.push('PAGEERROR ' + e.message));
}

/** Creates the schema by opening the app once, then writes `tables` straight into IndexedDB and reloads. */
export async function seedPage(page, tables, { clear = true, reload = true } = {}) {
  await page.goto(BASE);
  await page.waitForFunction(() => /Set up my profile/i.test(document.body.innerText) || document.querySelector('.nav'), null, { timeout: 30000 });
  await writeTables(page, tables, clear);
  if (reload) { await page.goto('about:blank'); await page.goto(BASE); await page.waitForSelector('.nav', { timeout: 60000 }); }
}
export const writeTables = (page, tables, clear = true) => page.evaluate(async ([tables, clear]) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const names = Object.keys(tables);
  await new Promise((res, rej) => {
    const tx = db.transaction(names, 'readwrite');
    for (const n of names) { const os = tx.objectStore(n); if (clear) os.clear(); for (const row of tables[n]) os.put(row); }
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
  db.close();
}, [tables, clear]);

/** Every row of every table, read with the raw IndexedDB API (not through the app). */
export const dump = (page) => page.evaluate(async (names) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const out = {};
  for (const n of names) out[n] = await new Promise((res, rej) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  db.close();
  return out;
}, TABLES);

export const go = async (page, hash, settle = 300) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(settle); };
export const throttle = async (page, rate) => { const c = await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate }); return c; };

export function checker() {
  const rows = [];
  const check = (name, ok, detail = '') => { rows.push({ name, ok: !!ok, detail: String(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? '  -- ' + detail : ''}`); };
  return { rows, check };
}

/** Structural deep equality; returns the first differing path, or null when equal. */
export function firstDiff(a, b, path = '') {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)?.slice(0, 80)} != ${JSON.stringify(b)?.slice(0, 80)}`;
  const ka = Object.keys(a), kb = Object.keys(b);
  for (const k of new Set([...ka, ...kb])) {
    if (!(k in a) || !(k in b)) return `${path}.${k}: only on ${k in a ? 'left' : 'right'}`;
    const d = firstDiff(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
}
