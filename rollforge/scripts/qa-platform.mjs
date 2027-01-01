// Browser regression checks for the app shell: Back and sheets, unsaved typing, two tabs, dates, storage failure,
// landscape phones and narrow phones. Synthetic data in fresh contexts only. Exits non-zero when anything fails.
//   npx tsx scripts/qa-platform.mjs     (BASE=url, default http://localhost:5173; ONLY=back,storage; SHOTS=dir)
import { AsyncLocalStorage } from 'node:async_hooks';
import { launch, open, hook, seedPage, go, dump, checker, BASE } from './qa/lib.mjs';
import { makeHistory } from './qa/seed.mjs';

const { rows, check: record } = checker();
const where = new AsyncLocalStorage(); // sections run two at a time in one browser, each in its own context: name them in the output
const check = (name, ok, detail) => record(`[${where.getStore()}] ${name}`, ok, detail);
const only = process.env.ONLY?.split(',');
const t0 = Date.now();
const eq = (name, got, want) => check(name, got === want, got === want ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
let browser; const jobs = [];
const section = (name, fn, opts = {}) => { if (!only || only.includes(name)) jobs.push(() => where.run(name, () => runSection(name, fn, opts))); };
const runJobs = async (lanes) => { await Promise.all(Array.from({ length: lanes }, async () => { while (jobs.length) await jobs.shift()(); })); };
async function runSection(name, fn, opts) {
  const o = await open(browser, opts); const at = Date.now();
  o.page.setDefaultTimeout(12000);
  try { await fn(o); } catch (e) { check('script completed', false, e.message.split('\n').slice(0, 2).join(' ')); }
  if (process.env.SHOTS) await o.page.screenshot({ path: `${process.env.SHOTS}/platform-${name}.png` }).catch(() => {});
  const bad = [...new Set(o.log.errors)].filter((e) => !o.expected?.test(e));
  check('no unexpected errors', !bad.length, bad.join(' | ').slice(0, 220));
  await o.ctx.close(); console.log(`      [${name}] ${((Date.now() - at) / 1000).toFixed(1)} s`);
}
const hash = (p) => p.evaluate(() => location.hash);
const len = (p) => p.evaluate(() => history.length);
const sheets = (p) => p.locator('.sheet').count();
const text = (p) => p.evaluate(() => document.body.innerText);
const back = async (p) => { await p.evaluate(() => history.back()); await p.waitForTimeout(350); };
const tid = (p, id) => p.locator(`[data-testid="${id}"]`);
const isoDay = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const errorNote = (p) => p.locator('.note.red').last().innerText({ timeout: 1500 }).catch(() => '(no message)');

browser = await launch({ webgl: false });

section('back', async ({ page: p }) => {
  await seedPage(p, makeHistory(20));
  await go(p, '#/learn'); await go(p, '#/learn/t/scissor-sweep', 500);
  const h = await len(p);
  await p.click('.log-btn'); await p.waitForSelector('.sheet'); await p.waitForTimeout(100);
  eq('opening a sheet adds one history entry', await len(p), h + 1);
  await back(p);
  check('Back closes the sheet and leaves the page', !(await sheets(p)) && (await hash(p)) === '#/learn/t/scissor-sweep', await hash(p));
  await p.evaluate(() => history.forward()); await p.waitForTimeout(500);
  check('Forward after that shows no dead sheet step', !(await sheets(p)) && (await hash(p)) === '#/learn/t/scissor-sweep', await hash(p));
  for (const [how, close] of [['the Close button', () => p.locator('.sheet [aria-label="Close"]').click()], ['Escape', () => p.keyboard.press('Escape')], ['a tap outside', () => p.mouse.click(200, 8)]]) {
    await go(p, '#/learn'); await go(p, '#/learn/t/scissor-sweep', 400);
    await p.click('.log-btn'); await p.waitForSelector('.sheet'); await p.waitForTimeout(100); await close(); await p.waitForTimeout(350);
    const gone = !(await sheets(p)); await back(p);
    check(`closing with ${how} leaves no dead Back step`, gone && (await hash(p)) === '#/learn', await hash(p));
  }
  await go(p, '#/learn'); await go(p, '#/learn/t/scissor-sweep', 400); await p.click('.log-btn'); await p.waitForSelector('.sheet'); await p.waitForTimeout(100);
  await p.reload(); await p.waitForSelector('.nav'); await p.waitForTimeout(500);
  check('refresh with a sheet open returns to the page', !(await sheets(p)) && (await hash(p)) === '#/learn/t/scissor-sweep', await hash(p));
  await back(p); eq('and Back from there is one real step', await hash(p), '#/learn');
  // library -> technique -> back link, again and again
  await p.locator('.folds summary').first().click(); // positions start closed on a phone
  const h1 = await len(p);
  for (let i = 0; i < 4; i++) { await p.locator('a[href="#/learn/t/snap-down"], a[href^="#/learn/t/"]').first().click(); await p.waitForTimeout(250); await p.locator('.page a[data-back], .page .back, .page button', { hasText: /moves/i }).first().click(); await p.waitForTimeout(300); }
  check('in-app back links do not pile up history', (await len(p)) <= h1 + 1 && (await hash(p)).startsWith('#/learn'), `${h1} -> ${await len(p)}, ${await hash(p)}`);
  // sheet that closes and then navigates; the deleted page is not left behind Back
  await go(p, '#/compete'); await tid(p, 'tournament-item').first().click(); await p.waitForSelector('[data-testid="tournament-name"]');
  await tid(p, 'tournament-delete').click(); await p.locator('.sheet').getByRole('button', { name: 'Delete' }).click(); await p.waitForTimeout(600);
  eq('deleting from a sheet goes to the parent', await hash(p), '#/compete');
  await back(p); check('Back does not return to the deleted tournament', !(await hash(p)).startsWith('#/compete/t/'), await hash(p));
});

section('search', async ({ page: p }) => {
  await seedPage(p, makeHistory(5)); await go(p, '#/learn', 500); const h = await len(p);
  const box = p.locator('.page input').first(); await box.pressSequentially('scissor sweep', { delay: 12 }); await p.waitForTimeout(500);
  eq('fast typing in the library search loses no letters', await box.inputValue(), 'scissor sweep');
  eq('and adds no history', await len(p), h);
  await p.locator('a[href="#/learn/t/scissor-sweep"]').first().click(); await p.waitForTimeout(400); await back(p); await p.waitForTimeout(200);
  eq('Back brings the search back', await p.locator('.page input').first().inputValue(), 'scissor sweep');
});

section('location', async ({ page: p }) => {
  await seedPage(p, makeHistory(5));
  for (const [to, name] of [['#/compete', 'Competition'], ['#/compete/timer', 'Competition'], ['#/compete/sim', 'Competition'], ['#/game', 'Game plans'], ['#/settings', 'Settings']]) {
    await go(p, to, 400);
    const cur = await p.locator('.nav [aria-current=page]').count(); const named = (await p.locator('.topbar, .page h1').allInnerTexts()).filter((t) => t.toLowerCase().includes(name.toLowerCase())).length;
    check(`${to} says it is in ${name}, once, and no tab claims it`, cur === 0 && named === 1, `current tabs ${cur}, named ${named} times`);
    check(`${to} has a way back`, (await p.locator('.page .ph-back').count()) === 1);
  }
  await go(p, '#/progress', 300); check('Progress still marks its own tab', /progress/i.test(await p.locator('.nav [aria-current=page]').innerText()));
  const hours = await p.locator('.num', { hasText: /H$/ }).first().innerText(); check('Mat time shows at most one decimal', /^\d+(\.\d)?\s*H$/.test(hours.trim()), hours);
  await go(p, '#/lab/editor/%E0%A4%A', 900); check('a damaged editor link does not break the app', !/something (broke|went wrong)/i.test(await text(p)) && (await p.locator('.nav').count()) === 1);
  await go(p, '#/learn/t/bow-and-arrow-choke', 500); const t = await text(p);
  check('a technique page names its sources and claims no professional validation', /sources?/i.test(t) && !/\bverified\b|professionally validated/i.test(t));
});

section('typing', async ({ page: p }) => {
  await seedPage(p, makeHistory(10));
  // profile: dates, and typing kept over a refresh
  await go(p, '#/settings/profile', 500); const since = p.locator('input[type=date]').first();
  for (const [v, why] of [['0026-05-01', /year/i], [isoDay(3), /future/i], ['2015-01-01', /before the day you started/i]]) { await since.fill(v); await p.click('text=Save changes'); await p.waitForTimeout(200); check(`belt date ${v} is refused with a reason`, why.test(await errorNote(p)), await errorNote(p)); }
  eq('and nothing was stored', (await dump(p)).profile[0].beltSince, '2025-01-10');
  await since.fill('2024-04-04'); await p.reload(); await p.waitForSelector('.actionbar'); await p.waitForTimeout(300);
  eq('unsaved profile changes survive a refresh', await p.locator('input[type=date]').first().inputValue(), '2024-04-04');
  await p.click('text=Save changes'); await p.waitForTimeout(400); eq('and can then be saved', (await dump(p)).profile[0].beltSince, '2024-04-04');
  // tournament dates
  await go(p, '#/compete/t/new', 400); await tid(p, 't-name').fill('Typed Open');
  for (const v of ['2205-06-01', '0026-06-01']) { await tid(p, 't-date').fill(v); await tid(p, 't-save').click(); await p.waitForTimeout(200); check(`tournament date ${v} is refused`, /check the year/i.test(await errorNote(p)), await errorNote(p)); }
  await p.locator('.page').getByRole('link', { name: 'Cancel' }).click().catch(() => {}); await p.waitForTimeout(300);
  await go(p, '#/compete/t/new', 400); eq('Cancel forgets the typed tournament', await tid(p, 't-name').inputValue(), '');
  // match sheet: nothing is assumed, a stray tap loses nothing
  await go(p, '#/compete/t/t-1', 400); await tid(p, 'add-match').click(); await p.waitForSelector('.sheet');
  check('the match date is not in the future for a tournament still ahead', (await p.locator('.sheet input[type=date]').inputValue()) === isoDay());
  const n = (await dump(p)).matches.length;
  await tid(p, 'match-save').click(); await p.waitForTimeout(250); eq('an untouched match form is not saved as a win', (await dump(p)).matches.length, n);
  await p.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Win' }).click(); await p.getByRole('group', { name: 'Method' }).getByRole('button', { name: 'Points' }).click(); await tid(p, 'match-save').click(); await p.waitForTimeout(250);
  check('a 0-0 win on points is refused', (await dump(p)).matches.length === n && /more points for you/i.test(await errorNote(p)));
  await p.locator('.sheet textarea').fill('careful notes'); await p.mouse.click(200, 8); await p.waitForTimeout(400); eq('a tap outside closes the sheet', await sheets(p), 0);
  await tid(p, 'add-match').click(); await p.waitForSelector('.sheet'); eq('and the typed match is still there', await p.locator('.sheet textarea').inputValue(), 'careful notes');
  await p.getByRole('button', { name: 'Increase Points for' }).click(); await tid(p, 'match-save').click(); await p.waitForTimeout(500); eq('a complete match saves', (await dump(p)).matches.length, n + 1);
  await tid(p, 'add-match').click(); await p.waitForSelector('.sheet'); eq('and the next form is empty', await p.locator('.sheet textarea').inputValue(), '');
  await p.locator('.sheet').getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(300);
  // simulator: undo gives the clock back
  await go(p, '#/compete/sim', 500); await tid(p, 'sim-clock-main').click(); await p.waitForTimeout(400); await tid(p, 'act-me-submission').click(); await p.waitForTimeout(200);
  eq('a submission ends the simulated match', await tid(p, 'sim-console').getAttribute('data-finished'), 'true');
  await tid(p, 'sim-undo').click(); await p.waitForTimeout(200); const c1 = await tid(p, 'sim-clock').innerText(); await p.waitForTimeout(1300);
  check('undoing it sets the clock going again', (await tid(p, 'sim-console').getAttribute('data-finished')) === 'false' && (await tid(p, 'sim-clock').innerText()) !== c1, c1);
});

section('two-tabs', async ({ ctx, page: a, log }) => {
  await seedPage(a, makeHistory(10)); const c = await ctx.newPage(); hook(c, log); c.setDefaultTimeout(12000); await c.goto(BASE + '#/compete/t/t-1?edit=1'); await c.waitForSelector('[data-testid="t-name"]');
  await c.locator('[data-testid="t-location"]').fill('From tab B');
  await go(a, '#/compete/t/t-1?edit=1', 400); await tid(a, 't-name').fill('Renamed in tab A'); await tid(a, 't-save').click(); await a.waitForTimeout(500);
  await tid(c, 't-save').click(); await c.waitForTimeout(400);
  check('a stale save is stopped and explained', /not saved/i.test(await errorNote(c)) && (await dump(a)).tournaments[0].name === 'Renamed in tab A', await errorNote(c));
  await tid(c, 't-save').click(); await c.waitForTimeout(500); eq('a second, deliberate save goes through', (await dump(a)).tournaments[0].location, 'From tab B');
  await go(c, '#/settings/profile', 500); await go(a, '#/settings/training', 400); await a.locator('button[aria-label^="Increase"]').first().click(); await a.waitForTimeout(300); const target = (await dump(a)).profile[0].weeklyTarget;
  await c.locator('.field input').first().fill('Renamed'); await c.click('text=Save changes'); await c.waitForTimeout(400); const pr = (await dump(a)).profile[0];
  check('saving the profile keeps a setting changed in the other tab', pr.name === 'Renamed' && pr.weeklyTarget === target, `${pr.name}, ${target} -> ${pr.weeklyTarget}`);
});

section('restore', async ({ page: p }) => {
  const seed = makeHistory(30); await seedPage(p, seed); const before = await dump(p); await go(p, '#/settings/data', 500);
  const old = { app: 'rollforge', schema: 1, exportedAt: '2026-01-02T03:04:05.000Z', data: makeHistory(3, { seed: 9 }) };
  await p.setInputFiles('input[type=file]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) }); await p.click('text=Replace my data'); await p.waitForTimeout(900);
  eq('a restore replaces the data', (await dump(p)).sessions.length, 3);
  await go(p, '#/settings/data', 700); check('a restored device does not say "Never backed up"', !/never backed up/i.test(await text(p)));
  await p.click('text=Undo the restore'); await p.locator('.sheet').getByRole('button', { name: 'Go back' }).click(); await p.waitForTimeout(900);
  const after = await dump(p); check('undo brings every table back exactly', JSON.stringify(after) === JSON.stringify(before), Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).join());
});

section('first-run', async ({ page: p }) => {
  await p.goto(BASE); await p.waitForSelector('text=Set up my profile');
  const file = { app: 'rollforge', schema: 1, exportedAt: '2026-01-02T03:04:05.000Z', data: makeHistory(6) };
  await p.setInputFiles('input[type=file]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await p.locator('.sheet .sheet-f .btn.primary').click(); await p.waitForSelector('.nav'); await p.waitForTimeout(400);
  const d = await dump(p); check('a new device can be filled from a backup without setting up a profile', d.sessions.length === 6 && d.profile[0].name === 'Synthetic Tester' && /home/i.test(await p.locator('.nav [aria-current=page]').innerText()), `${d.sessions.length} sessions`);
});

// how each mode breaks indexedDB.open, and what the screen must offer
const BREAK = {
  blocked: () => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { if (!localStorage.getItem('break')) return o.apply(this, a); throw new DOMException('denied (simulated)', 'SecurityError'); }; },
  failing: () => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { if (!localStorage.getItem('break')) return o.apply(this, a); const r = {}; setTimeout(() => { r.error = new DOMException('internal error (simulated)', 'UnknownError'); r.onerror?.({ target: r, preventDefault() {}, stopPropagation() {} }); }, 30); return r; }; },
  hanging: () => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { return localStorage.getItem('break') ? {} : o.apply(this, a); }; },
};
for (const [mode, how] of Object.entries(BREAK)) {
  section(`storage-${mode}`, async (o) => {
    const { page: p } = o; o.expected = /simulated|storage|Dexie|Database/i;
    await seedPage(p, makeHistory(8)); await p.addInitScript(how); await p.evaluate(() => localStorage.setItem('break', '1')); await p.reload();
    await p.waitForSelector('[data-screen="storage-problem"]', { timeout: 9000 });
    const t = await text(p); check(`${mode}: a clear screen, no first-run setup, no raw exception`, !/set up my profile/i.test(t) && !/DOMException|SecurityError|UnknownError/.test(t) && /try again/i.test(t), t.replace(/\s+/g, ' ').slice(0, 170));
    await p.evaluate(() => localStorage.removeItem('break')); await p.getByRole('button', { name: 'Try again' }).click(); await p.waitForSelector('.nav', { timeout: 9000 });
    await p.waitForTimeout(500); check(`${mode}: Try again recovers with the data intact`, (await dump(p)).sessions.length === 8 && !(await p.locator('[data-screen="storage-problem"]').count()));
  });
}

