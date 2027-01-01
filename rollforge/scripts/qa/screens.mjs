// Every main screen at every width: overflow, clipped text, small targets, unnamed controls, page errors, axe rules,
// and (optional) comparison with the approved pictures in tests/visual.
//   npx tsx scripts/qa/screens.mjs [--sizes 320,390,1440] [--axe] [--compare | --approve] [--only home,learn] [--no-behaviour | --only-behaviour]
// Synthetic data, frozen clock, 3D switched off (its look is checked by `npm run qa:motion`), so runs are repeatable.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BASE, ROOT, launch, open, seedPage } from './lib.mjs';
import { makeHistory } from './seed.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const has = (n) => process.argv.includes('--' + n);
const SIZES = { 320: [320, 640], 360: [360, 740], 375: [375, 667], 390: [390, 844], 412: [412, 915], 430: [430, 932], 740: [740, 360], 844: [844, 390], 768: [768, 1024], 1024: [1024, 768], 1440: [1440, 900], 2560: [2560, 1080] };
const sizes = arg('sizes', '320,360,390,430,844,768,1440').split(',');
const SCREENS = { home: '#/home', learn: '#/learn', coach: '#/coach', technique: '#/learn/t/side-control-to-mount', plan: '#/learn/curriculum', lab: '#/lab', editor: '#/lab/editor', train: '#/train', log: '#/train/log', review: '#/train/review', game: '#/game', progress: '#/progress', coachRules: '#/progress/coach', compete: '#/compete', rules: '#/compete/rules', timer: '#/compete/timer', settings: '#/settings',
  wrong: '#/train/wrong', problem: '#/train/wrong/stuck-side-control', next: '#/train/next', notes: '#/train/notes', collection: '#/train/collections/col-1', session: '#/train/s/s-7-0', positions: '#/learn/positions', position: '#/learn/positions/side-control?side=bottom', mine: '#/game/mine',
  sim: '#/compete/sim', rule: '#/compete/rules/ibjjf', event: '#/compete/t/t-1', quiz: '#/train/quiz', plan2: '#/game/gp-1', walk: '#/game/gp-1/play', profile: '#/settings/profile', training: '#/settings/training', athlete: '#/settings/athlete', graphics: '#/settings/graphics', data: '#/settings/data', about: '#/settings/about' };
const only = arg('only')?.split(',');
const VIS = `${ROOT}/tests/visual`, OUT = `${ROOT}/qa-out/screens`;
mkdirSync(VIS, { recursive: true }); mkdirSync(OUT, { recursive: true });
const AXE = has('axe') ? readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') : null;
const NOW = new Date('2026-06-15T18:30:00');
const problems = [], notes = [];
const b = await launch({ webgl: false });
/** The made-up history, with a few study notes and a collection so those screens are not looked at empty. */
function history() {
  const data = makeHistory(60, { now: NOW, belt: 'blue', stripes: 2 }), t = '2026-06-10T10:00:00';
  const note = (id, kind, text, more) => ({ id, kind, text, status: 'open', createdAt: t, updatedAt: t, ...more });
  data.notes = [
    note('n-q', 'question', 'Where does my near elbow go when they step over?', { position: 'side-control', problemId: 'stuck-side-control' }),
    note('n-b', 'bookmark', 'Watch the hip angle here', { techniqueId: 'scissor-sweep', moment: { demoId: 'tech-side-to-mount', step: 2, time: 4.2 } }),
    note('n-n', 'note', 'Frame first, then move the hips', { position: 'side-control' }),
  ];
  data.collections = [{ id: 'col-1', name: 'Side control week', techniqueIds: ['hip-escape', 'scissor-sweep'], noteIds: ['n-n'], createdAt: t, updatedAt: t }];
  return data;
}

