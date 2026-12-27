// Data-integrity checks driven through the real UI, verified by reading raw IndexedDB. A FAIL is a finding, not a script bug.
//   npx tsx scripts/qa/integrity.mjs     (ONLY=edit-delete,log-rules,interrupted-save,two-tabs,backup-roundtrip,merge)
import { readFileSync } from 'node:fs';
import { launch, open, hook, seedPage, go, dump, save, checker, firstDiff, BASE, OUT, ROOT } from './lib.mjs';
import { makeHistory, toBackup, iso } from './seed.mjs';
import { pathToFileURL } from 'node:url';
const { TECHNIQUE_DEMOS: [DEMO] } = await import(pathToFileURL(`${ROOT}/src/demos/index.ts`).href);
const only = process.env.ONLY?.split(',');
const { rows, check } = checker();
const b = await launch({ webgl: false });
const uiSave = (p) => p.locator('.sheet-f .btn.primary').click();
const byId = (d, t = 'sessions') => Object.fromEntries(d[t].map((x) => [x.id ?? x.key ?? x.techniqueId, x]));
const section = async (name, fn) => { if (only && !only.includes(name)) return; console.log(`\n## ${name}`); const o = await open(b); try { await fn(o); } catch (e) { check(`${name}: script completed`, false, e.message.split('\n')[0]); } await o.ctx.close(); };
const addTech = async (p, name, outcome) => { await p.fill('input[aria-label="Search techniques to add"]', name); await p.locator('.sheet .list .item', { hasText: new RegExp('^' + name, 'i') }).first().click(); await p.locator('.fl-tech').last().locator('button', { hasText: outcome }).click(); };

await section('edit-delete', async ({ page, ctx, log }) => {
  await seedPage(page, makeHistory(300)); const before = byId(await dump(page));
  await go(page, '#/train/s/s-7-3'); await page.click('text=Edit session'); await page.fill('.sheet textarea', 'EDITED <b>note</b>'); await uiSave(page); await page.waitForTimeout(500);
  let now = byId(await dump(page));
  const changed = Object.keys(before).filter((k) => firstDiff(before[k], now[k]));
  check('edit changes exactly one row', changed.length === 1 && changed[0] === 's-7-3' && now['s-7-3'].notes === 'EDITED <b>note</b>', changed.join());
  const { notes: _n, updatedAt: _u, ...x } = before['s-7-3'], { notes, updatedAt, ...y } = now['s-7-3'];
  check('edit keeps every other field', firstDiff(x, y) === null, firstDiff(x, y) ?? '');
  await page.reload(); await page.waitForSelector('.nav'); check('edit survives refresh', byId(await dump(page))['s-7-3'].notes === notes);
  await go(page, '#/train/s/s-7-3'); await page.locator('[aria-label="Delete session"]').click(); await page.locator('.sheet-f .btn.danger').click(); await page.waitForTimeout(500);
  now = byId(await dump(page)); check('delete removes exactly one row', Object.keys(now).length === 299 && !now['s-7-3']);
  check('delete offers undo', /undo/i.test(await page.evaluate(() => document.body.innerText)));
  check('no console errors', !log.errors.length, log.errors.join('|').slice(0, 200));
});

