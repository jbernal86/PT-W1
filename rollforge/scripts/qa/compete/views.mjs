// Desktop (1280x800) and landscape phone (844x390) captures, seeded with the data the mobile pass created through the UI.
import { chromium, VIEW, check, eq, watch, go, hash, shot, shotFull, text, tid, summary } from './lib.mjs';
import { readFileSync } from 'node:fs';
const seed = JSON.parse(readFileSync(new URL('./seed.json', import.meta.url), 'utf8'));
const browser = await chromium.launch();

async function open(view, tag, search = '') {
  const ctx = await browser.newContext(VIEW[view]);
  const page = await ctx.newPage();
  watch(page, tag);
  await go(page, '/compete', search);
  await page.evaluate(async (s) => {
    await window.RFDB.tournaments.bulkPut(s.tournaments);
    await window.RFDB.matches.bulkPut(s.matches);
    await window.RFDB.gamePlans.bulkPut(s.gamePlans);
    await window.RFDB.kv.bulkPut(s.kv.filter((r) => r.key.startsWith('compete.checklist.') || r.key === 'compete.sim.notes'));
  }, seed);
  return { ctx, page };
}
const noHScroll = async (page, name) => {
  const o = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: innerWidth, main: document.querySelector('.app-main')?.scrollWidth ?? 0, mainW: document.querySelector('.app-main')?.clientWidth ?? 0 }));
  check(`${name}: no horizontal scrolling`, o.doc <= o.win && o.main <= o.mainW, JSON.stringify(o));
};
/** every enabled button / link in the main area is at least 44 px in one dimension and 36 px in the other */
const tapTargets = async (page, name) => {
  const small = await page.evaluate(() => [...document.querySelectorAll('.app-main button, .app-main a, .app-main select, .app-main input')]
    .filter((el) => el.offsetParent !== null)
    .map((el) => ({ r: el.getBoundingClientRect(), t: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30) }))
    .filter(({ r }) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
    .map(({ r, t }) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  check(`${name}: tap targets ≥ 44 px`, small.length === 0, small.join(' | '));
};

// ------------------------------------------------------------ desktop
{
  const { ctx, page } = await open('desktop', 'desktop');
  await page.evaluate(() => window.RFDB.tournaments.clear().then(() => window.RFDB.matches.clear()));
  await hash(page, '/compete/rules'); await hash(page, '/compete');
  await page.waitForTimeout(300);
  await shot(page, 'd-hub-empty');
  await page.evaluate(async (s) => { await window.RFDB.tournaments.bulkPut(s.tournaments); await window.RFDB.matches.bulkPut(s.matches); }, seed);
  await page.waitForSelector('[data-testid="record"]');
  eq('desktop hub: record from seeded data', await text(page, 'rec-wins'), '2');
  await noHScroll(page, 'desktop hub');
  await shotFull(page, 'd-hub-populated');
  const planned = seed.tournaments.find((t) => t.status === 'planned');
  await hash(page, `/compete/t/${planned.id}`);
  await page.waitForSelector('[data-testid="tournament-name"]');
  await shotFull(page, 'd-tournament-detail');
  await hash(page, `/compete/t/${planned.id}?edit=1`);
  await page.waitForSelector('[data-testid="t-name"]');
  await shotFull(page, 'd-tournament-editor');
  await hash(page, `/compete/t/${planned.id}`);
  await tid(page, 'match-row').first().click();
  await page.waitForSelector('[role="dialog"]');
  await page.waitForTimeout(400);
  await shot(page, 'd-match-sheet');
  await page.keyboard.press('Escape');
  await hash(page, '/compete/rules');
  await shotFull(page, 'd-rules-index');
  await hash(page, '/compete/rules/ibjjf');
  await shot(page, 'd-rules-ibjjf');
  await hash(page, '/compete/rules/adcc');
  await shotFull(page, 'd-rules-adcc-full');
  await hash(page, '/compete/sim');
  await page.waitForSelector('[data-testid="sim-console"]');
  await tid(page, 'sim-clock-main').click();
  await page.waitForTimeout(1100);
  for (const a of ['act-me-takedown', 'act-me-guard-pass', 'act-me-mount', 'act-opp-sweep', 'act-opp-advantage', 'act-opp-penalty']) await tid(page, a).click();
  eq('desktop sim: 2+3+4 = 9', await text(page, 'score-me'), '9');
  await noHScroll(page, 'desktop sim');
  await shot(page, 'd-sim-mid');
  await shotFull(page, 'd-sim-mid-full');
  await tid(page, 'act-opp-submission').click();
  check('desktop sim: opponent submission result text', /^Your opponent wins by submission at \d+:\d\d\.$/.test(await text(page, 'sim-result-reason')), await text(page, 'sim-result-reason'));
  await shotFull(page, 'd-sim-finished-full');
  await tid(page, 'sim-discard').click();
  await hash(page, '/compete/timer');
  await page.waitForSelector('[data-testid="timer"]');
  await shot(page, 'd-timer-ready');
  await tid(page, 'timer-main').click(); await page.waitForTimeout(700);
  await shot(page, 'd-timer-prep');
  await tid(page, 'timer-skip').click(); await page.waitForTimeout(700);
  await shot(page, 'd-timer-roll');
  await tid(page, 'timer-skip').click(); await page.waitForTimeout(700);
  await shot(page, 'd-timer-rest');
  await tid(page, 'timer-full').click(); await page.waitForTimeout(300);
  await shot(page, 'd-timer-rest-full');
  await ctx.close();
}

// ------------------------------------------------------------ landscape phone
{
  const { ctx, page } = await open('landscape', 'landscape');
  await page.waitForSelector('[data-testid="record"]');
  await noHScroll(page, 'landscape hub');
  await hash(page, '/compete/sim');
  await page.waitForSelector('[data-testid="sim-console"]');
  await tid(page, 'sim-clock-main').click();
  await page.waitForTimeout(1100);
  for (const a of ['act-me-takedown', 'act-me-guard-pass', 'act-me-mount', 'act-opp-sweep', 'act-opp-advantage']) await tid(page, a).click();
  eq('landscape sim: 2+3+4 = 9', await text(page, 'score-me'), '9');
  await noHScroll(page, 'landscape sim');
  await page.locator('.app-main').evaluate((el) => el.scrollTo(0, el.querySelector('[data-testid="sim-console"]').offsetTop - 6));
  await page.waitForTimeout(200);
  await shot(page, 'l-sim-mid-page');
  await tid(page, 'sim-full').click();
  await page.waitForTimeout(300);
  const fits = await page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const inside = (sel) => [...document.querySelectorAll(sel)].every((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= vp.h + 0.5 && r.right <= vp.w + 0.5; });
    const pts = document.querySelector('[data-testid="score-me"]');
    return { board: inside('.cp-board'), clock: inside('.cp-clockrow'), status: inside('.cp-status'), end: inside('.cp-end'), font: parseFloat(getComputedStyle(pts).fontSize), ptsH: pts.getBoundingClientRect().height };
  });
  check('landscape full screen: clock, board, status and undo all on screen without scrolling', fits.board && fits.clock && fits.status && fits.end, JSON.stringify(fits));
  check('landscape full screen: score numerals are at least 88 px', fits.font >= 88, `${fits.font}px`);
  await shot(page, 'l-sim-mid-full');
  await tid(page, 'act-me-submission').click();
  await page.waitForTimeout(300);
  const fin = await page.evaluate(() => {
    const b = document.querySelector('.cp-board').getBoundingClientRect();
    const inside = [...document.querySelectorAll('.cp-board .who, .cp-board .cp-pts, .cp-board .cp-minor')].every((el) => { const r = el.getBoundingClientRect(); return r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5; });
    const rv = document.querySelector('[data-testid="sim-review"]').getBoundingClientRect();
    return { inside, reviewOnScreen: rv.bottom <= innerHeight + 0.5, font: parseFloat(getComputedStyle(document.querySelector('[data-testid="score-me"]')).fontSize) };
  });
  check('landscape full screen, finished: score, advantages and penalties stay inside the board; Review result on screen', fin.inside && fin.reviewOnScreen, JSON.stringify(fin));
  await shot(page, 'l-sim-finished-full');
  await tid(page, 'sim-review').click();
  await page.waitForSelector('[data-testid="sim-result"]');
  await tid(page, 'sim-result').scrollIntoViewIfNeeded();
  await shot(page, 'l-sim-finished-page');
  await tid(page, 'sim-discard').click();

  await hash(page, '/compete/timer');
  await page.waitForSelector('[data-testid="timer"]');
  await page.waitForTimeout(3200); // let the toast go
  await shot(page, 'l-timer-ready-page');
  await tid(page, 'timer-full').click();
  await page.waitForTimeout(300);
  await shot(page, 'l-timer-ready-full');
  await tid(page, 'timer-main').click(); await page.waitForTimeout(700);
  await shot(page, 'l-timer-prep-full');
  await tid(page, 'timer-skip').click(); await page.waitForTimeout(700);
  const tf = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="timer-count"]').getBoundingClientRect();
    const all = [...document.querySelectorAll('[data-testid="timer"] button')].every((el) => { const r = el.getBoundingClientRect(); return r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 && r.top >= 0; });
    return { h: Math.round(c.height), w: Math.round(c.width), right: Math.round(c.right), buttonsOnScreen: all };
  });
  check('landscape timer full screen: countdown ≥ 150 px tall and every control on screen', tf.h >= 150 && tf.buttonsOnScreen, JSON.stringify(tf));
  await shot(page, 'l-timer-roll-full');
  await tid(page, 'timer-skip').click(); await page.waitForTimeout(700);
  await shot(page, 'l-timer-rest-full');
  await tid(page, 'timer-full').click();
  await page.locator('.app-main').evaluate((el) => el.scrollTo(0, el.querySelector('[data-testid="timer"]').offsetTop - 6));
  await shot(page, 'l-timer-rest-page');
  await ctx.close();
}

