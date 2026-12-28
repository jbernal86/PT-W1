// Every main screen at every width: overflow, clipped text, small targets, unnamed controls, page errors, axe rules,
// and (optional) comparison with the approved pictures in tests/visual.
//   npx tsx scripts/qa/screens.mjs [--sizes 320,390,1440] [--axe] [--compare | --approve] [--only home,learn]
// Synthetic data, frozen clock, 3D switched off (its look is checked by `npm run qa:motion`), so runs are repeatable.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BASE, ROOT, launch, open, seedPage } from './lib.mjs';
import { makeHistory } from './seed.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const has = (n) => process.argv.includes('--' + n);
const SIZES = { 320: [320, 640], 360: [360, 740], 375: [375, 667], 390: [390, 844], 412: [412, 915], 430: [430, 932], 740: [740, 360], 844: [844, 390], 768: [768, 1024], 1024: [1024, 768], 1440: [1440, 900], 2560: [2560, 1080] };
const sizes = arg('sizes', '320,360,390,430,844,768,1440').split(',');
const SCREENS = { home: '#/home', learn: '#/learn', technique: '#/learn/t/scissor-sweep', plan: '#/learn/curriculum', lab: '#/lab', editor: '#/lab/editor', train: '#/train', log: '#/train/log', review: '#/train/review', game: '#/game', progress: '#/progress', coach: '#/progress/coach', compete: '#/compete', rules: '#/compete/rules', timer: '#/compete/timer', settings: '#/settings',
  sim: '#/compete/sim', rule: '#/compete/rules/ibjjf', event: '#/compete/t/t-1', quiz: '#/train/quiz', plan2: '#/game/gp-1', walk: '#/game/gp-1/play', profile: '#/settings/profile', training: '#/settings/training', athlete: '#/settings/athlete', graphics: '#/settings/graphics', data: '#/settings/data', about: '#/settings/about' };
const only = arg('only')?.split(',');
const VIS = `${ROOT}/tests/visual`, OUT = `${ROOT}/qa-out/screens`;
mkdirSync(VIS, { recursive: true }); mkdirSync(OUT, { recursive: true });
const AXE = has('axe') ? readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') : null;
const NOW = new Date('2026-06-15T18:30:00');
const problems = [], notes = [];
const b = await launch({ webgl: false });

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
  await seedPage(page, makeHistory(60, { now: NOW, belt: 'blue', stripes: 2 }));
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
    await seedPage(o.page, makeHistory(60, { now: NOW, belt: 'blue', stripes: 2 }));
    return { ...o, go: async (h) => { await o.page.evaluate((x) => { location.hash = x; }, h); await o.page.waitForTimeout(600); } };
  };
  { // focus rings, skip link, focus on the heading, one study-plan count
    const { ctx, page, go } = await start(390, 844);
    const FOCUS = { '#/home': ['.btn.primary', '.nav a', '.next a, .next button', '.topbar a, .topbar button', '.hero-custom'], '#/learn': ['.search input', '.chips.scroll > *', '.rail > *', '.item'], '#/learn/t/scissor-sweep': ['.transport .play', '.tools .seg [aria-pressed=false]', '.tools .seg [aria-pressed=true]', '[role=radio]', '.actionbar .btn.primary'], '#/train': ['[role=tab][aria-selected=true]', '[role=tab][aria-selected=false]', '.item'], '#/learn/curriculum': ['.belt-pick button', '.stripe-pick [role=tab]', '[role=checkbox]'], '#/compete/sim': ['.cp-act', '.cp-clockmain', 'select'], '#/settings/training': ['.stepper button', '.chip'] };
    for (const [hash, sels] of Object.entries(FOCUS)) {
      await go(hash);
      for (const s of sels) {
        if (!(await page.locator(s).count())) { bad(`focus: nothing matches ${s} on ${hash}`); continue; }
        const r = await ring(page, s);
        if (r < 0.9) bad(`focus: ${s} on ${hash} has no clear ring (${r.toFixed(2)} of its outline changes)`);
      }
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
    if (!home || home !== plan) bad(`study plan count: Home says ${home}, the plan says ${plan}`);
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
    await go('#/learn/t/scissor-sweep');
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
}
if (!only && !has('no-behaviour')) await behaviour();
const queue = [...sizes];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
await b.close();
for (const n of notes) console.log('note  ' + n);
for (const p of problems.sort()) console.log('FAIL  ' + p);
console.log(`${Object.keys(SCREENS).filter((x) => !only || only.includes(x)).length} screens x ${sizes.length} sizes at ${BASE}: ${problems.length ? problems.length + ' problems' : 'no problems'}`);
process.exit(problems.length ? 1 : 0);
