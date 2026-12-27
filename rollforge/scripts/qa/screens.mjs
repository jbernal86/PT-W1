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
const SCREENS = { home: '#/home', learn: '#/learn', technique: '#/learn/scissor-sweep', plan: '#/learn/curriculum', lab: '#/lab', editor: '#/lab/editor', train: '#/train', log: '#/train/new', review: '#/train/review', game: '#/game', progress: '#/progress', coach: '#/progress/coach', compete: '#/compete', rules: '#/compete/rules', timer: '#/compete/timer', settings: '#/settings' };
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
  const out = { over: document.documentElement.scrollWidth - innerWidth, wide: [], clipped: [], small: [], unnamed: [], h1: document.querySelectorAll('h1').length, title: document.title };
  const scroller = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.closest('svg')) continue;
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
const queue = [...sizes];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
await b.close();
for (const n of notes) console.log('note  ' + n);
for (const p of problems.sort()) console.log('FAIL  ' + p);
console.log(`${Object.keys(SCREENS).filter((x) => !only || only.includes(x)).length} screens x ${sizes.length} sizes at ${BASE}: ${problems.length ? problems.length + ' problems' : 'no problems'}`);
process.exit(problems.length ? 1 : 0);
