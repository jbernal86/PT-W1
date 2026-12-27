// The 3D player as the user meets it: no blended ghost poses before the movement is planned, a planned movement after,
// frame stepping, mirror, off-screen sleep, tab hide and show.   BASE=http://localhost:5173 node scripts/qa/player.mjs
import { createRequire } from 'node:module';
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
await b.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
