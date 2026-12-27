// Checks the technique records and the curriculum. Exits with code 1 when anything is wrong.
//   npx tsx scripts/check-curriculum.ts
//   npx tsx scripts/check-curriculum.ts --record   add new ids to src/data/idLedger.json (never removes or changes one)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CURRICULUM, MOVED_ITEMS, RETIRED_ITEMS } from '../src/data/curriculum';
import { TECHNIQUES, contentStatus, validateTechniques } from '../src/data/techniques';
import { checkCurriculum } from '../src/data/techniques/checks';

const LEDGER_FILE = fileURLToPath(new URL('../src/data/idLedger.json', import.meta.url));
const ledger = JSON.parse(readFileSync(LEDGER_FILE, 'utf8')) as { note: string; techniques: string[]; curriculumItems: Record<string, string> };

if (process.argv.includes('--record')) {
  const size = () => ledger.techniques.length + Object.keys(ledger.curriculumItems).length;
  const before = size();
  for (const t of TECHNIQUES) if (!ledger.techniques.includes(t.id)) ledger.techniques.push(t.id);
  for (const stage of CURRICULUM) {
    for (const item of stage.items) ledger.curriculumItems[`${stage.id}:${item.id}`] ??= item.techniqueId ?? `(${item.origin} text)`;
  }
  writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 1)}\n`);
  console.log(`Recorded ${size() - before} new ids.\n`);
}

const sections = [
  { name: 'Technique records are sound', problems: validateTechniques() },
  ...checkCurriculum(CURRICULUM, TECHNIQUES, ledger, RETIRED_ITEMS, MOVED_ITEMS),
];
for (const { name, problems } of sections) {
  console.log(`${problems.length ? 'FAIL' : 'ok  '}  ${name}${problems.length ? ` (${problems.length})` : ''}`);
  for (const problem of problems) console.log(`        ${problem}`);
}

const statuses = new Map<string, number>();
for (const t of TECHNIQUES) {
  const { label } = contentStatus(t);
  statuses.set(label, (statuses.get(label) ?? 0) + 1);
}
console.log(`\n${TECHNIQUES.length} techniques, ${CURRICULUM.length} stages. Text status: ${[...statuses].map(([label, n]) => `${label} ${n}`).join(', ')}.`);

const total = sections.reduce((n, section) => n + section.problems.length, 0);
console.log(total ? `${total} problem(s) found.` : 'No problems found.');
if (total) process.exitCode = 1;
