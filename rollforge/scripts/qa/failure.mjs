// What the user sees when storage fails, and when another tab holds a newer schema. Offline is checked only on a built app
// (BASE=http://localhost:4173), because the dev server has no service worker.
//   npx tsx scripts/qa/failure.mjs
import { launch, open, hook, seedPage, go, dump, save, checker, BASE } from './lib.mjs';
import { makeHistory } from './seed.mjs';
const { rows, check } = checker(); const b = await launch({ webgl: false });
const text = (p) => p.evaluate(() => document.body.innerText);
{ // every IndexedDB write fails the way a full disk does
  const { ctx, page, log } = await open(b); await seedPage(page, makeHistory(20));
  await page.evaluate(() => { const bad = () => { throw new DOMException('Quota exceeded (simulated)', 'QuotaExceededError'); }; IDBObjectStore.prototype.put = bad; IDBObjectStore.prototype.add = bad; });
  await page.click('.log-btn'); await page.fill('.sheet textarea', 'IMPORTANT NOTE'); await page.locator('.sheet-f .btn.primary').click(); await page.waitForTimeout(700);
  const t = await text(page); check('storage full: saving a session tells the user it failed', /could not|couldn't|not saved|failed|full/i.test(t), `errors in console: ${log.errors.join(' | ').slice(0, 160)}`);
  check('storage full: the typed note is still on screen', (await page.locator('.sheet textarea').count()) > 0 && (await page.locator('.sheet textarea').inputValue()) === 'IMPORTANT NOTE');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await go(page, '#/learn/t/scissor-sweep', 600);
  const star = page.locator('button', { hasText: /favou?rite|add to my game/i }).first(); if (await star.count()) { await star.click(); await page.waitForTimeout(400); const t2 = await text(page); check('storage full: adding to my game does not claim success', /not saved/i.test(t2) && !/added to your game/i.test(t2), t2.split('\n').slice(-3).join(' / ')); }
  await ctx.close(); }
{ // reads fail: the journal must not look empty
  const { ctx, page } = await open(b); await seedPage(page, makeHistory(20)); await page.goto('about:blank');
  await page.addInitScript(() => { const o = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function (s, ...r) { if ([].concat(s).includes('sessions')) throw new DOMException('read failed (simulated)', 'UnknownError'); return o.call(this, s, ...r); }; });
  await page.goto(BASE + '#/train'); await page.waitForTimeout(1500); const t = await text(page); check('a database read error is not shown as an empty journal', !/journal is empty/i.test(t), t.replace(/\s+/g, ' ').slice(0, 120)); await ctx.close(); }
{ // another tab opens a newer schema (what a future version(2) will do to an open old tab)
  const { ctx, page, log } = await open(b); await seedPage(page, makeHistory(20));
  const up = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('rollforge', 1000); const t = setTimeout(() => res('blocked'), 4000); r.onsuccess = () => { clearTimeout(t); r.result.close(); res('upgraded'); }; r.onerror = () => res('error'); }));
  check('an open tab lets a newer version upgrade the database', up === 'upgraded', up); await page.click('.log-btn').catch(() => {}); await page.fill('.sheet textarea', 'AFTER UPGRADE').catch(() => {}); await page.locator('.sheet-f .btn.primary').click().catch(() => {}); await page.waitForTimeout(800);
  const d = await dump(page), ok = d.sessions.some((s) => s.notes === 'AFTER UPGRADE'), t = await text(page); check('after that, the old tab saves or says why it cannot', ok || /reload|update|could not|failed/i.test(t), `saved=${ok}`);
  const n0 = log.errors.length; await page.goto('about:blank'); await page.goto(BASE); await page.waitForTimeout(2500); const t2 = await text(page); check('an older app version opening a newer database keeps the data and stays usable', (await dump(page)).sessions.length >= 20 && t2.length > 100 && !/set up my profile/i.test(t2), `${t2.replace(/\s+/g, ' ').slice(0, 140)} | ${log.errors.slice(n0).join('|').slice(0, 160)}`); await ctx.close(); }
if (!/:5173/.test(BASE)) { // offline after the first visit
  const { ctx, page, log } = await open(b); await seedPage(page, makeHistory(20)); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000); await ctx.setOffline(true); await page.goto('about:blank'); await page.goto(BASE + '#/progress').catch(() => {}); await page.waitForTimeout(1500);
  check('works offline after the first visit', /mat time/i.test(await text(page))); await ctx.setOffline(false); await ctx.close(); }
save('failure.json', rows); await b.close();
const failed = rows.filter((r) => !r.ok).length; console.log(`\n${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0);

