import fs from 'node:fs';
import { launch, newPage, BASE, SHOTS, stageReady, demoOf, saved, handleBox } from './lib.mjs';

const results = [];
let failed = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}
async function section(name, fn) {
  try { await fn(); } catch (e) { check(`[${name}] ran to the end`, false, String(e.message).split('\n').slice(0, 3).join(' / ')); }
}
const close = (a, b, eps) => Math.abs(a - b) <= eps;
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const hist = (page) => page.evaluate(() => window.__rfEditor.history);
const time = (page) => page.evaluate(() => window.__rfEditor.time);
const J = JSON.stringify;
const stageInfo = (page) => page.evaluate(() => {
  const s = window.__stage;
  return { issues: s.issues.map((i) => ({ athlete: i.athlete, part: i.part, amount: i.amount })), controls: s.controls.enabled, cam: s.camera.position.toArray(), playing: s.playing, time: s.time,
    pelvisA: s.A.solved.pos[0].toArray(), handLA: s.A.bonePos('handL').toArray() };
});
async function trackX(page, t) {
  const b = await page.locator('.ed-track').boundingBox();
  const ticks = await page.locator('.ed-tick').count();
  const viewDur = (ticks - 1) * 0.5;
  return { x: b.x + (t / viewDur) * b.width, y: b.y + 8, viewDur, width: b.width };
}
const blurToCanvas = async (page) => { await page.evaluate(() => { document.activeElement?.blur?.(); }); };
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

const browser = await launch();
const page = await newPage(browser, 1280, 800);
let N = 0, I = 0; // keys in the built-in demo, and the place a key added at 1.5 s gets
let url = '', d0, d, CUE = 'Edited cue: collar hand deep, sleeve hand at the wrist.', afterReload, exported, file;

await section('list', async () => {
  await page.goto(BASE + '#/lab/editor?q=low');
  await page.waitForSelector('[data-screen="editor-list"]');
  await page.waitForSelector('[data-region="builtin-demos"]');
  await page.waitForTimeout(600);
  await shot(page, 'desktop-01-list-empty');
  check('list: shows built-in demos and the empty state for custom demos', (await page.locator('[data-builtin]').count()) >= 6 && (await page.locator('.empty').count()) === 1);
});

