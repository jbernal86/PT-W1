// Renders engine frames headlessly for visual QA.  usage: node scripts/shots.mjs <outDir> <spec>...
// spec: demoId[@time][:cam1,cam2][!mirror]   e.g.  pos-mount:iso,top  tech-scissor@2.5:left
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
import { mkdirSync } from 'node:fs';
const [outDir, ...specs] = process.argv.slice(2);
const W = Number(process.env.W ?? 900), H = Number(process.env.H ?? 700);
const env = process.env.ENV ?? 'forge', q = process.env.Q ?? 'medium';
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:5173/lab.html?env=${env}&q=${q}`);
await page.waitForFunction(() => window.RF, null, { timeout: 60000 });
await page.evaluate(() => window.RF.ready);
const sheet = process.env.SHEET !== '0';
const compose = async (files, out, cols) => {
  const pg = await browser.newPage({ viewport: { width: W * cols, height: H * Math.ceil(files.length / cols) }, deviceScaleFactor: 1 });
  const { readFileSync } = await import('node:fs');
  const imgs = files.map((f) => `<img src="data:image/png;base64,${readFileSync(f).toString('base64')}" style="display:block;width:${W}px;height:${H}px">`).join('');
  await pg.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${W}px);background:#000">${imgs}</body>`);
  await pg.screenshot({ path: out });
  await pg.close();
};
for (const spec of specs) {
  const shotFiles = [];
  const mirror = spec.endsWith('!');
  const [head, cams = 'iso'] = spec.replace(/!$/, '').split(':');
  const [id, ts = '0'] = head.split('@');
  for (const t of ts.split('+')) for (const cam of cams.split(',')) {
    const issues = await page.evaluate(([id, t, cam, mirror]) => window.RF.show(id, Number(t), cam, mirror), [id, t, cam, mirror]);
    const file = `${outDir}/${id}_${t}_${cam}${mirror ? '_m' : ''}.png`;
    await page.screenshot({ path: file });
    shotFiles.push(file);
    console.log(file, issues.length ? JSON.stringify(issues.map((i) => i.athlete + ' ' + i.part + ' ' + i.amount.toFixed(2))) : '');
  }
  if (sheet && shotFiles.length > 1) {
    const out = `${outDir}/sheet_${spec.replace(/[^a-z0-9@.-]/gi, '_')}.png`;
    await compose(shotFiles, out, shotFiles.length > 2 ? 2 : shotFiles.length);
    console.log('sheet', out);
  }
}
await browser.close();
