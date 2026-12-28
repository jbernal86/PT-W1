// Regression comparison for the demos' checks: what is newly wrong and what has been put right since a saved snapshot.
//   npx tsx scripts/anim-regression.ts --save [file]     write a snapshot of every check note (default qa-out/anim-baseline.json)
//   npx tsx scripts/anim-regression.ts [file]            compare with it; exits 1 when a demo has a new error
// Take the snapshot before touching the engine or a demo. Notes are matched by who, part, kind and severity, not by the
// exact time or amount, so a fault that only moved by a frame is not reported as new.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { HOLDS } from '../src/demos/holds';
import { validateDemo, type DemoWarning } from '../src/engine/validate';

const args = process.argv.slice(2), save = args.includes('--save'), file = args.find((a) => !a.startsWith('--')) ?? 'qa-out/anim-baseline.json';
const key = (w: DemoWarning) => [w.severity, w.kind, w.who ?? '', w.part ?? ''].join('|');
const now: Record<string, Record<string, string>> = {};
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  now[d.id] = {};
  for (const w of validateDemo(d, { holds: HOLDS[d.id] })) now[d.id][key(w)] ??= w.message;
  console.error(d.id, Object.keys(now[d.id]).length);
}

if (save) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(now, null, 1));
  console.log('saved', file);
} else {
  const before = JSON.parse(readFileSync(file, 'utf8')) as typeof now;
  let worse = 0;
  for (const id of new Set([...Object.keys(before), ...Object.keys(now)])) {
    const a = before[id] ?? {}, b = now[id] ?? {};
    const fresh = Object.keys(b).filter((k) => !a[k]), fixed = Object.keys(a).filter((k) => !b[k]);
    if (!fresh.length && !fixed.length) continue;
    console.log(`\n${id}: ${fresh.length} new, ${fixed.length} gone`);
    for (const k of fresh) { console.log(`  + [${k.split('|')[0]}] ${b[k]}`); if (k.startsWith('error')) worse++; }
    for (const k of fixed) console.log(`  - [${k.split('|')[0]}] ${a[k]}`);
  }
  console.log(worse ? `\n${worse} new errors` : '\nno new errors');
  process.exit(worse ? 1 : 0);
}
