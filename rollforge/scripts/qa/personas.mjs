// Ten synthetic people use the app (A to J in the owner's brief). Each gets an isolated profile, reads their own screens,
// does the job they came for, and the script checks that what the app says fits them.
//   npx tsx scripts/qa/personas.mjs [A B ...]      pictures in qa-out/personas/
import { mkdirSync } from 'node:fs';
import { launch, open, seedPage, go, checker, dump, OUT, save } from './lib.mjs';
import { iso, makeHistory } from './seed.mjs';
const only = process.argv.slice(2), SHOTS = OUT.replace(/data\/?$/, 'personas'); mkdirSync(SHOTS, { recursive: true });
const { rows, check } = checker();
const now = new Date(), ago = (d, h = 19) => { const x = new Date(now); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return iso(x); };
const base = makeHistory(0).profile[0];
const person = (p, extra = {}) => ({ profile: [{ ...base, name: 'Synthetic ' + p.name, competes: false, goals: [], ...p, look: { ...base.look, belt: p.rank.belt, stripes: p.rank.stripes ?? 0 } }], sessions: [], progress: [], reviews: [], gamePlans: [], tournaments: [], matches: [], curriculumMarks: [], customDemos: [], kv: [], ...extra });
let sid = 0;
const session = (d, o = {}) => ({ id: `p-${sid++}`, date: ago(d), type: 'class', attire: 'gi', durationMin: 60, rounds: 4, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0, notes: '', tags: [], createdAt: ago(d), updatedAt: ago(d), ...o });
const prog = (id, state, due, o = {}) => ({ techniqueId: id, state, inGame: false, favourite: false, due: ago(-due), intervalDays: 7, ease: 2.5, reps: 3, lapses: 0, lastReviewed: ago(7), updatedAt: ago(7), ...o });
const adult = (belt, stripes, degree) => ({ system: 'adult', belt, stripes, ...(degree ? { degree } : {}) });
const text = (page) => page.evaluate(() => (document.querySelector('main') ?? document.body).textContent.replace(/\s+/g, ' '));
const read = async (page, id, hash, name) => { await go(page, hash, 900); await page.screenshot({ path: `${SHOTS}/${id}-${name}.png`, fullPage: true }); return text(page); };
const noRank = (t) => !/you (are|'re|’re) ready for (your |the )?(next )?(stripe|blue|purple|brown|black)|earned (a|your) (stripe|belt)|eligible for (a |the )?(stripe|blue|purple|brown|black)/i.test(t);

const PEOPLE = {
  A: ['new white belt, never trained', person({ name: 'A', rank: adult('white', 0), startedTraining: undefined }), async (page, see) => {
    const home = await see('#/', 'home'), learn = await see('#/learn', 'learn'), plan = await see('#/learn/curriculum', 'plan'), prog = await see('#/progress', 'progress');
    return { home, learn, plan, prog };
  }],
  B: ['white belt, two stripes, stuck in bad positions', person({ name: 'B', rank: adult('white', 2), goals: ['Escapes'] }, {
    sessions: [2, 4, 7, 9, 12, 15, 18, 22].map((d, i) => session(d, { subsAgainst: 2, positions: ['side-control', 'mount'], positionOutcomes: [{ position: i % 2 ? 'mount' : 'side-control', outcome: 'stuck', count: 2 }], techniques: [{ techniqueId: 'hip-escape', outcome: 'drilled' }] })),
    progress: [prog('hip-escape', 'drilling', 2)],
  }), async (page, see) => ({ home: await see('#/', 'home'), prog: await see('#/progress', 'progress') })],
  C: ['white belt, four stripes', person({ name: 'C', rank: adult('white', 4) }, { sessions: Array.from({ length: 60 }, (_, i) => session(i * 3 + 1, { techniques: [{ techniqueId: 'scissor-sweep', outcome: i % 3 ? 'drilled' : 'hit' }] })), progress: [prog('scissor-sweep', 'live', 5)] }),
    async (page, see) => ({ home: await see('#/', 'home'), plan: await see('#/learn/curriculum', 'plan') })],
  D: ['blue belt building a game', person({ name: 'D', rank: adult('blue', 1), goals: ['Guard'] }, { sessions: Array.from({ length: 40 }, (_, i) => session(i * 2 + 1, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }, { techniqueId: 'triangle-choke', outcome: 'attempted' }] })), progress: [prog('scissor-sweep', 'live', 3, { inGame: true }), prog('triangle-choke', 'situational', 1)] }),
    async (page, see) => ({ home: await see('#/', 'home'), plans: await see('#/game', 'game'), prog: await see('#/progress', 'progress') })],
  E: ['purple belt, tournament in 18 days', person({ name: 'E', rank: adult('purple', 2), competes: true }, { sessions: Array.from({ length: 30 }, (_, i) => session(i * 2 + 1)), tournaments: [{ id: 't-e', name: 'Synthetic Open', date: ago(-18).slice(0, 10), rulesetId: 'ibjjf', attire: 'gi', status: 'planned', createdAt: ago(1) }] }),
    async (page, see) => ({ home: await see('#/', 'home'), compete: await see('#/compete', 'compete') })],
  F: ['black belt looking for weak spots', person({ name: 'F', rank: adult('black', 0, 1) }, (({ sessions, progress, reviews }) => ({ sessions, progress, reviews }))(makeHistory(300, { belt: 'black', stripes: 0 }))),
    async (page, see) => ({ home: await see('#/', 'home'), prog: await see('#/progress', 'progress') })],
  G: ['parent of a youth athlete', person({ name: 'G', rank: { system: 'youth', belt: 'grey', stripes: 1 }, beltSince: undefined }, { sessions: [1, 5, 8].map((d) => session(d, { durationMin: 45, techniques: [{ techniqueId: 'hip-escape', outcome: 'drilled' }] })) }),
    async (page, see) => ({ home: await see('#/', 'home'), plan: await see('#/learn/curriculum', 'plan'), learn: await see('#/learn/t/heel-hook-awareness', 'leglock') })],
  H: ['instructor reading the curriculum', person({ name: 'H', rank: adult('brown', 3) }), async (page, see) => ({ plan: await see('#/learn/curriculum', 'plan'), tech: await see('#/learn/t/scissor-sweep', 'technique') })],
  I: ['back after six months', person({ name: 'I', rank: adult('blue', 0) }, { sessions: Array.from({ length: 50 }, (_, i) => session(185 + i * 3, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'drilled' }] })), progress: ['scissor-sweep', 'hip-escape', 'triangle-choke', 'rear-naked-choke', 'side-control-to-mount', 'americana-from-mount'].map((t) => prog(t, 'live', -170)) }),
    async (page, see) => ({ home: await see('#/', 'home'), coach: await see('#/coach', 'coach') })],
  J: ['nine years of history', person({ name: 'J', rank: adult('brown', 1) }, (({ sessions, progress, reviews }) => ({ sessions, progress, reviews }))(makeHistory(1800, { belt: 'brown', stripes: 1 }))),
    async (page, see) => ({ home: await see('#/', 'home'), train: await see('#/train', 'journal'), prog: await see('#/progress', 'progress'), coach: await see('#/coach', 'coach') })],
};
// What each person should find. `next` is the one card at the top of Home ("Today's focus"), without its buttons.
const next = (t) => (t.home.split('Today’s focus')[1] ?? '').split(/Before class|Log a session/)[0];
const FITS = {
  A: (t) => [['asked to log a first session', /Log your first session/.test(next(t))], ['study plan opens on the first stage', /Safety, movement and the mapYour stage/.test(t.plan)], ['progress invents nothing', /Your weeks show here once you log a session/.test(t.prog) && !/Needs work|\bStrong\b|n = \d/.test(t.prog)]],
  B: (t) => [['first suggestion is getting out of where they are stuck', /getting out of (mount|side control)|stuck in (side control|mounted)/i.test(next(t))], ['progress names both bad positions with the count', /Mount.?Stuck there 8 times/.test(t.prog) && /Side control.?Stuck there 8 times/.test(t.prog)]],
  C: (t) => [['study plan opens on the fourth stripe', /white 4 stripesYou/.test(t.plan)], ['not treated as a beginner', !/Start with the first/.test(t.home)]],
  D: (t) => [['suggests a follow-up to the sweep that works', /follow-up to Scissor sweep/.test(t.home)], ['progress names the sweep as strong', /Scissor sweep.?Hit live 40 times/.test(t.prog)], ['game screen opens', /game/i.test(t.plans) && !/Nothing here/.test(t.plans)]],
  E: (t) => [['first suggestion is the tournament', /Synthetic Open is in 18 days/.test(next(t))], ['compete screen counts down', /18\s?d/.test(t.compete)]],
  F: (t) => [['weak spots listed with sample sizes', /Needs work.*n ?= ?\d+/.test(t.prog)], ['degree is shown', /1° black belt/.test(t.home)]],
  G: (t) => [['study plan opens on the grey belt', /greyYou/.test(t.plan)], ['coach-led note for children', /your coach decides what is right for a child/.test(t.plan)], ['leg-lock page warns a youth athlete', /youth|child|under 18|kids/i.test(t.learn)]],
  H: (t) => [['study plan says it is not a grading sheet', /not a grading sheet/.test(t.plan)], ['move page carries no work-in-progress labels and lists its sources', !/\bdraft\b|being corrected|research checked|withheld/i.test(t.tech) && /sources?/i.test(t.tech)]],
  I: (t) => [['first suggestion is an easy way back', /Ease back in/.test(next(t))], ['first review after a break is short', /Review 5 of the 6/.test(t.coach)]],
  J: (t) => [['journal shows all sessions', /1800/.test(t.train)], ['review is capped at 10', /Review 10 of/.test(t.coach)]],
};
const b = await launch({ webgl: false }), said = {};
for (const [id, [who, tables, use]] of Object.entries(PEOPLE)) {
  if (only.length && !only.includes(id)) continue;
  const { ctx, page, log } = await open(b);
  await seedPage(page, tables);
  const t = said[id] = await use(page, (hash, name) => read(page, id, hash, name));
  check(`${id} (${who}): no errors, no promise of rank`, !log.errors.filter((e) => !/WebGL/i.test(e)).length && Object.values(t).every(noRank), log.errors[0] ?? '');
  for (const [what, ok] of FITS[id](t)) check(`${id}: ${what}`, ok);
  if (process.env.SAY) for (const [k, v] of Object.entries(t)) console.log(`\n[${id} ${k}] ${v.slice(0, 900)}`);
  // everyone can log a session in one place and find it again
  const before = (await dump(page)).sessions.length;
  await go(page, '#/', 400); await page.click('.log-btn'); await page.waitForSelector('.sheet textarea'); await page.fill('.sheet textarea', `Synthetic note ${id}`);
  await page.locator('.sheet button', { hasText: /^save/i }).last().click(); await page.waitForTimeout(600);
  const after = (await dump(page)).sessions; check(`${id}: a logged session is saved`, after.length === before + 1 && after.some((s) => s.notes === `Synthetic note ${id}`), `${before} to ${after.length}`);
  await ctx.close();
}
await b.close();
save('personas.json', { rows, said });
process.exit(rows.some((r) => !r.ok) ? 1 : 0);
