import { BASE, check, chromium, counts, node, nodeCentre, open, overlaps, pinch, planId, readPlans, saved, settle, shot, smallTargets, step, summary, touchDrag, view } from './lib.mjs';
const browser = await chromium.launch();
const { ctx, page } = await open(browser, 'mobile', true);
const dock = page.locator('.gp-dock');

await step('list empty', async () => {
  await page.goto(`${BASE}?reset=1#/game`);
  await page.getByRole('heading', { name: 'No game plans yet' }).waitFor();
  await settle(page, 500);
  await shot(page, 'm-01-list-empty');
  check('m list: empty state shown', true);
});

await step('template plan', async () => {
  await page.getByRole('button', { name: 'New plan' }).tap();
  await settle(page);
  await page.getByRole('button', { name: /Closed guard attack chain/ }).tap();
  await shot(page, 'm-02-new-plan-sheet');
  await page.getByRole('button', { name: 'Create plan' }).tap();
  await page.waitForSelector('.gp-editor');
  await settle(page, 700);
  await shot(page, 'm-03-template-editor');
  const c = await counts(page);
  check('m create: starter template opens in the editor', c.nodes === 16 && c.edges === 15, JSON.stringify(c));
  // a narrow screen opens on the readable outline; the map is one tap away and the choice is kept
  const out = await page.evaluate(() => ({
    listed: document.querySelectorAll('.gp-outline [data-node]').length, map: !!document.querySelector('.gp-canvas'),
    small: [...document.querySelectorAll('.gp-outline .gp-o-t, .gp-outline .gp-o-s, .gp-outline .gp-o-kind')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11.99).length,
    sx: document.documentElement.scrollWidth,
  }));
  check('m outline: every node is written out at reading size', out.listed === 16 && !out.map && out.small === 0 && out.sx === 390, JSON.stringify(out));
  check('m outline: no control under 44 px', (await smallTargets(page, '.gp-editor')).length === 0, (await smallTargets(page, '.gp-editor')).join(' | '));
  await page.locator('.gp-outline [data-node]').nth(1).tap();
  await settle(page, 300);
  check('m outline: tapping a line opens the bottom panel', await dock.isVisible());
  await dock.getByRole('button', { name: 'Deselect' }).tap().catch(() => page.getByRole('button', { name: 'Deselect' }).tap());
  await shot(page, 'm-03a-outline');
  await page.getByRole('button', { name: /^Map:/ }).tap();
  await page.waitForSelector('.gp-canvas');
  await settle(page, 500);
  const size = await page.evaluate(() => { const r = document.querySelector('.gp-canvas').getBoundingClientRect(); const h = document.querySelector('.gp-head').getBoundingClientRect(); return { cw: r.width, ch: r.height, head: h.height, sx: document.documentElement.scrollWidth }; });
  check('m layout: canvas fills the screen under a compact toolbar, no horizontal scroll', size.cw === 390 && size.head <= 104 && size.ch >= 700 && size.sx === 390, JSON.stringify(size));
});
const id = await planId(page);

await step('select + dock', async () => {
  await node(page, 'Hip bump sweep').tap();
  await settle(page, 300);
  check('m select: tapping a node opens the bottom panel', await dock.isVisible() && /Hip bump sweep/.test(await dock.innerText()));
  check('m select: Open technique link in the panel', (await dock.getByRole('link', { name: 'Open technique' }).getAttribute('href')) === '#/learn/t/hip-bump-sweep');
  await shot(page, 'm-04-node-selected');
  check('m editor: no control under 44 px', (await smallTargets(page, '.gp-editor')).length === 0, (await smallTargets(page, '.gp-editor')).join(' | '));
});

