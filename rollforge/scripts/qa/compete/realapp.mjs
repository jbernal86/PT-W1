import { chromium, VIEW } from './lib.mjs';
const browser = await chromium.launch();
const ctx = await browser.newContext(VIEW.mobile);
const page = await ctx.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.goto('http://localhost:5173/');
await page.waitForTimeout(1200);
// mark this throwaway browser profile as onboarded so the shell renders routes
await page.evaluate(async () => { const m = await import('/src/data/db.ts'); await m.saveProfile({ ...m.defaultProfile(), name: 'QA', onboarded: true }); });
await page.reload(); await page.waitForTimeout(800);
for (const r of ['/compete', '/compete/rules/ibjjf', '/compete/sim', '/compete/simulator', '/compete/timer', '/compete/t/new']) {
  await page.goto('http://localhost:5173/#' + r);
  await page.waitForTimeout(1500);
  const h1 = await page.locator('h1').first().textContent().catch(() => null);
  console.log(r, '→ h1:', h1, '| url:', page.url().split('#')[1]);
}
await page.goto('http://localhost:5173/#/compete/sim'); await page.waitForTimeout(1200);
await page.locator('[data-testid="act-me-takedown"]').click(); await page.locator('[data-testid="act-me-guard-pass"]').click();
console.log('real app sim score-me:', await page.locator('[data-testid="score-me"]').textContent());
await page.screenshot({ path: 'shots/app-sim.png' });
await page.locator('[data-testid="sim-full"]').click(); await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/app-sim-full.png' });
await page.keyboard.press('Escape');
await page.goto('http://localhost:5173/#/compete'); await page.waitForTimeout(1200);
await page.screenshot({ path: 'shots/app-hub.png' });
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
