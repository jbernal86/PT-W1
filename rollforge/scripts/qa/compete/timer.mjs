// Round timer at 390x844 in real time with a short custom config, then a jumped clock (throttled tab).
import { chromium, VIEW, check, eq, watch, go, shot, shotFull, text, tid, summary } from './lib.mjs';

const browser = await chromium.launch();
const ctx = await browser.newContext(VIEW.mobile);
const page = await ctx.newPage();
watch(page, 'timer');
const phase = () => text(page, 'timer-phase');
const count = () => text(page, 'timer-count');
const waitPhase = (p, timeout = 12000) => page.waitForFunction((want) => document.querySelector('[data-testid="timer-phase"]')?.textContent.trim().toUpperCase() === want, p, { timeout });

await go(page, '/compete/timer');
await page.waitForSelector('[data-testid="timer"]');
eq('idle phase reads READY', (await phase()).toUpperCase(), 'READY');
eq('default preset is 5 × 5:00', await tid(page, 'preset-5x5').getAttribute('aria-pressed'), 'true');
eq('idle clock shows the round length', await count(), '5:00');
check('silent-phone note is shown', await page.getByText('Sound needs the ringer on.').isVisible());
await shot(page, 'm-timer-ready');
await shotFull(page, 'm-timer-ready-full');

await tid(page, 'preset-6x6').click();
eq('6 × 6:00 preset', await count(), '6:00');
await tid(page, 'preset-10').click();
eq('10:00 single preset', await count(), '10:00');
eq('single preset has one round', (await text(page, 'timer-round')).replace(/\s+/g, ' ').toUpperCase(), 'ROUND 1 / 1');
await shot(page, 'm-timer-10min');

// custom: 2 rounds × 0:05, rest 0:15, prep 0:05
await tid(page, 'preset-custom').click();
await page.waitForSelector('[data-testid="custom-config"]');
for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Decrease Rounds' }).click();
for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Decrease Round', exact: true }).click();
await page.getByRole('button', { name: 'Decrease Rest' }).click();
await page.getByRole('button', { name: 'Decrease Prep' }).click();
eq('custom rounds', await text(page, 'step-rounds'), '2');
eq('custom round length', await text(page, 'step-round'), '0:05');
eq('custom rest', await text(page, 'step-rest'), '0:15');
eq('custom prep', await text(page, 'step-prep'), '0:05');
await shotFull(page, 'm-timer-custom-full');

const t0 = Date.now();
await tid(page, 'timer-main').click();
await waitPhase('PREP', 2000);
eq('start goes to PREP', (await phase()).toUpperCase(), 'PREP');
check('presets are locked while running', await tid(page, 'preset-5x5').isDisabled());
await shot(page, 'm-timer-prep');
await waitPhase('ROLL');
const tRoll = Date.now() - t0;
check('PREP → ROLL after about 5 s', tRoll > 4500 && tRoll < 6500, `${tRoll} ms`);
eq('ROLL is round 1 of 2', (await text(page, 'timer-round')).replace(/\s+/g, ' ').toUpperCase(), 'ROUND 1 / 2');
await shot(page, 'm-timer-roll');
await waitPhase('REST');
const tRest = Date.now() - t0;
check('ROLL → REST after about 10 s', tRest > 9500 && tRest < 11500, `${tRest} ms`);
check('REST announces the next round', (await text(page, 'timer-next')).toUpperCase().includes('NEXT: ROUND 2'));
await shot(page, 'm-timer-rest');
const beeps1 = await page.evaluate(() => [...window.__cpBeeper.played]);
check('beeps: ready, start, countdown ticks, end (each once)', beeps1.filter((b) => b === 'ready').length === 1 && beeps1.filter((b) => b === 'start').length === 1 && beeps1.filter((b) => b === 'end').length === 1 && beeps1.some((b) => b.startsWith('tick')), beeps1.join(','));

