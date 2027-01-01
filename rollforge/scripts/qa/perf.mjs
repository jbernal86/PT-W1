// Time budgets on an emulated mid-range phone (4x CPU slow-down). Exit code 1 when a budget is broken.
//   npx tsx scripts/qa/perf.mjs                      BASE = dev or preview server
//   PREVIEW=http://localhost:4173 ...                also measures the cold start of a production build (needs `npm run preview`)
//   ONLY=data|stage|cold,...
// This is emulation on a desktop CPU with software rendering: it catches regressions, it does not say how a real phone feels.
// Run it with nothing else busy on the machine.
import { launch, open, seedPage, throttle, save, BASE } from './lib.mjs';
import { makeHistory } from './seed.mjs';
const only = process.env.ONLY?.split(','), want = (s) => !only || only.includes(s);
const PREVIEW = process.env.PREVIEW?.replace(/\/$/, '') + '/';
const rows = [];
const check = (name, value, limit, unit) => { const ok = value !== null && value !== undefined && value <= limit; rows.push({ name, value, limit, unit, ok }); console.log(`${ok ? 'ok  ' : 'OVER'} ${name}: ${value} ${unit} (budget ${limit})`); };

/** ms from an action until a condition holds, and the longest main-thread task in between. */
const timed = (page, act, cond, limit = 30000) => page.evaluate(async ([act, cond, limit]) => {
  const a = new Function(act), c = new Function('return (' + cond + ')');
  let worst = 0; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) worst = Math.max(worst, e.duration); }); po.observe({ entryTypes: ['longtask'] });
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const t0 = performance.now(); a();
  while (!c()) { if (performance.now() - t0 > limit) return { ms: null, worst: null }; await new Promise((r) => requestAnimationFrame(r)); }
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const ms = Math.round(performance.now() - t0); await new Promise((r) => setTimeout(r, 300)); po.disconnect();
  return { ms, worst: Math.round(worst) };
}, [act, cond, limit]);
const type = (v) => `const i=document.querySelector('input[type=search]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'${v}'); i.dispatchEvent(new Event('input',{bubbles:true}));`;
const best = async (n, f) => { let b; for (let i = 0; i < n; i++) { const r = await f(); if (!b || (r.ms !== null && (b.ms === null || r.ms < b.ms))) b = r; } return b; };

async function data() {
  const b = await launch({ webgl: false }), n = 1000;
  const { ctx, page } = await open(b);
  await seedPage(page, makeHistory(n));
  await throttle(page, 4);
  const shown = `document.querySelectorAll('.fl-sess').length > 0 && /${n}|1,000/.test(document.querySelector('[aria-label="Filter by session type"]')?.innerText ?? '')`;
  const journal = await best(3, async () => { await page.evaluate(() => { location.hash = '#/settings'; }); await page.waitForTimeout(700); return timed(page, `location.hash='#/train'`, shown); });
  check(`journal opens with ${n} sessions`, journal.ms, 500, 'ms');
  check('longest task while it opens', journal.worst, 200, 'ms');
  check('elements on that page', await page.evaluate(() => document.querySelectorAll('*').length), 3000, '');
  const key = await best(3, async () => { const r = await timed(page, type('gr'), `/match/.test(document.querySelector('.fl-hint[role=status]')?.textContent ?? '')`); await timed(page, type(''), `!document.querySelector('.fl-hint[role=status]')`); return r; });
  check('one search key', key.ms, 100, 'ms');
  await b.close(); void ctx;
}