await section('log-rules', async ({ page }) => {
  await seedPage(page, makeHistory(0));
  await page.click('.log-btn'); await addTech(page, 'Scissor sweep', 'Got caught'); await uiSave(page); await page.waitForTimeout(400);
  let d = await dump(page); check('caught by a sweep is not counted as a submission against', d.sessions[0].subsAgainst === 0, `subsAgainst=${d.sessions[0].subsAgainst}`);
  // double tap on Save
  await page.click('.log-btn'); await addTech(page, 'Knee slice pass', 'Drilled');
  const box = await page.locator('.sheet-f .btn.primary').boundingBox(), cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); // a mid-range phone
  const gap = Number(process.env.TAP_GAP || 90); await page.mouse.click(box.x + 40, box.y + 20); await page.waitForTimeout(gap); await page.mouse.click(box.x + 40, box.y + 20); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.waitForTimeout(700);
  d = await dump(page); const k = d.progress.find((p) => /knee-slice/.test(p.techniqueId));
  check('double tap on Save counts the evidence once', d.reviews.filter((r) => /knee-slice/.test(r.techniqueId)).length === 1 && k.reps === 1, `sessions=${d.sessions.length} reviews=${d.reviews.length} reps=${k?.reps} interval=${k?.intervalDays}`);
  // backdated session
  await page.click('.log-btn'); await addTech(page, 'Triangle choke', 'Drilled'); await page.fill('input[aria-label="Session date"]', '2026-06-01'); await uiSave(page); await page.waitForTimeout(500);
  d = await dump(page); const tr = d.progress.find((p) => /^triangle/.test(p.techniqueId)), rv = d.reviews.find((r) => /^triangle/.test(r.techniqueId));
  check('a backdated session records its evidence on the session date', tr?.lastReviewed?.startsWith('2026-06-01') && rv?.date.startsWith('2026-06-01'), `session 2026-06-01, lastReviewed=${tr?.lastReviewed}, review.date=${rv?.date}`);
  // future date typed past the max attribute
  await page.click('.log-btn'); await page.fill('input[aria-label="Session date"]', '2031-01-01').catch(() => {}); await uiSave(page); await page.waitForTimeout(500);
  d = await dump(page); check('a future session date is refused', !d.sessions.some((s) => s.date > '2028'), d.sessions.map((s) => s.date.slice(0, 10)).join());
  check('it says why and keeps the form open', /in the future/i.test(await page.locator('.sheet [role=alert]').innerText({ timeout: 2000 }).catch(() => '')));
  await page.locator('.sheet-f button', { hasText: /discard/i }).click({ timeout: 5000 }); await page.waitForTimeout(400);
  if (await page.locator('.sheet').count()) { await page.locator('.sheet button', { hasText: /discard/i }).last().click({ timeout: 5000 }); await page.waitForTimeout(300); }
  // draft loss
  await page.click('.log-btn'); await page.fill('.sheet textarea', 'a long careful note '.repeat(30)); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const asked = await page.locator('.sheet').count(); await page.click('.log-btn').catch(() => {}); await page.waitForTimeout(400);
  const kept = await page.locator('.sheet textarea').inputValue(); check('Escape / tap outside does not silently drop a typed note', asked > 0 || kept.length > 100, `sheet still open=${asked}, reopened note length=${kept.length}`);
  await page.fill('.sheet textarea', 'a long careful note '.repeat(30)); await page.reload(); await page.waitForSelector('.nav'); await page.click('.log-btn'); await page.waitForTimeout(500);
  const k2 = await page.locator('.sheet textarea').inputValue(); check('a typed note survives a page reload', k2.length > 100, `length=${k2.length}`);
});

await section('interrupted-save', async ({ ctx, page }) => {
  await seedPage(page, makeHistory(100)); await page.close(); let saved = 0, lost = 0, partial = 0; const N = 6;
  for (let i = 0; i < N; i++) {
    const p = await ctx.newPage(); await p.goto(BASE); await p.waitForSelector('.nav'); const d0 = await dump(p);
    await p.evaluate(() => localStorage.clear()); // the log left open by the last round would come back as a draft
    await p.click('.log-btn'); await addTech(p, 'Armbar from closed guard', 'Drilled').catch(() => addTech(p, 'Scissor sweep', 'Drilled')); await p.fill('.sheet textarea', 'INT' + i);
    p.evaluate(() => { document.querySelector('.sheet-f .btn.primary').click(); }).catch(() => {}); await new Promise((r) => setTimeout(r, [0, 5, 15, 40, 90, 180][i % 6])); await p.close({ runBeforeUnload: false });
    const q = await ctx.newPage(); await q.goto(BASE); await q.waitForSelector('.nav'); const d1 = await dump(q); await q.close();
    const s = d1.sessions.some((x) => x.notes === 'INT' + i), r = d1.reviews.length - d0.reviews.length; if (s && r === 1) saved++; else if (!s && r === 0) lost++; else partial++;
  }
  check('page closed mid-save never leaves half a write', partial === 0, `${saved} complete, ${lost} not saved, ${partial} partial of ${N}`);
});

await section('two-tabs', async ({ ctx, page: a, log }) => {
  await seedPage(a, makeHistory(100)); const c = await ctx.newPage(); hook(c, log); await c.goto(BASE + '#/train'); await c.waitForSelector('.fl-sess');
  const n0 = await c.locator('.fl-sess').count(); await a.click('.log-btn'); await a.fill('.sheet textarea', 'FROM TAB A'); await uiSave(a); await c.waitForTimeout(800);
  check('a session logged in tab A appears in tab B without a refresh', (await c.locator('.fl-sess').count()) === n0 + 1);
  for (const [p, txt] of [[a, 'A edit'], [c, 'B edit']]) { await go(p, '#/train/s/s-7-5'); await p.click('text=Edit session'); await p.waitForSelector('.sheet textarea'); if (txt === 'A edit') await p.fill('.sheet textarea', txt); else await p.locator('.sheet button[aria-pressed]', { hasText: /^1$/ }).first().click(); }
  await uiSave(a); await a.waitForTimeout(300); await uiSave(c); await c.waitForTimeout(400);
  check('editing one session in two tabs does not lose the first edit silently', byId(await dump(a))['s-7-5'].notes === 'A edit', `notes now: ${JSON.stringify(byId(await dump(a))['s-7-5'].notes.slice(0, 30))}`);
  await go(c, '#/train/s/s-7-6'); await c.click('text=Edit session'); await c.waitForSelector('.sheet textarea');
  await go(a, '#/train/s/s-7-6'); await a.locator('[aria-label="Delete session"]').click(); await a.locator('.sheet-f .btn.danger').click(); await a.waitForTimeout(400);
  await uiSave(c); await c.waitForTimeout(400); check('saving an edit does not resurrect a session deleted in the other tab', !byId(await dump(a))['s-7-6']);
  await go(c, '#/settings/profile'); await go(a, '#/settings/training'); await a.locator('button[aria-label^="Increase"]').first().click(); await a.waitForTimeout(400); const wt = (await dump(a)).profile[0].weeklyTarget;
  await c.fill('.field input', 'Renamed'); await c.click('text=Save changes'); await c.waitForTimeout(500); const pr = (await dump(a)).profile[0];
  check('profile saved in tab B keeps the weekly target changed in tab A', pr.name === 'Renamed' && pr.weeklyTarget === wt, `target ${wt} -> ${pr.weeklyTarget}`);
  const rep = await a.evaluate(async () => { const inc = document.querySelector('button[aria-label^="Increase"]'), dec = document.querySelector('button[aria-label^="Decrease"]'); return !!inc && !!dec; });
  check('no console errors in either tab', !log.errors.length, [...new Set(log.errors)].join('|').slice(0, 200)); void rep;
});