const inspect = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const say = (e) => (e.getAttribute('aria-label') || e.innerText || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 40);
  const out = { over: document.documentElement.scrollWidth - innerWidth, wide: [], clipped: [], small: [], tiny: [], unnamed: [], h1: document.querySelectorAll('h1').length, title: document.title };
  const scroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.closest('svg') || e.closest('.skip-link')) continue;
    const folded = e.closest('details:not([open])'); // laid out by some browsers, but not shown, not focusable and without innerText
    if (folded && !e.closest('summary')) continue;
    if (e.children.length === 0 && e.textContent.trim() && !e.closest('.sr-only') && parseFloat(getComputedStyle(e).fontSize) < 11.99 && !e.closest('.gp-canvas')) out.tiny.push(`${say(e)} ${getComputedStyle(e).fontSize}`);
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.right > innerWidth + 1 && !scroller(e) && s.position !== 'fixed' && !e.closest('.sr-only')) out.wide.push(say(e));
    if (e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && s.overflow === 'hidden' && s.textOverflow !== 'ellipsis' && !e.closest('.sr-only')) out.clipped.push(say(e));
    if (e.matches('button, a[href], input, select, textarea, [role=button], [role=slider]')) {
      const label = e.closest('label') ?? (e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : null);
      const named = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.innerText?.trim() || label || e.title;
      if (!named) out.unnamed.push(e.outerHTML.slice(0, 80));
      if (e.type === 'file') continue; // opened by a visible button
      const t = (label ?? e).getBoundingClientRect(), inline = e.tagName === 'A' && s.display === 'inline';
      if (!inline && !e.disabled && (t.height < 43.5 || t.width < 43.5)) out.small.push(`${say(e)} ${Math.round(t.width)}x${Math.round(t.height)}`);
    }
  }
  return out;
};

/** share of pixels that differ clearly, compared inside a blank page so no image library is needed */
const compare = (page, a, c) => page.evaluate(async ([a, c]) => {
  const load = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const k = new OffscreenCanvas(i.width, i.height).getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height); };
  const [x, y] = [await load(a), await load(c)];
  if (x.width !== y.width || x.height !== y.height) return 1;
  let n = 0;
  for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 60) n++;
  return n / (x.width * x.height);
}, [a, c]);

