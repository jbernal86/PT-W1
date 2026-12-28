import { readFileSync } from 'node:fs';
import { BASE, OUT, check, chromium, counts, node, nodeCentre, open, overlaps, planId, readPlans, saved, settle, shot, smallTargets, step, summary, view } from './lib.mjs';
const browser = await chromium.launch();
const { ctx, page } = await open(browser, 'desktop', false);
const side = page.locator('.gp-side');

await step('list: empty state', async () => {
  await page.goto(`${BASE}?reset=1#/game`);
  await page.getByRole('heading', { name: 'No game plans yet' }).waitFor();
  await settle(page, 500);
  await shot(page, 'd-01-list-empty');
  check('list: empty state shown', true);
});

await step('create blank plan', async () => {
  await page.getByRole('button', { name: 'New plan' }).click();
  await page.getByPlaceholder('Untitled plan').fill('Test plan');
  await shot(page, 'd-02-new-plan-sheet');
  await page.getByRole('button', { name: 'Create plan' }).click();
  await page.waitForSelector('.gp-editor');
  await settle(page);
  check('create: blank plan opens the editor with the 3-step empty state', await page.locator('.gp-start').isVisible() && (await page.locator('.gp-steps li').count()) === 3);
  await shot(page, 'd-03-editor-empty');
});
const id = await planId(page);

