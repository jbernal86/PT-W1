// Walks the real app: onboarding -> every main screen, screenshots at one viewport.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const [W, H, tag, only] = [Number(process.env.W || 390), Number(process.env.H || 844), process.env.TAG || 'm', process.env.ONLY];
const out = `${process.env.QA_OUT || 'qa-out'}/app/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 700 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
const shot = async (name) => { await page.screenshot({ path: `${out}${tag}-${name}.png` }); console.log('shot', name); };
const stageReady = async () => { try { await page.waitForFunction(() => !document.querySelector('.viewport .loader') && !!window.__stage, null, { timeout: 60000 }); await page.waitForTimeout(900); } catch { console.log('stage not ready'); } };
const go = async (hash, wait3d) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(500); if (wait3d) await stageReady(); };

await page.goto('http://localhost:5173/');
await page.waitForSelector('text=Set up my profile', { timeout: 30000 });
await stageReady(); await shot('00-welcome');
await page.click('text=Set up my profile');
await page.fill('input[placeholder="What should we call you"]', 'Test Athlete');
await page.click('[role=radio]:has-text("blue")');
await page.click('[role=group][aria-label="Stripes"] >> text=2').catch(async () => { await page.locator('.seg button', { hasText: /^2$/ }).first().click(); });
console.log('stripes pressed:', await page.locator('[aria-label="Stripes"] button[aria-pressed="true"]').allTextContents()); await page.mouse.move(5,5); await page.waitForTimeout(300); await shot('01-rank');
await page.click('text=Continue');
await page.click('text=Escapes and defence'); await shot('02-training');
await page.click('text=Continue'); await stageReady(); await shot('03-athlete');
await page.click('text=Continue'); await page.waitForTimeout(300); await shot('04-set');
await page.click('text=Enter ROLLFORGE');
await page.waitForSelector('.nav', { timeout: 20000 }); await stageReady(); await shot('10-home');
if (!only) {
  await page.click('.log-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(500); await shot('11-log');
  await page.click('text=Save session'); await page.waitForTimeout(500); await shot('12-home-after-log');
  await go('#/learn'); await shot('20-learn');
  await go('#/learn/t/scissor-sweep', true); await shot('21-technique');
  await go('#/learn/t/kimura-from-side-control'); await shot('22-technique-no3d');
  await go('#/learn/curriculum'); await shot('23-curriculum');
  await go('#/lab', true); await shot('30-lab');
  await go('#/train'); await shot('40-train');
  await go('#/train/review'); await shot('41-review');
  await go('#/train/quiz'); await shot('42-quiz');
  await go('#/progress'); await shot('50-progress');
  await go('#/progress/coach'); await shot('51-coach');
  await go('#/settings'); await shot('60-settings');
  await go('#/settings/athlete', true); await shot('61-athlete');
  await go('#/settings/data'); await shot('62-data');
}
console.log('ERRORS', JSON.stringify([...new Set(errors)].slice(0, 20), null, 1));
await browser.close();
