// The 3D player as the user meets it: no blended ghost poses before the movement is planned, a planned movement after,
// frame stepping, mirror, off-screen sleep, tab hide and show. In the library beside a list: keys only for the player in use.
// On a narrow phone: contact labels clear of each other, and the lab's title in full. On phones the study layout: the scene
// gets most of the screen, the tabs give way to Back, the camera and options are reached and left by touch and keys.
//   npx tsx scripts/qa/player.mjs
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
  const lost = [];
  p.on('console', (m) => { if (/WebGL context/i.test(m.text())) lost.push(m.text()); });
  await p.goto(BASE + '/'); await seedPage(p, makeHistory(5));
  await p.evaluate((h) => { location.hash = h; }, hash);
  await p.waitForFunction(() => window.__stage?.demo && window.__stage.A.mesh && window.__stage.B.mesh && !window.__stage.state.planning, null, { timeout: 90000 });
  return { ctx, p, lost };
};
{ // laptop library: the list and the player are on one screen, and each keeps its own keys
  const { ctx, p } = await app(1440, 900, '#/learn?sel=side-control-to-mount');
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
  const { ctx, p } = await app(360, 640, '#/learn/t/americana-from-mount'); // two grips are labelled at once
  await p.evaluate(() => window.__stage.pause());
  const times = await p.evaluate(() => window.__stage.demo.keys.map((k) => k.t));
  let most = 0; const hits = [];
  for (const t of times) {
    await p.evaluate((x) => window.__stage.seek(x), t); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const on = [...document.querySelectorAll('.vp-label')].filter((e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.innerText.trim(); }).map((e) => ({ t: e.innerText, r: e.getBoundingClientRect() })); const x = []; on.forEach((a, i) => on.slice(i + 1).forEach((c) => { if (a.r.left < c.r.right - 1 && c.r.left < a.r.right - 1 && a.r.top < c.r.bottom - 1 && c.r.top < a.r.bottom - 1) x.push(`${a.t} / ${c.t}`); })); return { n: on.length, x }; });
    most = Math.max(most, r.n); hits.push(...r.x);
  }
  ok('contact labels never lie over each other at 360', most > 1 && !hits.length, { most, hits });
  await p.evaluate(() => { location.hash = '#/lab?demo=side-control-to-mount'; });
  await p.waitForSelector('.lab-name', { timeout: 30000 });
  const cut = [];
  const names = await p.evaluate(() => { const e = document.querySelector('.lab-name'), keep = e.textContent; const out = []; for (const n of ['Bow and arrow choke', 'Double leg takedown', 'Side control underhook escape', 'Cross collar choke from closed guard']) { e.textContent = n; if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) out.push(n); } e.textContent = keep; return out; });
  cut.push(...names);
  ok('the lab shows the whole name at 360', !cut.length, cut);
  await ctx.close();
}
// ---------- the study layout on the phones it was drawn for ----------
for (const [w, h] of [[360, 740], [384, 673], [390, 844], [412, 915]]) {
  for (const hash of ['#/lab/d/tech-americana-mount', '#/learn/t/americana-from-mount']) {
    const { ctx, p } = await app(w, h, hash);
    const r = await p.evaluate(() => {
      const vp = document.querySelector('.player-vp').getBoundingClientRect();
      const on = (e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 0.5 && b.left >= 0 && b.right <= innerWidth + 0.5; };
      return {
        share: +((Math.min(vp.bottom, innerHeight) - Math.max(vp.top, 0)) / innerHeight).toFixed(3),
        chrome: !!document.querySelector('.topbar, .nav'),
        back: !!document.querySelector('[data-back], .ph-compact [aria-label^="Back"]'),
        off: [...document.querySelectorAll('.player .transport button, .player-scrubrow button, .player-fabs button, .ph-compact button, .ph-compact a')].filter((e) => !on(e)).map((e) => e.getAttribute('aria-label') || e.innerText),
        small: [...document.querySelectorAll('.player button, .ph-compact button, .ph-compact a')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.width < 43.5 || b.height < 43.5); }).map((e) => e.getAttribute('aria-label') || e.innerText),
        wide: document.getElementById('main').scrollWidth - document.getElementById('main').clientWidth,
      };
    });
    ok(`${hash} at ${w}x${h}: the scene gets at least 55% of the screen and every control is on it`, r.share >= 0.55 && !r.off.length && !r.small.length && r.wide <= 0, r);
    ok(`${hash} at ${w}x${h}: no header or tab bar, and a way back`, !r.chrome && r.back, r);
    await ctx.close();
  }
}
{ // camera panel, taking and resetting the camera, the options sheet, and the tabs coming back on leaving
  const { ctx, p, lost } = await app(390, 844, '#/learn/t/americana-from-mount');
  // the page redraws many times a second while it plays; none of that may cost another WebGL context
  await p.evaluate(() => window.__stage.play()); await p.waitForTimeout(6000);
  ok('playing does not use up WebGL contexts', !lost.length, lost.slice(0, 2));
  await p.evaluate(() => window.__stage.pause());
  await p.getByRole('button', { name: 'Camera angles' }).click(); await p.waitForTimeout(300);
  const inside = await p.evaluate(() => !!document.activeElement?.closest('.player-pop'));
  const views = await p.evaluate(() => [...document.querySelectorAll('.player-pop button')].map((e) => e.innerText.trim().toLowerCase()));
  const want = ['best angle', 'overhead', 'side', 'opposite side', 'attacker', 'defender', 'grip close-up', 'free', 'auto camera', 'reset view'];
  ok('the camera panel takes focus and offers every view', inside && want.every((v) => views.includes(v)), want.filter((v) => !views.includes(v)));
  const seen = [];
  for (const name of ['Overhead', 'Side', 'Opposite side', 'Attacker', 'Defender', 'Grip close-up', 'Best angle']) {
    await p.locator('.player-pop').getByRole('button', { name, exact: true }).click(); await p.waitForTimeout(900);
    seen.push(await p.evaluate(() => window.__stage.camera.position.toArray().map((x) => x.toFixed(1)).join()));
  }
  ok('the views are different places', new Set(seen).size >= 6, seen);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('Escape closes it and focus goes back to its button', await p.evaluate(() => !document.querySelector('.player-pop') && document.activeElement?.getAttribute('aria-label') === 'Camera angles'));
  const box = await p.locator('.viewport canvas').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 90, cy + 10, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
  ok('dragging the scene makes the camera the user\'s own', await p.evaluate(() => window.__stage.state.free));
  await p.evaluate(() => window.__stage.pause()); await p.mouse.dblclick(cx, cy); await p.waitForTimeout(500);
  ok('a double tap resets the view', !(await p.evaluate(() => window.__stage.state.free)));
  await p.getByRole('button', { name: 'Player options' }).first().click(); await p.waitForTimeout(400);
  const sheet = p.getByRole('dialog');
  const offered = (await sheet.innerText()).toLowerCase();
  ok('the options sheet keeps every other control', ['mirror', 'highlights', 'grips', 'arrows', 'skeleton', 'see through', 'replay from the start', 'environment', 'graphics'].every((t) => offered.includes(t)), offered.slice(0, 200));
  const fades = () => p.evaluate(() => [window.__stage.A.fade, window.__stage.B.fade]);
  await sheet.getByRole('button', { name: 'Skeleton' }).click(); await p.waitForTimeout(400);
  const thin = await fades();
  await sheet.getByRole('button', { name: 'Skeleton' }).click(); await p.waitForTimeout(400);
  const full = await fades();
  ok('the skeleton view looks through both bodies and gives them back', thin.every((x) => x < 0.5) && full.every((x) => x === 1), [thin, full]);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // with "Auto camera" off a new step must leave the camera alone
  const still = () => p.waitForFunction(() => !window.__stage.camAnim, null, { timeout: 60000 });
  const where = () => p.evaluate(() => window.__stage.camera.position.toArray().map((x) => x.toFixed(2)).join());
  const auto = async () => { await p.getByRole('button', { name: 'Camera angles' }).click(); await p.getByRole('button', { name: 'Auto camera' }).click(); await p.keyboard.press('Escape'); await p.waitForTimeout(400); await still(); };
  await p.evaluate(() => window.__stage.seek(0));
  await auto();
  const before = await where();
  await p.getByRole('button', { name: 'Next step' }).click(); await p.waitForTimeout(800); await still();
  ok('with the automatic camera off, a new step does not move it', (await where()) === before, [before, await where()]);
  await auto();
  ok('and switched on again it goes to the step', (await where()) !== before, [before, await where()]);
  await p.locator('[data-back], .ph-compact [aria-label^="Back"]').first().click(); await p.waitForTimeout(700);
  ok('leaving brings the tabs back', await p.evaluate(() => !!document.querySelector('.nav') && !!document.querySelector('.topbar')), await p.evaluate(() => location.hash));
  await ctx.close();
}
await b.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