// pause holds the remaining time
await tid(page, 'timer-main').click();
const held = await count();
await page.waitForTimeout(2300);
eq('pause holds the clock', await count(), held);
check('phase label says paused', (await phase()).toUpperCase().includes('PAUSED'));
await shot(page, 'm-timer-paused');
await tid(page, 'timer-main').click();
await page.waitForTimeout(1200);
check('resume continues from the held time', (await count()) !== held, `${held} → ${await count()}`);
// skip the rest
await tid(page, 'timer-skip').click();
await waitPhase('ROLL', 1500);
eq('skip from REST lands on round 2', (await text(page, 'timer-round')).replace(/\s+/g, ' ').toUpperCase(), 'ROUND 2 / 2');
check('last round says so', (await text(page, 'timer-next')).toUpperCase().includes('LAST ROUND'));
await waitPhase('DONE');
eq('after the last round: DONE at 0:00', await count(), '0:00');
const beeps2 = await page.evaluate(() => [...window.__cpBeeper.played]);
check('done beep played once', beeps2.filter((b) => b === 'done').length === 1, beeps2.join(','));
await page.waitForTimeout(700); // meter and button transitions
const doneUi = await page.evaluate(() => { const fill = document.querySelector('[data-testid="timer"] .meter > *') ?? document.querySelector('[data-testid="timer"] [class*="meter"] *'); const track = fill?.parentElement; return { ratio: fill && track ? fill.getBoundingClientRect().width / track.getBoundingClientRect().width : null, bg: getComputedStyle(document.querySelector('[data-testid="timer-main"]')).backgroundColor }; });
check('DONE: progress bar is full', doneUi.ratio !== null && doneUi.ratio > 0.99, JSON.stringify(doneUi));
await shot(page, 'm-timer-done');
eq('wake-lock state is reported', ['on', 'off', 'unsupported', 'failed'].includes(await tid(page, 'timer-wake').getAttribute('data-wake')), true);
console.log('wake state in headless Chromium:', await tid(page, 'timer-wake').getAttribute('data-wake'));

// mute toggle + persistence of the last used preset
await tid(page, 'timer-sound').click();
eq('mute toggle', await tid(page, 'timer-sound').getAttribute('aria-pressed'), 'false');
await page.reload();
await page.waitForSelector('[data-testid="timer"]');
eq('after reload: custom preset still selected', await tid(page, 'preset-custom').getAttribute('aria-pressed'), 'true');
eq('after reload: custom round length kept', await text(page, 'step-round'), '0:05');
eq('after reload: mute kept', await tid(page, 'timer-sound').getAttribute('aria-pressed'), 'false');
eq('after reload: idle clock shows the custom round', await count(), '0:05');
await tid(page, 'timer-sound').click();

// throttled tab: freeze the page clock, then jump it. 5 × 5:00 / 1:00, 10 s prep.
await tid(page, 'preset-5x5').click();
await page.clock.install();
await tid(page, 'timer-main').click();
await page.waitForTimeout(400);
// 10 s prep + 300 + 60 + 300 + 60 = 730 s → 47.5 s into round 3
await page.clock.fastForward(777_500);
await page.waitForTimeout(500);
eq('after a 12:57 jump the timer is in ROLL', (await phase()).toUpperCase(), 'ROLL');
eq('…in round 3 of 5', (await text(page, 'timer-round')).replace(/\s+/g, ' ').toUpperCase(), 'ROUND 3 / 5');
check('…with about 4:13 left', ['4:13', '4:12'].includes(await count()), await count());
const beeps3 = await page.evaluate(() => [...window.__cpBeeper.played]);
check('cues slept through are not sounded late', beeps3.filter((b) => b === 'start').length <= 1, beeps3.join(','));
// reset needs a second tap while running
await tid(page, 'timer-reset').click();
eq('reset asks first while running', (await tid(page, 'timer-reset').innerText()).toUpperCase(), 'SURE?');
await tid(page, 'timer-reset').click();
eq('a double tap does not throw the round away', (await phase()).toUpperCase(), 'ROLL');
await page.clock.runFor(600);
await tid(page, 'timer-reset').click();
eq('reset returns to READY', (await phase()).toUpperCase(), 'READY');

// full-screen (mat) mode in portrait
await tid(page, 'timer-full').click();
await tid(page, 'timer-main').click();
await tid(page, 'timer-skip').click();
await page.waitForTimeout(400);
const box = await tid(page, 'timer').boundingBox();
check('full screen covers the viewport', box.x === 0 && box.y === 0 && box.width === 390 && box.height === 844, JSON.stringify(box));
await shot(page, 'm-timer-full-roll');
await page.keyboard.press('Escape');
eq('Escape leaves full screen', await tid(page, 'timer-full').getAttribute('aria-pressed'), 'false');

await browser.close();
summary();
