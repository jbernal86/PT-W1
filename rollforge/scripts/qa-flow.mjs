// Click-through QA of the core flows against the dev server (npm run dev). Usage: node scripts/qa-flow.mjs   (OUT=dir BASE=url W=390 H=844)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const out = (process.env.OUT || 'qa-out') + '/'; mkdirSync(out, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:5173/';
const [W, H] = [Number(process.env.W || 390), Number(process.env.H || 844)];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < 700 });
const page = await ctx.newPage();
const errors = []; const results = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const stageReady = async () => { try { await page.waitForFunction(() => !document.querySelector('.viewport .loader') && !!window.__stage, null, { timeout: 90000 }); await page.waitForTimeout(700); return true; } catch { return false; } };
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(700); };
const idb = (store, key) => page.evaluate(([s, k]) => new Promise((res) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => { const os = r.result.transaction(s).objectStore(s); const q = k ? os.get(k) : os.getAll(); q.onsuccess = () => res(q.result); }; }), [store, key]);
const text = async (sel = '.page') => (await page.locator(sel).first().innerText()).toLowerCase();

// 1 create athlete, 2 belt and stripes
await page.goto(BASE); await page.waitForSelector('text=Set up my profile', { timeout: 30000 });
await page.click('text=Set up my profile'); await page.waitForTimeout(400);
await page.fill('input[placeholder="What should we call you"]', 'Flow Tester');
await page.click('[role=radio]:has-text("blue")');
await page.locator('[aria-label="Stripes"] button', { hasText: /^3$/ }).click();
// setup ignores a second tap within 300 ms of a step change
await page.click('text=Continue'); await page.waitForTimeout(400); await page.click('text=Continue');
await stageReady();
await page.click('text=Continue'); // athlete step, then the "You're set" screen
await page.click('text=Enter ROLLFORGE'); await page.waitForSelector('.nav', { timeout: 20000 });
let profile = await idb('profile', 'me');
check('1 create athlete', profile?.name === 'Flow Tester' && !!profile.look);
check('2 select belt and stripes', profile.rank.belt === 'blue' && profile.rank.stripes === 3, JSON.stringify(profile.rank));

// 3 personalised curriculum
await go('#/learn/curriculum');
const selStage = (await page.locator('[role=tab][aria-selected=true]').innerText()).toLowerCase();
check('3 study plan opens on the current rank stage', /blue\s*3/.test(selStage), selStage.trim());
check('3 study plan carries the not-a-grading-sheet notice', (await text()).includes('not a grading sheet'));
const box = page.locator('[role=checkbox]').first(); await box.click(); await page.waitForTimeout(400);
check('3 a study item can be checked off', (await box.getAttribute('aria-checked')) === 'true');

// 4 browse techniques
await go('#/learn');
const all = await page.locator('.item').count();
await page.fill('.search input, input[type=search], input[placeholder^="Search"]', 'triangle'); await page.waitForTimeout(500);
const found = await page.locator('.item').count();
check('4 library lists and searches techniques', all >= 50 && found > 0 && found < all, `${all} listed, ${found} for "triangle"`);
await page.fill('.search input, input[type=search], input[placeholder^="Search"]', ''); await page.waitForTimeout(300);
// the category chips live in the Filters sheet on a phone
await page.locator('.chip', { hasText: /^filters/i }).click();
await page.locator('.sheet .chip', { hasText: /^submission$/i }).click(); await page.locator('.sheet-f .btn.primary').click(); await page.waitForTimeout(400);
check('4 category filter narrows the list', (await page.locator('.item').count()) < all, `${await page.locator('.item').count()} submissions`);

