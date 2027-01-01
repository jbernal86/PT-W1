import fs from 'node:fs';
import { launch, newPage, BASE, SHOTS, stageReady, demoOf, saved, handleBox } from './lib.mjs';
const results = []; let failed = 0;
function check(name, ok, detail = '') { results.push({ name, ok: !!ok, detail }); if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); }
async function section(name, fn) { try { await fn(); } catch (e) { check(`[${name}] ran to the end`, false, String(e.message).split('\n').slice(0, 3).join(' / ')); } }
const J = JSON.stringify;
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const noHScroll = (page) => page.evaluate(() => ({ doc: document.documentElement.scrollWidth, main: document.querySelector('.app-main')?.scrollWidth, w: window.innerWidth }));
/** interactive elements smaller than 44 px in either direction (visible ones only) */
const smallTargets = (page, root) => page.evaluate((root) => {
  const out = [];
  for (const el of document.querySelectorAll(`${root} button, ${root} a, ${root} select, ${root} input:not([type=range]):not(.sr-only), ${root} textarea`)) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.pointerEvents === 'none') continue;
    // an input inside a 44 px label/box counts with its box
    const box = el.closest('.ed-num-box, .ed-mini') ?? el;
    const b = box.getBoundingClientRect();
    if (b.height < 43.5 || b.width < 43.5) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')}[${el.getAttribute('data-act') ?? el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 14)}] ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  return [...new Set(out)];
}, root);

const browser = await launch();
const page = await newPage(browser, 390, 844, { touch: true });
const cdp = await page.context().newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
let url = '', d0, d;

await section('list', async () => {
  await page.goto(BASE + '#/lab/editor?q=low');
  await page.waitForSelector('[data-region="builtin-demos"]');
  await page.waitForTimeout(600);
  await shot(page, 'mobile-01-list');
  const s = await noHScroll(page);
  check('mobile list: no horizontal scroll', s.doc <= 390 && s.main <= 390, J(s));
  const small = await smallTargets(page, '[data-screen="editor-list"]');
  check('mobile list: touch targets are at least 44 px', small.length === 0, small.join(' | '));
  await page.locator('[data-builtin="tech-side-to-mount"]').scrollIntoViewIfNeeded();
  await page.tap('[data-builtin="tech-side-to-mount"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  url = page.url();
  d0 = await demoOf(page);
});

await section('layout', async () => {
  const boxes = await page.evaluate(() => Object.fromEntries(['.ed-bar', '.ed-view', '.ed-time', '.ed-insp'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, [Math.round(r.top), Math.round(r.height), Math.round(r.width)]]; })));
  const vh = boxes['.ed-view'][1] / 844;
  check('mobile layout: viewport on top at ~45% height, then timeline, then inspector', boxes['.ed-view'][0] < boxes['.ed-time'][0] && boxes['.ed-time'][0] < boxes['.ed-insp'][0] && vh > 0.36 && vh < 0.48, J(boxes) + ` viewport ${(vh * 100).toFixed(0)}% of 844`);
  const s = await noHScroll(page);
  check('mobile editor: no horizontal scroll', s.doc <= 390 && s.main <= 390, J(s));
  const pageScroll = await page.evaluate(() => ({ main: document.querySelector('.app-main').scrollHeight - document.querySelector('.app-main').clientHeight, doc: document.documentElement.scrollHeight - window.innerHeight }));
  check('mobile editor: the page itself does not scroll (only the inspector panel does)', pageScroll.main <= 0 && pageScroll.doc <= 0, J(pageScroll));
  await page.waitForTimeout(300);
  await shot(page, 'mobile-02-editor-pose');
  const small = await smallTargets(page, '.ed');
  check('mobile editor (Pose tab): touch targets are at least 44 px', small.length === 0, small.join(' | '));
});

