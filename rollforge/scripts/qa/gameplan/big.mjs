import { BASE, check, chromium, counts, node, open, overlaps, planId, readPlans, saved, settle, shot, smallTargets, step, summary, touchDrag, view } from './lib.mjs';
const browser = await chromium.launch();

const rendered = (page) => page.locator('[data-node-id]').count();
const inCanvas = (page) => page.evaluate(() => {
  const c = document.querySelector('.gp-canvas').getBoundingClientRect();
  const all = [...document.querySelectorAll('[data-node-id]')].map((e) => e.getBoundingClientRect());
  return { total: all.length, inside: all.filter((r) => r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1).length };
});

for (const mobile of [false, true]) {
  const t = mobile ? 'm' : 'd';
  const { ctx, page } = await open(browser, `${t}-big`, mobile);
  // these checks are about the map; a narrow screen opens on the outline, so choose the map as a user would
  if (mobile) await ctx.addInitScript(() => localStorage.setItem('rollforge:gameplan-mode', 'map'));
  const panel = page.locator(mobile ? '.gp-dock' : '.gp-side');
  const tap = (loc) => (mobile ? loc.tap() : loc.click());

  await step(`${t} 120: open`, async () => {
    await page.goto(`${BASE}?reset=1&seed=120#/game`);
    await page.waitForSelector('.gp-editor');
    await settle(page, 900);
    const c = await counts(page);
    const plan = await readPlans(page, 'seed-120');
    check(`${t} 120: generated plan opens with 120 nodes, no overlapping boxes`, c.nodes === 120 && (await rendered(page)) === 120 && overlaps(plan.nodes) === 0, `${c.nodes} nodes, ${c.edges} connections`);
    const f = await inCanvas(page);
    check(`${t} 120: first view fits the whole plan`, f.inside === f.total, `${f.inside}/${f.total} inside, zoom ${(await view(page)).k.toFixed(3)}`);
    check(`${t} 120: large-plan hint offers the folded overview`, await page.locator('.gp-banner.quiet').isVisible());
    await shot(page, `${t}-30-120-fit`);
  });

  await step(`${t} 120: drag`, async () => {
    // reload without the seed flag so the plan is not regenerated
    await page.goto(`${BASE}#/game/seed-120`);
    await page.reload();
    await page.waitForSelector('.gp-editor');
    await settle(page, 700);
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await settle(page, 300);
    // a node near the middle of the canvas
    const target = await page.evaluate(() => {
      const c = document.querySelector('.gp-canvas').getBoundingClientRect();
      const cx = c.left + c.width / 2, cy = c.top + c.height * 0.4;
      let best = null, bd = 1e9;
      for (const e of document.querySelectorAll('[data-node-id]')) {
        const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const d = Math.hypot(x - cx, y - cy);
        if (d < bd) { bd = d; best = { id: e.getAttribute('data-node-id'), x, y }; }
      }
      return best;
    });
    const before = (await readPlans(page, 'seed-120')).nodes.find((n) => n.id === target.id);
    await page.evaluate((id) => {
      window.__muts = { self: 0, edges: 0, other: 0 };
      window.__frames = [];
      let last = performance.now();
      const tick = (now) => { window.__frames.push(now - last); last = now; window.__raf = requestAnimationFrame(tick); };
      window.__raf = requestAnimationFrame(tick);
      window.__mo = new MutationObserver((list) => { for (const m of list) { const n = m.target.closest?.('[data-node-id]'); if (n) { if (n.getAttribute('data-node-id') === id) window.__muts.self++; else window.__muts.other++; } else if (m.target.closest?.('[data-edge-id]')) { const e = m.target.closest('[data-edge-id]'); if (e.dataset.from === id || e.dataset.to === id) window.__muts.edges++; else window.__muts.other++; } else window.__muts.other++; } });
      window.__mo.observe(document.querySelector('.gp-svg > g'), { attributes: true, childList: true, subtree: true });
    }, target.id);
    const to = { x: target.x + 70, y: target.y + 50 };
    if (mobile) await touchDrag(page, target, to, 20);
    else { await page.mouse.move(target.x, target.y); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(target.x + (70 * i) / 20, target.y + (50 * i) / 20); await page.waitForTimeout(16); } }
    const during = await page.evaluate(() => { window.__mo.disconnect(); cancelAnimationFrame(window.__raf); const f = window.__frames.slice(2).sort((a, b) => a - b); return { ...window.__muts, frames: f.length, median: f[Math.floor(f.length / 2)], worst: f[f.length - 1] }; });
    if (!mobile) await page.mouse.up();
    await settle(page, 300);
    check(`${t} 120: dragging writes only the dragged node and its own edges (no layout thrash)`, during.self > 0 && during.other === 0, JSON.stringify(during));
    await saved(page);
    const after = (await readPlans(page, 'seed-120')).nodes.find((n) => n.id === target.id);
    const k = (await view(page)).k;
    check(`${t} 120: dragged position saved`, Math.abs(after.x - before.x - 70 / k) <= 3 && Math.abs(after.y - before.y - 50 / k) <= 3, `${before.x},${before.y} -> ${after.x},${after.y}`);
    await page.keyboard.press('Control+z');
    await settle(page, 300);
  });

  await step(`${t} 120: focus + collapse`, async () => {
    await tap(page.getByRole('button', { name: 'Fit to screen' }));
    await settle(page, 300);
    // pick a node that has both a parent and children: use the first child of the first root with children
    const plan = await readPlans(page, 'seed-120');
    const kids = new Map(); const hasParent = new Set();
    for (const e of plan.edges) { kids.set(e.from, (kids.get(e.from) ?? 0) + 1); hasParent.add(e.to); }
    const pick = plan.nodes.find((n) => hasParent.has(n.id) && (kids.get(n.id) ?? 0) >= 2);
    await tap(page.getByRole('button', { name: 'Find a node' }));
    await page.getByLabel('Search this plan').fill(pick.label);
    await settle(page, 200);
    await tap(page.getByRole('dialog').locator('button.item, .item button, button').filter({ hasText: pick.label }).first());
    await settle(page, 400);
    const sel = await page.locator('[data-node-id][aria-pressed="true"]').getAttribute('data-node-id');
    const box = await page.locator('[data-node-id][aria-pressed="true"]').boundingBox();
    const cv = await page.locator('.gp-canvas').boundingBox();
    check(`${t} 120: find jumps to a node (selected and brought into view)`, !!sel && box.x >= cv.x && box.x + box.width <= cv.x + cv.width && box.y >= cv.y && box.y + box.height <= cv.y + cv.height, `zoom ${(await view(page)).k.toFixed(2)}`);
    await shot(page, `${t}-31-120-find-jump`);

    await tap(page.getByRole('button', { name: 'Focus mode' }));
    await settle(page, 400);
    const dim = await page.locator('[data-node-id].is-dim').count();
    const lit = 120 - dim;
    check(`${t} 120: focus mode dims everything outside the selected branch`, dim > 0 && lit >= 2 && (await page.locator('[data-node-id][aria-pressed="true"].is-dim').count()) === 0, `${lit} in the branch, ${dim} dimmed`);
    await shot(page, `${t}-32-120-focus`);
    await tap(page.getByRole('button', { name: 'Focus mode' }));
    await settle(page, 200);
    check(`${t} 120: leaving focus mode restores everything`, (await page.locator('[data-node-id].is-dim').count()) === 0);

    const beforeN = await rendered(page);
    if (mobile) { await panel.getByRole('button', { name: 'Collapse' }).scrollIntoViewIfNeeded(); }
    await tap(panel.getByRole('button', { name: 'Collapse' }));
    await settle(page, 400);
    const afterN = await rendered(page);
    const badge = (await page.locator(`.gp-badge[data-handle-id="${sel}"]`).textContent())?.trim();
    check(`${t} 120: collapsing a branch hides its nodes and shows a +N badge`, afterN < beforeN && badge === `+${beforeN - afterN}`, `${beforeN} -> ${afterN} rendered, badge "${badge}"`);
    await shot(page, `${t}-33-120-collapsed-branch`);
    await saved(page);
    await page.reload();
    await page.waitForSelector('.gp-editor');
    await settle(page, 600);
    check(`${t} 120: collapsed state survives a reload`, (await rendered(page)) === afterN && (await page.locator(`.gp-badge[data-handle-id="${sel}"]`).count()) === 1);
    // expand again by tapping the badge
    const b = await page.locator(`.gp-badge[data-handle-id="${sel}"]`).boundingBox();
    if (mobile) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await settle(page, 400);
    check(`${t} 120: tapping the badge expands the branch again`, (await rendered(page)) === beforeN, `${await rendered(page)} rendered`);
  });

  await step(`${t} 120: overview`, async () => {
    await tap(page.locator('.gp-banner.quiet').getByRole('button', { name: 'Overview' }));
    await settle(page, 500);
    const n = await rendered(page);
    const f = await inCanvas(page);
    await saved(page);
    const plan = await readPlans(page, 'seed-120');
    const shownIds = await page.locator('[data-node-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-node-id')));
    const shown = plan.nodes.filter((x) => shownIds.includes(x.id));
    check(`${t} 120: Overview folds every branch and re-packs what is left`, n < 40 && f.inside === f.total && overlaps(shown) === 0 && (await page.locator('.gp-badge').count()) > 0, `${n} nodes shown, ${await page.locator('.gp-badge').count()} badges, zoom ${(await view(page)).k.toFixed(2)}`);
    await shot(page, `${t}-34-120-overview`);
    await tap(page.getByRole('button', { name: 'Plan options' }).first());
    await tap(page.getByRole('dialog').getByRole('button', { name: 'Expand all' }));
    await settle(page, 500);
    const plan2 = await (async () => { await saved(page); return readPlans(page, 'seed-120'); })();
    check(`${t} 120: Expand all brings back all 120 without overlaps`, (await rendered(page)) === 120 && overlaps(plan2.nodes) === 0);
  });

  await step(`${t} 120: minimap`, async () => {
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await tap(page.getByRole('button', { name: 'Zoom in' }));
    await settle(page, 300);
    const v0 = await view(page);
    const m = await page.locator('.gp-mini').boundingBox();
    const p = { x: m.x + m.width * 0.8, y: m.y + m.height * 0.5 };
    if (mobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    await settle(page, 300);
    const v1 = await view(page);
    check(`${t} 120: tapping the minimap moves the view there`, v1.k === v0.k && v1.x < v0.x - 50, `x ${v0.x.toFixed(0)} -> ${v1.x.toFixed(0)}`);
    await shot(page, `${t}-35-120-zoomed-minimap`);
    check(`${t} 120: no control under 44 px`, (await smallTargets(page, '.gp-editor')).length === 0, (await smallTargets(page, '.gp-editor')).join(' | '));
  });

  await step(`${t} 120: left to right`, async () => {
    await page.goto(`${BASE}?seed=120&lr=1#/game`);
    await page.waitForSelector('.gp-editor');
    await page.waitForFunction(() => location.hash.includes('seed-120-lr'));
    await settle(page, 900);
    const plan = await readPlans(page, 'seed-120-lr');
    const f = await inCanvas(page);
    check(`${t} 120: left-to-right variant lays out without overlaps and fits`, plan.nodes.length === 120 && overlaps(plan.nodes) === 0 && f.inside === f.total, `zoom ${(await view(page)).k.toFixed(3)}`);
    await shot(page, `${t}-36-120-left-to-right`);
  });
  await ctx.close();
}
await browser.close();
summary();
