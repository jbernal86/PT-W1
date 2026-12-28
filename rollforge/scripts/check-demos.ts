// npm run check:demos [id part] [--bodies] [--part 1/3]
// Mechanical validation of every authored demo on its planned movement: reach, body pass-through, mat, joints, jerks, feet, grips.
// --bodies repeats it for every pair in src/demos/bodies.ts. Contacts a movement depends on (src/demos/holds.ts) must be kept in every case.
// --part i/n checks every n-th body pair only, so that n runs side by side cover all of them.
// --mirror checks the movement as it is shown with left and right swapped.
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { HOLDS } from '../src/demos/holds';
import { BODY_PAIRS } from '../src/demos/bodies';
import { mirrorDemo, mirrorHold } from './mirror';
import { validateDemo } from '../src/engine/validate';

const args = process.argv.slice(2), only = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--part');
const [part, parts] = args.includes('--part') ? args[args.indexOf('--part') + 1].split('/').map(Number) : [1, 1];
if (!(part >= 1 && part <= parts)) { console.error('--part is written i/n, for example 1/3'); process.exit(2); }
const pairs = args.includes('--bodies') ? BODY_PAIRS.filter((_, i) => i % parts === part - 1) : BODY_PAIRS.slice(0, 1);
let errors = 0;
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  for (const [label, bodyA, bodyB] of pairs) {
    const m = args.includes('--mirror');
    const w = validateDemo(m ? mirrorDemo(d) : d, { bodyA, bodyB, holds: m ? HOLDS[d.id]?.map(mirrorHold) : HOLDS[d.id] });
    const e = w.filter((x) => x.severity === 'error').length;
    errors += e;
    console.log(`${e ? '✗' : w.length ? '!' : '✓'} ${d.id}${pairs.length > 1 ? `  ${label}` : ''}  (${w.length} notes)`);
    for (const x of w) console.log(`    [${x.severity}] ${x.message}`);
  }
}
process.exit(errors ? 1 : 0);
