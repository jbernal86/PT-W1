// Contact sheets of a demo from eight views for a human to look at. Numbers passing is not enough.
//   node scripts/qa/motion-views.mjs [idPart] [--every 0.4] [--from 0 --to 5] [--views front,back,...] [--mirror]
// Views: front, back (rear), left, right, top (overhead), iso (diagonal), low (ground level), close (hands of athlete A).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const part = process.argv[2]?.startsWith('--') ? '' : process.argv[2] ?? '';
const every = Number(arg('every', 0.6)), from = Number(arg('from', 0)), to = Number(arg('to', 1e9));
const views = arg('views', 'front,back,left,right,top,iso,low,close').split(',');
const mirror = process.argv.includes('--mirror'), W = 260, H = 220;
const BASE = process.env.BASE ?? 'http://localhost:5173', OUT = 'qa-out/motion';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const list = async () => { const p = await b.newPage(); await p.goto(`${BASE}/lab.html?q=low`); await p.waitForFunction(() => window.RF); const l = await p.evaluate(() => window.RF.demos.map((d) => [d.id, d.keys.at(-1).t])); await p.close(); return l; };
const queue = (await list()).filter(([id]) => id.includes(part));
await Promise.all([0, 1].map(async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const [id, end] = job, times = [];
    for (let t = from; t <= Math.min(to, end) + 1e-6; t += every) times.push(+t.toFixed(2));
    const p = await b.newPage({ viewport: { width: W, height: H } });
    await p.goto(`${BASE}/lab.html?q=low&env=dojo`);
    await p.waitForFunction(() => window.RF); await p.evaluate(() => window.RF.ready);
    const url = await p.evaluate(async ([id, times, views, mirror, W, H]) => {
      const c = new OffscreenCanvas(W * times.length, H * views.length), g = c.getContext('2d'), s = window.RF.stage;
      for (let j = 0; j < times.length; j++) for (let i = 0; i < views.length; i++) {
        await window.RF.show(id, times[j], views[i] === 'close' ? 'iso' : views[i], mirror);
        if (views[i] === 'close') { const h = s.A.bonePos('handR'), k = s.A.bonePos('handL').add(h).multiplyScalar(0.5); s.controls.minDistance = 0.3; s.setCameraPose([k.x + 0.55, k.y + 0.55, k.z + 0.6], [k.x, k.y, k.z]); }
        s.renderNow();
        g.drawImage(s.renderer.domElement, W * j, H * i, W, H);
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${views[i]} ${times[j].toFixed(2)}s`, W * j + 6, H * i + 14);
      }
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
      return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    }, [id, times, views, mirror, W, H]);
    const { writeFileSync } = await import('node:fs');
    const file = `${OUT}/${id}${mirror ? '-mirror' : ''}.jpg`;
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(file, `${times.length} moments x ${views.length} views`);
    await p.close();
  }
}));
await b.close();
