// Functional pass at 390x844: tournaments, matches, record, rules, simulator, timer. Captures the mobile screenshots.
import { chromium, VIEW, check, eq, watch, go, hash, shot, shotFull, text, tid, summary, isoPlusDays } from './lib.mjs';
import { writeFileSync } from 'node:fs';

const browser = await chromium.launch();
const ctx = await browser.newContext(VIEW.mobile);
const page = await ctx.newPage();
watch(page, 'mobile');

// ---------------------------------------------------------------- hub, empty
await go(page, '/compete');
check('hub empty state shown', await page.getByText('Nothing logged here yet').isVisible());
check('hub empty state has no record block', (await tid(page, 'record').count()) === 0);
check('hub tools link to sim / timer / rules', (await page.locator('a.cp-tool').count()) === 3);
await shot(page, 'm-hub-empty');

// a game plan to link (game plans are built on another screen)
await page.evaluate(async () => {
  const now = '2026-12-01T10:00:00';
  await window.RFDB.gamePlans.put({ id: 'gp-test', name: 'Closed guard A-game', attire: 'gi', nodes: [{ id: 'n1', kind: 'position', label: 'Closed guard', x: 0, y: 0 }], edges: [], createdAt: now, updatedAt: now });
});

// ---------------------------------------------------------------- create a tournament
await page.getByRole('link', { name: 'Plan a tournament' }).click();
await page.waitForSelector('[data-testid="t-name"]');
check('route is /compete/t/new', (await page.evaluate(() => location.hash)) === '#/compete/t/new');
// save with nothing filled in: validation, no navigation
await tid(page, 't-save').click();
check('editor validates the name', await page.getByText('Give the tournament a name.').isVisible());
await tid(page, 't-name').fill('Winter Open');
await tid(page, 't-date').fill(isoPlusDays(14));
await tid(page, 't-ruleset').selectOption('grappling-industries');
check('no weight suggestions when the ruleset data has none', (await page.locator('#cp-weights option').count()) === 0);
check('hint says the data has no weight classes', await page.getByText('The ruleset data has no weight classes for this choice.').isVisible());
await tid(page, 't-ruleset').selectOption('ibjjf');
const giWeights = await page.locator('#cp-weights option').count();
check('weight classes from the ruleset data offered as suggestions (IBJJF gi)', giWeights > 0, `${giWeights} options`);
await tid(page, 't-division').fill('Adult, white belt');
await tid(page, 't-weight').fill('Light');
await tid(page, 't-location').fill('Sports Hall, Leeds');
await tid(page, 't-gameplan').selectOption('gp-test');
await tid(page, 't-notes').fill('First one. Goal: pull guard early, stay calm.');
await shotFull(page, 'm-tournament-editor');
await tid(page, 't-save').click();
await page.waitForSelector('[data-testid="tournament-name"]');
const tHash = await page.evaluate(() => location.hash);
const tId = tHash.replace('#/compete/t/', '');
check('saved and moved to /compete/t/<id>', /^#\/compete\/t\/[0-9a-f-]{8,}$/.test(tHash), tHash);
eq('detail shows the name', await text(page, 'tournament-name'), 'WINTER OPEN');
check('detail shows the countdown', await page.getByText('14 days out').isVisible());
check('linked game plan points at #/game/<id>', (await tid(page, 'game-plan-link').getAttribute('href')) === '#/game/gp-test');

// ---------------------------------------------------------------- add two matches
await tid(page, 'add-match').click();
await page.waitForSelector('[role="dialog"]');
await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Win' }).click(); // the form no longer assumes a win
await page.getByRole('group', { name: 'Method' }).getByRole('button', { name: 'Submission' }).click();
await tid(page, 'finish-input').fill('armbar');
await page.waitForTimeout(600);
const options = await tid(page, 'finish-option').count();
check('finish search returns encyclopedia techniques', options > 0, `${options} options`);
let pickedName = '';
if (options > 0) {
  pickedName = (await tid(page, 'finish-option').first().locator('div').first().innerText()).trim();
  await tid(page, 'finish-option').first().click();
  check('picked finish is shown as an encyclopedia link', (await tid(page, 'finish-picked').innerText()).includes(pickedName), pickedName);
}
for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Increase Points for' }).click();
await page.getByLabel('Minutes').fill('3');
await page.getByLabel('Seconds').fill('20');
await page.getByRole('dialog').locator('textarea').fill('Swept from closed guard, mounted, finished.');
await shot(page, 'm-match-sheet');
await tid(page, 'match-save').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
eq('one match listed after first save', await tid(page, 'match-row').count(), 1);

await tid(page, 'add-match').click();
await page.waitForSelector('[role="dialog"]');
await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Loss' }).click();
await page.getByRole('group', { name: 'Method' }).getByRole('button', { name: 'Points' }).click();
for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Increase Points for' }).click();
for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Increase Points against' }).click();
await tid(page, 'match-save').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
eq('two matches listed', await tid(page, 'match-row').count(), 2);
eq('tournament record line', await text(page, 'tournament-record'), '1-1-0 (W-L-D) from 2');

// checklist: tick two, add one
const items = tid(page, 'check-item');
const before = await items.count();
await items.nth(0).getByRole('checkbox').click();
await items.nth(1).getByRole('checkbox').click();
await tid(page, 'check-input').fill('Cut nails');
await tid(page, 'check-input').press('Enter');
eq('checklist count after ticking two and adding one', await text(page, 'checklist-count'), `2 of ${before + 1} done`);
await shotFull(page, 'm-tournament-detail');

// ---------------------------------------------------------------- reload: persistence
await page.reload();
await page.waitForSelector('[data-testid="tournament-name"]');
eq('after reload: tournament name', await text(page, 'tournament-name'), 'WINTER OPEN');
eq('after reload: two matches', await tid(page, 'match-row').count(), 2);
eq('after reload: checklist', await text(page, 'checklist-count'), `2 of ${before + 1} done`);
check('after reload: custom checklist item kept', await page.getByText('Cut nails').isVisible());
check('after reload: facts kept', (await page.locator('.cp-facts').innerText()).includes('Light') && (await page.locator('.cp-facts').innerText()).includes('Sports Hall, Leeds'));
const stored = await page.evaluate(async (id) => ({ t: await window.RFDB.tournaments.get(id), m: await window.RFDB.matches.where('tournamentId').equals(id).toArray() }), tId);
check('stored tournament row is complete', stored.t.rulesetId === 'ibjjf' && stored.t.attire === 'gi' && stored.t.status === 'planned' && stored.t.gamePlanId === 'gp-test' && stored.t.division === 'Adult, white belt');
const sub = stored.m.find((m) => m.method === 'submission');
check('stored submission match: win, 4-0, 200 s, finish is a technique id', sub && sub.result === 'win' && sub.pointsFor === 4 && sub.pointsAgainst === 0 && sub.durationSec === 200 && /^[a-z0-9-]+$/.test(sub.finish ?? ''), JSON.stringify(sub));

// ---------------------------------------------------------------- hub totals
await hash(page, '/compete');
await page.waitForSelector('[data-testid="record"]');
eq('record wins', await text(page, 'rec-wins'), '1');
eq('record losses', await text(page, 'rec-losses'), '1');
eq('record draws', await text(page, 'rec-draws'), '0');
eq('record shows its sample size', (await text(page, 'record-n')).toUpperCase(), 'FROM 2 MATCHES');
eq('submissions for', await text(page, 'subs-for'), '1');
eq('submissions against', await text(page, 'subs-against'), '0');
check('by method: submission 1 W 0 L', (await text(page, 'method-submission')).includes('1 W · 0 L'));
check('by method: points 0 W 1 L', (await text(page, 'method-points')).includes('0 W · 1 L'));
eq('next-up countdown is 14 days', await text(page, 'days-out'), '14');

// a match with no tournament, then edit it, then delete it
await page.getByRole('button', { name: 'Add' }).click();
await page.waitForSelector('[role="dialog"]');
eq('new loose match defaults to no tournament', await tid(page, 'match-tournament').inputValue(), '');
await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Draw' }).click();
await page.getByRole('group', { name: 'Method' }).getByRole('button', { name: 'Decision' }).click();
await tid(page, 'match-save').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
eq('record after a loose draw: draws', await text(page, 'rec-draws'), '1');
eq('record after a loose draw: sample size', (await text(page, 'record-n')).toUpperCase(), 'FROM 3 MATCHES');
await tid(page, 'match-row').first().click();
await page.waitForSelector('[role="dialog"]');
await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Win' }).click();
await tid(page, 'match-save').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
eq('edit match: draw changed to win', await text(page, 'rec-wins'), '2');
await tid(page, 'match-row').first().click();
await page.waitForSelector('[role="dialog"]');
await tid(page, 'match-delete').click();
await tid(page, 'match-delete-confirm').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
eq('delete match: back to 1 win', await text(page, 'rec-wins'), '1');
eq('delete match: sample size back to 2', (await text(page, 'record-n')).toUpperCase(), 'FROM 2 MATCHES');

// a second, finished tournament so the hub shows both lists
await hash(page, '/compete/t/new');
await page.waitForSelector('[data-testid="t-name"]');
await tid(page, 't-name').fill('Autumn Classic');
await tid(page, 't-date').fill(isoPlusDays(-70));
await tid(page, 't-ruleset').selectOption('adcc');
await page.getByRole('group', { name: 'Attire' }).getByRole('button', { name: 'No-gi' }).click();
check('ADCC no-gi weight suggestions offered', (await page.locator('#cp-weights option').count()) > 0);
await tid(page, 't-weight').fill('-76 kg');
await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Done' }).click();
await tid(page, 't-placing').fill('Bronze');
await tid(page, 't-save').click();
await page.waitForSelector('[data-testid="tournament-name"]');
const t2 = (await page.evaluate(() => location.hash)).replace('#/compete/t/', '');
// edit it again through ?edit=1
await page.getByRole('link', { name: 'Edit details' }).click();
await page.waitForSelector('[data-testid="t-name"]');
eq('edit form is prefilled', await tid(page, 't-placing').inputValue(), 'Bronze');
await tid(page, 't-location').fill('Manchester');
await tid(page, 't-save').click();
await page.waitForSelector('[data-testid="tournament-name"]');
check('edit saved', (await page.locator('.cp-facts').innerText()).includes('Manchester'));
// one match in it, logged through the sheet
await tid(page, 'add-match').click();
await page.waitForSelector('[role="dialog"]');
await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Win' }).click(); // the form no longer assumes a win
await page.getByRole('group', { name: 'Method' }).getByRole('button', { name: 'Points' }).click();
for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Increase Points for' }).click();
await tid(page, 'match-save').click();
await page.waitForSelector('[role="dialog"]', { state: 'detached' });
// quick status control on the detail page
await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Withdrawn' }).click();
await page.waitForTimeout(300);
eq('status control persists', await page.evaluate((id) => window.RFDB.tournaments.get(id).then((t) => t.status), t2), 'withdrawn');
await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Done' }).click();
await page.waitForTimeout(300);

await hash(page, '/compete');
await page.waitForSelector('[data-testid="record"]');
eq('hub lists both tournaments', await tid(page, 'tournament-item').count(), 2);
eq('record totals with the second tournament: wins', await text(page, 'rec-wins'), '2');
await page.waitForTimeout(2800); // let the toast clear
await shot(page, 'm-hub-populated');
await shotFull(page, 'm-hub-populated-full');

// delete flow on a throwaway tournament
await hash(page, '/compete/t/new');
await tid(page, 't-name').fill('Throwaway');
await tid(page, 't-date').fill(isoPlusDays(40));
await tid(page, 't-save').click();
await page.waitForSelector('[data-testid="tournament-name"]');
await tid(page, 'tournament-delete').click();
await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
await page.waitForSelector('[data-testid="record"]');
eq('tournament delete returns to the hub with two left', await tid(page, 'tournament-item').count(), 2);
await hash(page, '/compete/t/does-not-exist');
check('unknown tournament id shows a not-found state', await page.getByText('Tournament not found').isVisible());

// keep the data for the other viewports
const dump = await page.evaluate(async () => ({ tournaments: await window.RFDB.tournaments.toArray(), matches: await window.RFDB.matches.toArray(), gamePlans: await window.RFDB.gamePlans.toArray(), kv: await window.RFDB.kv.toArray() }));
writeFileSync(new URL('./seed.json', import.meta.url), JSON.stringify(dump, null, 2));

// ---------------------------------------------------------------- rules
const data = JSON.parse((await import('node:fs')).readFileSync('/home/user/PT-W1/rollforge/src/data/rulesets.json', 'utf8'));
await hash(page, '/compete/rules');
const offered = data.rulesets.filter((r) => r.verified);
eq('rules index lists every verified ruleset in the data', await tid(page, 'ruleset-item').count(), offered.length);
const tags = await tid(page, 'ruleset-item').evaluateAll((els) => els.map((e) => ({ flag: e.dataset.verified, tag: e.querySelector('.tag').textContent })));
check('each index row is labelled from its verified flag', tags.every((t) => (t.flag === 'true' ? t.tag === 'Verified' : t.tag === 'Unverified')), JSON.stringify(tags.map((t) => t.tag)));
eq('no unverified ruleset is listed', tags.filter((t) => t.tag === 'Unverified').length, 0);
check('authority line on the index', await page.getByText("The organizer's current rule book is the authority.").first().isVisible());
await shotFull(page, 'm-rules-index');

for (const r of data.rulesets) {
  await hash(page, `/compete/rules/${r.id}`);
  const body = await page.locator('.page').innerText();
  const banner = await text(page, 'ruleset-verification');
  const okLabel = r.verified
    ? banner.includes('Verified against the official rule book on') && !body.includes('Unverified — confirm with the organizer')
    : banner.includes('Unverified — confirm with the organizer') && !body.includes('Verified against the official rule book');
  check(`rules/${r.id}: label matches verified=${r.verified}`, okLabel);
  const srcs = await page.locator('a.cp-src').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check(`rules/${r.id}: every source link is the data's sourceUrl (${srcs.length} links)`, srcs.length >= 7 && srcs.every((h) => h === r.sourceUrl));
  check(`rules/${r.id}: authority line present`, body.includes("The organizer's current rule book is the authority"));
  const rows = await page.locator('[data-testid="rules-scoring"] tbody tr').count();
  eq(`rules/${r.id}: scoring rows`, rows, r.scoring.length);
}
await hash(page, '/compete/rules/ibjjf');
const ib = data.rulesets.find((r) => r.id === 'ibjjf');
const scoringText = await tid(page, 'rules-scoring').innerText();
check('IBJJF scoring table shows the data values', ib.scoring.every((s) => scoringText.includes(s.action) && scoringText.includes(`+${s.points}`)));
await shot(page, 'm-rules-ibjjf');
await shotFull(page, 'm-rules-ibjjf-full');
await hash(page, '/compete/rules/naga-nogi');
await shot(page, 'm-rules-unverified');
await hash(page, '/compete/rules/sub-only-ebi');
check('rows without a match length are left out', !/not confirmed/i.test(await tid(page, 'rules-durations').innerText()) && (await page.locator('[data-testid="rules-durations"] tbody tr').count()) === data.rulesets.find((r) => r.id === 'sub-only-ebi').matchDurations.filter((d) => d.minutes !== null).length);
await shotFull(page, 'm-rules-ebi-full');
await hash(page, '/compete/rules/nope');
check('unknown ruleset id shows a not-found state', await page.getByText('Ruleset not found').isVisible());

// ---------------------------------------------------------------- simulator
const matchesBefore = await page.evaluate(() => window.RFDB.matches.count());
await hash(page, '/compete/sim');
await page.waitForSelector('[data-testid="sim-console"]');
eq('simulator defaults to IBJJF', await tid(page, 'sim-ruleset').inputValue(), 'ibjjf');
eq('match length comes from the data (adult white = 5:00)', await text(page, 'sim-clock'), '5:00');
await shot(page, 'm-sim-setup');
await tid(page, 'sim-clock-main').click();
await page.waitForTimeout(1300);
await tid(page, 'act-me-takedown').click();
eq('IBJJF takedown = 2', await text(page, 'score-me'), '2');
await tid(page, 'act-me-guard-pass').click();
eq('+ guard pass = 5', await text(page, 'score-me'), '5');
await tid(page, 'act-me-mount').click();
eq('takedown + guard pass + mount = 9', await text(page, 'score-me'), '9');
eq('opponent still 0', await text(page, 'score-opp'), '0');
check('status line explains the lead', (await text(page, 'sim-status')).includes('You lead on points, 9–0.'));
check('clock is running down', (await text(page, 'sim-clock')) !== '5:00', await text(page, 'sim-clock'));
await tid(page, 'act-opp-sweep').click();
await tid(page, 'act-opp-advantage').click();
await page.locator('.app-main').evaluate((el) => el.scrollTo(0, el.querySelector('[data-testid="sim-console"]').offsetTop - 8));
await page.waitForTimeout(200);
await shot(page, 'm-sim-mid');
await tid(page, 'sim-undo').click();
await tid(page, 'sim-undo').click();
eq('undo twice removes the opponent events', await text(page, 'score-opp'), '0');
await tid(page, 'sim-undo').click();
eq('undo once more: 9 → 5', await text(page, 'score-me'), '5');
// IBJJF penalty ladder from the engine: 1st marked, 2nd advantage to the opponent
await tid(page, 'act-me-penalty').click();
eq('1st penalty: no advantage yet', await text(page, 'adv-opp'), '0');
await tid(page, 'act-me-penalty').click();
eq('2nd penalty: advantage to the opponent', await text(page, 'adv-opp'), '1');
eq('penalties counted', await text(page, 'pen-me'), '2');
eq('timeline lists the events', await page.locator('[data-testid="sim-timeline"] li').count(), 4);
await tid(page, 'act-me-submission').click();
const reason = await text(page, 'sim-result-reason');
check('submission ends the match with the engine result text', /^You win by submission at \d+:\d\d\.$/.test(reason), reason);
eq('result headline', (await text(page, 'sim-result-head')).toUpperCase(), 'YOU WIN');
check('scoring buttons are disabled once finished', await tid(page, 'act-me-takedown').isDisabled());
const frozen = await text(page, 'sim-clock');
await page.waitForTimeout(1300);
eq('clock stops when the match ends', await text(page, 'sim-clock'), frozen);
await page.locator('.app-main').evaluate((el) => el.scrollTo(0, el.querySelector('[data-testid="sim-console"]').offsetTop - 8));
await shot(page, 'm-sim-finished');
await tid(page, 'sim-result').scrollIntoViewIfNeeded();
await tid(page, 'sim-note').fill('Practiced calling points out loud for a mount sequence.');
await shotFull(page, 'm-sim-finished-full');
await tid(page, 'sim-save').click();
await page.waitForSelector('[data-testid="sim-note-item"]');
eq('saved as a practice note', await tid(page, 'sim-note-item').count(), 1);
eq('practice note is not a real match', await page.evaluate(() => window.RFDB.matches.count()), matchesBefore);
eq('board resets after saving', await text(page, 'score-me'), '0');
await page.reload();
await page.waitForSelector('[data-testid="sim-console"]');
eq('practice note survives a reload', await tid(page, 'sim-note-item').count(), 1);

// ADCC: no-points first half, negative points, caveat from summary()
await tid(page, 'sim-ruleset').selectOption('adcc');
check('ADCC caveat is shown', (await tid(page, 'sim-caveat').count()) === 1, (await tid(page, 'sim-caveat').innerText()).slice(0, 90));
check('ADCC has no advantage buttons', (await tid(page, 'act-me-advantage').count()) === 0);
await tid(page, 'act-me-guard-pass').click();
eq('ADCC: a score in the no-points period does not count', await text(page, 'score-me'), '0');
check('ADCC: status names the no-points period', (await text(page, 'sim-status')).includes('No-points period'));
await tid(page, 'act-opp-negative-guard-pull').click();
await shotFull(page, 'm-sim-adcc-full');
await tid(page, 'sim-end-time').click();
check('ending on time gives a decision sentence', (await text(page, 'sim-result-reason')).length > 10, await text(page, 'sim-result-reason'));
await tid(page, 'sim-discard').click();
eq('discard clears the match', await page.locator('[data-testid="sim-result"]').count(), 0);
eq('discard saves nothing', await tid(page, 'sim-note-item').count(), 1);

// only the verified rulesets can be picked; a saved setup naming another falls back to the default
const values = await tid(page, 'sim-ruleset').locator('option').evaluateAll((els) => els.map((e) => e.value));
check('unverified rulesets are not offered', values.length === offered.length && offered.every((r) => values.includes(r.id)), JSON.stringify(values));
await page.evaluate(() => window.RFDB.kv.put({ key: 'compete.sim.setup', value: { rulesetId: 'naga-nogi', length: 0, customMin: 5, final: false, under15: false } }));
await page.reload();
await page.waitForSelector('[data-testid="sim-console"]');
eq('a saved unverified ruleset falls back to IBJJF', await tid(page, 'sim-ruleset').inputValue(), 'ibjjf');
check('every offered ruleset has a match length to pick', offered.every((r) => r.matchDurations.some((d) => d.minutes !== null)));
await shotFull(page, 'm-sim-setup-full');

// clock run-out with a frozen-then-jumped clock (what a throttled tab looks like)
await tid(page, 'sim-ruleset').selectOption('ibjjf');
await page.clock.install();
await tid(page, 'sim-clock-main').click();
await page.clock.runFor(1000);
await tid(page, 'act-opp-takedown').click();
await page.clock.fastForward(10 * 60 * 1000);
await page.clock.runFor(500);
await page.waitForSelector('[data-testid="sim-result"]'); // the pump interval predates the fake clock and fires in real time
eq('clock reads 0:00 after a 10 minute jump', await text(page, 'sim-clock'), '0:00');
check('time running out ends the match on points', (await text(page, 'sim-result-reason')) === 'Your opponent wins on points, 2–0.', await text(page, 'sim-result-reason'));
await tid(page, 'sim-undo').click();
await page.clock.runFor(1000);
eq('undo re-opens a match that ended on time (and it stays open)', await page.locator('[data-testid="sim-result"]').count(), 0);
await tid(page, 'sim-new').click();

await browser.close();
summary();