await section('open copy', async () => {
  await page.click('[data-builtin="tech-side-to-mount"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  url = page.url();
  d0 = await demoOf(page);
  check('open copy: route is /lab/editor/<customId> and the copy has a new id', /#\/lab\/editor\/custom-[a-z0-9]+\?q=low$/.test(url) && d0.id.startsWith('custom-') && d0.name === 'Scissor sweep (copy)', url);
  N = d0.keys.length; I = d0.keys.findIndex((k) => k.t > 1.5);
  check('open copy: all keys, 5 steps, review draft', N > 5 && I > 0 && d0.steps.length === 5 && d0.review === 'draft', `${N} keys`);
  await shot(page, 'desktop-02-editor-pose');
});

await section('slider', async () => {
  await page.click('[data-part="root"]');
  const num = page.locator('[data-num="root.p.0"] input[type="number"]');
  await num.fill('0.25');
  await num.blur();
  d = await demoOf(page);
  let si = await stageInfo(page);
  check('number box: root x typed as 0.25 is stored in key 1', d.keys[0].pose.A.root.p[0] === 0.25, J(d.keys[0].pose.A.root.p));
  check('number box: the stage re-solved (pelvis x = 0.25)', close(si.pelvisA[0], 0.25, 1e-6), String(si.pelvisA[0]));
  const h0 = await hist(page);
  const range = page.locator('[data-num="root.r.0"] input[type="range"]');
  const rb = await range.boundingBox();
  const yaw0 = d.keys[0].pose.A.root.r[0];
  await page.mouse.move(rb.x + rb.width * 0.5, rb.y + rb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(rb.x + rb.width * 0.5 + i * 5, rb.y + rb.height / 2); await page.waitForTimeout(16); }
  await page.mouse.up();
  d = await demoOf(page);
  const h1 = await hist(page);
  check('slider: dragging root yaw changes the stored pose', d.keys[0].pose.A.root.r[0] !== yaw0, `yaw ${yaw0} -> ${d.keys[0].pose.A.root.r[0]}`);
  check('slider: the whole drag is one undo step (coalesced)', h1.past === h0.past + 1, `past ${h0.past} -> ${h1.past}`);
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  d = await demoOf(page);
  check('undo x2 (Ctrl+Z) restores the authored root', J(d.keys[0].pose) === J(d0.keys[0].pose));
});

await section('handle drag', async () => {
  await page.click('[data-part="armL"]');
  await page.waitForTimeout(150);
  const before = await demoOf(page);
  const sBefore = await stageInfo(page);
  const hb = await handleBox(page, 'A:armL');
  const h0 = await hist(page);
  await page.mouse.move(hb.x, hb.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(hb.x + i * 7.5, hb.y - i * 5); await page.waitForTimeout(30); }
  const mid = await stageInfo(page);
  await page.waitForTimeout(200);
  await shot(page, 'desktop-03-handle-mid-drag');
  const midDragging = await page.locator('[data-handle="A:armL"]').getAttribute('data-dragging');
  await page.mouse.up();
  await page.waitForTimeout(200);
  d = await demoOf(page);
  const sAfter = await stageInfo(page);
  const hbAfter = await handleBox(page, 'A:armL');
  const h1 = await hist(page);
  const tB = before.keys[0].pose.A.armL.t, tA = d.keys[0].pose.A.armL.t;
  check('handle drag: stored hand target changed', J(tB.p) !== J(tA.p), `${J(tB)} -> ${J(tA)}`);
  check('handle drag: value written back in the same anchor space', tA.a === tB.a && !!tA.a, `${tB.a} -> ${tA.a}`);
  check('handle drag: orbit controls disabled while dragging, enabled after', mid.controls === false && sAfter.controls === true && midDragging === 'true', `mid=${mid.controls} after=${sAfter.controls} attr=${midDragging}`);
  check('handle drag: camera did not move', J(sBefore.cam) === J(sAfter.cam));
  check('handle drag: the handle followed the pointer (±10 px)', close(hbAfter.x - hb.x, 60, 10) && close(hbAfter.y - hb.y, -40, 10), `moved ${(hbAfter.x - hb.x).toFixed(1)}, ${(hbAfter.y - hb.y).toFixed(1)} px for a 60, -40 px drag`);
  check('handle drag: the solved hand moved in 3D', dist(sAfter.handLA, sBefore.handLA) > 0.03, `hand moved ${(dist(sAfter.handLA, sBefore.handLA) * 100).toFixed(1)} cm`);
  check('handle drag: one undo step for the whole drag', h1.past === h0.past + 1, `past ${h0.past} -> ${h1.past}`);
  check('handle drag: only that target changed', J({ ...d.keys[0].pose.A, armL: 0 }) === J({ ...before.keys[0].pose.A, armL: 0 }) && J(d.keys[0].pose.B) === J(before.keys[0].pose.B) && J(d.keys.slice(1)) === J(before.keys.slice(1)));

  // break the pose: hand far out of reach
  const hadIssue = sAfter.issues.some((i) => i.athlete === 'A' && i.part === 'armL');
  const hb2 = await handleBox(page, 'A:armL');
  await page.mouse.move(hb2.x, hb2.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(hb2.x + i * 30, hb2.y - i * 22); await page.waitForTimeout(20); }
  await page.mouse.up();
  await page.waitForTimeout(250);
  const sBroken = await stageInfo(page);
  const issue = sBroken.issues.find((i) => i.athlete === 'A' && i.part === 'armL');
  const reachTag = await page.locator('[data-readout="reach"]').innerText();
  const hudReach = await page.locator('[data-readout="hud-reach"]').innerText().catch(() => '');
  check('reach: before the far drag the left hand was in reach', !hadIssue);
  check('reach: after dragging far away stage.issues reports A armL', !!issue && issue.amount > 0.15, issue ? `${(issue.amount * 100).toFixed(0)} cm short` : 'no issue');
  check('reach: the live indicator in the inspector updated', /short/i.test(reachTag), reachTag);
  check('reach: viewport HUD shows the out-of-reach count', /out of reach/i.test(hudReach), hudReach);
  await shot(page, 'desktop-04-broken-pose');
});

await section('checks', async () => {
  await page.click('[data-tab="checks"]');
  await page.waitForFunction(() => document.querySelector('[data-readout="check-state"]')?.textContent === 'Up to date');
  await page.waitForSelector('[data-region="warnings"] .ed-warn');
  const warns = await page.locator('[data-region="warnings"] .ed-warn').evaluateAll((els) => els.map((e) => ({ sev: e.dataset.sev, kind: e.dataset.kind, text: e.textContent })));
  const armErr = warns.find((w) => w.sev === 'error' && w.kind === 'reach' && /armL|arm L|left arm|left hand/i.test(w.text));
  check('checks: validateDemo lists a reach error for A left arm', !!armErr, armErr?.text ?? J(warns.slice(0, 4)));
  check('checks: errors are sorted first and the tab shows a badge', warns[0].sev === 'error' && (await page.locator('[data-readout="check-badge"]').count()) === 1, await page.locator('[data-readout="check-counts"]').innerText());
  await shot(page, 'desktop-05-checks-broken');
  await page.click('[data-key="3"]'); // move away first
  await page.click('[data-handle="B:root"]');
  await page.locator('[data-region="warnings"] .ed-warn[data-sev="error"][data-kind="reach"]').first().click();
  await page.waitForTimeout(250);
  const tWarn = await time(page);
  const selOn = await page.locator('[data-handle="A:armL"]').getAttribute('aria-pressed').catch(() => null);
  check('checks: clicking the warning seeks to its time and selects athlete A / arm L', tWarn < 1.2 && selOn === 'true', `t=${tWarn} armL pressed=${selOn}`);
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(600);
  await page.waitForFunction(() => document.querySelector('[data-readout="check-state"]')?.textContent === 'Up to date');
  d = await demoOf(page);
  check('undo x2 after the two drags returns to the authored pose', J(d.keys[0].pose) === J(d0.keys[0].pose));
  const warnsAfter = await page.locator('[data-region="warnings"] .ed-warn').evaluateAll((els) => els.map((e) => e.dataset.sev + ':' + e.textContent));
  check('checks: no reach error remains after undo', !warnsAfter.some((w) => /^error:/.test(w)), warnsAfter.join(' | ').slice(0, 300));
  await shot(page, 'desktop-06-checks-clean');
  await page.click('[data-tab="pose"]');
});

let tNow = 1.5;
await section('keys', async () => {
  const tx = await trackX(page, 1.5);
  await page.mouse.click(tx.x, tx.y);
  await page.waitForTimeout(200);
  tNow = await time(page);
  const keyReadout = await page.locator('[data-readout="key"]').innerText();
  check('scrub: clicking the ruler at 1.5 s moves the playhead between keys', close(tNow, 1.5, 0.03) && /between keys/i.test(keyReadout), `t=${tNow} "${keyReadout}"`);
  check('between keys: the pose controls are read-only and say why', (await page.locator('[data-note="between-keys"]').count()) === 1 && await page.locator('[data-num="t.p.0"] input[type="range"]').isDisabled());
  await shot(page, 'desktop-07-between-keys');
  const sampled = await page.evaluate(() => window.__stage.A.bonePos('pelvis').toArray());
  const hAdd0 = await hist(page);
  await blurToCanvas(page);
  await page.keyboard.press('k');
  await page.waitForTimeout(250);
  d = await demoOf(page);
  const ki = d.keys.findIndex((k) => close(k.t, tNow, 1e-6));
  const newKey = d.keys[ki];
  const keyed = await page.evaluate(() => window.__stage.A.bonePos('pelvis').toArray());
  check('add key (K): a key was added at the playhead', d.keys.length === N + 1 && ki === I, `keys: ${d.keys.map((k) => k.t).join(', ')}`);
  check('add key: the captured pose is clean authored data (no blend artefacts)', !!newKey && !/"(q|blend|b|w)":/.test(J(newKey.pose)));
  // the player settles hands on the drawn sleeve, the edited key shows where they are aimed: compare a joint nothing moves
  check('add key: the new key reproduces the interpolated pose (pelvis within 1 cm)', dist(sampled, keyed) < 0.01, `${(dist(sampled, keyed) * 1000).toFixed(1)} mm`);
  check('add key: the playhead is on the new key and it is editable', new RegExp(`Key ${I + 1} / ${N + 1}`, 'i').test(await page.locator('[data-readout="key"]').innerText()) && !(await page.locator('[data-num="t.p.0"] input[type="range"]').isDisabled()));
  const kb = await page.locator(`[data-key="${I}"]`).boundingBox();
  await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(kb.x + kb.width / 2 + i * 5, kb.y + kb.height / 2); await page.waitForTimeout(20); }
  await shot(page, 'desktop-08-retime-mid-drag');
  await page.mouse.up();
  await page.waitForTimeout(150);
  d = await demoOf(page);
  const hRet = await hist(page);
  const expectT = Math.min(tNow + 30 / (tx.width / tx.viewDur), d0.keys[I].t - 0.05); // no further than the next key
  check('retime: dragging the key 30 px right moved it later by the matching time', close(d.keys[I].t, expectT, 0.051) && d.keys[I].t > tNow, `${tNow} -> ${d.keys[I].t} (expected ≈ ${expectT.toFixed(2)})`);
  check('retime: keys stay in order', d.keys.every((k, i) => i === 0 || k.t > d.keys[i - 1].t));
  check('retime: add + retime are two undo steps', hRet.past === hAdd0.past + 2, `past ${hAdd0.past} -> ${hRet.past}`);
  const kb2 = await page.locator(`[data-key="${I}"]`).boundingBox();
  await page.mouse.move(kb2.x + kb2.width / 2, kb2.y + kb2.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(kb2.x + kb2.width / 2 + i * 60, kb2.y + kb2.height / 2); await page.waitForTimeout(15); }
  await page.mouse.up();
  await page.waitForTimeout(150);
  d = await demoOf(page);
  check('retime: cannot pass the next key (clamped just before it)', close(d.keys[I].t, d0.keys[I].t - 0.05, 1e-6) && d.keys[I + 1].t === d0.keys[I].t, `t=${d.keys[I].t}`);
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  d = await demoOf(page);
  check('undo x2: both retimes undone, key back at the add time', d.keys.length === N + 1 && close(d.keys[I].t, tNow, 1e-6), `t=${d.keys[I].t}`);
  await page.keyboard.press('Control+z');
  d = await demoOf(page);
  check('undo: the added key is removed (demo equals the opened copy)', d.keys.length === N && J(d) === J(d0));
  await page.keyboard.press('Control+Shift+z');
  d = await demoOf(page);
  check('redo (Shift+Ctrl+Z): the key is back', d.keys.length === N + 1 && close(d.keys[I].t, tNow, 1e-6));
  await page.click('[data-act="undo"]');
  check('undo button works too', (await demoOf(page)).keys.length === N);
  await page.click('[data-act="redo"]');
  check('redo button works too', (await demoOf(page)).keys.length === N + 1);
});

await section('key tools', async () => {
  await page.locator(`[data-key="${I}"]`).click();
  await page.selectOption('[data-region="keytools"] [data-act="ease"]', 'hold');
  d = await demoOf(page);
  check('ease: per-key easing stored', d.keys[I].ease === 'hold');
  await page.click('[data-region="keytools"] [data-act="dup-key"]');
  d = await demoOf(page);
  check('duplicate key: a copy lands after the selected key', d.keys.length === N + 2 && J(d.keys[I + 1].pose) === J(d.keys[I].pose) && d.keys[I + 1].t > d.keys[I].t && d.keys[I + 1].t < d.keys[I + 2].t, d.keys.map((k) => k.t).join(', '));
  await blurToCanvas(page);
  await page.keyboard.press('Delete');
  d = await demoOf(page);
  check('Delete key: removes the selected key', d.keys.length === N + 1, d.keys.map((k) => k.t).join(', '));
  await page.locator(`[data-key="${I}"]`).click();
  const poseBeforeMirror = J((await demoOf(page)).keys[I].pose);
  await page.click('[data-region="keytools"] [data-act="mirror-key"]');
  const mirrored = J((await demoOf(page)).keys[I].pose);
  await page.waitForTimeout(300);
  await shot(page, 'desktop-08b-mirrored-key');
  await page.click('[data-region="keytools"] [data-act="mirror-key"]');
  const mirroredTwice = J((await demoOf(page)).keys[I].pose);
  check('mirror: changes the pose; mirroring twice restores it', mirrored !== poseBeforeMirror && mirroredTwice === poseBeforeMirror);
  await page.selectOption('[data-region="keytools"] [data-act="copy-pose"]', '0');
  d = await demoOf(page);
  check('copy pose from another key', J(d.keys[I].pose) === J(d.keys[0].pose));
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  check('undo of copy pose', J((await demoOf(page)).keys[I].pose) === poseBeforeMirror);
});

await section('anchor', async () => {
  await page.locator('[data-key="0"]').click();
  await page.click('[data-part="armR"]');
  await page.waitForTimeout(150);
  const hB = await handleBox(page, 'A:armR');
  const handRBefore = await page.evaluate(() => window.__stage.A.bonePos('handR').toArray());
  const a0 = d0.keys[0].pose.A.armR.t;
  await page.selectOption('[data-sel="t.a"] select', 'world');
  await page.waitForTimeout(200);
  d = await demoOf(page);
  const hA = await handleBox(page, 'A:armR');
  const handRAfter = await page.evaluate(() => window.__stage.A.bonePos('handR').toArray());
  check('anchor change: target re-expressed in world space', (d.keys[0].pose.A.armR.t.a ?? 'world') === 'world' && J(d.keys[0].pose.A.armR.t.p) !== J(a0.p), `${J(a0)} -> ${J(d.keys[0].pose.A.armR.t)}`);
  check('anchor change: the hand stayed where it was (handle ±1 px, hand < 2 mm)', close(hB.x, hA.x, 1) && close(hB.y, hA.y, 1) && dist(handRAfter, handRBefore) < 0.002, `hand moved ${(dist(handRAfter, handRBefore) * 1000).toFixed(2)} mm`);
  await page.selectOption('[data-sel="t.a"] select', a0.a);
  d = await demoOf(page);
  const back = d.keys[0].pose.A.armR.t;
  check(`anchor change: back to ${a0.a} gives the authored offset again (±1 mm)`, back.a === a0.a && back.p.every((v, i) => close(v, a0.p[i], 0.001)), J(back));
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
});

await section('selection', async () => {
  await page.click('[data-handle="B:root"]');
  check('viewport: clicking the other athlete’s marker selects athlete B', (await page.locator('[data-handle="B:armL"]').count()) === 1 && (await page.locator('[role="group"][aria-label="Athlete"] button[aria-pressed="true"]').innerText()) === 'B');
  await page.click('[data-handle="B:legL"]');
  check('viewport: clicking a limb handle selects that part', (await page.locator('[data-part="legL"]').getAttribute('aria-pressed')) === 'true');
  await page.selectOption('[data-sel="foot"] select', 'ball');
  d = await demoOf(page);
  check('inspector: foot mode stored for B legL', d.keys[0].pose.B.legL.foot === 'ball');
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.click('[data-handle="A:root"]');
});

await section('playback', async () => {
  await blurToCanvas(page);
  await page.keyboard.press(' ');
  // an edited movement is planned again first
  await page.waitForFunction(() => window.__stage.playing, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(700);
  const playing1 = await stageInfo(page);
  const handlesGone = (await page.locator('[data-handle="A:armL"]').count()) === 0 || await page.locator('[data-handle="A:armL"]').isHidden();
  await shot(page, 'desktop-09-playing');
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  const playing2 = await stageInfo(page);
  check('space: starts playback (time advances, handles hidden)', playing1.playing === true && playing1.time > 0.05 && handlesGone, `t=${playing1.time.toFixed(2)} handlesGone=${handlesGone}`);
  check('space: pauses again', playing2.playing === false);
  await page.click('[data-speed="0.25"]');
  check('speed: 0.25× is applied to the stage', (await page.evaluate(() => window.__stage.speed)) === 0.25);
  await page.click('[data-speed="1"]');
  await page.locator('[data-key="0"]').click();
});

await section('steps', async () => {
  await page.click('[data-tab="steps"]');
  if ((await page.locator('[data-step="0"] [data-text="cue"]').count()) === 0) await page.click('[data-step="0"] .ed-step-h');
  await page.fill('[data-step="0"] [data-text="cue"] textarea, [data-step="0"] [data-text="cue"] input', CUE);
  await blurToCanvas(page);
  d = await demoOf(page);
  check('steps: cue edited', d.steps[0].cue === CUE);
  const g0 = d.steps[0].grips?.length ?? 0;
  await page.click('[data-step="0"] [data-act="add-arrow"]');
  await page.click('[data-step="0"] [data-act="add-contact"]');
  await page.click('[data-step="0"] [data-act="add-grip"]');
  d = await demoOf(page);
  check('steps: arrow, contact marker and grip label added', d.steps[0].arrows?.length === 1 && d.steps[0].contacts?.length === 1 && d.steps[0].grips?.length === g0 + 1);
  await page.waitForTimeout(200);
  const overlay = await page.evaluate(() => window.__stage.labels.map((l) => l.text));
  check('steps: the stage shows the new overlays for the current step', overlay.includes('Pressure') && overlay.includes('Grip'), overlay.join(', '));
  await page.selectOption('[data-step="0"] [data-sel="camera"]', 'top');
  await page.click('[data-step="0"] [data-act="capture-camera"]');
  d = await demoOf(page);
  check('steps: "capture camera" stores a preset nearest the viewport camera', typeof d.steps[0].camera === 'string' && d.steps[0].camera !== 'top', String(d.steps[0].camera));
  await page.waitForTimeout(300);
  await shot(page, 'desktop-10-steps');
  const toBefore = d.steps[0].to;
  const toOpts = await page.locator('[data-step="0"] [data-sel="to"] option').evaluateAll((o) => o.map((x) => x.value));
  await page.selectOption('[data-step="0"] [data-sel="to"]', toOpts.find((v) => Number(v) > toBefore));
  d = await demoOf(page);
  check('steps: "to" snaps to a keyframe time and the next step follows', d.keys.some((k) => k.t === d.steps[0].to) && d.steps[0].to !== toBefore && d.steps[1].from === d.steps[0].to, `to ${toBefore} -> ${d.steps[0].to}, next from ${d.steps[1].from}`);
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.click('[data-step="0"] [data-act="step-down"]');
  d = await demoOf(page);
  check('steps: reorder swaps content, time slots stay', d.steps[1].cue === CUE && d.steps[0].title === d0.steps[1].title && d.steps[0].from === 0 && d.steps[1].from === d0.steps[1].from);
  if ((await page.locator('[data-step="1"] [data-act="step-up"]').count()) === 0) await page.click('[data-step="1"] .ed-step-h');
  await page.click('[data-step="1"] [data-act="step-up"]');
  d = await demoOf(page);
  check('steps: move back up', d.steps[0].cue === CUE);
  const nSteps = d.steps.length;
  await page.click('[data-act="add-step"]');
  d = await demoOf(page);
  check('steps: add step', d.steps.length === nSteps + 1, d.steps.map((s) => `${s.from}-${s.to}`).join(' '));
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  d = await demoOf(page);
  check('steps: undo add step', d.steps.length === nSteps);
  // delete the last step and undo
  const last = nSteps - 1;
  if ((await page.locator(`[data-step="${last}"] [data-act="del-step"]`).count()) === 0) await page.click(`[data-step="${last}"] .ed-step-h`);
  await page.click(`[data-step="${last}"] [data-act="del-step"]`);
  d = await demoOf(page);
  check('steps: delete step', d.steps.length === nSteps - 1);
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  check('steps: undo delete', (await demoOf(page)).steps.length === nSteps);
});

await section('demo tab', async () => {
  await page.click('[data-tab="demo"]');
  await page.fill('[data-text="name"] input', 'Scissor sweep — test edit');
  await page.fill('[data-text="notes"] textarea', 'Ask about the collar grip depth.');
  await blurToCanvas(page);
  d = await demoOf(page);
  const reviewNote = await page.locator('[data-note="review"]').innerText();
  check('demo tab: name and notes stored, review stays draft', d.name === 'Scissor sweep — test edit' && d.notes === 'Ask about the collar grip depth.' && d.review === 'draft');
  check('demo tab: says "Authored locally — not instructor reviewed"', /Authored locally — not instructor reviewed/.test(reviewNote));
  const opts = await page.locator('[data-sel="techniqueId"] select option').count();
  const val = await page.locator('[data-sel="techniqueId"] select').inputValue();
  check('demo tab: linked technique is a select of the encyclopedia TECHNIQUES with the demo’s link chosen', opts > 60 && val === 'scissor-sweep', `${opts} options, value "${val}"`);
  await shot(page, 'desktop-11-demo');
});

await section('pose library', async () => {
  await page.click('[data-tab="pose"]');
  await page.locator('[data-key="0"]').click();
  await page.fill('[data-region="pose-save"] input', 'Closed guard grips');
  await page.click('[data-act="save-pose"]');
  await page.waitForSelector('[data-region="pose-library"] .ed-item');
  const lib = await page.evaluate(async () => { const r = indexedDB.open('rollforge'); const db = await new Promise((res) => { r.onsuccess = () => res(r.result); }); const q = db.transaction('kv').objectStore('kv').get('editor.poseLibrary'); return new Promise((res) => { q.onsuccess = () => res(q.result); }); });
  const list = lib?.value ?? lib;
  check('pose library: pose saved to IndexedDB (kv editor.poseLibrary)', Array.isArray(list) && list[0]?.name === 'Closed guard grips' && J(list[0].pose) === J((await demoOf(page)).keys[0].pose), J(lib).slice(0, 120));
  await page.locator('[data-key="3"]').click();
  await page.locator('[data-region="pose-library"] .ed-item', { hasText: 'Closed guard grips' }).getByText('Apply').click();
  d = await demoOf(page);
  check('pose library: applying a saved pose replaces the current key’s pose', J(d.keys[3].pose) === J(d.keys[0].pose));
  await blurToCanvas(page);
  await page.keyboard.press('Control+z');
  await page.locator('.ed-insp-body').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(200);
  await shot(page, 'desktop-12-pose-library');
  await page.locator('.ed-insp-body').evaluate((el) => { el.scrollTop = 0; });
});

await section('persist', async () => {
  await saved(page);
  check('autosave: the indicator reaches "Saved"', /saved/i.test(await page.locator('.ed-save').innerText()));
  const beforeReload = await demoOf(page);
  await page.reload();
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  afterReload = await demoOf(page);
  check('reload: every edit persisted (deep-equal to the state before reload)', J(afterReload) === J(beforeReload));
  check('reload: the edited cue, name, added key and overlays are there', afterReload.steps[0].cue === CUE && afterReload.name === 'Scissor sweep — test edit' && afterReload.keys.length === N + 1 && afterReload.steps[0].arrows?.length === 1);
  // an edit followed immediately by a hard reload (inside the autosave delay)
  await page.click('[data-tab="demo"]');
  await page.fill('[data-text="notes"] textarea', 'Ask about the collar grip depth. Typed right before reload.');
  const stateAtReload = await page.locator('.ed-save').getAttribute('data-save-state');
  await page.reload();
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  const quick = await demoOf(page);
  check('reload inside the autosave delay: the last edit is not lost', quick.notes === 'Ask about the collar grip depth. Typed right before reload.' && stateAtReload !== 'saved', `indicator at reload: ${stateAtReload}; notes after: "${quick.notes}"`);
  await page.click('[data-tab="demo"]');
  await page.fill('[data-text="notes"] textarea', 'Ask about the collar grip depth.');
  await blurToCanvas(page);
  await saved(page);
  check('reload: after that the demo equals the earlier state again', J(await demoOf(page)) === J(afterReload));
  await page.click('[data-tab="pose"]');
  check('reload: the pose library is still there', (await page.locator('[data-region="pose-library"] .ed-item').count()) === 1);
});

await section('export/import', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="export-bar"]')]);
  file = `${SHOTS}/../export.json`;
  await dl.saveAs(file);
  exported = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('export: file is exactly the TechniqueDemo being edited', J(exported) === J(afterReload) && dl.suggestedFilename().endsWith('.json'), dl.suggestedFilename());
  check('export: top-level keys are TechniqueDemo fields only, review draft', Object.keys(exported).every((k) => ['id', 'name', 'techniqueId', 'kind', 'attire', 'roles', 'keys', 'steps', 'camera', 'solo', 'review', 'reviewedBy', 'notes'].includes(k)) && exported.review === 'draft', Object.keys(exported).join(','));
  await page.click('.ed-bar a.icon-btn');
  await page.waitForSelector('[data-screen="editor-list"]');
  await page.waitForSelector('[data-region="custom-demos"] [data-demo]');
  const countBefore = await page.locator('[data-region="custom-demos"] [data-demo]').count();
  await page.setInputFiles('[data-input="import"]', file);
  await page.waitForSelector('[data-note="import-ok"]');
  await page.waitForFunction((n) => document.querySelectorAll('[data-region="custom-demos"] [data-demo]').length === n + 1, countBefore);
  const rows = await page.evaluate(async () => { const r = indexedDB.open('rollforge'); const db = await new Promise((res) => { r.onsuccess = () => res(r.result); }); const q = db.transaction('customDemos').objectStore('customDemos').getAll(); return new Promise((res) => { q.onsuccess = () => res(q.result); }); });
  const imported = rows.find((r) => r.id !== exported.id && r.demo.name === exported.name);
  check('import: the exported file is accepted and stored as a new custom demo', !!imported && imported.id === imported.demo.id && imported.id.startsWith('custom-'));
  check('import: round trip is lossless (deep-equal apart from the new id)', !!imported && J({ ...imported.demo, id: exported.id }) === J(exported));
  await shot(page, 'desktop-13-list-after-import');
  const badJson = `${SHOTS}/../bad-syntax.json`;
  fs.writeFileSync(badJson, '{ "id": "x", "keys": [ ');
  await page.setInputFiles('[data-input="import"]', badJson);
  await page.waitForSelector('[data-note="import-error"]');
  const e1 = await page.locator('[data-note="import-error"]').innerText();
  check('import: invalid JSON is rejected with a clear message', /JSON/i.test(e1) && /Nothing was changed/.test(e1), e1.replace(/\n/g, ' '));
  const badShape = `${SHOTS}/../bad-shape.json`;
  const broken = JSON.parse(J(exported));
  broken.keys[2].t = 0.1; delete broken.keys[0].pose.A.legR; broken.keys[1].pose.B.armL.t = { a: 'opp:nowhere', p: [0, 0] };
  fs.writeFileSync(badShape, J(broken));
  await page.setInputFiles('[data-input="import"]', badShape);
  await page.waitForFunction(() => /bad-shape/.test(document.querySelector('[data-note="import-error"]')?.textContent ?? ''));
  const e2 = await page.locator('[data-note="import-error"]').innerText();
  check('import: malformed demo is rejected and says what is wrong (key order, missing limb, bad target)', /legR/.test(e2) && /armL/.test(e2) && /keys\[2\]|order|after/i.test(e2), e2.replace(/\n/g, ' | '));
  check('import: rejected files add nothing', (await page.locator('[data-region="custom-demos"] [data-demo]').count()) === countBefore + 1);
  await page.locator('[data-note="import-error"]').scrollIntoViewIfNeeded();
  await shot(page, 'desktop-14-import-error');

  const row = page.locator(`[data-demo="${imported.id}"]`);
  await row.locator('[data-act="rename"]').click();
  await page.fill('.sheet input', 'Imported sweep');
  await page.waitForTimeout(250);
  await shot(page, 'desktop-14b-rename-sheet');
  await page.click('[data-act="rename-save"]');
  await page.waitForFunction((id) => document.querySelector(`[data-demo="${id}"] .item-t`)?.textContent === 'Imported sweep', imported.id);
  check('list: rename', true);
  await row.locator('[data-act="duplicate"]').click();
  await page.waitForFunction((n) => document.querySelectorAll('[data-region="custom-demos"] [data-demo]').length === n + 2, countBefore);
  check('list: duplicate adds a copy', (await page.locator('[data-region="custom-demos"] .item-t', { hasText: 'Imported sweep (copy)' }).count()) === 1);
  const [dl2] = await Promise.all([page.waitForEvent('download'), row.locator('[data-act="export"]').click()]);
  check('list: export from the list downloads JSON', dl2.suggestedFilename().endsWith('.json'), dl2.suggestedFilename());
  await row.locator('[data-act="delete"]').click();
  await page.waitForSelector('.sheet');
  await page.waitForTimeout(250);
  await shot(page, 'desktop-15-delete-confirm');
  check('list: delete asks for confirmation first', (await page.locator(`[data-demo="${imported.id}"]`).count()) === 1 && /You can undo this here/.test(await page.locator('.sheet').innerText()));
  await page.locator('.sheet .btn.danger').click();
  await page.waitForFunction((id) => !document.querySelector(`[data-demo="${id}"]`), imported.id);
  check('list: delete removes the demo after confirming', true);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction((id) => !!document.querySelector(`[data-demo="${id}"]`), imported.id);
  check('list: undo brings the demo back', true);
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.app-main')?.scrollTo(0, 0); });
  await page.waitForTimeout(2600);
  await shot(page, 'desktop-16-list');
});