await step('add node', async () => {
  await dock.getByRole('button', { name: 'Next step' }).tap();
  await page.getByRole('dialog', { name: 'Add node' }).waitFor();
  await settle(page, 300);
  await shot(page, 'm-05-add-sheet');
  await page.getByLabel('Search the encyclopedia').fill('flower');
  await settle(page, 200);
  await shot(page, 'm-06-add-sheet-search');
  await page.getByRole('dialog').getByRole('button', { name: /^Flower sweep/i }).first().tap();
  await settle(page, 400);
  const c = await counts(page);
  check('m add: child added from the sheet with its connection', c.nodes === 17 && c.edges === 16, JSON.stringify(c));
  const b = await node(page, 'Flower sweep').boundingBox();
  const canvas = await page.locator('.gp-canvas').boundingBox();
  check('m add: the new node is selected and on screen', (await node(page, 'Flower sweep').getAttribute('aria-pressed')) === 'true' && b.x >= canvas.x - 1 && b.x + b.width <= canvas.x + canvas.width + 1 && b.y >= canvas.y - 1 && b.y + b.height <= canvas.y + canvas.height + 1, JSON.stringify(b));
  await saved(page);
  const plan = await readPlans(page, id);
  check('m add: auto layout keeps boxes from overlapping', overlaps(plan.nodes) === 0);
  await shot(page, 'm-07-after-add');
});

await step('connect', async () => {
  await dock.getByRole('button', { name: 'Connect' }).tap();
  await settle(page, 300);
  check('m connect: banner asks for the target', await page.locator('.gp-banner').isVisible());
  await shot(page, 'm-08-connect-mode');
  await node(page, 'Mount').tap();
  await settle(page, 400);
  const c = await counts(page);
  check('m connect: tapping the target creates the connection', c.edges === 17, JSON.stringify(c));
  check('m connect: the panel offers the connection kinds', await dock.getByRole('button', { name: 'If it works' }).isVisible());
  await dock.getByRole('button', { name: 'If it works' }).tap();
  await settle(page, 200);
  await shot(page, 'm-09-connection-selected');
  await dock.getByRole('button', { name: 'Label' }).tap();
  await page.getByRole('dialog').getByLabel('Label (optional)').fill('To mount');
  await settle(page, 200);
  await shot(page, 'm-10-edit-connection-sheet');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).tap();
  await saved(page);
  const plan = await readPlans(page, id);
  const from = plan.nodes.find((n) => /^flower sweep$/i.test(n.label)), to = plan.nodes.find((n) => n.label === 'Mount');
  const e = plan.edges.find((x) => x.from === from.id && x.to === to.id);
  check('m connect: kind and label saved', e && e.kind === 'if-success' && e.label === 'To mount', JSON.stringify(e));
});

await step('undo/redo', async () => {
  await page.getByRole('button', { name: 'Deselect' }).tap();
  const before = await counts(page);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo' }).tap();
  await settle(page, 200);
  let c = await counts(page);
  check('m undo: three undos remove the connection', c.edges === before.edges - 1, JSON.stringify(c));
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Redo' }).tap();
  await settle(page, 200);
  c = await counts(page);
  check('m redo: three redos bring it back', c.edges === before.edges, JSON.stringify(c));
});

