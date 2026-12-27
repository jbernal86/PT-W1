import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const browser = await chromium.launch();
const out = `${process.env.QA_OUT || 'qa-out'}/gameplan/shots`;
const BASE = 'http://localhost:5173/dev/gameplan.html';
for (const [name, vp] of [['m', { width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['d', { width: 1280, height: 800 }]]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor ?? 1, hasTouch: !!vp.hasTouch, isMobile: !!vp.isMobile });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${name} console ${m.type()}]`, m.text()); });
  page.on('pageerror', (e) => console.log(`[${name} pageerror]`, e.message));
  await page.goto(`${BASE}?reset=1#/game`);
  await page.waitForSelector('h1');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/smoke-${name}-list-empty.png` });
  await page.getByRole('button', { name: 'New plan' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/smoke-${name}-new.png` });
  await page.getByRole('button', { name: /Closed guard attack chain/ }).click();
  await page.getByRole('button', { name: 'Create plan' }).click();
  await page.waitForSelector('.gp-editor');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/smoke-${name}-editor.png` });
  await page.goto(`${BASE}?seed=120`);
  await page.waitForSelector('.gp-editor');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/smoke-${name}-120.png` });
  await ctx.close();
}
await browser.close();
