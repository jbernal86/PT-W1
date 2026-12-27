import { BASE, check, chromium, open, planId, saved, settle, shot, smallTargets, step, summary } from './lib.mjs';
const browser = await chromium.launch();
for (const mobile of [false, true]) {
  const t = mobile ? 'm' : 'd';
  const { ctx, page } = await open(browser, `${t}-play`, mobile);
  const tap = (loc) => (mobile ? loc.tap() : loc.click());
  const crumbs = () => page.locator('.gp-crumb').allInnerTexts();
  const now = () => page.locator('.gp-now h2').innerText();
  const groups = () => page.locator('section[aria-label="What happens next"] .label').allInnerTexts();
  let id;

  await step(`${t} play: open`, async () => {
    await page.goto(`${BASE}?reset=1#/game`);
    await tap(page.getByRole('button', { name: 'New plan' }));
    await tap(page.getByRole('button', { name: /Closed guard attack chain/ }));
    await tap(page.getByRole('button', { name: 'Create plan' }));
    await page.waitForSelector('.gp-editor');
    await settle(page, 500);
    id = await planId(page);
    await tap(page.getByRole('link', { name: 'What happens next? walkthrough' }));
    await page.waitForSelector('.gp-now');
    await settle(page, 300);
    check(`${t} play: Play opens the walkthrough at the plan's start node`, (await page.evaluate(() => location.hash)).endsWith(`/game/${id}/play`) && /closed guard/i.test(await now()), await now());
    check(`${t} play: Study is the default and shows the branches`, (await page.getByRole('button', { name: 'Study' }).getAttribute('aria-pressed')) === 'true' && (await page.locator('.gp-branch').count()) === 3, (await groups()).join(' | '));
    await shot(page, `${t}-40-play-study-start`);
  });

  await step(`${t} play: study`, async () => {
    await tap(page.locator('.gp-branch', { hasText: /hip bump sweep/i }));
    await settle(page, 250);
    const g = await groups();
    check(`${t} play: tapping a branch moves to that node`, /hip bump sweep/i.test(await now()) && (await crumbs()).length === 2);
    check(`${t} play: branches are grouped by kind, "If it works" before "If they defend"`, g.length === 2 && /if it works/i.test(g[0]) && /if they defend/i.test(g[1]), g.join(' | '));
    check(`${t} play: technique without a 3D demo links to the encyclopedia page`, (await page.locator('.gp-now').getByRole('link', { name: 'Open technique' }).getAttribute('href')) === '#/learn/t/hip-bump-sweep' && (await page.getByRole('link', { name: 'Watch in 3D' }).count()) === 0);
    await shot(page, `${t}-41-play-study-branches`);
    await tap(page.locator('.gp-branch', { hasText: /^\s*Mount/i }).first());
    await settle(page, 250);
    await tap(page.locator('.gp-branch', { hasText: /americana/i }));
    await settle(page, 250);
    const c = await crumbs();
    check(`${t} play: breadcrumb records the path`, c.length === 4 && /closed guard/i.test(c[0]) && /americana/i.test(c[3]), c.join(' > '));
    check(`${t} play: technique with an authored demo shows "Watch in 3D" to #/learn/t/<id>`, (await page.getByRole('link', { name: 'Watch in 3D' }).getAttribute('href')) === '#/learn/t/americana-from-mount');
    await shot(page, `${t}-42-play-study-watch-3d`);
    await tap(page.locator('.gp-branch').first());
    await settle(page, 250);
    check(`${t} play: a node with nothing after it says "End of this line"`, await page.getByRole('heading', { name: 'End of this line' }).isVisible() && (await page.locator('.gp-branch').count()) === 0, await now());
    await shot(page, `${t}-43-play-end-of-line`);
    await tap(page.getByRole('button', { name: 'Back' }));
    await settle(page, 200);
    check(`${t} play: Back returns one step`, /americana/i.test(await now()) && (await crumbs()).length === 4);
    await tap(page.locator('.gp-crumb').nth(1));
    await settle(page, 200);
    check(`${t} play: tapping a breadcrumb jumps back to that step`, /hip bump sweep/i.test(await now()) && (await crumbs()).length === 2);
    await tap(page.getByRole('button', { name: 'Restart' }));
    await settle(page, 200);
    check(`${t} play: Restart returns to the start`, /closed guard/i.test(await now()) && (await crumbs()).length === 1);
  });

  await step(`${t} play: recall`, async () => {
    await tap(page.getByRole('button', { name: 'Recall' }));
    await settle(page, 250);
    check(`${t} play: Recall hides the branches and says how many there are`, (await page.locator('.gp-branch').count()) === 0 && (await page.locator('.gp-veil .num').innerText()).trim() === '3' && (await page.getByRole('button', { name: 'Knew it' }).count()) === 0);
    await shot(page, `${t}-44-play-recall-hidden`);
    await tap(page.getByRole('button', { name: 'Show' }));
    await settle(page, 250);
    check(`${t} play: Show reveals the branches and the self-mark buttons`, (await page.locator('.gp-branch').count()) === 3 && await page.getByRole('button', { name: 'Knew it' }).isVisible() && await page.getByRole('button', { name: 'Missed it' }).isVisible());
    await tap(page.getByRole('button', { name: 'Knew it' }));
    await settle(page, 200);
    await shot(page, `${t}-45-play-recall-revealed`);
    await tap(page.locator('.gp-branch', { hasText: /hip bump sweep/i }));
    await settle(page, 250);
    check(`${t} play: the next node is hidden again`, (await page.locator('.gp-branch').count()) === 0 && (await page.locator('.gp-veil .num').innerText()).trim() === '3');
    await tap(page.getByRole('button', { name: 'Show' }));
    await tap(page.getByRole('button', { name: 'Missed it' }));
    await settle(page, 200);
    // changing your mind on the same node does not count twice
    await tap(page.getByRole('button', { name: 'Knew it' }));
    await tap(page.getByRole('button', { name: 'Missed it' }));
    await tap(page.getByRole('button', { name: 'Finish' }));
    await settle(page, 250);
    const nums = (await page.locator('.gp-tally .num').allInnerTexts()).map((x) => x.trim());
    const note = await page.locator('section[aria-label="What happens next"] .tiny').last().innerText();
    check(`${t} play: Finish shows the tally: 1 knew, 1 missed, 2 marked`, nums.join(',') === '1,1,2', nums.join(','));
    check(`${t} play: the tally is labelled self-assessed and not saved`, /^Self-assessed\./.test(note) && /Not a test result, and nothing is saved/.test(note), note);
    await shot(page, `${t}-46-play-recall-tally`);
    check(`${t} play: no control under 44 px`, (await smallTargets(page, '.page')).length === 0, (await smallTargets(page, '.page')).join(' | '));
    check(`${t} play: no horizontal page scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await tap(page.getByRole('button', { name: 'Restart' }));
    await settle(page, 200);
    check(`${t} play: Restart clears the tally and goes back to the start`, /closed guard/i.test(await now()) && (await page.locator('.gp-tally').count()) === 0 && (await page.locator('.gp-veil').count()) === 1);
  });

  await step(`${t} play: deep link + editor`, async () => {
    const mount = await page.evaluate((id) => new Promise((res) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => { const g = r.result.transaction('gamePlans').objectStore('gamePlans').get(id); g.onsuccess = () => res(g.result.nodes.find((n) => n.techniqueId === 'scissor-sweep').id); }; }), id);
    await page.goto(`${BASE}#/game/${id}/play?from=${mount}&mode=recall`);
    await page.waitForSelector('.gp-now');
    await settle(page, 300);
    check(`${t} play: ?from=<node>&mode=recall starts at that node in Recall`, /scissor sweep/i.test(await now()) && (await page.getByRole('button', { name: 'Recall' }).getAttribute('aria-pressed')) === 'true' && (await page.locator('.gp-veil').count()) === 1);
    check(`${t} play: scissor sweep (has a demo) offers Watch in 3D`, (await page.getByRole('link', { name: 'Watch in 3D' }).getAttribute('href')) === '#/learn/t/scissor-sweep');
    await tap(page.locator('.gp-foot').getByRole('link', { name: 'Editor' }));
    await page.waitForSelector('.gp-editor');
    check(`${t} play: Editor link returns to the editor`, (await page.evaluate(() => location.hash)) === `#/game/${id}`);
    await page.goto(`${BASE}#/game/does-not-exist/play`);
    await settle(page, 500);
    await shot(page, `${t}-47-play-missing-plan`);
    check(`${t} play: an unknown plan id shows a not-found state, not a crash`, (await page.locator('.gp-now').count()) === 0 && /not found|no longer|doesn.t exist|missing/i.test(await page.locator('.app-main').innerText()), (await page.locator('.app-main').innerText()).slice(0, 80).replace(/\n/g, ' '));
    await page.goto(`${BASE}#/game/does-not-exist`);
    await settle(page, 500);
    check(`${t} editor: an unknown plan id shows a not-found state, not a crash`, (await page.locator('.gp-editor').count()) === 0 && /not found|no longer|doesn.t exist|missing/i.test(await page.locator('.app-main').innerText()), (await page.locator('.app-main').innerText()).slice(0, 80).replace(/\n/g, ' '));
  });
  await ctx.close();
}
await browser.close();
summary();