await section('new demos', async () => {
  await page.click('[data-act="new-blank"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  d = await demoOf(page);
  const blankInfo = await stageInfo(page);
  check('new blank: two keys, both athletes standing, nothing out of reach', d.keys.length === 2 && blankInfo.issues.length === 0 && blankInfo.pelvisA[1] > 0.8, J(blankInfo.issues) + ' pelvis y ' + blankInfo.pelvisA[1].toFixed(2));
  await page.waitForTimeout(500);
  await shot(page, 'desktop-17-new-blank');
  await page.click('.ed-bar a.icon-btn');
  await page.waitForSelector('[data-screen="editor-list"]');
  await page.selectOption('[data-sel="position"]', 'pos-mount');
  await page.click('[data-act="new-from-position"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  d = await demoOf(page);
  check('new from position: starts from the mount pose', d.name === 'From Mount' && d.kind === 'technique' && d.keys.length >= 2, d.name);
  await page.waitForTimeout(500);
  await shot(page, 'desktop-18-new-from-position');
});

await section('preview', async () => {
  await page.goto(url);
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  await page.click('[data-act="preview"]');
  await page.waitForSelector('.ed[data-mode="preview"] .player');
  await page.waitForFunction(() => window.__stage?.demo?.name === 'Scissor sweep — test edit', null, { timeout: 30000 });
  await stageReady(page);
  const pv = await page.evaluate(() => ({ name: window.__stage.demo?.name, text: document.querySelector('.ed-preview')?.textContent ?? '', draft: !!document.querySelector('.ed-preview .tag.draft') }));
  check('preview: the standard DemoPlayer shows the edited demo (name, edited cue, Draft tag)', pv.name === 'Scissor sweep — test edit' && pv.text.includes('Edited cue: collar hand deep') && pv.draft, J({ name: pv.name, draft: pv.draft, hasCue: pv.text.includes('Edited cue') }));
  await page.waitForTimeout(600);
  await shot(page, 'desktop-19-preview-player');
  await page.click('[data-act="preview"]');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  check('preview: toggling back returns to the editor with the same demo', J(await demoOf(page)) === J(afterReload));
});

await section('routes', async () => {
  await page.goto(BASE + '#/lab/editor/tech-americana-mount?q=low');
  await page.waitForSelector('.empty');
  check('route: /lab/editor/<builtInId> explains and offers a copy', /built-in demo/.test(await page.locator('.empty').innerText()));
  await page.click('.empty .btn');
  await page.waitForSelector('.ed[data-mode="edit"]');
  await stageReady(page);
  check('route: /lab/editor/new?from=<id> creates a copy and opens it', /custom-/.test(page.url()) && (await demoOf(page)).name === 'Rear naked choke (copy)', page.url());
  await page.goto(BASE + '#/lab/editor/custom-doesnotexist?q=low');
  await page.waitForSelector('.empty');
  check('route: unknown id shows a not-found state', /No such custom demo/i.test(await page.locator('.empty').innerText()));
  await shot(page, 'desktop-20-not-found');
});

check('console: no errors during the whole run', page.errors.length === 0, page.errors.slice(0, 5).join(' || '));
fs.writeFileSync(`${SHOTS}/../desktop-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