// ------------------------------------------------------------ inside stand-in app chrome (top bar + tab bar)
for (const view of ['mobile', 'landscape']) {
  const { ctx, page } = await open(view, `shell-${view}`, '?shell=1');
  const p = view === 'mobile' ? 'ms' : 'ls';
  await page.waitForSelector('[data-testid="record"]');
  if (view === 'mobile') { await shot(page, 'ms-hub'); await tapTargets(page, 'mobile hub'); }
  await hash(page, '/compete/sim');
  await page.waitForSelector('[data-testid="sim-console"]');
  for (const a of ['act-me-takedown', 'act-opp-guard-pass']) await tid(page, a).click();
  if (view === 'mobile') await tapTargets(page, 'mobile simulator');
  await page.locator('.app-main').evaluate((el) => el.scrollTo(0, el.querySelector('[data-testid="sim-console"]').offsetTop - 6));
  await shot(page, `${p}-sim-page`);
  await tid(page, 'sim-full').click(); await page.waitForTimeout(300);
  const over = await page.evaluate(() => { const r = document.querySelector('[data-testid="sim-console"]').getBoundingClientRect(); const top = document.elementFromPoint(innerWidth / 2, 4); const bottom = document.elementFromPoint(innerWidth / 2, innerHeight - 4); return { full: r.width === innerWidth && r.height === innerHeight, coversTop: !!top?.closest('[data-testid="sim-console"]'), coversBottom: !!bottom?.closest('[data-testid="sim-console"]') }; });
  check(`${view} + app chrome: full-screen scoreboard covers the top bar and tab bar`, over.full && over.coversTop && over.coversBottom, JSON.stringify(over));
  await shot(page, `${p}-sim-full`);
  await tid(page, 'sim-full').click();
  await tid(page, 'sim-new').click(); await tid(page, 'sim-new').click();
  await hash(page, '/compete/timer');
  await page.waitForSelector('[data-testid="timer"]');
  if (view === 'mobile') await tapTargets(page, 'mobile timer');
  await shot(page, `${p}-timer-page`);
  await tid(page, 'timer-full').click(); await tid(page, 'timer-main').click(); await tid(page, 'timer-skip').click(); await page.waitForTimeout(500);
  await shot(page, `${p}-timer-full`);
  if (view === 'mobile') {
    await page.keyboard.press('Escape');
    await tid(page, 'timer-reset').click(); await page.waitForTimeout(600); await tid(page, 'timer-reset').click();
    const planned = seed.tournaments.find((t) => t.status === 'planned');
    await hash(page, `/compete/t/${planned.id}`); await page.waitForSelector('[data-testid="tournament-name"]'); await tapTargets(page, 'mobile tournament detail');
    await hash(page, `/compete/t/${planned.id}?edit=1`); await page.waitForSelector('[data-testid="t-name"]'); await tapTargets(page, 'mobile tournament editor');
    await hash(page, '/compete/rules/ibjjf'); await tapTargets(page, 'mobile ruleset');
    await hash(page, '/compete/rules'); await tapTargets(page, 'mobile rules index');
  }
  await ctx.close();
}

await browser.close();
summary();
