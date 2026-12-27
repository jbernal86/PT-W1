// npm run check:demos [id part] [--bodies]
// Mechanical validation of every authored demo on its planned movement: reach, body pass-through, mat, joints, jerks, feet, grips.
// --bodies repeats it for every pair in src/demos/bodies.ts. Contacts a movement depends on (src/demos/holds.ts) must be kept in every case.
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { HOLDS } from '../src/demos/holds';
import { BODY_PAIRS } from '../src/demos/bodies';
import { validateDemo } from '../src/engine/validate';

const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--'));
const pairs = args.includes('--bodies') ? BODY_PAIRS : BODY_PAIRS.slice(0, 1);
let errors = 0;
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  for (const [label, bodyA, bodyB] of pairs) {
    const w = validateDemo(d, { bodyA, bodyB, holds: HOLDS[d.id] });
    const e = w.filter((x) => x.severity === 'error').length;
    errors += e;
    console.log(`${e ? '✗' : w.length ? '!' : '✓'} ${d.id}${pairs.length > 1 ? `  ${label}` : ''}  (${w.length} notes)`);
    for (const x of w) console.log(`    [${x.severity}] ${x.message}`);
  }
}
process.exit(errors ? 1 : 0);
