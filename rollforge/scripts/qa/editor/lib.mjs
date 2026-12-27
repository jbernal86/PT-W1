import { createRequire } from 'node:module';
export const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
export const BASE = 'http://localhost:5173/dev/editor.html';
export const SHOTS = `${process.env.QA_OUT || 'qa-out'}/editor/shots`;
export async function launch() {
  return chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}
export async function newPage(browser, w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.errors = errors;
  return page;
}
/** wait until the stage exists and both athletes are meshed */
export async function stageReady(page) {
  await page.waitForFunction(() => !!window.__stage, null, { timeout: 60000 });
  await page.evaluate(() => window.__stage.ready);
  await page.waitForFunction(() => !document.querySelector('.viewport .loader'), null, { timeout: 120000 });
  await page.waitForTimeout(400);
}
export const demoOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__rfEditor.demo)));
export async function saved(page) {
  await page.waitForFunction(() => document.querySelector('[data-save-state]')?.getAttribute('data-save-state') === 'saved', null, { timeout: 10000 });
}
export async function handleBox(page, key) {
  const el = page.locator(`[data-handle="${key}"]`);
  const b = await el.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
