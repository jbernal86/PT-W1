// Feeds hostile and broken backup files to Settings, Your data, then checks what was offered, what was stored and whether the app still runs.
//   npx tsx scripts/qa/import-fuzz.mjs     (ONLY=regexp of case names)
import { launch, open, seedPage, go, dump, save, checker, BASE } from './lib.mjs';
import { makeHistory, toBackup } from './seed.mjs';
const { rows, check } = checker();
const b = await launch({ webgl: false });
const good = () => toBackup(makeHistory(5));
const mut = (fn) => { const f = good(); fn(f); return JSON.stringify(f); };
const CASES = [
  // name, file text, what the app must do: refuse to replace, offer only what is readable and say so, or accept
  ['not JSON', 'hello', 'refuse'], ['truncated', JSON.stringify(good()).slice(0, 900), 'refuse'], ['empty file', '', 'refuse'], ['null', 'null', 'refuse'], ['array', '[]', 'refuse'],
  ['another app', mut((f) => { f.app = 'other'; }), 'refuse'], ['newer schema', mut((f) => { f.schema = 99; }), 'refuse'], ['schema is a string', mut((f) => { f.schema = '1'; }), 'refuse'],
  ['schema 0', mut((f) => { f.schema = 0; }), 'refuse'], ['schema -5', mut((f) => { f.schema = -5; }), 'refuse'],
  ['no data tables at all', JSON.stringify({ app: 'rollforge', schema: 1, exportedAt: 'x', data: {} }), 'refuse'],
  ['row without key', mut((f) => { delete f.data.sessions[0].id; }), 'skip'], ['table is not a list', mut((f) => { f.data.sessions = {}; }), 'refuse'],
  ['unknown extra table', mut((f) => { f.data.evil = [{ id: 1 }]; }), 'accept'],
  ['prototype pollution', JSON.stringify(good()).replace('"data":{', '"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"data":{"__proto__":{"polluted":1},'), 'accept'],
  ['HTML in every string', mut((f) => { const x = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>'; for (const s of f.data.sessions) { s.notes = x; s.wins = x; s.instructor = x; s.tags = [x]; } f.data.profile[0].name = x; f.data.gamePlans[0].name = x; f.data.gamePlans[0].nodes[0].label = x; f.data.tournaments[0].name = x; f.data.progress[0].note = x; }), 'accept'],
  ['session without techniques', mut((f) => { delete f.data.sessions[0].techniques; }), 'skip'], ['session without tags', mut((f) => { delete f.data.sessions[0].tags; }), 'skip'],
  ['session date is a number', mut((f) => { f.data.sessions[0].date = 12345; }), 'skip'], ['session date is garbage', mut((f) => { f.data.sessions[0].date = 'not-a-date'; }), 'skip'],
  ['duration null (NaN in JSON)', mut((f) => { f.data.sessions[0].durationMin = null; }), 'skip'], ['duration 1e308', mut((f) => { f.data.sessions[0].durationMin = 1e308; f.data.sessions[1].durationMin = 1e308; }), 'skip'],
  ['duration is a string', mut((f) => { f.data.sessions[0].durationMin = '90'; }), 'skip'], ['unknown session type and technique', mut((f) => { f.data.sessions[0].type = 'zzz'; f.data.sessions[0].techniques = [{ techniqueId: 'nope', outcome: 'zzz' }]; }), 'skip'],
  ['profile without rank', mut((f) => { delete f.data.profile[0].rank; }), 'refuse'], ['profile without look', mut((f) => { delete f.data.profile[0].look; }), 'refuse'], ['unknown belt', mut((f) => { f.data.profile[0].rank.belt = 'rainbow'; }), 'refuse'],
  ['no profile table', mut((f) => { delete f.data.profile; }), 'refuse'], ['exportedAt is an object', mut((f) => { f.exportedAt = {}; }), 'accept'],
];
const only = process.env.ONLY && new RegExp(process.env.ONLY);
const SCREENS = ['#/home', '#/train', '#/train/s/s-7-0', '#/progress', '#/progress/coach', '#/learn', '#/game', '#/compete', '#/settings'];
const { ctx, page } = await open(b); const seed = makeHistory(20); await seedPage(page, seed); let dirty = false;
for (const [name, text, want] of CASES) {
  if (only && !only.test(name)) continue;
  if (dirty) { await seedPage(page, seed); dirty = false; } else await go(page, '#/settings', 120);
  const before = JSON.stringify(await dump(page)); await go(page, '#/settings/data');
  await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(180);
  const said = (await page.locator('.note.red, .note.warn, .sheet').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
  const plain = await page.getByRole('button', { name: 'Replace my data' }).count(), partial = await page.getByRole('button', { name: 'Replace with what is readable' }).count();
  const got = plain ? 'accept' : partial ? 'skip' : 'refuse'; let detail = said.slice(0, 150), ok = got === want && (want === 'accept' || said.length > 20);
  if (got === 'refuse') ok &&= JSON.stringify(await dump(page)) === before;
  else {
    dirty = true;
    await page.getByRole('button', { name: plain ? 'Replace my data' : 'Replace with what is readable' }).click(); await page.waitForTimeout(350); await page.goto('about:blank'); await page.goto(BASE); await page.waitForSelector('.nav'); await page.waitForTimeout(150);
    for (const h of SCREENS) { await go(page, h, 100); const t = await page.evaluate(() => document.body.innerText); if (/something broke|could not (be shown|open)|(?<!what )went wrong|set up my profile/i.test(t) || t.trim().length < 20 || /\bNaN\b|Infinity|Invalid Date|undefined/.test(t)) { ok = false; detail = `${h} is broken: ${t.replace(/\s+/g, ' ').slice(0, 120)}`; } }
    if (await page.evaluate(() => window.__xss || ({}).polluted)) { ok = false; detail = 'script ran or prototype polluted'; }
  }
  check(`${name}: ${want}`, ok, `${got}. ${detail}`);
}
if (!only) { // a very large file
  await seedPage(page, seed); await go(page, '#/settings/data'); const f = toBackup(makeHistory(10000)); f.data.sessions.forEach((s) => { s.notes += 'x'.repeat(3000); }); const buf = Buffer.from(JSON.stringify(f));
  const t0 = Date.now(); await page.setInputFiles('input[type=file]', { name: 'big.json', mimeType: 'application/json', buffer: buf }); const btn = page.getByRole('button', { name: 'Replace my data' }); await btn.waitFor({ timeout: 40000 }); await btn.click(); await page.locator('.sheet').waitFor({ state: 'detached', timeout: 60000 }); await page.waitForTimeout(400);
  const n = (await dump(page)).sessions.length; check(`large file: ${(buf.length / 1e6).toFixed(0)} MB, 10,000 sessions restores`, n === 10000, `${n} sessions in ${Date.now() - t0} ms`);
}
await ctx.close(); save('import.json', rows); await b.close();
const failed = rows.filter((r) => !r.ok).length; console.log(`\n${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0);
