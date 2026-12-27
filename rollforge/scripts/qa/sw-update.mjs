// Service-worker update safety: serves a copy of dist, opens two tabs, publishes a "new build" with renamed chunks,
// accepts the update in tab A and looks at what happens to tab B (which has an unsaved log open).
//   npm run build && npx tsx scripts/qa/sw-update.mjs     (DIST=folder of the built app, default dist)
import { createServer } from 'node:http'; import { cpSync, mkdtempSync, readFileSync, existsSync, readdirSync, writeFileSync, renameSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { extname } from 'node:path';
import { launch, open, hook, ROOT, save, checker } from './lib.mjs';
const { rows, check } = checker(); const dir = mkdtempSync(`${process.env.TMP_DIR || tmpdir()}/rf-sw-`); cpSync(process.env.DIST || `${ROOT}/dist`, dir, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer((q, r) => { let p = dir + decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; if (!existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(readFileSync(p)); }).listen(4391);
const U = 'http://localhost:4391/'; const b = await launch({ webgl: false }); const { ctx, page: a, log } = await open(b);
await a.goto(U); await a.click('text=Set up my profile'); for (let i = 0; i < 6 && !(await a.locator('text=Enter ROLLFORGE').count()); i++) { await a.locator('button', { hasText: /continue|skip/i }).last().click().catch(() => {}); await a.waitForTimeout(400); } await a.click('text=Enter ROLLFORGE'); await a.waitForSelector('.nav'); await a.evaluate(() => navigator.serviceWorker.ready); await a.waitForTimeout(2500); await a.reload(); await a.waitForSelector('.nav');
const t = await ctx.newPage(); hook(t, log); await t.goto(U); await t.waitForSelector('.nav'); await t.click('.log-btn'); await t.fill('.sheet textarea', 'UNSAVED IN TAB B'); await t.evaluate(() => { window.__same = true; });
// new build: every script gets a new hashed name, as a real build does
const as = `${dir}/assets`; const ren = readdirSync(as).filter((f) => /-.{8}\.js$/.test(f)).map((f) => [f, f.replace(/-(.{8})\.js$/, '-NEWBUILD.js')]);
for (const f of [...readdirSync(as).map((x) => `${as}/${x}`), `${dir}/sw.js`, `${dir}/index.html`]) { if (!/\.(js|html)$/.test(f)) continue; let s = readFileSync(f, 'utf8'); for (const [x, y] of ren) s = s.split(x).join(y); writeFileSync(f, s); } for (const [x, y] of ren) renameSync(`${as}/${x}`, `${as}/${y}`);
writeFileSync(`${dir}/sw.js`, readFileSync(`${dir}/sw.js`, 'utf8').replace(/("|')?revision\1?:\s*("|')([^"']+)\2/, (m, q, s, v) => m.replace(v, v.split('').reverse().join(''))) + '\n// v2');
await a.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await a.waitForTimeout(3500);
const btn = a.locator('button', { hasText: /reload|update/i }).first(); const offered = await btn.count(); check('a new version is announced, not forced', offered > 0 && (await t.locator('.sheet textarea').inputValue()) === 'UNSAVED IN TAB B', await a.evaluate(() => document.body.innerText.match(/.*(update|new version).*/i)?.[0] ?? 'no banner'));
if (offered) { await btn.click(); await a.waitForTimeout(3500); }
const still = (await t.locator('.sheet textarea').count()) ? await t.locator('.sheet textarea').inputValue() : `(log gone; tab was reloaded: ${!(await t.evaluate(() => window.__same))})`; check('accepting the update in tab A keeps the unsaved log in tab B', still === 'UNSAVED IN TAB B', still);
await t.keyboard.press('Escape').catch(() => {}); await t.evaluate(() => { location.hash = '#/compete'; }); await t.waitForTimeout(1500); const txt = (await t.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); check('tab B can still open a screen it had not loaded yet', !/something broke|failed to fetch/i.test(txt), txt.slice(0, 200)); await t.screenshot({ path: `${process.env.SHOT || dir}/sw-old-tab.png` });
save('sw-update.json', rows); await b.close(); srv.close(); rmSync(dir, { recursive: true, force: true });
const failed = rows.filter((r) => !r.ok).length; console.log(`\n${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0);