async function run(size) {
  const [width, height] = SIZES[size] ?? [Number(size), 800];
  const { ctx, page, log } = await open(b, { viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, reducedMotion: 'reduce' });
  await page.clock.setFixedTime(NOW);
  await seedPage(page, history());
  const titles = new Map();
  for (const [name, hash] of Object.entries(SCREENS)) {
    if (only && !only.includes(name)) continue;
    const at = `${name}@${size}`;
    log.errors.length = 0;
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForTimeout(450);
    const r = await page.evaluate(inspect);
    if (r.over > 0 || r.wide.length) problems.push(`${at}  wider than the screen by ${r.over}px: ${[...new Set(r.wide)].slice(0, 3).join(' | ')}`);
    if (r.clipped.length) problems.push(`${at}  text cut off: ${[...new Set(r.clipped)].slice(0, 4).join(' | ')}`);
    if (r.unnamed.length) problems.push(`${at}  control without a name: ${r.unnamed.slice(0, 2).join(' | ')}`);
    if (r.tiny.length) problems.push(`${at}  text under 12px: ${[...new Set(r.tiny)].slice(0, 3).join(' | ')}`);
    if (!/ROLLFORGE/.test(r.title) || (name !== 'home' && titles.get(r.title) && titles.get(r.title) !== name && name !== 'log')) problems.push(`${at}  page title "${r.title}" is missing or the same as on ${titles.get(r.title)}`);
    if (name !== 'log') titles.set(r.title, name);
    if (r.h1 !== 1) problems.push(`${at}  ${r.h1} main headings (want 1)`);
    if (width < 1000 && r.small.length) problems.push(`${at}  ${r.small.length} targets under 44px: ${[...new Set(r.small)].slice(0, 4).join(' | ')}`);
    const errs = log.errors.filter((e) => !/WebGL|THREE/.test(e));
    if (errs.length) problems.push(`${at}  page error: ${errs[0].slice(0, 160)}`);
    if (AXE) {
      await page.evaluate(AXE);
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] })).violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}) ${x.nodes[0].target.join(' ').slice(0, 80)}`));
      for (const x of v) problems.push(`${at}  axe: ${x}`);
    }
    const shot = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    const file = `${name}-${size}.png`;
    writeFileSync(`${OUT}/${file}`, shot);
    if (has('approve')) writeFileSync(`${VIS}/${file}`, shot);
    else if (has('compare')) {
      if (!existsSync(`${VIS}/${file}`)) { notes.push(`${at}  no approved picture yet`); continue; }
      const d = await compare(page, readFileSync(`${VIS}/${file}`).toString('base64'), shot.toString('base64'));
      if (d > 0.004) problems.push(`${at}  looks different from the approved picture: ${(d * 100).toFixed(1)}% of pixels (new: qa-out/screens/${file})`);
    }
  }
  await ctx.close();
}
// ---------- behaviour that has broken before (audit defects D1, D4, D5, D6, D13). Runs once; skip with --no-behaviour ----------
/** Pixels around a control that change clearly (3:1 or more) when it takes keyboard focus, against the length of its outline. */
async function ring(page, sel) {
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  await page.keyboard.press('Shift'); // keyboard mode, so :focus-visible applies
  const box = await el.boundingBox();
  const vp = page.viewportSize(), x = Math.max(0, box.x - 5), y = Math.max(0, box.y - 5);
  const clip = { x, y, width: Math.min(vp.width - x, box.width + 10), height: Math.min(vp.height - y, box.height + 10) };
  await page.evaluate(() => document.activeElement?.blur());
  const off = (await page.screenshot({ clip, animations: 'disabled', caret: 'hide' })).toString('base64');
  await el.focus();
  const on = (await page.screenshot({ clip, animations: 'disabled', caret: 'hide' })).toString('base64');
  const changed = await page.evaluate(async ([a, c]) => {
    const load = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const k = new OffscreenCanvas(i.width, i.height).getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height).data; };
    const lum = (d, i) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]); };
    const [x, y] = [await load(a), await load(c)];
    let n = 0;
    for (let i = 0; i < x.length; i += 4) { const [p, q] = [lum(x, i), lum(y, i)].sort((m, k) => k - m); if ((p + 0.05) / (q + 0.05) >= 3) n++; }
    return n;
  }, [off, on]);
  return changed / (2 * (box.width + box.height));
}
async function behaviour() {
  const bad = (m) => problems.push('behaviour  ' + m);
  const start = async (width, height) => {
    const o = await open(b, { viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, reducedMotion: 'reduce' });
    await o.page.clock.setFixedTime(NOW);
    await seedPage(o.page, history());
    return { ...o, go: async (h) => { await o.page.evaluate((x) => { location.hash = x; }, h); await o.page.waitForTimeout(600); } };
  };
  { // focus rings, skip link, focus on the heading, one study-plan count
    const { ctx, page, go } = await start(390, 844);
    const FOCUS = { '#/home': ['.btn.primary', '.nav a', '.next a, .next button', '.topbar a, .topbar button', '.hero-custom'], '#/learn': ['.search input', '.chips.scroll > *', '.rail > *', '.folds summary'], '#/learn/t/side-control-to-mount': ['.transport .play', '.transport .speed', '.player .cap-step', '[role=radio]', '.actionbar .btn.primary'], '#/train': ['[role=tab][aria-selected=true]', '[role=tab][aria-selected=false]', '.item'], '#/learn/curriculum': ['.belt-pick button', '.stripe-pick [role=tab]', '[role=checkbox]'], '#/compete/sim': ['.cp-act', '.cp-clockmain', 'select'], '#/settings/training': ['.stepper button', '.chip'] };
    for (const [hash, sels] of Object.entries(FOCUS)) {
      await go(hash);
      for (const s of sels) {
        if (!(await page.locator(s).count())) { bad(`focus: nothing matches ${s} on ${hash}`); continue; }
        const r = await ring(page, s);
        if (r < 0.9) bad(`focus: ${s} on ${hash} has no clear ring (${r.toFixed(2)} of its outline changes)`);
      }
    }
    await go('#/learn/t/side-control-to-mount'); // the speeds open from their button; the chosen one and the others both show focus
    await page.locator('.transport .speed').click();
    for (const s of ['.player-speed [aria-pressed=false]', '.player-speed [aria-pressed=true]']) {
      if (!(await page.locator(s).count())) { bad(`focus: nothing matches ${s} in the speed panel`); continue; }
      const r = await ring(page, s);
      if (r < 0.9) bad(`focus: ${s} has no clear ring (${r.toFixed(2)} of its outline changes)`);
    }
    await go('#/train'); // arrow keys move along a row of tabs, take the page with them and keep focus on the tab
    await page.locator('[role=tab][aria-selected=true]').focus();
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
    const tab = await page.evaluate(() => { const e = document.activeElement, id = e?.getAttribute('aria-controls'); return { hash: location.hash, sel: e?.getAttribute('aria-selected'), panel: !!id && document.getElementById(id)?.getAttribute('role') }; });
    if (tab.hash !== '#/train/review' || tab.sel !== 'true' || tab.panel !== 'tabpanel') bad(`tabs: ArrowRight on Journal gives ${JSON.stringify(tab)}`);
    if (await page.locator('[role=tab][aria-pressed]').count()) bad('tabs: a tab also has aria-pressed');
    await go('#/train'); // a journal search is still there after opening a result and coming back
    await page.fill('input[aria-label="Search journal"]', 'mat'); await page.waitForTimeout(300);
    const found = await page.locator('.fl-sess').count();
    if (!found) bad('journal: the search "mat" finds nothing in the made-up data');
    else {
      await page.locator('.fl-sess').first().click(); await page.waitForTimeout(400); await page.goBack(); await page.waitForTimeout(500);
      const q = await page.inputValue('input[aria-label="Search journal"]');
      if (q !== 'mat') bad(`journal: search is "${q}" after coming back from a result`);
    }
    await page.fill('input[aria-label="Search journal"]', '');
    await go('#/home');
    const home = await page.evaluate(() => [...document.querySelectorAll('a')].find((a) => /curriculum/.test(a.hash) && /\d+\s*\/\s*\d+/.test(a.innerText))?.innerText.match(/(\d+)\s*\/\s*(\d+)/)?.slice(1).join('/'));
    await go('#/learn/curriculum');
    const plan = await page.evaluate(() => document.querySelector('[aria-label=Stage]')?.innerText.match(/(\d+)\s*\/\s*(\d+)/)?.slice(1).join('/'));
    // Home no longer carries a study-plan count; where it ever does again, the two must agree
    if (!plan) bad('study plan: the plan shows no count');
    else if (home && home !== plan) bad(`study plan count: Home says ${home}, the plan says ${plan}`);
    if ((await page.evaluate(() => document.activeElement?.tagName)) !== 'H1') bad('focus does not move to the page heading on a new page');
    await page.evaluate(() => { document.activeElement?.blur(); });
    await page.reload(); await page.waitForTimeout(900);
    await page.evaluate(() => { document.activeElement?.blur(); });
    await page.keyboard.press('Tab');
    if (!(await page.evaluate(() => document.activeElement?.classList.contains('skip-link')))) bad('the first Tab stop is not the skip link');
    await page.keyboard.press('Enter');
    if (!(await page.evaluate(() => !!document.activeElement?.closest('#main')))) bad('the skip link does not move focus into the page');
    await ctx.close();
  }
  for (const [w, h] of [[360, 640], [390, 800], [844, 390]]) { // Play is on screen and nothing lies over it, without scrolling
    const { ctx, page, go } = await start(w, h);
    await go('#/learn/t/side-control-to-mount');
    const top = await page.evaluate(() => { const e = document.querySelector('.transport .play'), r = e?.getBoundingClientRect(); return !r ? 'missing' : [0.1, 0.5, 0.9].every((k) => e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height * k))) ? '' : 'covered or off the screen'; });
    if (top) bad(`Play is ${top} at ${w}x${h}`);
    for (const y of [40, 80, 120, 200]) {
      const over = await page.evaluate((y) => { document.getElementById('main').scrollTo(0, y); const e = document.querySelector('.transport .play').getBoundingClientRect(), a = document.querySelector('.actionbar')?.getBoundingClientRect(); return !!a && a.top < e.bottom && a.bottom > e.top && a.left < e.right && a.right > e.left; }, y);
      if (over) bad(`the action bar covers Play at ${w}x${h}, scrolled ${y}px`);
    }
    await ctx.close();
  }
  { // browser text at 200 %: nothing is wider than the phone
    const { ctx, page, go } = await start(390, 844);
    await (await ctx.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    for (const [name, hash] of Object.entries(SCREENS)) {
      await go(hash);
      const r = await page.evaluate(() => ({ root: getComputedStyle(document.documentElement).fontSize, over: document.getElementById('main').scrollWidth - document.getElementById('main').clientWidth }));
      if (r.root !== '32px') { bad(`text size: the root is ${r.root}, so the browser setting is ignored`); break; }
      if (r.over > 0) bad(`${name} is ${r.over}px too wide at 200 % text`);
    }
    await ctx.close();
  }
  // ---------- the second screen review (2026-12-28), one block per fault it found ----------
  for (const [w, h] of [[360, 640], [375, 667], [412, 740], [412, 785], [412, 830], [412, 915]]) { // the player and what follows it: whole or out of sight
    const { ctx, page, go } = await start(w, h);
    await go('#/learn/t/side-control-to-mount'); await page.waitForSelector('.actionbar');
    const cut = await page.evaluate(() => {
      const nav = document.querySelector('.nav').getBoundingClientRect().top, bar = document.querySelector('.actionbar').getBoundingClientRect();
      const out = [];
      if (bar.top < nav - 1 && bar.bottom > nav + 1) out.push('the action bar');
      const end = bar.top < nav - 1 ? bar.top : nav;
      for (const e of document.querySelectorAll('.player .transport, .player .player-scrubrow')) { const r = e.getBoundingClientRect(); if (r.top < end - 1 && r.bottom > end + 1) out.push(`.${e.className}`); }
      return out;
    });
    if (cut.length) bad(`technique page: ${cut.join(' and ')} cut off at ${w}x${h}`);
    await ctx.close();
  }
  { // phone: chosen chip in sight, notes open, Back, paired fields, titles, names in full
    const { ctx, page, go, log } = await start(412, 915);
    await page.evaluate(async () => {
      const db = await new Promise((r) => { const q = indexedDB.open('rollforge'); q.onsuccess = () => r(q.result); });
      await new Promise((r) => { const t = db.transaction(['progress', 'sessions'], 'readwrite');
        t.objectStore('progress').put({ techniqueId: 'half-guard-position', state: 'needs-review', inGame: false, favourite: false, updatedAt: '2026-06-10T10:00:00', reps: 1, lapses: 0, intervalDays: 1, ease: 2.5, due: '2026-06-12' });
        t.objectStore('sessions').put({ id: 'bow', date: '2026-06-14T19:00', type: 'class', attire: 'gi', durationMin: 60, rounds: 3, intensity: 3, feel: 3, techniques: [{ techniqueId: 'bow-and-arrow-choke', outcome: 'drilled', note: '' }], positions: [], subsFor: 0, subsAgainst: 0, notes: '', tags: [], createdAt: '2026-06-14T19:00', updatedAt: '2026-06-14T19:00' }); t.oncomplete = r; }); db.close();
    });
    await go('#/home'); await go('#/learn/t/half-guard-position');
    const chip = await page.evaluate(() => { const r = document.querySelector('[role=radio][aria-checked=true]')?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= innerWidth; });
    if (!chip) bad('technique page: the chosen state is off the screen at 412');
    if (!/Review was due/.test(await page.locator('#main').innerText())) bad('technique page: a review date in the past is not called past');
    await go('#/learn/t/bow-and-arrow-choke');
    const shut = await page.evaluate(() => { const d = [...document.querySelectorAll('details')].find((e) => /notes and history/i.test(e.querySelector('summary')?.innerText ?? '')); return !d ? 'missing' : d.open ? '' : 'shut although there are logs'; });
    if (shut) bad(`technique page: "My notes and history" is ${shut}`);
    for (const [from, name] of [['#/train', 'Journal'], ['#/home', 'Home']]) {
      await go(from); await page.locator('a[href="#/compete/timer"]').first().click({ timeout: 2000 }).catch(async () => { await go('#/compete/timer'); });
      await page.waitForTimeout(500);
      const label = (await page.locator('.ph-back').innerText()).trim();
      if (!new RegExp(name, 'i').test(label)) bad(`round timer: Back says "${label}" after coming from ${name}`);
      await page.locator('.ph-back').click(); await page.waitForTimeout(500);
      const at = await page.evaluate(() => location.hash);
      if (at !== from) bad(`round timer: Back goes to ${at}, not to ${from}`);
    }
    const tops = {};
    for (const hash of ['#/learn', '#/train', '#/progress', '#/lab/editor']) { await go(hash); if (hash !== '#/lab/editor') tops[hash] = await page.evaluate(() => Math.round(document.querySelector('.page h1').getBoundingClientRect().top)); }
    if (Math.max(...Object.values(tops)) - Math.min(...Object.values(tops)) > 1) bad(`page titles start at different heights: ${JSON.stringify(tops)}`);
    for (const hash of ['#/settings/profile', '#/settings/training', '#/settings/athlete', '#/train/log', '#/compete/t/new']) {
      await go(hash);
      const off = await page.evaluate(() => [...document.querySelectorAll('.fl-pair, .cp-two')].flatMap((p) => { const c = [...p.children].map((x) => x.querySelector(':scope > .seg, :scope > .stepper, :scope > .input, :scope > .select')).filter(Boolean).map((x) => x.getBoundingClientRect()); return c.length === 2 && c[0].left !== c[1].left && (Math.abs(c[0].top - c[1].top) > 1 || Math.abs(c[0].height - c[1].height) > 1) ? [p.innerText.replace(/\s+/g, ' ').slice(0, 30)] : []; }));
      if (off.length) bad(`two fields in a row do not line up on ${hash}: ${off.join(' | ')}`);
    }
    const nesting = log.errors.filter((e) => /descendant|hydrat|nest/i.test(e));
    if (nesting.length) bad(`invalid HTML: ${nesting[0].slice(0, 160)}`);
    await ctx.close();
  }
  { // review with nothing tracked: no paragraph inside a paragraph
    const { ctx, page, go, log } = await start(390, 844);
    await page.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('rollforge'); q.onsuccess = () => r(q.result); }); await new Promise((r) => { const t = db.transaction('progress', 'readwrite'); t.objectStore('progress').clear(); t.oncomplete = r; }); db.close(); });
    await go('#/home'); await go('#/train/review');
    if (await page.evaluate(() => !!document.querySelector('p p, p div'))) bad('review: a block inside a paragraph');
    const nesting = log.errors.filter((e) => /descendant|nest/i.test(e));
    if (nesting.length) bad(`review: ${nesting[0].slice(0, 160)}`);
    await ctx.close();
  }
  for (const [w, h] of [[320, 640], [360, 640], [412, 915]]) { // choices that belong together stay in view
    const { ctx, page, go } = await start(w, h);
    await go('#/compete/sim');
    const cut = await page.evaluate(() => [...document.querySelectorAll('[data-testid=sim-setup] select')].filter((s) => { const c = new OffscreenCanvas(9, 9).getContext('2d'), st = getComputedStyle(s); c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; return c.measureText(s.selectedOptions[0].text).width > s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight); }).map((s) => s.selectedOptions[0].text));
    if (cut.length) bad(`simulator: "${cut.join('", "')}" is cut at ${w}`);
    await go('#/settings/athlete');
    const rows = await page.evaluate(() => { const m = {}; for (const e of document.querySelectorAll('.swatches.fit > *')) { const k = Math.round(e.getBoundingClientRect().top); m[k] = (m[k] ?? 0) + 1; } return { n: Object.values(m), sets: document.querySelectorAll('.swatches.fit').length }; });
    if (!rows.sets || (w >= 360 ? rows.n.length !== rows.sets : rows.n.some((n) => n < 3))) bad(`athlete: swatches wrap unevenly at ${w}: ${rows.n}`);
    await ctx.close();
  }
  { // laptop library: typing does not swap the open record, a linked one is in view, no filter is cut
    const { ctx, page, go } = await start(1440, 900);
    await go('#/learn?sel=side-control-to-mount');
    const seen = await page.evaluate(() => { const r = document.querySelector('.item[aria-current]')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; });
    if (!seen) bad('library: the linked technique is not in view in the list at 1440');
    if (await page.evaluate(() => [...document.querySelectorAll('.duo-pane .chips')].some((c) => c.scrollWidth > c.clientWidth + 1))) bad('library: the filter row is cut at 1440');
    const title = () => page.locator('.duo h1, .duo h2.display, .duo .ph-title').last().innerText();
    const was = await title();
    await page.locator('.search input').first().fill('mount'); await page.waitForTimeout(600);
    if ((await title()) !== was) bad(`library: the open record changes from "${was}" to "${await title()}" while searching`);
    const first = (await page.locator('.item .item-t').first().innerText()).trim();
    if (!/^mount$/i.test(first)) bad(`library: "mount" lists "${first}" first`);
    await ctx.close();
  }
  { // delete and undo: a tournament with its matches, a game plan, a demo of your own
    const { ctx, page, go } = await start(390, 844);
    const count = () => page.evaluate(async () => { const db = await new Promise((r) => { const q = indexedDB.open('rollforge'); q.onsuccess = () => r(q.result); }); const n = {}; for (const t of ['tournaments', 'matches', 'gamePlans', 'customDemos', 'kv']) n[t] = await new Promise((r) => { const q = db.transaction(t).objectStore(t).count(); q.onsuccess = () => r(q.result); }); db.close(); return n; });
    const undo = async (what, remove, lost) => {
      const before = await count(); await remove(); await page.waitForTimeout(700); const mid = await count();
      if (!(mid[lost] < before[lost])) bad(`${what}: nothing was deleted`);
      const btn = page.getByRole('button', { name: 'Undo' });
      if (!(await btn.count())) { bad(`${what}: no Undo after deleting`); return; }
      await btn.first().click(); await page.waitForTimeout(600);
      const after = await count();
      if (JSON.stringify(after) !== JSON.stringify(before)) bad(`${what}: Undo gives ${JSON.stringify(after)}, it was ${JSON.stringify(before)}`);
      if (await btn.count()) bad(`${what}: the Undo note stays after it was used`);
    };
    const confirm = () => page.locator('.sheet .btn.danger').click();
    await go('#/compete/t/t-1');
    await undo('tournament', async () => { await page.locator('[data-testid=tournament-delete]').click(); await confirm(); }, 'tournaments');
    await go('#/game');
    await undo('game plan', async () => { await page.locator('.gp-plan button').first().click(); await page.locator('.gp-menu .danger').click(); await page.waitForTimeout(300); await confirm(); }, 'gamePlans');
    await go('#/lab/editor'); await page.locator('[data-builtin]').first().click(); await page.waitForTimeout(1200); await go('#/lab/editor');
    await undo('demo', async () => { await page.locator('[data-demo] [aria-label^="Delete"]').first().click(); await confirm(); }, 'customDemos');
    await ctx.close();
  }
}
if ((!only && !has('no-behaviour')) || has('only-behaviour')) await behaviour();
if (has('only-behaviour')) sizes.length = 0;
const queue = [...sizes];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
await b.close();
for (const n of notes) console.log('note  ' + n);
for (const p of problems.sort()) console.log('FAIL  ' + p);
console.log(`${Object.keys(SCREENS).filter((x) => !only || only.includes(x)).length} screens x ${sizes.length} sizes at ${BASE}: ${problems.length ? problems.length + ' problems' : 'no problems'}`);
process.exit(problems.length ? 1 : 0);
