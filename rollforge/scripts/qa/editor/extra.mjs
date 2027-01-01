import { launch, newPage, BASE, stageReady, demoOf, handleBox } from './lib.mjs';
const browser = await launch();
const page = await newPage(browser, 1280, 800);
const J = JSON.stringify;
let fail = 0;
const check = (n, ok, d = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
async function drag(key, dx, dy) {
  const hb = await handleBox(page, key);
  await page.mouse.move(hb.x, hb.y); await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(hb.x + (dx * i) / 6, hb.y + (dy * i) / 6); await page.waitForTimeout(25); }
  await page.mouse.up(); await page.waitForTimeout(200);
  const ha = await handleBox(page, key);
  return [ha.x - hb.x, ha.y - hb.y];
}
for (const from of ['pos-mount', 'tech-side-to-mount']) {
  await page.goto(BASE + `#/lab/editor/new?from=${from}&q=low`);
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  const d0 = await demoOf(page);
  await page.click('[data-part="root"]');
  let m = await drag('A:root', 30, -20);
  let d = await demoOf(page);
  const r0 = d0.keys[0].pose.A.root, r1 = d.keys[0].pose.A.root;
  check(`${from}: root handle drag changes root.p, keeps anchor (${r0.a ?? 'world'}) and rotation`, J(r0.p) !== J(r1.p) && r0.a === r1.a && J(r0.r) === J(r1.r), `${J(r0.p)} -> ${J(r1.p)}`);
  check(`${from}: root handle followed the pointer (±10 px)`, Math.abs(m[0] - 30) < 10 && Math.abs(m[1] + 20) < 10, `moved ${m.map((v) => v.toFixed(1))}`);
  await page.click('[data-act="undo"]');
  await page.click('[data-part="legL"]');
  m = await drag('A:legL', -25, -25);
  d = await demoOf(page);
  const l0 = d0.keys[0].pose.A.legL.t, l1 = d.keys[0].pose.A.legL.t;
  check(`${from}: foot handle drag changes legL target, keeps anchor (${l0.a ?? 'world'})`, J(l0.p) !== J(l1.p) && l0.a === l1.a, `${J(l0.p)} -> ${J(l1.p)}`);
  check(`${from}: foot handle followed the pointer (±10 px)`, Math.abs(m[0] + 25) < 10 && Math.abs(m[1] + 25) < 10, `moved ${m.map((v) => v.toFixed(1))}`);
  // athlete B (different owner of the anchor frames)
  await page.click('[data-handle="B:root"]');
  await page.click('[data-part="armR"]');
  m = await drag('B:armR', 20, 30);
  d = await demoOf(page);
  const b0 = d0.keys[0].pose.B.armR.t, b1 = d.keys[0].pose.B.armR.t;
  check(`${from}: athlete B hand handle drag changes the target, keeps anchor (${b0.a ?? 'world'})`, J(b0.p) !== J(b1.p) && b0.a === b1.a, `${J(b0.p)} -> ${J(b1.p)}`);
  check(`${from}: athlete B hand handle followed the pointer (±10 px)`, Math.abs(m[0] - 20) < 10 && Math.abs(m[1] - 30) < 10, `moved ${m.map((v) => v.toFixed(1))}`);
}
// Ctrl+Y redo, Meta+Z undo
await page.evaluate(() => document.activeElement?.blur?.());
const n0 = (await page.evaluate(() => window.__rfEditor.history)).past;
await page.keyboard.press('Meta+z');
const n1 = (await page.evaluate(() => window.__rfEditor.history)).past;
await page.keyboard.press('Control+y');
const n2 = (await page.evaluate(() => window.__rfEditor.history)).past;
check('Cmd+Z undoes and Ctrl+Y redoes', n1 === n0 - 1 && n2 === n0, `${n0} -> ${n1} -> ${n2}`);
check('console: no errors', page.errors.length === 0, page.errors.join(' || '));
await browser.close();
process.exit(fail ? 1 : 0);