section('storage-full', async (o) => {
  const { page: p } = o; o.expected = /simulated|Quota|DexieError/i; await seedPage(p, makeHistory(8)); await go(p, '#/settings/profile', 500);
  await p.evaluate(() => { const bad = () => { throw new DOMException('Quota exceeded (simulated)', 'QuotaExceededError'); }; IDBObjectStore.prototype.put = bad; IDBObjectStore.prototype.add = bad; });
  await p.locator('.field input').first().fill('Not stored'); await p.click('text=Save changes'); await p.waitForTimeout(400);
  check('a full device says "Not saved" and keeps the typing', /not saved/i.test(await text(p)) && (await p.locator('.field input').first().inputValue()) === 'Not stored');
  await go(p, '#/learn/t/scissor-sweep', 500); await p.locator('[aria-label="Add to favorites"]').click(); await p.waitForTimeout(400); check('a one-tap change that fails says so too', /not saved/i.test(await text(p)));
});

section('narrow', async ({ page: p }) => {
  const LONG = 'https://example.invalid/' + 'averyverylongunbrokenword'.repeat(8); const h = makeHistory(12);
  h.sessions[0].notes = LONG; h.sessions[0].instructor = LONG; h.tournaments[0].name = LONG; h.tournaments[0].notes = LONG; h.matches[0].notes = LONG; h.progress[0].note = LONG; h.profile[0].academy = LONG; h.gamePlans[0].name = LONG;
  await seedPage(p, h);
  for (const w of [320, 360]) {
    await p.setViewportSize({ width: w, height: 700 }); const bad = [];
    for (const r of ['#/home', '#/learn', '#/learn/curriculum', '#/learn/t/' + h.progress[0].techniqueId, '#/train', '#/train/s/' + h.sessions[0].id, '#/progress', '#/compete', '#/compete/t/t-1', '#/compete/sim', '#/compete/timer', '#/settings', '#/settings/profile', '#/settings/data', '#/settings/about']) {
      await go(p, r, 260); const over = await p.evaluate(() => Math.max(...[document.documentElement, document.getElementById('main'), ...document.querySelectorAll('.cp-clockrow')].map((e) => e.scrollWidth - e.clientWidth))); if (over > 0) bad.push(`${r} ${over}px`);
    }
    check(`nothing scrolls sideways at ${w} px, long words included`, !bad.length, bad.join(', '));
  }
}, { viewport: { width: 360, height: 700 } });

