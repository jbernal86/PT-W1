// Contact sheets of a demo: eight views (front, rear, left, right, overhead, both diagonals, plus attacker and defender eyes)
// and a grip close-up, at chosen moments. A person has to look at these; passing numbers is not enough.
//   node scripts/anim-sheets.mjs <idPart|all> [--out dir] [--times 0,1.2,2.4] [--count 10] [--views front,top,grip] [--env dojo]
//                                            [--mirror] [--size 300x250] [--per-view] [--q low|medium] [--look nogi|gi]
// Needs `npm run dev` (BASE, default http://localhost:5173). Uses the engine harness /lab.html.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const part = process.argv[2] && !process.argv[2].startsWith('--') ? (process.argv[2] === 'all' ? '' : process.argv[2]) : '';
const OUT = arg('out', 'qa-out/sheets');
const views = arg('views', 'front,back,left,right,top,diag,diag2,attacker,defender,grip').split(',');
const times = arg('times') ? arg('times').split(',').map(Number) : null;
const count = Number(arg('count', 10));
const [W, H] = arg('size', '300x250').split('x').map(Number);
const mirror = process.argv.includes('--mirror');
const BASE = process.env.BASE ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (size) => {
  const p = await b.newPage({ viewport: size });
  p.setDefaultTimeout(600000);
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.goto(`${BASE}/lab.html?q=${arg('q', 'low')}&env=${arg('env', 'dojo')}${arg('look') ? '&look=' + arg('look') : ''}`);
  await p.waitForFunction(() => window.RF);
  await p.evaluate(() => window.RF.ready);
  return p;
};
const probe = await open({ width: W, height: H });
const all = await probe.evaluate(() => window.RF.demos.map((d) => ({ id: d.id, end: d.keys.at(-1).t, steps: d.steps.map((s) => [s.from, s.to]) })));
await probe.close();
const queue = all.filter((d) => d.id.includes(part));
const moments = (d) => {
  if (times) return times.filter((t) => t <= d.end + 1e-6);
  if (d.end <= 2.01) return [0];
  // the start and end of every step and the moments between, filled up evenly
  const set = new Set([0, d.end]);
  for (const [f, t] of d.steps) for (const x of [f, (f + t) / 2, t]) set.add(+x.toFixed(2));
  let list = [...set].sort((x, y) => x - y);
  while (list.length > count) {
    // drop the moment that is closest to its neighbour
    let best = 1, gap = Infinity;
    for (let i = 1; i < list.length - 1; i++) if (list[i + 1] - list[i - 1] < gap) { gap = list[i + 1] - list[i - 1]; best = i; }
    list.splice(best, 1);
  }
  return list;
};
const p = await open({ width: W, height: H });
for (const d of queue) {
  const ts = moments(d), solo = d.id === 'tech-hip-escape';
  const vs = solo ? views.filter((v) => v !== 'defender') : views;
  const url = await p.evaluate(async ([id, ts, vs, mirror, W, H]) => {
    const c = new OffscreenCanvas(W * ts.length, H * vs.length), g = c.getContext('2d');
    for (let j = 0; j < ts.length; j++) for (let i = 0; i < vs.length; i++) {
      await window.RF.show(id, ts[j], vs[i], mirror);
      g.drawImage(window.RF.stage.renderer.domElement, W * j, H * i, W, H);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(W * j, H * i, 118, 18);
      g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${vs[i]} ${ts[j].toFixed(2)}s`, W * j + 6, H * i + 13);
      g.strokeStyle = '#000'; g.strokeRect(W * j, H * i, W, H);
    }
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
    return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
  }, [d.id, ts, vs, mirror, W, H]);
  const file = `${OUT}/${d.id}${mirror ? '-mirror' : ''}.jpg`;
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(file, `${ts.length} moments x ${vs.length} views`);
}
await b.close();