// 5 watch two athletes, 6 rotate and study (on a technique that has a demonstration)
await go('#/learn/t/side-control-to-mount');
check('5 3D demo loads with two athletes', (await stageReady()) && (await page.evaluate(() => !!window.__stage.A && !!window.__stage.B && window.__stage.A.group.visible && window.__stage.B.group.visible)));
// play waits for the movement to be worked out, which is slow in software rendering
await page.waitForFunction(() => !window.__stage.state.planning, null, { timeout: 90000 });
const t0 = await page.evaluate(() => window.__stage.time);
await page.click('[aria-label="Play"]'); await page.waitForTimeout(1500);
const t1 = await page.evaluate(() => window.__stage.time);
check('5 playback advances', t1 > t0, `${t0.toFixed(2)}s → ${t1.toFixed(2)}s`);
await page.click('[aria-label="Pause"]').catch(() => {});
const cam0 = await page.evaluate(() => window.__stage.camera.position.toArray());
const vp = await page.locator('.viewport canvas').boundingBox();
await page.mouse.move(vp.x + vp.width / 2, vp.y + vp.height / 2); await page.mouse.down(); await page.mouse.move(vp.x + vp.width / 2 + 90, vp.y + vp.height / 2 + 20, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
const cam1 = await page.evaluate(() => window.__stage.camera.position.toArray());
check('6 dragging rotates the camera', Math.hypot(cam1[0] - cam0[0], cam1[2] - cam0[2]) > 0.2);
await page.locator('.transport .speed').click(); await page.locator('.player-speed button', { hasText: /^0\.5×$/ }).click(); await page.waitForTimeout(200);
check('6 speed can be set to 0.5x', (await page.evaluate(() => window.__stage.speed)) === 0.5);
// on a phone the less used controls are in the options sheet
const options = async () => { const b = page.locator('[aria-label="Player options"]').first(); if (await b.isVisible().catch(() => false)) await b.click(); await page.waitForTimeout(300); };
const shut = async () => { if (await page.locator('.sheet').count()) await page.keyboard.press('Escape'); await page.waitForTimeout(400); };
await options(); await page.click('[aria-label="Mirror left and right"]'); await shut();
check('6 mirror toggles', (await page.evaluate(() => window.__stage.mirror)) === true);
const s0 = await page.evaluate(() => window.__stage.state.step); await page.keyboard.press(']'); await page.waitForTimeout(300);
check('6 step forward works', (await page.evaluate(() => window.__stage.state.step)) === s0 + 1);
await page.screenshot({ path: out + 'flow-technique.png' });

// 7 save to personal game
await go('#/learn/t/scissor-sweep');
await page.locator('button', { hasText: 'Add to my game' }).click(); await page.waitForTimeout(400);
check('7 technique saved to my game', (await idb('progress', 'scissor-sweep'))?.inGame === true);
await page.locator('[role=radiogroup][aria-label="Proficiency"] [role=radio]', { hasText: /drilling/i }).click(); await page.waitForTimeout(400);
check('7 proficiency can be set', (await idb('progress', 'scissor-sweep'))?.state === 'drilling');
await go('#/learn'); await page.locator('.chip', { hasText: /my game/i }).click(); await page.waitForTimeout(400);
check('7 "My game" filter shows it', (await page.locator('.item').count()) === 1 && (await text()).includes('scissor sweep'));

// 8 log a session (quick log with a technique)
await page.click('.log-btn'); await page.waitForSelector('.sheet'); await page.waitForTimeout(400);
const tStart = Date.now();
await page.fill('.sheet textarea', '90 minutes no-gi open mat, 5 rounds. Hit the scissor sweep twice, got caught in a rear naked choke.');
await page.locator('.sheet button', { hasText: /fill from notes/i }).click(); await page.waitForTimeout(400);
await page.screenshot({ path: out + 'flow-fill-from-notes.png' });
await page.locator('.sheet button', { hasText: /^apply/i }).click(); await page.waitForTimeout(300);
await page.click('text=Save session'); await page.waitForTimeout(700);
const sessions = await idb('sessions');
const s = sessions[0];
check('8 session logged from typed notes', sessions.length === 1 && s.durationMin === 90 && s.attire === 'nogi' && s.rounds === 5, s ? `${s.durationMin} min, ${s.attire}, ${s.rounds} rounds, ${s.techniques.map((x) => x.techniqueId + ':' + x.outcome).join(', ')}` : '');
check('8 techniques and outcomes parsed for review, not invented', s?.techniques.some((x) => x.techniqueId === 'scissor-sweep' && x.outcome === 'hit') && s.techniques.some((x) => x.techniqueId === 'rear-naked-choke' && x.outcome === 'got-caught'));
console.log(`      (scripted log took ${((Date.now() - tStart) / 1000).toFixed(1)} s including waits)`);
await go('#/train'); check('8 journal lists the session', (await text()).includes('open mat'));

// 9 strengths and weaknesses, 10 recommendations, 12 long-term tracking
await go('#/progress');
const prog = await text();
check('9 strengths and weaknesses refuse to guess on 1 session', (await page.locator('[aria-label="What is strong"], [aria-label="What needs work"]').count()) === 0);
check('12 progress shows totals with sample size', /n\s*=\s*1/.test(prog) && prog.includes('mat time'));
await go('#/progress/coach');
const coach = await text();
check('10 coach gives recommendations with its disclaimer', (await page.locator('.item, .panel').count()) > 1 && coach.includes('fixed rules, not an ai and not an instructor'));
await page.screenshot({ path: out + 'flow-coach.png' });

// review queue + quiz
await go('#/train/review'); await page.waitForTimeout(400);
check('review screen renders', (await text()).length > 40);
await go('#/train/quiz'); await page.waitForTimeout(400);
const startQuiz = page.locator('button', { hasText: /start/i }).first();
if (await startQuiz.count()) await startQuiz.click();
await page.waitForTimeout(500);
check('quiz presents a question with options', (await page.locator('.page button').count()) >= 3);

// lab
await go('#/lab'); await page.waitForTimeout(400);
if ((page.viewportSize()?.width ?? 0) < 960) check('on a phone the 3D lab opens on its list, not inside a demo', (await page.locator('a.item[href*="/lab/d/"]').count()) > 5 && (await page.locator('.viewport').count()) === 0);
await go('#/lab/d/tech-side-to-mount'); check('3D lab loads a demo', await stageReady());
await options(); await page.selectOption('select:has(option[value=arena])', 'arena').catch(() => {}); await page.waitForTimeout(600); await shut();
check('environment can be changed', (await idb('profile', 'me'))?.environment === 'arena');

// settings: rank edit never automatic
await go('#/settings/about'); check('about page states no instructor has reviewed the moves', (await text()).includes('no instructor has reviewed the technique text or the animations.'));

console.log('CONSOLE ERRORS', JSON.stringify([...new Set(errors)].slice(0, 12), null, 1));
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