await section('touch drag', async () => {
  await page.tap('[data-part="armL"]');
  await page.waitForTimeout(200);
  const before = (await demoOf(page)).keys[0].pose.A.armL.t;
  const hb = await handleBox(page, 'A:armL');
  await touch('touchStart', hb.x, hb.y);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', hb.x + i * 5, hb.y - i * 5); await page.waitForTimeout(30); }
  await page.waitForTimeout(200);
  const mid = await page.evaluate(() => ({ controls: window.__stage.controls.enabled, dragging: document.querySelector('[data-handle="A:armL"]').getAttribute('data-dragging') }));
  await shot(page, 'mobile-03-handle-mid-drag');
  await touch('touchEnd', 0, 0);
  await page.waitForTimeout(200);
  const after = (await demoOf(page)).keys[0].pose.A.armL.t;
  const hbA = await handleBox(page, 'A:armL');
  const cam = await page.evaluate(() => window.__stage.controls.enabled);
  check('touch drag: a finger drag on the hand handle changes the stored target', J(before.p) !== J(after.p) && before.a === after.a, `${J(before)} -> ${J(after)}`);
  check('touch drag: handle followed the finger (±10 px), orbit disabled meanwhile, enabled after', Math.abs(hbA.x - hb.x - 40) < 10 && Math.abs(hbA.y - hb.y + 40) < 10 && mid.controls === false && mid.dragging === 'true' && cam === true, `moved ${(hbA.x - hb.x).toFixed(0)}, ${(hbA.y - hb.y).toFixed(0)}; mid ${J(mid)}`);
  const scrolled = await page.evaluate(() => [window.scrollX, window.scrollY, document.querySelector('.app-main').scrollTop]);
  check('touch drag: the page did not scroll', scrolled.every((v) => v === 0), J(scrolled));
  await page.tap('[data-act="undo"]');
  check('mobile: undo button restores the pose', J((await demoOf(page)).keys[0].pose) === J(d0.keys[0].pose));
});

await section('slider + inspector', async () => {
  await page.tap('[data-part="root"]');
  const num = page.locator('[data-num="root.p.1"] input[type="number"]');
  await num.scrollIntoViewIfNeeded();
  await num.fill('0.3');
  await page.evaluate(() => document.activeElement?.blur?.());
  d = await demoOf(page);
  check('mobile: number input changes the pose', d.keys[0].pose.A.root.p[1] === 0.3);
  await page.waitForTimeout(250);
  await shot(page, 'mobile-04-pose-root-scrolled');
  await page.tap('[data-act="undo"]');
  await page.locator('.ed-insp-body').evaluate((el) => { el.scrollTop = 0; });
});

await section('timeline', async () => {
  const b = await page.locator('.ed-track').boundingBox();
  const ticks = await page.locator('.ed-tick').count();
  const viewDur = (ticks - 1) * 0.5;
  await page.touchscreen.tap(b.x + (1.5 / viewDur) * b.width, b.y + 8);
  await page.waitForTimeout(200);
  const t = await page.evaluate(() => window.__rfEditor.time);
  check('mobile: tapping the ruler scrubs', Math.abs(t - 1.5) < 0.06, `t=${t}`);
  await shot(page, 'mobile-05-between-keys');
  await page.tap('[data-region="keytools"] [data-act="add-key"]');
  d = await demoOf(page);
  check('mobile: add key from the compact key tools', d.keys.length === 8, d.keys.map((k) => k.t).join(', '));
  // retime by touch
  const kb = await page.locator('[data-key="2"]').boundingBox();
  const kx = kb.x + kb.width / 2, ky = kb.y + kb.height / 2;
  await touch('touchStart', kx, ky);
  for (let i = 1; i <= 5; i++) { await touch('touchMove', kx + i * 4, ky); await page.waitForTimeout(30); }
  await touch('touchEnd', 0, 0);
  await page.waitForTimeout(150);
  const d2 = await demoOf(page);
  check('mobile: touch-dragging a key retimes it, order kept', d2.keys[2].t > d.keys[2].t && d2.keys.every((k, i) => i === 0 || k.t > d2.keys[i - 1].t), `${d.keys[2].t} -> ${d2.keys[2].t}`);
  await page.tap('[data-act="speed"]');
  check('mobile: speed button cycles', (await page.evaluate(() => window.__stage.speed)) !== 1, String(await page.evaluate(() => window.__stage.speed)));
  await page.tap('[data-act="speed"]'); await page.tap('[data-act="speed"]');
  await page.tap('[data-act="play"]');
  await page.waitForTimeout(600);
  const playing = await page.evaluate(() => window.__stage.playing);
  await page.tap('[data-act="play"]');
  check('mobile: play / pause button', playing === true && (await page.evaluate(() => window.__stage.playing)) === false);
  await page.tap('[data-key="0"]');
});

