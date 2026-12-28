import { createRequire } from 'node:module';
export const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
export const OUT = `${process.env.QA_OUT || 'qa-out'}/gameplan/shots`;
export const BASE = `${process.env.BASE || 'http://localhost:5173'}/dev/gameplan.html`;

export const results = [];
export const consoleErrors = [];
export function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}
export async function step(name, fn) {
  try { await fn(); } catch (e) { check(name, false, 'threw: ' + String(e.message).split('\n').slice(0, 5).join(' ')); }
}
export async function open(browser, tag, mobile) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { consoleErrors.push(`[${tag} ${m.type()}] ${m.text()}`); } });
  page.on('pageerror', (e) => consoleErrors.push(`[${tag} pageerror] ${e.message}`));
  return { ctx, page };
}
export const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
export const settle = (page, ms = 350) => page.waitForTimeout(ms);
export const saved = (page) => page.waitForSelector('.gp-editor[data-save="saved"]', { timeout: 5000 });
export const planId = (page) => page.evaluate(() => location.hash.split('/')[2]?.split('?')[0]);
export const counts = (page) => page.evaluate(() => { const e = document.querySelector('.gp-editor'); return { nodes: Number(e.dataset.nodes), edges: Number(e.dataset.edges), undo: Number(e.dataset.undo) }; });
export const readPlans = (page, id) => page.evaluate((id) => new Promise((res, rej) => {
  const r = indexedDB.open('rollforge');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const db = r.result;
    const store = db.transaction('gamePlans').objectStore('gamePlans');
    const g = id ? store.get(id) : store.getAll();
    g.onsuccess = () => { res(g.result ?? null); db.close(); };
    g.onerror = () => rej(g.error);
  };
}), id);
export const node = (page, label) => page.locator(`[data-node-id][aria-label*="${label}" i]`).first();
export const nodeCentre = async (page, label) => { const b = await node(page, label).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
export const view = (page) => page.evaluate(() => {
  const g = document.querySelector('.gp-svg > g');
  const m = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec(g.getAttribute('transform'));
  return { x: +m[1], y: +m[2], k: +m[3] };
});
export const overlaps = (nodes) => {
  let n = 0;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (Math.abs(nodes[i].x - nodes[j].x) < 176 && Math.abs(nodes[i].y - nodes[j].y) < 60) n++;
  return n;
};
/** every visible button/link inside root that is smaller than 44 px in both directions */
export const smallTargets = (page, root) => page.evaluate((root) => {
  const out = [];
  for (const el of document.querySelectorAll(`${root} button, ${root} a`)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.height < 43.5 || r.width < 43.5) out.push(`${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
}, root);
export async function touchDrag(page, from, to, steps = 8) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps, y = from.y + ((to.y - from.y) * i) / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
export async function pinch(page, centre, startGap, endGap, shift = { x: 0, y: 0 }, steps = 8) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (gap, t) => [{ x: centre.x - gap / 2 + shift.x * t, y: centre.y + shift.y * t, id: 1 }, { x: centre.x + gap / 2 + shift.x * t, y: centre.y + shift.y * t, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts(startGap, 0)[0]] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(startGap, 0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(startGap + ((endGap - startGap) * i) / steps, i / steps) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
export function summary() {
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} checks passed`);
  if (fail.length) process.exitCode = 1;
  if (fail.length) console.log('FAILED:\n' + fail.map((f) => ` - ${f.name} ${f.detail}`).join('\n'));
  console.log(`console errors/warnings: ${consoleErrors.length}`);
  for (const e of [...new Set(consoleErrors)].slice(0, 20)) console.log('  ' + e);
}
