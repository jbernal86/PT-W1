// Deterministic synthetic history generator. Same (n, seed, now) always gives the same rows.
// CLI: N=1000 npx tsx seed.mjs   writes OUT/seed-<n>.json as an importable backup file.
import { pathToFileURL } from 'node:url';
import { ROOT, save } from './lib.mjs';
const imp = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
const { TECHNIQUES } = await imp('src/data/techniques/index.ts');
const { LOOK_A, LOOK_B } = await imp('src/engine/looks.ts');
export { TECHNIQUES };

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const TYPES = ['class', 'class', 'class', 'open-mat', 'open-mat', 'drilling', 'private', 'competition', 'seminar', 'solo', 'conditioning'];
const OUTCOMES = ['learned', 'drilled', 'drilled', 'hit', 'attempted', 'got-caught', 'defended'];
const POS = ['standing', 'closed-guard', 'open-guard', 'half-guard', 'side-control', 'mount', 'back-control', 'turtle', 'leg-entanglement'];
const WORDS = 'grip frame hip angle posture base sleeve collar underhook crossface shrimp bridge timing pressure guard pass reset round partner felt late early better tight loose'.split(' ');
const BELTS = ['white', 'blue', 'purple', 'brown', 'black'];

/** About how many days a history of n sessions spans: four a week up to 12 years, then denser. */
export const spanDays = (n) => Math.min(12 * 365, Math.max(1, Math.round((n * 7) / 4)));

export function makeHistory(n, { seed = 7, now = new Date(), belt = 'purple', stripes = 2 } = {}) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)], int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const words = (k) => Array.from({ length: k }, () => pick(WORDS)).join(' ');
  const span = spanDays(n);
  const sessions = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(now); d.setDate(d.getDate() - Math.floor((i / n) * span)); d.setHours(int(6, 20), pick([0, 15, 30, 45]), 0, 0);
    if (d > now) d.setTime(now.getTime() - 60000);
    const techniques = [], seen = new Set();
    for (let k = int(0, 5); k > 0; k--) { const id = pick(TECHNIQUES).id; if (!seen.has(id)) { seen.add(id); techniques.push({ techniqueId: id, outcome: pick(OUTCOMES), ...(r() < 0.1 ? { count: int(2, 4) } : {}) }); } }
    const t = iso(d);
    const era = BELTS[Math.min(4, Math.floor(((n - 1 - i) / Math.max(1, n)) * 3))];
    sessions.push({
      id: `s-${seed}-${i}`, date: t, type: pick(TYPES), attire: r() < 0.6 ? 'gi' : 'nogi', durationMin: pick([45, 60, 75, 90, 100, 120]), rounds: int(0, 8), intensity: int(1, 5), feel: int(1, 5),
      techniques, positions: POS.filter(() => r() < 0.15), subsFor: int(0, 3), subsAgainst: int(0, 3),
      notes: r() < 0.05 ? words(int(300, 1200)) : r() < 0.6 ? words(int(4, 40)) : '',
      ...(r() < 0.2 ? { wins: words(6) } : {}), ...(r() < 0.2 ? { struggles: words(6) } : {}), ...(r() < 0.3 ? { instructor: 'Coach ' + pick(['A', 'B', 'C']) } : {}),
      tags: r() < 0.2 ? [era + ' belt'] : [], createdAt: t, updatedAt: t,
    });
  }
  const states = ['introduced', 'drilling', 'situational', 'live', 'reliable', 'needs-review'];
  const day = (off) => { const d = new Date(now); d.setDate(d.getDate() + off); d.setHours(0, 0, 0, 0); return iso(d); };
  const progress = n === 0 ? [] : TECHNIQUES.slice(0, Math.min(TECHNIQUES.length, Math.max(1, Math.round(n / 2)))).map((t, i) => ({
    techniqueId: t.id, state: pick(states), inGame: r() < 0.25, favourite: r() < 0.15, ...(i % 7 === 0 ? { note: words(20) } : {}), due: day(int(-10, 40)), intervalDays: int(1, 90),
    ease: Math.round((1.3 + r() * 1.5) * 100) / 100, reps: int(0, 12), lapses: int(0, 4), lastReviewed: day(-int(1, 40)), updatedAt: day(-1),
  }));
  const reviews = Array.from({ length: Math.round(n * 1.5) }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - Math.floor((i / (n * 1.5)) * span)); d.setHours(5, 0, 0, 0); return { id: `r-${i}`, techniqueId: pick(TECHNIQUES).id, date: iso(d), grade: pick(['again', 'hard', 'good', 'easy']), source: pick(['recall', 'quiz', 'mat']) }; });
  const t0 = iso(now);
  return {
    profile: [{ id: 'me', name: 'Synthetic Tester', rank: { system: 'adult', belt, stripes }, beltSince: '2025-01-10', startedTraining: '2016-02-01', academy: 'Test Academy', dominantSide: 'right', attire: 'both', goals: ['Escapes'],
      weeklyTarget: 3, competes: true, look: { ...LOOK_A, belt, stripes }, opponentLook: { ...LOOK_B }, environment: 'forge', quality: 'low', reduceMotion: false, createdAt: t0, onboarded: true }],
    sessions, progress, reviews,
    gamePlans: n ? [{ id: 'gp-1', name: 'Plan', attire: 'both', nodes: [{ id: 'a', kind: 'position', label: 'Closed guard', x: 0, y: 0 }, { id: 'b', kind: 'technique', techniqueId: TECHNIQUES[0].id, label: TECHNIQUES[0].name, x: 0, y: 120 }], edges: [{ id: 'e', from: 'a', to: 'b', kind: 'then' }], createdAt: t0, updatedAt: t0 }] : [],
    tournaments: n ? [{ id: 't-1', name: 'Synthetic Open', date: day(20).slice(0, 10), rulesetId: 'ibjjf', attire: 'gi', status: 'planned', createdAt: t0 }] : [],
    matches: n ? [{ id: 'm-1', tournamentId: 't-1', date: t0, result: 'win', method: 'points', pointsFor: 4, pointsAgainst: 2, createdAt: t0 }] : [],
    curriculumMarks: n ? [{ id: 'adult:purple:2:x', stageId: 'adult:purple:2', itemId: 'x', done: true, updatedAt: t0 }] : [],
    customDemos: [],
    kv: [{ key: 'voice.enabled', value: false }, { key: 'nested', value: { a: [1, { b: null }], u: 'Olá 柔術 🥋' } }],
  };
}
export const toBackup = (data) => ({ app: 'rollforge', schema: 1, exportedAt: new Date().toISOString(), data });

if (process.argv[1]?.endsWith('seed.mjs')) { const n = Number(process.env.N || 1000); save(`seed-${n}.json`, toBackup(makeHistory(n))); }
