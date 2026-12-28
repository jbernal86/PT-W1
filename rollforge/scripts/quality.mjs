// One entry point for every quality check.   node scripts/quality.mjs <suite> [--base http://localhost:5173]
//   quick       types, unit tests, curriculum, contrast, phone screens                         after any change
//   motion      all demos on eleven body pairs, plus the player in a browser                 after touching src/engine or src/demos
//   visual      every screen at seven sizes with axe, compared with the approved pictures      after touching UI or styles
//   mobile      phone sizes, portrait and landscape
//   perf        time budgets with 1,000 sessions
//   data        backup, restore, import, failed saves, two tabs (synthetic data in a throwaway browser)
//   curriculum  technique records, prerequisites, stages
//   release     all of the above, then the production build and offline test
// Needs `npm run dev` for the browser suites; it says so when the server is missing. Exit code 1 if anything fails.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
const suite = process.argv[2] ?? 'quick';
const i = process.argv.indexOf('--base');
const BASE = i > 0 ? process.argv[i + 1] : 'http://localhost:5173';
const step = (name, cmd, o = {}) => ({ name, cmd, ...o });
const S = {
  types: step('types', 'npx tsc --noEmit'),
  unit: step('unit tests', 'npx vitest run'),
  curriculum: step('curriculum', 'npx tsx scripts/check-curriculum.ts'),
  contrast: step('color contrast', 'node scripts/contrast.mjs'),
  demos: ['pos-', 'hip', 'rnc', 'side-to', 'americana', 'scissor'].map((d) => step(`demo ${d}`, `npx tsx scripts/check-demos.ts ${d} --bodies`)),
  player: step('3D player', 'npx tsx scripts/qa/player.mjs', { web: true }),
  training: step('journal, reviews, coach', 'npx tsx scripts/qa/training.mjs', { web: true }),
  platform: step('back, drafts, storage', 'npx tsx scripts/qa-platform.mjs', { web: true, file: 'scripts/qa-platform.mjs' }),
  flow: step('core flows', 'node scripts/qa-flow.mjs', { web: true }),
  phone: step('phone screens', 'npx tsx scripts/qa/screens.mjs --sizes 390', { web: true }),
  mobile: step('phone sizes', 'npx tsx scripts/qa/screens.mjs --sizes 320,360,375,390,412,430,740,844', { web: true }),
  visual: step('all screens', 'npx tsx scripts/qa/screens.mjs --axe --compare', { web: true }),
  perf: step('time budgets', 'npx tsx scripts/qa/perf.mjs', { web: true, alone: true }),
  data: ['integrity', 'import-fuzz', 'failure', 'network'].map((d) => step(`data: ${d}`, `npx tsx scripts/qa/${d}.mjs`, { web: true, file: `scripts/qa/${d}.mjs` })),
  build: step('production build', 'npm run build', { alone: true }),
  people: step('ten synthetic users', 'npx tsx scripts/qa/personas.mjs', { web: true, file: 'scripts/qa/personas.mjs' }),
  update: step('app update with two tabs', 'npx tsx scripts/qa/sw-update.mjs', { alone: true, file: 'scripts/qa/sw-update.mjs' }),
  offline: step('offline and update', 'node scripts/qa-offline.mjs', { preview: true, alone: true }),
};
const SUITES = {
  quick: [S.types, S.unit, S.curriculum, S.contrast, S.phone],
  motion: [...S.demos, S.player],
  visual: [S.visual], mobile: [S.mobile], perf: [S.perf], data: S.data, curriculum: [S.curriculum],
};
SUITES.release = [S.types, S.unit, S.curriculum, S.contrast, ...S.demos, S.player, S.training, S.people, S.platform, S.flow, S.mobile, S.visual, ...S.data, S.perf, S.build, S.update, S.offline];
const list = SUITES[suite];
if (!list) { console.error(`Unknown suite "${suite}". Use one of: ${Object.keys(SUITES).join(', ')}`); process.exit(2); }
mkdirSync('qa-out', { recursive: true });
const up = (u) => fetch(u).then((r) => r.ok, () => false);
const web = await up(BASE);
const results = [];
const sh = (cmd) => new Promise((res) => {
  let out = '';
  const c = spawn('bash', ['-c', cmd], { env: { ...process.env, BASE } });
  c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d));
  c.on('close', (code) => res({ code, out }));
});
async function run(s) {
  if (s.file && !existsSync(s.file)) return results.push({ name: s.name, status: 'MISSING', note: s.file });
  if (s.web && !web) return results.push({ name: s.name, status: 'NOT RUN', note: `no server at ${BASE}; start it with npm run dev` });
  const t = Date.now();
  let preview;
  if (s.preview) { preview = spawn('npx', ['vite', 'preview', '--port', '4174', '--strictPort'], { stdio: 'ignore', detached: true }); for (let k = 0; k < 40 && !(await up('http://localhost:4174')); k++) await new Promise((r) => setTimeout(r, 250)); }
  const r = await sh(s.preview ? s.cmd.replace(/^/, 'BASE=http://localhost:4174 ') : s.cmd);
  if (preview) try { process.kill(-preview.pid); } catch { /* it had already stopped */ }
  const log = `qa-out/${s.name.replace(/[^a-z0-9]+/gi, '-')}.log`;
  writeFileSync(log, r.out);
  results.push({ name: s.name, status: r.code ? 'FAIL' : 'PASS', sec: ((Date.now() - t) / 1000).toFixed(1), note: r.code ? log : '' });
  console.log(`${r.code ? 'FAIL' : 'PASS'}  ${s.name}  ${((Date.now() - t) / 1000).toFixed(1)} s${r.code ? '\n' + r.out.split('\n').filter((l) => /FAIL|error|✗|×/i.test(l)).slice(0, 8).map((l) => '      ' + l.slice(0, 200)).join('\n') : ''}`);
}
const queue = list.filter((s) => !s.alone);
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
for (const s of list.filter((x) => x.alone)) await run(s); // timings and builds need the machine to themselves
for (const r of results) if (/MISSING|NOT RUN/.test(r.status)) console.log(`${r.status}  ${r.name}  ${r.note}`);
const bad = results.filter((r) => r.status !== 'PASS');
console.log(`\n${suite}: ${results.length - bad.length} of ${results.length} passed${bad.length ? '; not passed: ' + bad.map((b) => b.name).join(', ') : ''}`);
process.exit(bad.length ? 1 : 0);