await runJobs(2);
await browser.close();

if (!only || only.includes('landscape')) {
  browser = await launch({ webgl: true });
  section('landscape', async ({ page: p }) => {
    await seedPage(p, makeHistory(5));
    await go(p, '#/lab/d/no-such-demo', 700); check('an unknown 3D demo says so', /no such 3d demo/i.test(await text(p)));
    const box = (sel) => p.locator(sel).first().boundingBox();
    for (const [w, h] of [[740, 360], [915, 412]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const r of ['#/lab/d/tech-side-to-mount', '#/learn/t/side-control-to-mount']) {
        await go(p, r, 0); await p.waitForSelector('.player .play', { timeout: 25000 }); await p.waitForTimeout(400);
        const [vp, play, scrub] = [await box('.player-vp'), await box('.player .play'), await box('.player .scrub')];
        const inside = (b) => b && b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 1 && b.y + b.height <= h + 1;
        const over = await p.evaluate(() => { const m = document.getElementById('main'); return m.scrollWidth - m.clientWidth; });
        check(`${r} at ${w}x${h}: 3D view, Play and timeline on one screen`, inside(vp) && inside(play) && inside(scrub) && vp.height >= 180 && over <= 0, `view ${Math.round(vp?.width)}x${Math.round(vp?.height)}, sideways ${over}`);
      }
      await go(p, '#/compete/timer', 500); const [t, s] = [await box('.cp-timer'), await box('[data-testid="timer-main"]')];
      check(`round timer at ${w}x${h}: count and Start on one screen`, t.y >= 0 && t.y + t.height <= h + 1 && s.y + s.height <= h && s.height >= 44, `timer ends at ${Math.round(t.y + t.height)}`);
    }
  }, { viewport: { width: 740, height: 360 } });
  await runJobs(1);
  await browser.close();
}

const failed = rows.filter((r) => !r.ok);
console.log(`\n${rows.length - failed.length}/${rows.length} passed in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(failed.length ? 1 : 0);
