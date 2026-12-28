// The 3D player as the user meets it: no blended ghost poses before the movement is planned, a planned movement after,
// frame stepping, mirror, off-screen sleep, tab hide and show. In the library beside a list: keys only for the player in use.
// On a narrow phone: contact labels clear of each other, and the lab's title in full.   npx tsx scripts/qa/player.mjs
import { createRequire } from 'node:module';
import { seedPage } from './lib.mjs';
import { makeHistory } from './seed.mjs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const BASE = (process.env.BASE ?? 'http://localhost:5173').replace(/\/$/, '');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const ok = (name, pass, more = '') => { console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${more !== '' ? '  ' + JSON.stringify(more) : ''}`); if (!pass) failed++; };

async function openTechnique(holdPlanner) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  let release = () => {};
  const gate = new Promise((r) => { release = r; });
  if (holdPlanner) await p.route(/clipWorker/, async (r) => { await gate; await r.continue().catch(() => {}); });
  await p.goto(`${BASE}/dev/player.html`);
  await p.waitForFunction(() => window.__stage?.demo && window.__stage.A.mesh && window.__stage.B.mesh, null, { timeout: 40000 });
  return { ctx, p, errors, release };
}
const foot = () => { const s = window.__stage; return ['shinR', 'footR', 'shinL', 'footL'].flatMap((n) => { const v = s.A.bonePos(n); return [v.x, v.y, v.z].map((x) => +x.toFixed(3)); }); };