async function stage() {
  const b = await launch({ webgl: true });
  const { page, log } = await open(b);
  await seedPage(page, makeHistory(5));
  const ready = () => page.waitForFunction(() => !document.querySelector('.viewport .loader') && !!window.__stage?.A?.mesh && !window.__stage.planning, null, { timeout: 60000 });
  const go = async (h) => { await page.evaluate((h) => { location.hash = h; }, h); await page.waitForTimeout(300); };
  await go('#/lab/d/tech-side-to-mount'); await ready(); await page.waitForTimeout(800);
  const c = await throttle(page, 4);
  const seek = await page.evaluate(() => { const s = window.__stage; s.pause(); let sum = 0; for (let i = 0; i < 1500; i++) { const t = performance.now(); s.seek(((i % 300) / 300) * 6); sum += performance.now() - t; } return +(sum / 1500).toFixed(2); });
  check('pose two athletes', seek, 1, 'ms per frame');
  const frames = (ms) => page.evaluate(async (ms) => { const r = window.__stage.renderer.info.render, f = r.frame; await new Promise((x) => setTimeout(x, ms)); return r.frame - f; }, ms);
  // let what was already queued finish; software rendering at a quarter speed takes a while
  const settle = async () => { for (let i = 0; i < 12 && (await frames(500)) > 0; i++); };
  await page.waitForTimeout(1500); await settle();
  check('frames drawn while paused', await frames(1500), 0, '');
  await page.evaluate(() => { const s = window.__stage; s.seek(0); s.play(); for (const e of [document.scrollingElement, document.querySelector('#main')]) if (e) e.scrollTop = 1e6; document.querySelector('.viewport').style.transform = 'translateY(-4000px)'; /* off screen without stretching a flexible scene */ });
  await settle();
  check('frames drawn while scrolled away', await frames(1500), 0, '');
  await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await c.send('HeapProfiler.enable');
  const heap = async () => { await c.send('HeapProfiler.collectGarbage'); await c.send('HeapProfiler.collectGarbage'); return (await c.send('Runtime.getHeapUsage')).usedSize / 1e6; };
  const visit = async (i) => { await go(i % 2 ? '#/lab/d/tech-americana-mount' : '#/lab/d/tech-side-to-mount'); await ready(); await go('#/settings'); };
  for (let i = 0; i < 4; i++) await visit(i); // warm the caches first
  const h0 = await heap(); for (let i = 0; i < 10; i++) await visit(i);
  check('memory kept after 10 more visits to the 3D player', +((await heap()) - h0).toFixed(1), 2, 'MB');
  check('page errors', log.errors.filter((e) => !/WebGL|GPU stall/i.test(e)).length, 0, '');
  await b.close();
}

async function cold() {
  if (!process.env.PREVIEW) return console.log('skip cold start: set PREVIEW to a production build server');
  const b = await launch({ webgl: false });
  for (const mode of ['first visit', 'returning']) {
    const { ctx, page } = await open(b, mode === 'first visit' ? { serviceWorkers: 'block' } : {});
    if (mode === 'returning') {
      await page.goto(PREVIEW); await page.waitForFunction(() => /set up my profile/i.test(document.body.innerText)); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(2500); await page.goto('about:blank');
    }
    const c = await throttle(page, 4); await c.send('Network.enable');
    await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    let bytes = 0; c.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
    await page.goto(PREVIEW, { waitUntil: 'commit' });
    await page.waitForFunction(() => /set up my profile/i.test(document.body?.innerText ?? ''), null, { timeout: 60000, polling: 50 });
    const t = await page.evaluate(() => Math.round(performance.now()));
    if (mode === 'first visit') { check('first visit on slow 4G', t, 3000, 'ms'); await page.waitForTimeout(1500); check('first visit download', Math.round(bytes / 1000), 480, 'KB'); } else check('returning visit on slow 4G', t, 1000, 'ms');
    await ctx.close();
  }
  await b.close();
}

if (want('data')) await data();
if (want('stage')) await stage();
if (want('cold')) await cold();
save(`perf${only ? '-' + only.join('-') : ''}.json`, { base: BASE, at: new Date().toISOString(), rows });
const over = rows.filter((r) => !r.ok);
console.log(over.length ? `${over.length} over budget: ${over.map((r) => r.name).join('; ')}` : 'All budgets met.');
process.exit(over.length ? 1 : 0);
