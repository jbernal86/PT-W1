import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
export const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
export const BASE = (process.env.BASE || 'http://localhost:5173').replace(/\/$/, '') + '/dev/compete.html';
export const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url));
export const VIEW = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
};
export const results = [];
export const consoleProblems = [];
export function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
}
export function eq(name, got, want) { check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
export function watch(page, tag) {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleProblems.push(`${tag} [${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleProblems.push(`${tag} [pageerror] ${e.message}`));
}
export async function go(page, route, search = '') {
  await page.goto(`${BASE}${search}#${route}`);
  await page.waitForSelector('h1');
  await page.evaluate(() => document.fonts.ready);
}
export async function hash(page, route) {
  await page.evaluate((r) => { location.hash = r; }, route);
  await page.waitForTimeout(250);
  await page.waitForSelector('.page');
  await page.waitForFunction(() => !document.querySelector('.loader'));
}
export const shot = (page, name, opts = {}) => page.screenshot({ path: `${SHOTS}${name}.png`, ...opts });
/** full-page capture of the scrolling .app-main (the page itself does not scroll) */
export async function shotFull(page, name) {
  const size = page.viewportSize();
  const h = await page.evaluate(() => document.querySelector('.app-main').scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.min(Math.max(h, size.height), 6000) });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}${name}.png` });
  await page.setViewportSize(size);
}
export const text = (page, testid) => page.locator(`[data-testid="${testid}"]`).first().innerText();
export const tid = (page, testid) => page.locator(`[data-testid="${testid}"]`);
export function summary() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  for (const f of failed) console.log(`  FAILED: ${f.name} ${f.detail}`);
  console.log(consoleProblems.length ? `\nconsole problems:\n${consoleProblems.join('\n')}` : '\nno console errors or warnings');
}
export function isoPlusDays(n) {
  const d = new Date(); d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
