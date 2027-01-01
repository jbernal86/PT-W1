// Every request the app makes while each screen is used, and script execution from hostile notes.
//   npx tsx scripts/qa/network.mjs     (on a built app, BASE=http://localhost:4173, it also checks the content security policy)
import { launch, open, seedPage, go, save, checker, BASE } from './lib.mjs'; import { makeHistory } from './seed.mjs';
const b = await launch({ webgl: true }); const { ctx, page, log } = await open(b); const h = makeHistory(30); h.sessions[0].notes = '<img src="https://example.invalid/x.png" onerror="window.__xss=1"> javascript:alert(1)'; await seedPage(page, h); const built = !/:5173/.test(BASE); if (built) await page.evaluate(() => navigator.serviceWorker.ready);
for (const r of ['#/home', '#/learn', '#/learn/t/scissor-sweep', '#/learn/curriculum', '#/lab', '#/lab/d/tech-americana-mount', '#/train', '#/train/s/s-7-0', '#/train/review', '#/game', '#/compete', '#/progress', '#/progress/coach', '#/settings', '#/settings/data', '#/settings/athlete']) await go(page, r, 900);
await page.click('.log-btn'); await page.fill('.sheet textarea', 'private note'); await page.locator('.sheet-f .btn.primary').click(); await page.waitForTimeout(1500);
const origins = {}; for (const r of log.requests) { const u = new URL(r.url); const k = `${r.method} ${u.origin === 'null' ? u.protocol : u.origin}${r.body ? ' WITH BODY' : ''}`; origins[k] = (origins[k] ?? 0) + 1; }
const resHdr = await page.evaluate(async () => (await fetch('/index.html')).headers.get('content-security-policy')); const meta = await page.evaluate(() => document.querySelector('meta[http-equiv]')?.outerHTML ?? null);
const out = { origins, csp: resHdr ?? meta ?? 'none', xss: !!(await page.evaluate(() => window.__xss)), errors: log.errors.slice(0, 5), cookies: (await ctx.cookies()).length, localStorage: await page.evaluate(() => Object.keys(localStorage)) }; console.log(JSON.stringify(out, null, 1)); save('network.json', out); 
const { rows, check } = checker(); const home = new URL(BASE).origin; const away = Object.keys(origins).filter((k) => !k.includes(home) && !/ (blob|data|about):/.test(k));
check('no request leaves the app', !away.length, away.join(', ')); check('no request carries a body', !Object.keys(origins).some((k) => /WITH BODY/.test(k))); check('hostile notes run nothing', !out.xss); check('no cookies', out.cookies === 0);
if (built) {
  check('the content security policy is in place', /connect-src 'self'/.test(out.csp), out.csp.slice(0, 90)); check('and blocks nothing the app needs', !log.errors.length, log.errors.join(' | ').slice(0, 220));
  const blocked = await page.evaluate(() => fetch('https://example.invalid/').then(() => 'sent', () => new Promise((r) => setTimeout(() => r(window.__csp ?? 'failed'), 100))), await page.evaluate(() => { document.addEventListener('securitypolicyviolation', (e) => { window.__csp = 'blocked by ' + e.effectiveDirective; }); }));
  check('a request to another address is refused by the policy', blocked === 'blocked by connect-src', blocked);
}
await b.close();
const failed = rows.filter((r) => !r.ok).length; console.log(`\n${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0);