await step('touch drag, pan, pinch', async () => {
  await saved(page);
  const before = (await readPlans(page, id)).nodes.find((n) => n.label === 'Omoplata');
  const k = (await view(page)).k;
  const p = await nodeCentre(page, 'Omoplata');
  await touchDrag(page, p, { x: p.x + 60, y: p.y + 40 });
  await settle(page, 300);
  await saved(page);
  const after = (await readPlans(page, id)).nodes.find((n) => n.label === 'Omoplata');
  check('m drag: touch-dragging a node moves it and saves the position', Math.abs(after.x - before.x - 60 / k) <= 3 && Math.abs(after.y - before.y - 40 / k) <= 3, `${before.x},${before.y} -> ${after.x},${after.y} (k=${k.toFixed(2)})`);
  await page.goto(`${BASE}#/game/${id}`);
  await page.reload();
  await page.waitForSelector('.gp-editor');
  await settle(page, 500);
  check('m persist: position survives a reload', (await node(page, 'Omoplata').getAttribute('transform')) === `translate(${after.x} ${after.y})`);
  const v0 = await view(page);
  await touchDrag(page, { x: 30, y: 250 }, { x: 110, y: 310 });
  await settle(page, 200);
  const v1 = await view(page);
  check('m pan: one-finger drag on the background pans', Math.abs(v1.x - v0.x - 80) < 12 && Math.abs(v1.y - v0.y - 60) < 12 && v1.k === v0.k, `${JSON.stringify(v0)} -> ${JSON.stringify(v1)}`);
  await pinch(page, { x: 195, y: 420 }, 80, 200);
  await settle(page, 200);
  const v2 = await view(page);
  check('m zoom: pinch out zooms in', v2.k > v1.k * 1.8, `${v1.k.toFixed(2)} -> ${v2.k.toFixed(2)}`);
  await pinch(page, { x: 195, y: 420 }, 150, 150, { x: 60, y: 50 });
  await settle(page, 200);
  const v3 = await view(page);
  check('m pan: two-finger drag pans without zooming', Math.abs(v3.k - v2.k) < 0.01 && Math.abs(v3.x - v2.x - 60) < 6 && Math.abs(v3.y - v2.y - 50) < 6, `${JSON.stringify(v2)} -> ${JSON.stringify(v3)}`);
  const c0 = await counts(page);
  check('m zoom: pinching did not move or select anything', c0.undo === 0 && !(await dock.isVisible()));
  await shot(page, 'm-11-zoomed-in');
  await page.getByRole('button', { name: 'Fit to screen' }).tap();
  await settle(page, 200);
  check('m zoom: Fit zooms back out', (await view(page)).k < v3.k);
});

await step('delete + auto layout', async () => {
  await node(page, 'Flower sweep').tap();
  await settle(page, 200);
  await dock.getByRole('button', { name: 'Delete' }).tap();
  await settle(page, 200);
  const c = await counts(page);
  check('m delete: node and its two connections removed', c.nodes === 16 && c.edges === 15, JSON.stringify(c));
  check('m auto layout: off after the drag', (await page.getByRole('button', { name: 'Layout: arrange automatically' }).getAttribute('aria-pressed')) === 'false');
  await page.getByRole('button', { name: 'Layout: arrange automatically' }).tap();
  await settle(page, 300);
  await saved(page);
  const plan = await readPlans(page, id);
  check('m auto layout: on again, no overlapping boxes', (await page.getByRole('button', { name: 'Layout: arrange automatically' }).getAttribute('aria-pressed')) === 'true' && overlaps(plan.nodes) === 0);
  await shot(page, 'm-12-auto-layout');
});

await step('sheets', async () => {
  await node(page, 'Closed guard').tap();
  await dock.getByRole('button', { name: 'Edit' }).tap();
  await settle(page, 300);
  await shot(page, 'm-13-edit-node-sheet');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).tap();
  await page.getByRole('button', { name: 'Plan options' }).first().tap();
  await settle(page, 300);
  await shot(page, 'm-14-plan-options');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();
  await page.getByRole('button', { name: 'Find a node' }).tap();
  await page.getByLabel('Search this plan').fill('they');
  await settle(page, 300);
  await shot(page, 'm-15-find-sheet');
  await page.getByRole('dialog').getByRole('button', { name: /They pull the elbow out/ }).tap();
  await settle(page, 300);
  check('m find: picking a result selects that node', (await node(page, 'They pull the elbow out').getAttribute('aria-pressed')) === 'true');
});

await step('list with plans', async () => {
  await saved(page);
  await page.goto(`${BASE}#/game`);
  await page.getByRole('heading', { name: 'Saved plans' }).waitFor();
  await settle(page, 300);
  await shot(page, 'm-16-list');
  await page.getByRole('button', { name: /Actions for/ }).first().tap();
  await settle(page, 300);
  await shot(page, 'm-17-list-menu');
  check('m list: no control under 44 px', (await smallTargets(page, '.app')).length === 0, (await smallTargets(page, '.app')).join(' | '));
});

await ctx.close();
await browser.close();
summary();