await section('tabs', async () => {
  await page.tap('[data-tab="steps"]');
  await page.waitForTimeout(250);
  if ((await page.locator('[data-step="0"] [data-text="cue"]').count()) === 0) await page.tap('[data-step="0"] .ed-step-h');
  await page.fill('[data-step="0"] [data-text="cue"] textarea', 'Mobile cue edit.');
  await page.evaluate(() => document.activeElement?.blur?.());
  check('mobile: step cue edited', (await demoOf(page)).steps[0].cue === 'Mobile cue edit.');
  await page.locator('.ed-insp-body').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(250);
  await shot(page, 'mobile-06-steps');
  let small = await smallTargets(page, '.ed-insp');
  check('mobile Steps tab: touch targets are at least 44 px', small.length === 0, small.join(' | '));
  await page.tap('[data-tab="demo"]');
  await page.waitForTimeout(250);
  await shot(page, 'mobile-07-demo');
  small = await smallTargets(page, '.ed-insp');
  check('mobile Demo tab: touch targets are at least 44 px', small.length === 0, small.join(' | '));
  // break the pose for the checks tab
  await page.tap('[data-tab="pose"]');
  await page.tap('[data-part="armL"]');
  const x = page.locator('[data-num="t.p.1"] input[type="number"]');
  await x.scrollIntoViewIfNeeded();
  await x.fill('1.5');
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.locator('.ed-insp-body').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(300);
  const reach = await page.locator('[data-readout="reach"]').innerText();
  check('mobile: hand target far away shows the live reach indicator', /short/i.test(reach), reach);
  await shot(page, 'mobile-08-pose-broken');
  await page.tap('[data-tab="checks"]');
  await page.waitForFunction(() => document.querySelector('[data-readout="check-state"]')?.textContent === 'Up to date');
  await page.waitForSelector('[data-region="warnings"] .ed-warn[data-sev="error"]');
  await page.waitForTimeout(300);
  await shot(page, 'mobile-09-checks-broken');
  small = await smallTargets(page, '.ed-insp');
  check('mobile Checks tab: touch targets are at least 44 px', small.length === 0, small.join(' | '));
  await page.tap('[data-key="3"]');
  await page.locator('[data-region="warnings"] .ed-warn[data-sev="error"]').first().tap();
  await page.waitForTimeout(200);
  check('mobile: tapping a warning seeks to it', (await page.evaluate(() => window.__rfEditor.time)) === 0);
  await page.tap('[data-act="undo"]');
  const s = await noHScroll(page);
  check('mobile editor: still no horizontal scroll after visiting every tab', s.doc <= 390 && s.main <= 390, J(s));
});

await section('persist + preview', async () => {
  await saved(page);
  const before = await demoOf(page);
  await page.reload();
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  const after = await demoOf(page);
  const diff = Object.keys(before).filter((k) => J(before[k]) !== J(after[k]));
  check('mobile: reload keeps the edits', J(after) === J(before) && before.steps[0].cue === 'Mobile cue edit.' && before.keys.length === 8, `diff in: ${diff.join(',')} cue="${before.steps[0].cue}" keys=${before.keys.length} ` + diff.map((k) => J(before[k]).slice(0, 200) + ' VS ' + J(after[k]).slice(0, 200)).join(' ; ').slice(0, 700));
  await page.tap('[data-act="preview"]');
  await page.waitForSelector('.ed[data-mode="preview"] .player');
  await page.waitForFunction(() => window.__stage?.demo?.steps?.[0]?.cue === 'Mobile cue edit.', null, { timeout: 30000 });
  await stageReady(page);
  await page.waitForTimeout(600);
  await shot(page, 'mobile-10-preview-player');
  const s = await noHScroll(page);
  check('mobile preview: DemoPlayer shows the edited demo, no horizontal scroll', s.doc <= 390 && s.main <= 390 && (await page.locator('.ed-preview').innerText()).includes('Mobile cue edit.'), J(s));
  await page.tap('[data-act="preview"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
});

check('console: no errors during the mobile run', page.errors.length === 0, page.errors.slice(0, 5).join(' || '));
fs.writeFileSync(`${SHOTS}/../mobile-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
