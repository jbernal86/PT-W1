// User acceptance tests (docs/release/uat.md) against a built app:  BASE=http://localhost:4173 OUT=dir npx tsx scripts/qa/uat.mjs
//   ONLY=U08,U09 runs a subset.
import { launch, open, seedPage, writeTables, dump, BASE } from './lib.mjs';
import { makeHistory, TECHNIQUES } from './seed.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.env.OUT || 'qa-out/uat';
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY?.split(',');
const NOW = new Date('2027-01-01T18:30:00');
const results = [];
const browser = await launch();

async function session({ seed = true, sample = false, vp = { width: 412, height: 915 } } = {}) {
  const s = await open(browser, { viewport: vp });
  await s.page.clock.setSystemTime(NOW);
  if (sample) await s.page.addInitScript(() => { window.claude = { use: async (n) => (n === 'sample' ? async () => ({ text: 'Stand-in coach answer: drill one guard recovery tonight.', truncated: false }) : null) }; });
  if (seed) await seedPage(s.page, makeHistory(24, { now: NOW, belt: 'white', stripes: 2 }));
  else await s.page.goto(BASE);
  return s;
}
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(350); };
const text = (p) => p.evaluate(() => document.body.innerText);
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {});

async function test(id, name, fn, opts) {
  if (ONLY && !ONLY.includes(id)) return;
  let s; const t0 = Date.now();
  try {
    s = await session(opts);
    const note = (await fn(s.page, s)) || '';
    const errors = s.log.errors.filter((e) => !/WebGL|GPU stall|GroupMarker/.test(e));
    if (errors.length) throw new Error('console errors: ' + errors.slice(0, 2).join(' | ').slice(0, 300));
    results.push({ id, name, pass: true, note, s: Math.round((Date.now() - t0) / 1000) });
  } catch (e) {
    if (s) await shot(s.page, `${id}-fail`);
    results.push({ id, name, pass: false, note: String(e.message || e).split('\n')[0].slice(0, 600), s: Math.round((Date.now() - t0) / 1000) });
  } finally { await s?.ctx.close(); }
  const r = results.at(-1);
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} ${r.name}${r.note ? ' :: ' + r.note : ''}`);
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

await test('U01', 'First launch to the app', async (p) => {
  await p.getByRole('button', { name: /set up my profile/i }).click({ timeout: 30000 });
  let taps = 1;
  for (; taps < 12; taps++) {
    const enter = p.getByRole('button', { name: /enter rollforge/i });
    if (await enter.count()) { await enter.click(); break; }
    await p.locator('button.btn.primary').last().click();
    await p.waitForTimeout(400);
  }
  await p.waitForSelector('.nav', { timeout: 30000 });
  await shot(p, 'U01-home');
  return `${taps + 1} taps`;
}, { seed: false });

await test('U02', 'See the moves', async (p) => {
  await go(p, '#/learn');
  const t = await text(p);
  assert(new RegExp(`\\b${TECHNIQUES.length}\\b`).test(t) || /\b\d{2} techniques\b/i.test(t), 'no move count on Moves');
  await p.locator('summary, button').filter({ hasText: /^\s*closed guard/i }).first().click({ timeout: 8000 });
  await p.waitForTimeout(300);
  await shot(p, 'U02-moves');
  // only the moves a person can see count
  assert(await p.locator('a[href*="#/learn/t/"]:visible').count() > 5, 'opening a position shows no moves');
});

await test('U03', 'Find one move', async (p) => {
  await go(p, '#/learn');
  await p.getByRole('searchbox').or(p.getByPlaceholder(/search/i)).first().fill('americana');
  await p.waitForTimeout(500);
  await p.locator('a[href*="#/learn/t/americana"]').first().click();
  await p.waitForTimeout(800);
  await shot(p, 'U03-americana');
  assert(/americana/i.test(await text(p)), 'move did not open');
});

await test('U04', 'What do I work on tonight', async (p) => {
  await go(p, '#/home');
  const card = p.getByRole('region', { name: /today.s focus/i });
  await card.waitFor({ timeout: 15000 });
  const t = (await card.innerText()).replace(/\s+/g, ' ');
  assert(!/game plan|scoring simulator|ruleset|back ?up|set up|customi[sz]e/i.test(t), 'focus is an app chore: ' + t.slice(0, 120));
  return t.slice(0, 100);
});

await test('U05', 'Log a session', async (p) => {
  await go(p, '#/home');
  const before = (await dump(p)).sessions.length;
  await p.locator('.log-btn').click();
  await p.getByRole('button', { name: /save session/i }).click({ timeout: 15000 });
  await p.waitForTimeout(900);
  const after = (await dump(p)).sessions.length;
  assert(after === before + 1, `sessions ${before} -> ${after}`);
  await go(p, '#/train');
  await shot(p, 'U05-journal');
  return '2 taps';
});

await test('U06', 'Mark a missed day', async (p) => {
  await go(p, '#/home');
  await p.getByRole('button', { name: /missed a day|didn.t train|today:/i }).click({ timeout: 15000 });
  const reason = p.getByRole('button', { name: /^(rest|hurt|sick|busy|skipped)\b/i }).first();
  let taps = 2;
  await p.waitForTimeout(400);
  if (!(await reason.count())) {
    // the most recent day with nothing logged: one with training on it offers no day-off reason
    const days = p.getByRole('dialog').locator('button').filter({ hasNotText: /close|session|trained/i });
    for (let i = 0; i < await days.count(); i++) {
      await days.nth(i).click(); await p.waitForTimeout(400); taps = 3;
      if (await reason.count()) break;
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      await p.getByRole('button', { name: /missed a day|didn.t train|today:/i }).click(); await p.waitForTimeout(400);
    }
  }
  await reason.click({ timeout: 8000 });
  await p.waitForTimeout(700);
  assert((await dump(p)).daysOff?.length === 1, 'day off not saved');
  await p.reload(); await p.waitForSelector('.nav');
  assert((await dump(p)).daysOff?.length === 1, 'day off gone after reload');
});

await test('U07', 'Ask the coach', async (p) => {
  // the AI coach exists only in the phone (inside-Claude) build
  // a different address has its own storage, so the made-up history is written there too
  const ai = process.env.BASE_AI || BASE;
  await p.goto(ai);
  await p.waitForFunction(() => /Set up my profile/i.test(document.body.innerText) || document.querySelector('.nav'), null, { timeout: 30000 });
  await writeTables(p, makeHistory(24, { now: NOW, belt: 'white', stripes: 2 }));
  await p.reload();
  await p.waitForSelector('.nav', { timeout: 30000 });
  await go(p, '#/coach');
  await p.getByRole('button', { name: /coach me/i }).click({ timeout: 15000 });
  await p.getByText(/stand-in coach answer/i).waitFor({ timeout: 10000 });
  await shot(p, 'U07-coach');
}, { sample: true });

const FORBIDDEN = /\bdraft(ed)?\b|being corrected|withheld|no 3d animation|coming soon|not yet (reviewed|checked|verified|built|available|confirmed)|not (been )?(instructor )?reviewed|unreviewed|unverified|not confirmed|work in progress|under construction|lorem ipsum|\btodo\b|no (qualified )?instructor has/i;
const ALLOWED = [/No instructor has reviewed the technique text or the animations\./i];

/** Opens folded parts, then returns visible text plus tooltips and labels. */
const readAll = (p) => p.evaluate(async () => {
  for (const d of document.querySelectorAll('details')) d.open = true;
  const folded = [...document.querySelectorAll('main button[aria-expanded="false"], .folds button[aria-expanded="false"]')].filter((b) => !b.getAttribute('aria-haspopup')).slice(0, 40);
  for (const b of folded) b.click();
  await new Promise((r) => setTimeout(r, 60));
  const attrs = [...document.querySelectorAll('[title],[aria-label],[placeholder]')].map((e) => [e.getAttribute('title'), e.getAttribute('aria-label'), e.getAttribute('placeholder')].filter(Boolean).join(' '));
  const links = [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href'));
  return { text: document.body.innerText + '\n' + attrs.join('\n'), links };
});

await test('U08', 'Nothing says unfinished (and U10 crawl)', async (p) => {
  const queue = ['#/home', '#/learn', '#/coach', '#/train', '#/progress', '#/lab', '#/settings', '#/compete', '#/game', '#/learn/positions', '#/learn/curriculum', '#/compete/rules', '#/train/wrong', '#/train/quiz', '#/progress/coach', ...TECHNIQUES.map((t) => '#/learn/t/' + t.id)];
  const seen = new Set(), hits = new Map(), dead = [];
  while (queue.length && seen.size < 420) {
    const h = queue.shift();
    if (seen.has(h)) continue;
    seen.add(h);
    await p.evaluate((x) => { location.hash = x; }, h);
    await p.waitForTimeout(140);
    const { text: t, links } = await readAll(p);
    if (/technique not found|page not found|nothing here(?! goes)|does not exist/i.test(t)) dead.push(h);
    for (const line of t.split('\n')) {
      const m = FORBIDDEN.exec(line);
      if (m && !ALLOWED.some((a) => a.test(line))) { const k = line.trim().slice(0, 110); if (!hits.has(k)) hits.set(k, { first: h, n: 0 }); hits.get(k).n++; }
    }
    for (const l of links) if (!seen.has(l) && !/[?]/.test(l)) queue.push(l);
  }
  writeFileSync(`${OUT}/U08-hits.json`, JSON.stringify({ screens: seen.size, dead, hits: [...hits].map(([line, v]) => ({ line, ...v })) }, null, 1));
  results.push({ id: 'U10', name: 'No dead ends', pass: dead.length === 0, note: dead.length ? dead.slice(0, 5).join(' ') : `${seen.size} screens` });
  assert(hits.size === 0, `${hits.size} distinct phrases on ${seen.size} screens, e.g. ${[...hits.keys()].slice(0, 3).join(' / ')}`);
  return `${seen.size} screens`;
}, { sample: true });

await test('U09', 'Every offered 3D demo works', async (p) => {
  await go(p, '#/lab');
  // wait for the list itself, not a fixed time: a busy machine draws it late
  await p.waitForSelector('a[href^="#/lab/"]', { timeout: 15000 }).catch(() => {});
  const demos = await p.locator('a[href^="#/lab/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
  assert(demos.length > 0, 'no demos listed');
  const bad = [];
  for (const d of demos) {
    await go(p, d);
    try {
      await p.waitForFunction(() => window.__stage && !document.querySelector('.viewport .loader'), null, { timeout: 90000 });
      if (await p.locator('.player-withheld').count()) { bad.push(d + ' covered'); continue; }
      await p.waitForTimeout(500);
      await shot(p, 'U09-' + d.split('/').pop());
    } catch { bad.push(d + ' did not load'); }
  }
  assert(!bad.length, bad.join('; '));
  return `${demos.length} demos`;
});

await test('U11', 'Fits the phone', async (p) => {
  const bad = [];
  for (const w of [320, 390, 430]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const h of ['#/home', '#/learn', '#/coach', '#/train', '#/progress', '#/settings', '#/learn/t/armbar-from-closed-guard', '#/compete', '#/lab']) {
      await go(p, h);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) bad.push(`${h}@${w} +${over}px`);
    }
  }
  assert(!bad.length, bad.join(', '));
});

await test('U12', 'Easy to hit', async (p) => {
  const bad = [];
  for (const h of ['#/home', '#/learn', '#/coach', '#/train', '#/progress']) {
    await go(p, h);
    await p.waitForTimeout(800);
    const small = await p.evaluate(() => [...document.querySelectorAll('button, a.btn, nav a, [role="tab"], input[type="checkbox"], select')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.height < 43.5 || r.width < 43.5) && !e.closest('p, li p, .sr-only, .skip') && !/skip to content/i.test(e.innerText);
    }).map((e) => `${(e.innerText || e.getAttribute('aria-label') || e.className).toString().trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    if (small.length) bad.push(`${h}: ${small.slice(0, 4).join(', ')}`);
  }
  assert(!bad.length, bad.join(' | '));
});

await test('U13', 'Data survives', async (p) => {
  const a = await dump(p);
  await p.reload(); await p.waitForSelector('.nav');
  const b = await dump(p);
  for (const k of Object.keys(a)) if (k !== 'kv') assert((a[k]?.length ?? 0) === (b[k]?.length ?? 0), `${k} changed ${a[k]?.length} -> ${b[k]?.length}`);
  return `${b.sessions.length} sessions`;
});

await test('U14', 'Missed days visible', async (p) => {
  await go(p, '#/progress');
  await p.getByText(/days trained and not trained/i).first().waitFor({ timeout: 10000 });
});

await browser.close();
results.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
console.log(`\nUAT: ${results.filter((r) => r.pass).length} of ${results.length} passed`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
