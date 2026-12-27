// npm run check:demos [id part] [--bodies]
// Mechanical validation of every authored demo on its planned movement: reach, body pass-through, mat, joints, jerks, feet, grips.
// --bodies repeats it for a small, a tall and a heavy athlete against the default partner, and for both swapped.
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { DEFAULT_BODY, type BodyParams } from '../src/engine/skeleton';
import { validateDemo } from '../src/engine/validate';

const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('--'));
const sizes: [string, BodyParams][] = [['default', DEFAULT_BODY]];
if (args.includes('--bodies')) sizes.push(['small', { sex: 'f', height: 1.58, build: -0.6 }], ['tall', { sex: 'm', height: 1.95, build: 0.6 }], ['heavy', { sex: 'm', height: 1.74, build: 1 }]);
let errors = 0;
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  for (const [n, body] of sizes) for (const swap of n === 'default' || d.solo ? [false] : [false, true]) {
    const w = validateDemo(d, swap ? { bodyA: DEFAULT_BODY, bodyB: body } : { bodyA: body, bodyB: DEFAULT_BODY });
    const e = w.filter((x) => x.severity === 'error').length;
    errors += e;
    console.log(`${e ? '✗' : w.length ? '!' : '✓'} ${d.id}${sizes.length > 1 ? `  ${swap ? 'partner' : 'athlete'} ${n}` : ''}  (${w.length} notes)`);
    for (const x of w) console.log(`    [${x.severity}] ${x.message}`);
  }
}
process.exit(errors ? 1 : 0);
