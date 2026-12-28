import { check, chromium, open, settle, shot, summary, step, counts, node, saved } from './lib.mjs';
const APP = 'http://localhost:5173/';
const browser = await chromium.launch();
for (const mobile of [true, false]) {
  const t = mobile ? 'm' : 'd';
  const { ctx, page } = await open(browser, `${t}-shell`, mobile);
  // these checks are about the map; a narrow screen opens on the outline, so choose the map as a user would
  if (mobile) await ctx.addInitScript(() => localStorage.setItem('rollforge:gameplan-mode', 'map'));
  const tap = (loc) => (mobile ? loc.tap() : loc.click());
  await step(`${t} shell`, async () => {
    await page.goto(`${APP}#/game`);
    await settle(page, 1500);
    // a fresh browser profile lands on onboarding: mark this throwaway profile as onboarded through the app's own data module
    await page.evaluate(async () => { const m = await import('/src/data/db.ts'); await m.saveProfile({ onboarded: true, name: 'Test' }); });
    await page.goto(`${APP}#/game`);
    await page.reload();
    await settle(page, 2500);
    await shot(page, `${t}-50-shell-list`);
    const hash = await page.evaluate(() => location.hash);
    const hasList = await page.getByRole('heading', { name: 'Game plans', exact: true }).count();
    check(`${t} shell: #/game renders the plan list inside the real app shell`, hasList === 1, `hash ${hash}`);
    if (!hasList) return;
    await tap(page.getByRole('button', { name: 'New plan' }).first());
    await tap(page.getByRole('button', { name: /Closed guard attack chain/ }));
    await tap(page.getByRole('button', { name: 'Create plan' }));
    await page.waitForSelector('.gp-editor');
    await settle(page, 900);
    await shot(page, `${t}-51-shell-editor`);
    const geo = await page.evaluate(() => {
      const e = document.querySelector('.gp-editor').getBoundingClientRect(), c = document.querySelector('.gp-canvas').getBoundingClientRect();
      const nav = [...document.querySelectorAll('nav')].map((n) => { const r = n.getBoundingClientRect(); return { cls: n.className, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; });
      return { editor: { top: Math.round(e.top), bottom: Math.round(e.bottom), left: Math.round(e.left), right: Math.round(e.right) }, canvas: { top: Math.round(c.top), bottom: Math.round(c.bottom), h: Math.round(c.height) }, nav, vh: innerHeight, vw: innerWidth, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth };
    });
    console.log(JSON.stringify(geo));
    check(`${t} shell: editor fits the viewport without page scroll`, geo.scrollH <= geo.vh + 1 && geo.scrollW <= geo.vw && geo.canvas.h > 300, `canvas ${geo.canvas.h}px tall`);
    await tap(node(page, 'Hip bump sweep'));
    await settle(page, 400);
    await shot(page, `${t}-52-shell-editor-selected`);
    const c = await counts(page);
    check(`${t} shell: node selection works in the shell`, (await node(page, 'Hip bump sweep').getAttribute('aria-pressed')) === 'true' && c.nodes === 16);
    await saved(page);
    await tap(page.getByRole('link', { name: 'What happens next? walkthrough' }));
    await page.waitForSelector('.gp-now');
    await settle(page, 400);
    await shot(page, `${t}-53-shell-play`);
    check(`${t} shell: walkthrough opens in the shell`, /closed guard/i.test(await page.locator('.gp-now h2').innerText()));
    // tidy up: remove the plan this check created in the real app database
    const id = (await page.evaluate(() => location.hash)).split('/')[2];
    await page.evaluate((id) => new Promise((res) => { const r = indexedDB.open('rollforge'); r.onsuccess = () => { const tx = r.result.transaction(['gamePlans', 'kv'], 'readwrite'); tx.objectStore('gamePlans').delete(id); tx.objectStore('kv').delete(`gameplan-view:${id}`); tx.oncomplete = () => res(true); }; }), id);
  });
  await ctx.close();
}
await browser.close();
summary();