await step('add nodes', async () => {
  await page.getByRole('button', { name: 'Add first node' }).click();
  await page.getByRole('dialog', { name: 'Add node' }).waitFor();
  await settle(page);
  await shot(page, 'd-04-add-sheet');
  await page.getByLabel('Search the encyclopedia').fill('closed guard');
  await settle(page, 150);
  await shot(page, 'd-05-add-sheet-search');
  await page.getByRole('dialog').getByRole('button', { name: /^Closed guard/i }).first().click();
  await settle(page);
  let c = await counts(page);
  check('add: encyclopedia node added from search (standalone)', c.nodes === 1 && c.edges === 0, JSON.stringify(c));
  check('add: new node is selected and linked to the encyclopedia', (await side.getByRole('link', { name: 'Open technique' }).getAttribute('href')) === '#/learn/t/closed-guard-position');

  await side.getByRole('button', { name: 'Add next step' }).click();
  await settle(page);
  await shot(page, 'd-06-add-sheet-next-step');
  await page.getByLabel('Search the encyclopedia').fill('scissor');
  await page.getByRole('dialog').getByRole('button', { name: /^Scissor sweep/i }).first().click();
  await settle(page);
  c = await counts(page);
  check('add: child node added with an automatic connection', c.nodes === 2 && c.edges === 1, JSON.stringify(c));

  await node(page, 'Closed guard').click();
  await side.getByRole('button', { name: 'Add next step' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Free text' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Reaction/i }).click();
  await page.getByRole('dialog').getByLabel('Label').fill('They posture up');
  await shot(page, 'd-07-add-sheet-free-text');
  await page.getByRole('dialog').getByRole('button', { name: 'Add node' }).click();
  await settle(page);
  c = await counts(page);
  check('add: free-text reaction added as a child', c.nodes === 3 && c.edges === 2, JSON.stringify(c));

  await page.mouse.click(40, 300); // background
  await settle(page, 150);
  check('select: tapping the background deselects', (await side.getByText('Selected node').count()) === 0);
  await page.getByRole('button', { name: 'Add node', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Free text' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Goal/i }).click();
  await page.getByRole('dialog').getByLabel('Label').fill('Sweep to mount');
  await page.getByRole('dialog').getByRole('button', { name: 'Add node' }).click();
  await settle(page);
  c = await counts(page);
  check('add: standalone free-text goal added without a connection', c.nodes === 4 && c.edges === 2, JSON.stringify(c));
  await saved(page);
  const plan = await readPlans(page, id);
  check('layout: no overlapping boxes after the adds', overlaps(plan.nodes) === 0, `${plan.nodes.length} nodes saved`);
});

await step('connect', async () => {
  await node(page, 'Scissor sweep').click();
  await side.getByRole('button', { name: 'Connect' }).click();
  await settle(page, 200);
  check('connect: banner asks for the target', await page.locator('.gp-banner').isVisible());
  await shot(page, 'd-08-connect-mode');
  await node(page, 'Sweep to mount').click();
  await settle(page);
  let c = await counts(page);
  check('connect: tapping the target creates the connection', c.edges === 3, JSON.stringify(c));
  check('connect: the new connection is selected for editing', (await side.getByText('Selected connection').count()) === 1);
  await side.getByRole('button', { name: 'If it works' }).click();
  await side.getByLabel('Label (optional)').fill('Clean');
  await settle(page, 200);
  await shot(page, 'd-09-connection-selected');
  await saved(page);
  const plan = await readPlans(page, id);
  const from = plan.nodes.find((n) => /^scissor sweep$/i.test(n.label)), to = plan.nodes.find((n) => n.label === 'Sweep to mount');
  const e = plan.edges.find((x) => x.from === from.id && x.to === to.id);
  check('connect: kind and label saved to IndexedDB', e && e.kind === 'if-success' && e.label === 'Clean', JSON.stringify(e));
  // duplicate connection is refused
  await node(page, 'Scissor sweep').click();
  await side.getByRole('button', { name: 'Connect' }).click();
  await node(page, 'Sweep to mount').click();
  await settle(page, 200);
  c = await counts(page);
  check('connect: a duplicate connection is not created', c.edges === 3);
});

await step('undo / redo', async () => {
  await page.mouse.click(40, 300);
  const before = await counts(page);
  await page.keyboard.press('Control+z'); // label
  await page.keyboard.press('Control+z'); // kind
  await page.keyboard.press('Control+z'); // connect
  await settle(page, 200);
  let c = await counts(page);
  check('undo: Ctrl+Z x3 removes the connection again', c.edges === 2 && c.undo === before.undo - 3, JSON.stringify({ before, c }));
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.getByRole('button', { name: 'Redo' }).click();
  await settle(page, 200);
  c = await counts(page);
  await saved(page);
  const plan = await readPlans(page, id);
  check('redo: Redo x3 restores the connection with its kind and label', c.edges === 3 && plan.edges.some((e) => e.kind === 'if-success' && e.label === 'Clean'), JSON.stringify(c));
  check('redo: button disabled when there is nothing to redo', await page.getByRole('button', { name: 'Redo' }).isDisabled());
});

let dragged;
await step('drag a node', async () => {
  const before = (await readPlans(page, id)).nodes.find((n) => n.label === 'They posture up');
  const k = (await view(page)).k;
  const p = await nodeCentre(page, 'They posture up');
  check('layout: Layout tool shows auto layout is on before the drag', (await page.getByRole('button', { name: 'Layout: arrange automatically' }).getAttribute('aria-pressed')) === 'true');
  // count DOM writes outside the dragged node and its edges during the drag
  await page.evaluate(() => {
    window.__muts = [];
    window.__mo = new MutationObserver((list) => { for (const m of list) window.__muts.push((m.target.closest?.('[data-node-id]')?.getAttribute('aria-label')) || (m.target.closest?.('[data-edge-id]') ? 'edge' : m.target.nodeName + '.' + (m.target.getAttribute?.('class') ?? ''))); });
    window.__mo.observe(document.querySelector('.gp-svg > g'), { attributes: true, childList: true, subtree: true });
  });
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(p.x + (150 * i) / 12, p.y + (96 * i) / 12); await page.waitForTimeout(16); }
  const muts = await page.evaluate(() => { window.__mo.disconnect(); return window.__muts; });
  await shot(page, 'd-10-dragging');
  await page.mouse.up();
  await settle(page, 200);
  const others = muts.filter((m) => m !== 'edge' && !m.includes('They posture up'));
  check('drag: only the dragged node and its edges are written to the DOM while dragging', muts.length > 0 && others.length === 0, `${muts.length} writes, ${others.length} elsewhere ${[...new Set(others)].join('|')}`);
  await saved(page);
  dragged = (await readPlans(page, id)).nodes.find((n) => n.label === 'They posture up');
  check('drag: saved position changed by the drag distance', Math.abs(dragged.x - before.x - 150 / k) <= 2 && Math.abs(dragged.y - before.y - 96 / k) <= 2, `from ${before.x},${before.y} to ${dragged.x},${dragged.y} (k=${k.toFixed(2)})`);
  check('drag: dragging by hand switches auto layout off', (await page.getByRole('button', { name: 'Layout: arrange automatically' }).getAttribute('aria-pressed')) === 'false');
  // a tap (no movement) still selects
  await node(page, 'Closed guard').click();
  check('drag: a click without movement still selects', (await node(page, 'Closed guard').getAttribute('aria-pressed')) === 'true');
});

await step('reload persistence', async () => {
  await page.goto(`${BASE}#/game/${id}`);
  await page.reload();
  await page.waitForSelector('.gp-editor');
  await settle(page, 400);
  const tr = await node(page, 'They posture up').getAttribute('transform');
  const c = await counts(page);
  check('persist: after a reload the dragged node is where it was dropped', tr === `translate(${dragged.x} ${dragged.y})`, `${tr} vs ${dragged.x},${dragged.y}`);
  check('persist: after a reload nodes and connections are intact', c.nodes === 4 && c.edges === 3, JSON.stringify(c));
  check('persist: auto layout off state survives the reload', (await page.getByRole('button', { name: 'Layout: arrange automatically' }).getAttribute('aria-pressed')) === 'false');
  await shot(page, 'd-11-after-reload');
});

await step('auto layout', async () => {
  await page.getByRole('button', { name: 'Layout: arrange automatically' }).click();
  await settle(page, 300);
  await saved(page);
  const plan = await readPlans(page, id);
  const n = plan.nodes.find((x) => x.label === 'They posture up');
  check('auto layout: pressing Layout re-arranges the dragged node', n.x !== dragged.x || n.y !== dragged.y, `${dragged.x},${dragged.y} -> ${n.x},${n.y}`);
  check('auto layout: no overlapping boxes', overlaps(plan.nodes) === 0);
  const root = plan.nodes.find((x) => x.label === 'Closed guard'), kid = plan.nodes.find((x) => /^scissor sweep$/i.test(x.label));
  check('auto layout: child sits one rank below its parent', kid.y - root.y === 60 + 76, `${root.y} -> ${kid.y}`);
  await shot(page, 'd-12-auto-layout');
  await page.keyboard.press('Control+z');
  await settle(page, 200);
  await saved(page);
  const undone = (await readPlans(page, id)).nodes.find((x) => x.label === 'They posture up');
  check('undo: auto layout is undoable (dragged position comes back)', undone.x === dragged.x && undone.y === dragged.y);
  await page.getByRole('button', { name: 'Redo' }).click();
  await settle(page, 200);
});

await step('pan and zoom', async () => {
  const v0 = await view(page);
  await page.mouse.move(600, 600);
  await page.mouse.wheel(0, -400);
  await settle(page, 150);
  const v1 = await view(page);
  check('zoom: mouse wheel zooms in', v1.k > v0.k * 1.3, `${v0.k.toFixed(2)} -> ${v1.k.toFixed(2)}`);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await settle(page, 150);
  const v2 = await view(page);
  check('zoom: minus button zooms out', v2.k < v1.k, `${v1.k.toFixed(2)} -> ${v2.k.toFixed(2)}`);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await settle(page, 150);
  check('zoom: plus button zooms in', (await view(page)).k > v2.k);
  const v3 = await view(page);
  await page.mouse.move(60, 620);
  await page.mouse.down();
  await page.mouse.move(180, 560, { steps: 6 });
  await page.mouse.up();
  await settle(page, 150);
  const v4 = await view(page);
  check('pan: dragging the background pans the view', Math.abs(v4.x - v3.x - 120) < 2 && Math.abs(v4.y - v3.y + 60) < 2 && v4.k === v3.k, `${JSON.stringify(v3)} -> ${JSON.stringify(v4)}`);
  await page.getByRole('button', { name: 'Fit to screen' }).click();
  await settle(page, 150);
  const boxes = await page.locator('[data-node-id]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.left >= 0 && r.top >= 56 && r.right <= 940 && r.bottom <= 800));
  check('zoom: Fit brings every node inside the canvas', boxes.every(Boolean), `${boxes.filter(Boolean).length}/${boxes.length} inside`);
});

await step('delete', async () => {
  await node(page, 'They posture up').click();
  await side.getByRole('button', { name: 'Delete node' }).click();
  await settle(page, 200);
  let c = await counts(page);
  check('delete: node removed together with its connection', c.nodes === 3 && c.edges === 2, JSON.stringify(c));
  // select a connection by clicking its line, then delete it with the keyboard
  const pt = await page.locator('[data-edge-id] .gp-hit').first().evaluate((p) => { const l = p.getTotalLength(); const q = p.getPointAtLength(l * 0.4); const m = p.getScreenCTM(); return { x: q.x * m.a + m.e, y: q.y * m.d + m.f }; });
  await page.mouse.click(pt.x, pt.y);
  await settle(page, 150);
  check('select: clicking a connection line selects it', (await side.getByText('Selected connection').count()) === 1);
  await page.keyboard.press('Delete');
  await settle(page, 200);
  c = await counts(page);
  check('delete: Delete key removes the selected connection', c.nodes === 3 && c.edges === 1, JSON.stringify(c));
  await saved(page);
  await page.reload();
  await page.waitForSelector('.gp-editor');
  await settle(page, 300);
  c = await counts(page);
  check('persist: deletions survive a reload', c.nodes === 3 && c.edges === 1, JSON.stringify(c));
});

await step('node editing', async () => {
  await node(page, 'Sweep to mount').click();
  await side.getByLabel('Label').fill('Mount and settle');
  await side.getByRole('button', { name: /^Position/i }).click();
  await settle(page, 200);
  check('edit: label and kind change on the canvas', (await page.locator('[data-node-id].k-position[aria-label*="Mount and settle" i]').count()) === 1);
  await side.getByRole('button', { name: 'Link to a technique or position' }).click();
  await page.getByLabel('Search the encyclopedia').fill('mount');
  await page.getByRole('dialog').getByRole('button', { name: /^Mount/i }).first().click();
  await settle(page, 200);
  check('edit: node linked to an encyclopedia position', (await side.getByRole('link', { name: 'Open technique' }).getAttribute('href')) === '#/learn/t/mount-position');
  await saved(page);
  const plan = await readPlans(page, id);
  check('edit: link saved', plan.nodes.some((n) => n.label === 'Mount and settle' && n.kind === 'position' && n.techniqueId === 'mount-position'));
  await shot(page, 'd-13-node-selected');
});

await step('plan options', async () => {
  await page.getByRole('button', { name: 'Plan options' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill('Renamed in editor');
  await settle(page, 200);
  await shot(page, 'd-14-plan-options');
  await page.getByRole('dialog').getByRole('button', { name: 'Left to right' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await saved(page);
  const plan = await readPlans(page, id);
  const e = plan.edges[0];
  const root = plan.nodes.find((x) => x.id === e.from), kid = plan.nodes.find((x) => x.id === e.to);
  check('plan options: rename saved', plan.name === 'Renamed in editor');
  check('plan options: left-to-right layout puts the child to the right of its parent', kid.x > root.x + 176 && overlaps(plan.nodes) === 0, `${root.x} -> ${kid.x}`);
  await shot(page, 'd-15-left-to-right');
});

await step('template + list actions', async () => {
  await page.goto(`${BASE}#/game`);
  // starters depend on the rank (nothing unsafe for a child), so without a profile only the blank canvas is offered
  await page.getByRole('button', { name: 'New plan' }).click();
  await settle(page, 300);
  check('new plan: no starters until the rank is known', (await page.locator('.gp-tpl').count()) === 1);
  await page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('rollforge');
    r.onsuccess = () => { const db = r.result, t = db.transaction('profile', 'readwrite'); t.objectStore('profile').put({ id: 'me', name: 'Synthetic Tester', rank: { system: 'adult', belt: 'blue', stripes: 0 }, dominantSide: 'right', attire: 'both', goals: [], weeklyTarget: 3, competes: false, environment: 'forge', quality: 'low', reduceMotion: false, createdAt: new Date().toISOString(), onboarded: true }); t.oncomplete = () => { db.close(); res(); }; t.onerror = () => rej(t.error); };
  }));
  await page.reload();
  await page.getByRole('button', { name: 'New plan' }).click();
  await page.getByRole('button', { name: /Closed guard attack chain/ }).click();
  await page.getByRole('button', { name: 'Create plan' }).click();
  await page.waitForSelector('.gp-editor');
  await settle(page, 600);
  const tplId = await planId(page);
  const tpl = await readPlans(page, tplId);
  check('template: closed guard chain created from real encyclopedia ids', tpl.nodes.length === 16 && tpl.nodes.filter((n) => n.techniqueId).length === 10 && overlaps(tpl.nodes) === 0, `${tpl.nodes.length} nodes, ${tpl.nodes.filter((n) => n.techniqueId).length} linked`);
  await shot(page, 'd-16-template-editor');
  check('editor: no control under 44 px', (await smallTargets(page, '.gp-editor')).length === 0, (await smallTargets(page, '.gp-editor')).join(' | '));
  await node(page, 'Hip bump sweep').click();
  await settle(page, 200);
  await shot(page, 'd-17-template-node-selected');
  check('open technique: selected technique node links to #/learn/t/<id>', (await side.getByRole('link', { name: 'Open technique' }).getAttribute('href')) === '#/learn/t/hip-bump-sweep');

  await page.goto(`${BASE}#/game`);
  await page.getByRole('button', { name: 'New plan' }).click();
  await page.getByRole('button', { name: /Escape first/ }).click();
  await page.getByRole('button', { name: 'Create plan' }).click();
  await page.waitForSelector('.gp-editor');
  await settle(page, 600);
  await shot(page, 'd-18-template-escape');

  await page.goto(`${BASE}#/game`);
  await page.getByRole('heading', { name: 'Saved plans' }).waitFor();
  await settle(page, 300);
  check('list: three plans listed with attire, node count and updated date', (await page.locator('.gp-plan').count()) === 3 && /Gi and no-gi · 16 nodes · updated today/.test(await page.locator('.gp-plan', { hasText: 'Closed guard attack chain' }).innerText()));
  await shot(page, 'd-19-list');
  // rename
  await page.getByRole('button', { name: 'Actions for Renamed in editor' }).click();
  await settle(page, 200);
  await shot(page, 'd-20-list-menu');
  await page.getByRole('dialog').getByRole('button', { name: 'Name and purpose' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('My first plan');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await page.locator('.gp-plan', { hasText: 'My first plan' }).waitFor();
  check('list: rename', (await readPlans(page, id)).name === 'My first plan');
  // duplicate
  await page.getByRole('button', { name: 'Actions for My first plan' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Duplicate' }).click();
  await page.locator('.gp-plan', { hasText: 'My first plan (copy)' }).waitFor();
  let all = await readPlans(page);
  const copy = all.find((p) => p.name === 'My first plan (copy)');
  check('list: duplicate makes an independent copy', all.length === 4 && copy.id !== id && copy.nodes.length === 3);
  // export
  await page.getByRole('button', { name: 'Actions for Closed guard attack chain' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: 'Export as JSON' }).click()]);
  const file = `${OUT}/../export.json`;
  await download.saveAs(file);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  check('list: export writes a plan file', json.app === 'rollforge' && json.kind === 'game-plan' && json.plan.nodes.length === 16 && json.plan.edges.length === 15, download.suggestedFilename());
  // import
  await page.locator('input[type=file]').setInputFiles(file);
  await page.waitForFunction(() => document.querySelectorAll('.gp-plan').length === 5);
  all = await readPlans(page);
  const imported = all.filter((p) => p.name === 'Closed guard attack chain');
  check('list: import adds the plan under a new id', all.length === 5 && imported.length === 2 && imported[0].id !== imported[1].id && imported.every((p) => p.nodes.length === 16));
  // import of a bad file is refused with a message
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await page.locator('[role="alert"].note').waitFor();
  check('list: a file that is not a plan is refused with an error note', /not a ROLLFORGE game plan/.test(await page.locator('[role="alert"].note').innerText()) && (await readPlans(page)).length === 5);
  await shot(page, 'd-21-list-import-error');
  // delete with confirm
  await page.getByRole('button', { name: 'Actions for My first plan (copy)' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await settle(page, 200);
  await shot(page, 'd-22-delete-confirm');
  check('list: delete asks for confirmation first', (await readPlans(page)).length === 5 && await page.getByRole('dialog', { name: 'Delete this plan?' }).isVisible());
  await page.getByRole('dialog').getByRole('button', { name: 'Delete plan' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.gp-plan').length === 4);
  check('list: confirmed delete removes the plan', (await readPlans(page)).length === 4);
  check('list: no control under 44 px', (await smallTargets(page, '.page')).length === 0, (await smallTargets(page, '.page')).join(' | '));
});

await ctx.close();
await browser.close();
summary();
