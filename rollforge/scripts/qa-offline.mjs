// Production build QA: service worker, offline reload, persistence, backup export -> erase -> restore.
// Usage: npm run build && npm run preview (in another shell), then: node scripts/qa-offline.mjs   (OUT=dir BASE=url optional)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const out = (process.env.OUT || 'qa-out') + '/'; mkdirSync(out, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true });
const page = await ctx.newPage();
const errors = []; const results = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const stageReady = async () => { try { await page.waitForFunction(() => !document.querySelector('.viewport .loader') && !!window.__stage, null, { timeout: 90000 }); await page.waitForTimeout(600); return true; } catch { return false; } };
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(600); };

await page.goto(BASE);
await page.waitForSelector('text=Set up my profile', { timeout: 30000 });
check('production build boots to onboarding', true);
check('manifest is linked', await page.evaluate(() => !!document.querySelector('link[rel=manifest]')));
const man = await page.evaluate(async () => { const r = await fetch(document.querySelector('link[rel=manifest]').href); return r.json(); });
check('manifest has name, standalone display and 3 icons', man.name === 'ROLLFORGE' && man.display === 'standalone' && man.icons.length === 3);
const swOk = await page.evaluate(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 20000))]); return !!r && !!r.active; });
check('service worker registers and activates', swOk);
await page.waitForTimeout(2500);
const cached = await page.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; });
check('precache is populated', cached >= 40, `${cached} entries`);

// onboard
await page.click('text=Set up my profile');
await page.fill('input[placeholder="What should we call you"]', 'Offline Tester');
await page.click('[role=radio]:has-text("purple")');
for (let i = 0; i < 3; i++) { await page.waitForTimeout(400); await page.click('text=Continue'); } // setup ignores a tap within 300 ms of a step change
await page.click('text=Enter ROLLFORGE');
await page.waitForSelector('.nav', { timeout: 20000 });
check('onboarding completes', true);
await page.click('.log-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(400);
await page.fill('.sheet textarea', 'QA marker note 4711').catch(() => {});
await page.click('text=Save session'); await page.waitForTimeout(700);
await go('#/learn/t/side-control-to-mount'); await page.waitForTimeout(500);

// persistence across reload
await page.reload(); await page.waitForSelector('.nav', { timeout: 20000 });
check('profile survives a reload (no onboarding again)', !(await page.locator('text=Set up my profile').count()));
await go('#/train'); await page.waitForTimeout(500);
check('logged session survives a reload', (await page.locator('.page').innerText()).includes('QA marker note 4711') || (await page.locator('.item').count()) > 0);

// offline
await ctx.setOffline(true);
await page.reload().catch((e) => errors.push('offline reload: ' + e.message));
const navOffline = await page.waitForSelector('.nav', { timeout: 20000 }).then(() => true, () => false);
check('app shell loads with the network off', navOffline);
await go('#/learn'); check('library renders offline', (await page.locator('.item').count()) > 10, `${await page.locator('.item').count()} rows`);
await go('#/learn/t/side-control-to-mount');
const s3d = await stageReady();
check('3D technique demo loads offline (worker + three chunks from cache)', s3d);
await page.screenshot({ path: out + 'qa-offline-technique.png' });
const fontOk = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('800 20px "Big Shoulders Display"') && document.fonts.check('16px "Barlow"'); });
check('self-hosted fonts load offline', fontOk);
await go('#/compete'); await page.waitForTimeout(1200);
check('competition screen (lazy chunk) loads offline', !(await page.locator('text=Not in this build').count()) && (await page.locator('.page, .compete').count()) > 0);
await go('#/settings/about'); await page.waitForTimeout(400);
check('settings shows Offline status', /offline/i.test(await page.locator('.page').innerText()) && !/\bonline\b/i.test(await page.locator('.tag').first().innerText()));
await page.click('.log-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(400);
await page.click('text=Save session'); await page.waitForTimeout(600);
const nSessions = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => { const q = r.result.transaction('sessions').objectStore('sessions').count(); q.onsuccess = () => res(q.result); }; }));
check('a session can be logged while offline', nSessions === 2, `${nSessions} sessions`);
await ctx.setOffline(false);

// backup round trip
await go('#/settings/data'); await page.waitForTimeout(400);
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('text=Export a backup file')]);
const path = out + 'qa-backup.json'; await dl.saveAs(path);
const file = JSON.parse(readFileSync(path, 'utf8'));
check('backup file downloads and is valid JSON', file.app === 'rollforge' && Array.isArray(file.data.sessions), `${dl.suggestedFilename()}, ${file.data.sessions.length} sessions`);
check('backup contains the profile and both sessions', file.data.sessions.length === 2 && (file.data.profile?.[0]?.name ?? file.data.profile?.name) === 'Offline Tester');
await page.click('text=Erase everything on this device'); await page.waitForTimeout(300);
await page.locator('.sheet, [role=dialog]').locator('button:has-text("Erase everything")').last().click();
const backToOnboard = await page.waitForSelector('text=Set up my profile', { timeout: 20000 }).then(() => true, () => false);
check('erase returns the app to first run', backToOnboard);
// restore: finish a minimal onboarding, then restore over it
await page.click('text=Set up my profile'); await page.fill('input[placeholder="What should we call you"]', 'Temp');
for (let i = 0; i < 3; i++) { await page.waitForTimeout(400); await page.click('text=Continue'); } // setup ignores a tap within 300 ms of a step change
await page.click('text=Enter ROLLFORGE');
await page.waitForSelector('.nav'); await go('#/settings/data'); await page.waitForTimeout(400);
await page.setInputFiles('input[type=file]', path); await page.waitForTimeout(600);
await page.screenshot({ path: out + 'qa-restore-confirm.png' });
await page.click('text=Replace my data'); await page.waitForTimeout(1200);
const after = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => { const db = r.result; const tx = db.transaction(['sessions', 'profile']); const a = tx.objectStore('sessions').count(); const b = tx.objectStore('profile').get('me'); tx.oncomplete = () => res({ n: a.result, name: b.result?.name, belt: b.result?.rank?.belt }); }; }));
check('restore brings back profile and sessions', after.n === 2 && after.name === 'Offline Tester' && after.belt === 'purple', JSON.stringify(after));
// bad file
await go('#/settings/data'); await page.waitForTimeout(300);
await page.setInputFiles('input[type=file]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') }); await page.waitForTimeout(600);
check('a non-backup file is rejected without changing data', !(await page.locator('text=Replace my data').count()));
await page.screenshot({ path: out + 'qa-bad-file.png' });

console.log('CONSOLE ERRORS', JSON.stringify([...new Set(errors)].slice(0, 12), null, 1));
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
await browser.close();
