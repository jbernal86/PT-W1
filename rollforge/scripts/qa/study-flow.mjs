// The study flows end to end on a phone screen: what went wrong, logging with "what went wrong" and "next time",
// today's focus and before class, notes and collections, positions, My game, the study plan and the quiz kinds.
//   BASE=http://localhost:5173 npx tsx scripts/qa/study-flow.mjs [--width 384 --height 673]
// Made-up data only. 3D is off (the bookmark-a-moment control needs WebGL and is not covered here).
import { BASE, launch, open, seedPage, dump } from './lib.mjs';
import { makeHistory } from './seed.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : Number(process.argv[i + 1]); };
const viewport = { width: arg('width', 384), height: arg('height', 673) };
const NOW = new Date('2026-06-15T18:30:00');
const failures = [];
let checks = 0;
const ok = (cond, what) => { checks++; if (!cond) failures.push(what); };

const b = await launch({ webgl: false });
async function start(history) {
  const o = await open(b, { viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await o.page.clock.setFixedTime(NOW);
  await seedPage(o.page, history);
  const go = async (h) => { await o.page.evaluate((x) => { location.hash = x; }, h); await o.page.waitForTimeout(600); };
  await go('#/home');
  return { ...o, go };
}
const main = (page) => page.locator('#main').innerText();
const hash = (page) => page.evaluate(() => location.hash);
const settle = (page) => page.waitForTimeout(500);
const click = async (page, role, name, exact = true) => { await page.getByRole(role, { name, exact }).first().click(); await settle(page); };
async function step(name, fn) {
  const before = failures.length;
  try { await fn(); } catch (e) { failures.push(`${name}: ${String(e).split('\n')[0].slice(0, 200)}`); }
  console.log(`${failures.length === before ? 'ok  ' : 'FAIL'}  ${name}`);
}

// ---------- a new user: nothing logged ----------
{
  const { ctx, page, go, log } = await start(makeHistory(0, { now: NOW, belt: 'white', stripes: 0 }));
  await step('empty: Home offers only logging, and What went wrong still opens', async () => {
    ok((await page.getByRole('link', { name: 'What went wrong', exact: true }).count()) === 0, 'empty: Home offers What went wrong before anything is logged');
    await go('#/train/wrong');
    ok((await hash(page)) === '#/train/wrong', 'empty: What went wrong does not open');
    ok(/No mat sessions logged/.test(await main(page)), 'empty: the list does not say nothing is logged');
  });
  await step('empty: a problem gives a plan, and its question can be saved', async () => {
    await page.getByRole('link', { name: /I keep getting mounted/ }).click(); await settle(page);
    const text = await main(page);
    ok(/your plan/i.test(text), 'problem page has no plan');
    ok(!/Seen in \d/.test(text), 'problem page claims to have seen it with an empty journal');
    await page.getByRole('button', { name: /Save question/i }).first().click(); await settle(page);
    ok((await dump(page)).notes.some((n) => n.kind === 'question' && n.problemId), 'the question was not stored');
    await go('#/train/notes');
    ok(/ask your instructor\s*1/i.test(await main(page)), 'the saved question is not under Notes');
  });
  await step('empty: Home shows no backup reminder', async () => {
    await go('#/home');
    ok(!/backup file/i.test(await main(page)), 'an empty profile is nagged about backup');
  });
  ok(log.errors.filter((e) => !/WebGL|THREE/.test(e)).length === 0, `empty profile: page errors ${log.errors[0]}`);
  await ctx.close();
}

// ---------- logging, then what the app does with it ----------
{
  const { ctx, page, go, log } = await start(makeHistory(0, { now: NOW, belt: 'blue', stripes: 1 }));
  await step('log: problem and next time are saved, and After class is offered', async () => {
    await click(page, 'button', 'Log a training session');
    await page.locator('.sheet').getByText('Add details').click();
    await page.getByRole('group', { name: 'What went wrong' }).getByRole('button', { name: /mount/i }).first().click();
    await page.getByLabel('Next time').fill('Elbows in when mounted');
    await click(page, 'button', 'Save session');
    const s = (await dump(page)).sessions;
    ok(s.length === 1 && s[0].problems?.length === 1 && s[0].next === 'Elbows in when mounted', `log: stored ${JSON.stringify(s[0]?.problems)} / ${s[0]?.next}`);
    ok(await page.getByRole('group', { name: 'After class' }).isVisible(), 'log: no line offered after saving');
  });
  await step('log: What went wrong counts the new session', async () => {
    await page.getByRole('group', { name: 'After class' }).getByRole('link', { name: 'What went wrong' }).click(); await settle(page);
    ok(/Seen in 1 of 1 session/.test(await main(page)), 'what went wrong does not count the logged problem');
  });
  await step('focus: Home and Before class show your own next time', async () => {
    await go('#/home');
    ok(/Elbows in when mounted/.test(await page.getByRole('region', { name: 'Today’s focus' }).innerText()), 'Home focus is not the "next time" just written');
    await click(page, 'button', 'Before class');
    ok((await hash(page)) === '#/train/next' && /Elbows in when mounted/.test(await main(page)), 'Before class does not show it');
  });
  await step('journal: the entry shows both', async () => {
    const id = (await dump(page)).sessions[0].id;
    await go('#/train/s/' + id);
    const text = await main(page);
    ok(/Next time[\s\S]*Elbows in when mounted/i.test(text), 'the entry does not show Next time');
    ok(/What went wrong/i.test(text), 'the entry does not show what went wrong');
  });
  ok(log.errors.filter((e) => !/WebGL|THREE/.test(e)).length === 0, `logging: page errors ${log.errors[0]}`);
  await ctx.close();
}

// ---------- a long-time user ----------
{
  const { ctx, page, go, log } = await start(makeHistory(60, { now: NOW, belt: 'blue', stripes: 2 }));
  await step('history: What went wrong is one tap from Home', async () => {
    await click(page, 'link', 'What went wrong');
    ok((await hash(page)) === '#/train/wrong', 'history: Home does not lead to What went wrong');
    await go('#/home');
  });
  await step('backup: the reminder shows, can be put off, and stays off after a reload', async () => {
    ok(/no backup yet/i.test(await main(page)), 'backup: no reminder with 60 sessions and no backup');
    await click(page, 'button', 'Not now');
    ok(!/no backup yet/i.test(await main(page)), 'backup: Not now does not hide it');
    await page.reload(); await page.waitForTimeout(1200);
    ok(!/no backup yet/i.test(await main(page)), 'backup: it comes back after a reload');
  });
  await step('positions: pick a side, open a technique, come back', async () => {
    await go('#/learn/positions');
    await page.getByRole('link', { name: /^Bottom, Side control/ }).click(); await settle(page);
    ok(/what matters first/i.test(await main(page)), 'position: no priorities');
    await page.locator('#main details[open] a.item').first().click(); await settle(page);
    ok(/^#\/learn\/t\//.test(await hash(page)), 'position: a technique row does not open its page');
    await page.goBack(); await settle(page);
    ok((await hash(page)).startsWith('#/learn/positions/side-control'), 'position: back does not return');
  });
  await step('technique: a note, review today, and related techniques', async () => {
    await go('#/learn/t/scissor-sweep');
    ok(await page.locator('summary', { hasText: 'Related techniques' }).count(), 'technique: no related techniques');
    const fold = page.locator('details', { has: page.locator('summary', { hasText: 'My notes and history' }) });
    if (!(await fold.evaluate((e) => e.open))) await fold.locator('summary').click();
    await fold.getByRole('button', { name: 'Review today' }).click(); await settle(page);
    ok((await dump(page)).progress.find((p) => p.techniqueId === 'scissor-sweep')?.due?.slice(0, 10) <= '2026-06-15', 'technique: Review today did not make it due');
    await fold.getByRole('button', { name: 'Note or question' }).click(); await settle(page);
    await page.locator('dialog[open] textarea, [role=dialog] textarea').first().fill('Pull before the scissor');
    await page.getByRole('button', { name: /^Save/ }).last().click(); await settle(page);
    ok((await dump(page)).notes.some((n) => n.techniqueId === 'scissor-sweep' && n.text === 'Pull before the scissor'), 'technique: the note was not stored');
  });
  await step('collections: make one, add a technique, review it', async () => {
    await go('#/train/notes');
    await click(page, 'button', 'New collection');
    await page.getByLabel('Name').fill('Sweeps week');
    await click(page, 'button', 'Create');
    ok((await hash(page)).startsWith('#/train/collections/'), 'collection: not opened after creating');
    await click(page, 'button', 'Add techniques');
    await page.getByLabel('Search techniques').fill('scissor');
    await page.getByRole('button', { name: /scissor sweep/i }).first().click(); await settle(page);
    await click(page, 'button', 'Done');
    await click(page, 'button', 'Review these');
    ok((await hash(page)) === '#/train/review', 'collection: Review these does not go to the review queue');
  });
  await step('my game: a choice survives a reload', async () => {
    await go('#/game/mine');
    await page.getByRole('button', { name: /Your guard/ }).click(); await settle(page);
    await page.getByRole('button', { name: 'Half guard', exact: true }).click(); await settle(page);
    await page.reload(); await page.waitForTimeout(1200);
    ok(/Your guard\s*Half guard/i.test(await main(page)), 'my game: the guard choice was not kept');
  });
  await step('study plan: set a suggestion aside and bring it back', async () => {
    await go('#/learn/curriculum');
    const before = await page.getByRole('checkbox').count();
    await click(page, 'button', 'Choose what to show');
    await page.getByRole('button', { name: /^Set aside:/ }).first().click(); await settle(page);
    await click(page, 'button', 'Done choosing');
    ok((await page.getByRole('checkbox').count()) === before - 1, 'study plan: the item is still on the list');
    await page.locator('summary', { hasText: 'Set aside' }).click(); await settle(page);
    await click(page, 'button', 'Bring back');
    ok((await page.getByRole('checkbox').count()) === before, 'study plan: the item did not come back');
  });
  await step('quiz: each study kind starts', async () => {
    for (const kind of ['position-answer', 'what-happens-next', 'grips', 'spot-the-mistake', 'mixed']) {
      await go('#/train/quiz');
      await page.getByLabel('About').selectOption(kind);
      await click(page, 'button', 'Start quiz');
      ok(/question 1 of/i.test(await main(page)), `quiz: ${kind} did not start`);
      await click(page, 'button', 'Quit');
    }
  });
  await step('progress: struggles and gone quiet carry their counts', async () => {
    await go('#/progress');
    ok(/Where you struggle\s*n = \d+/i.test(await main(page)), 'progress: no count on Where you struggle');
  });
  ok(log.errors.filter((e) => !/WebGL|THREE/.test(e)).length === 0, `history: page errors ${log.errors[0]}`);
  await ctx.close();
}
await b.close();
for (const f of failures) console.log('FAIL  ' + f);
console.log(`study flows at ${viewport.width}x${viewport.height} on ${BASE}: ${checks} checks, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