await section('backup-roundtrip', async ({ page }) => {
  const seed = makeHistory(300); seed.customDemos = [{ id: 'c1', demo: JSON.parse(JSON.stringify({ ...DEMO, id: 'c1', name: 'My copy' })), updatedAt: iso(new Date()) }];
  await seedPage(page, seed); const before = await dump(page); await go(page, '#/settings/data');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Export a backup file')]); const f = `${OUT}/export-300.json`; await dl.saveAs(f); await page.waitForTimeout(300);
  const file = JSON.parse(readFileSync(f, 'utf8'));
  for (const t of Object.keys(before)) { const d = firstDiff(before[t], file.data[t]); check(`export equals the database: ${t} (${before[t].length})`, !d, d ?? ''); }
  await page.click('text=Erase everything on this device'); await page.locator('.sheet-f .btn.danger').click(); await page.waitForTimeout(600);
  const wiped = await dump(page); check('erase empties every table', Object.values(wiped).every((r) => r.length === 0));
  const offer = (await page.locator('button, a, label', { hasText: /restore|import|backup file/i }).count()) > 0; check('first-run screen offers to restore a backup', offer, 'after erase / on a new phone');
  await page.click('text=Set up my profile'); await page.waitForTimeout(400); for (let i = 0; i < 6 && !(await page.locator('text=Enter ROLLFORGE').count()); i++) { await page.locator('button', { hasText: /continue|skip/i }).last().click().catch(() => {}); await page.waitForTimeout(400); }
  await page.click('text=Enter ROLLFORGE'); await page.waitForSelector('.nav');
  await go(page, '#/settings/data'); await page.setInputFiles('input[type=file]', f); await page.click('text=Replace my data'); await page.waitForTimeout(1500);
  const after = await dump(page); for (const t of Object.keys(before)) { const d = firstDiff(before[t], after[t]); check(`restore equals the original: ${t}`, !d, d ?? ''); }
  await go(page, '#/settings/data', 600); const lbl = await page.locator('.display.d-md').first().innerText(); check('after restoring, the app does not say "Never backed up"', !/never/i.test(lbl), lbl);
});

await section('merge', async ({ page }) => {
  const old = makeHistory(100); await seedPage(page, old);
  await page.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('rollforge'); q.onsuccess = () => r(q.result); }); const tx = db.transaction(['sessions', 'profile', 'progress'], 'readwrite');
    const g = (s, k) => new Promise((r) => { const q = tx.objectStore(s).get(k); q.onsuccess = () => r(q.result); });
    const s = await g('sessions', 's-7-0'); tx.objectStore('sessions').put({ ...s, notes: 'NEWER LOCAL EDIT', updatedAt: '2027-01-01T10:00:00' }); const p = await g('profile', 'me'); tx.objectStore('profile').put({ ...p, rank: { system: 'adult', belt: 'brown', stripes: 0 }, weeklyTarget: 6 });
    tx.objectStore('sessions').put({ ...s, id: 'local-only' }); await new Promise((r) => (tx.oncomplete = r)); db.close(); });
  await page.reload(); await page.waitForSelector('.nav'); await go(page, '#/settings/data');
  await page.setInputFiles('input[type=file]', { name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(toBackup(old))) }); await page.click('text=Merge instead'); await page.waitForTimeout(900);
  const d = await dump(page), s = byId(d); check('merge keeps rows that exist only here', !!s['local-only'] && d.sessions.length === 101); check('merge keeps the newer of two versions of a session', s['s-7-0'].notes === 'NEWER LOCAL EDIT', JSON.stringify(s['s-7-0'].notes.slice(0, 30)));
  check('merge does not roll the current belt back to the one in the old file', d.profile[0].rank.belt === 'brown', `${d.profile[0].rank.belt}, target ${d.profile[0].weeklyTarget}`);
});
save(only ? `integrity-${only.join('-')}.json` : 'integrity.json', rows); await b.close();
const failed = rows.filter((r) => !r.ok).length; console.log(`\n${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0);

