import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errs.push(`[pageerror] ${e.message}`));
for (const [name, route] of [['hub', '/compete'], ['new', '/compete/t/new'], ['rules', '/compete/rules'], ['ibjjf', '/compete/rules/ibjjf'], ['sim', '/compete/sim'], ['timer', '/compete/timer']]) {
  await page.goto('http://localhost:5173/dev/compete.html#' + route);
  await page.waitForSelector('h1');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/probe-${name}.png` });
}
console.log(errs.join('\n') || 'no console errors');
console.log('clock api', typeof page.clock);
await browser.close();
