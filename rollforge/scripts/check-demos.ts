// npm run check:demos — mechanical validation of every authored demo (reach, mat penetration, timing).
import { ALL_DEMOS, AVATAR_IDLE } from '../src/demos';
import { validateDemo } from '../src/engine/validate';

const only = process.argv[2];
let errors = 0;
for (const d of [...ALL_DEMOS, AVATAR_IDLE]) {
  if (only && !d.id.includes(only)) continue;
  const w = validateDemo(d);
  const e = w.filter((x) => x.severity === 'error').length;
  errors += e;
  console.log(`${e ? '✗' : w.length ? '!' : '✓'} ${d.id}  (${w.length} notes)`);
  for (const x of w) console.log(`    [${x.severity}] ${x.message}`);
}
process.exit(errors ? 1 : 0);