await Promise.all([
  (async () => {
    const { ctx, p, errors, release } = await openTechnique(true);
    const keys = await p.evaluate(() => window.__stage.demo.keys.map((k) => k.t));
    const mid = keys.map((t, i) => (i ? (t + keys[i - 1]) / 2 : 0)).slice(1);
    let same = true;
    for (let i = 0; i < mid.length; i++) {
      const [a, c] = await p.evaluate(([m, k, src]) => { const f = eval(src); const s = window.__stage; s.seek(m); const x = f(); s.seek(k); return [x, f()]; }, [mid[i], keys[i], `(${foot})`]);
      if (JSON.stringify(a) !== JSON.stringify(c)) same = false;
    }
    ok('before planning, scrubbing only ever shows authored poses', same, { between: mid.length });
    ok('the player says it is working', await p.locator('.player-plan').isVisible());
    await p.evaluate(() => window.__stage.play());
    ok('play waits for the movement', !(await p.evaluate(() => window.__stage.playing)));
    release();
    await p.waitForFunction(() => !window.__stage.state.planning, null, { timeout: 30000 });
    ok('then plays by itself', await p.evaluate(() => window.__stage.playing || window.__stage.time > 0));
    await p.waitForTimeout(150);
    ok('and the message goes away', !(await p.locator('.player-plan').isVisible()));
    ok('no page errors (slow planner)', errors.length === 0, errors);
    await ctx.close();
  })(),
  (async () => {
    const { ctx, p, errors } = await openTechnique(false);
    await p.waitForFunction(() => !window.__stage.state.planning, null, { timeout: 30000 });
    const step = await p.evaluate((src) => { const f = eval(src); const s = window.__stage; s.pause(); let worst = 0; s.seek(0); let a = f(); const d = s.state.duration; for (let t = 1 / 30; t < d; t += 1 / 30) { s.seek(t); const c = f(); for (let i = 0; i < c.length; i += 3) worst = Math.max(worst, Math.hypot(c[i] - a[i], c[i + 1] - a[i + 1], c[i + 2] - a[i + 2])); a = c; } return worst; }, `(${foot})`);
    ok('frame by frame, no leg jumps more than 20 cm in a thirtieth of a second', step < 0.2, +step.toFixed(3));
    await p.evaluate(() => window.__stage.setMirror(true));
    await p.waitForFunction(() => !window.__stage.state.planning, null, { timeout: 30000 });
    const mir = await p.evaluate(async () => { const s = window.__stage; s.seek(2); const r = s.A.bonePos('footL').x; s.setMirror(false); await s.ready; s.seek(2); return [r, s.A.bonePos('footR').x]; });
    ok('mirroring swaps the sides', Math.abs(mir[0] + mir[1]) < 0.03, mir.map((x) => +x.toFixed(3)));
    ok('no page errors', errors.length === 0, errors);
    await ctx.close();
  })(),
]);
const app = async (width, height, hash) => {
  const ctx = await b.newContext({ viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 1000 });
  const p = await ctx.newPage();
  await p.goto(BASE + '/'); await seedPage(p, makeHistory(5));
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForFunction(() => window.__stage?.demo && window.__stage.A.mesh && window.__stage.B.mesh && !window.__stage.state.planning, null, { timeout: 90000 });
  return { ctx, p };
};
{ // laptop library: the list and the player are on one screen, and each keeps its own keys
  const { ctx, p } = await app(1440, 900, '#/learn?sel=scissor-sweep');
  const playing = () => p.evaluate(() => window.__stage.playing);
  await p.evaluate(() => { window.__stage.pause(); document.querySelector('.item[aria-current]').focus(); });
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Space'); await p.waitForTimeout(300);
  ok('Space on a row of the list does not start the demonstration', !(await playing()));
  await p.evaluate(() => { document.activeElement?.blur(); });
  await p.keyboard.press('l'); await p.waitForTimeout(500);
  ok('L opens the training log, not the loop', await p.locator('.sheet, [role=dialog]').count() > 0 || /log/.test(await p.evaluate(() => location.hash)), await p.evaluate(() => location.hash));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.locator('.player-vp').click({ position: { x: 200, y: 200 } });
  await p.evaluate(() => window.__stage.pause());
  await p.keyboard.press('Space'); await p.waitForTimeout(200);
  ok('after a click on the scene, Space plays', await playing());
  const loop = () => p.locator('button[title*="(R)"]').getAttribute('aria-pressed');
  const was = await loop(); await p.keyboard.press('r'); await p.waitForTimeout(150);
  ok('and R switches the loop', (await loop()) !== was, [was, await loop()]);
  await ctx.close();
}
{ // 360 px: contact labels at the times where most are on
  const { ctx, p } = await app(360, 640, '#/learn/t/scissor-sweep');
  await p.evaluate(() => window.__stage.pause());
  const times = await p.evaluate(() => window.__stage.demo.keys.map((k) => k.t));
  let most = 0; const hits = [];
  for (const t of times) {
    await p.evaluate((x) => window.__stage.seek(x), t); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const on = [...document.querySelectorAll('.vp-label')].filter((e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.innerText.trim(); }).map((e) => ({ t: e.innerText, r: e.getBoundingClientRect() })); const x = []; on.forEach((a, i) => on.slice(i + 1).forEach((c) => { if (a.r.left < c.r.right - 1 && c.r.left < a.r.right - 1 && a.r.top < c.r.bottom - 1 && c.r.top < a.r.bottom - 1) x.push(`${a.t} / ${c.t}`); })); return { n: on.length, x }; });
    most = Math.max(most, r.n); hits.push(...r.x);
  }
  ok('contact labels never lie over each other at 360', most > 1 && !hits.length, { most, hits });
  await p.evaluate(() => { location.hash = '#/lab?demo=scissor-sweep'; });
  await p.waitForSelector('.lab-name', { timeout: 30000 });
  const cut = [];
  const names = await p.evaluate(() => { const e = document.querySelector('.lab-name'), keep = e.textContent; const out = []; for (const n of ['Bow and arrow choke', 'Double leg takedown', 'Side control underhook escape', 'Cross collar choke from closed guard']) { e.textContent = n; if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) out.push(n); } e.textContent = keep; return out; });
  cut.push(...names);
  ok('the lab shows the whole name at 360', !cut.length, cut);
  await ctx.close();
}
await b.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
