// Writes docs/technique-inventory.md: every technique record and every demo, with what is known about its animation.
//   npx tsx scripts/technique-inventory.ts            (plans and checks every demo first; takes a few minutes)
// Facts come from the records, the curriculum, the demos and the checks. What a person saw when looking at a demo is in
// scripts/animation-review.json; nothing there may claim more than was actually looked at.
import { readFileSync, writeFileSync } from 'node:fs';
import { CURRICULUM } from '../src/data/curriculum';
import { TECHNIQUES } from '../src/data/techniques';
import { isResearchChecked } from '../src/data/techniques/status';
import { ALL_DEMOS, demoForTechnique } from '../src/demos';
import { BODY_PAIRS } from '../src/demos/bodies';
import { HOLDS } from '../src/demos/holds';
import type { TechniqueDemo } from '../src/engine/demo';
import { validateDemo } from '../src/engine/validate';

interface Review {
  /** date a person or agent last looked at contact sheets of it */
  seen?: string;
  views?: string;
  /** what still looks wrong */
  defects: string[];
  corrections: string[];
  research?: string;
}
const reviews = JSON.parse(readFileSync(new URL('./animation-review.json', import.meta.url), 'utf8')) as Record<string, Review>;

const bodies = process.argv.includes('--reference-only') ? BODY_PAIRS.slice(0, 1) : BODY_PAIRS;
interface Checked { errors: number; warns: number; anatomy: number; pairsWithErrors: number; sample: string[] }
const checked = new Map<string, Checked>();
for (const d of ALL_DEMOS) {
  const out: Checked = { errors: 0, warns: 0, anatomy: 0, pairsWithErrors: 0, sample: [] };
  bodies.forEach((pair, i) => {
    const w = validateDemo(d, { bodyA: pair[1], bodyB: pair[2], holds: HOLDS[d.id] });
    if (w.some((x) => x.severity === 'error')) out.pairsWithErrors++;
    if (i) return;
    out.errors = w.filter((x) => x.severity === 'error').length;
    out.warns = w.filter((x) => x.severity === 'warn').length;
    out.anatomy = w.filter((x) => x.severity === 'error' && x.kind === 'joint').length;
    out.sample = w.filter((x) => x.severity === 'error').slice(0, 3).map((x) => x.message);
  });
  checked.set(d.id, out);
  console.log(d.id, out.errors, 'errors', out.warns, 'warnings', out.pairsWithErrors, 'body pairs with errors');
}

/** The brief's classes, from lowest to highest. A demo gets the highest one it has earned in full. */
function status(d: TechniqueDemo | undefined): string {
  if (!d) return 'Missing';
  if (d.beingCorrected || checked.get(d.id)!.pairsWithErrors) return 'Incomplete';
  const r = reviews[d.id];
  if (!r?.seen) return 'Mechanically validated';
  return r.defects.length ? 'Mechanically validated' : 'Visually reviewed';
}
const anatomy = (d: TechniqueDemo | undefined) => {
  if (!d) return '–';
  const c = checked.get(d.id)!;
  return c.errors || c.pairsWithErrors ? `fails: ${c.errors} errors, ${c.anatomy} of them joints (${c.pairsWithErrors}/${bodies.length} body pairs)` : `passes on ${bodies.length} body pairs, ${c.warns} warnings`;
};
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const stripeOf = (id: string) => {
  const s = CURRICULUM.find((x) => x.system === 'adult' && x.items.some((i) => i.techniqueId === id));
  return s ? `${s.belt} ${s.stripe}` : 'not in the curriculum';
};

const rows = TECHNIQUES.map((t) => {
  const d = demoForTechnique(t.id), r = d && reviews[d.id];
  const sources = (t.sources ?? []).map((s, i) => (s.url ? `[${i + 1}](${s.url})` : `${i + 1}: ${s.title}`)).join(' ');
  const instruction = t.reviewStatus === 'instructor-reviewed' && t.reviewedBy ? `Qualified instructor verified (${t.reviewedBy})`
    : r?.research ? 'Instructionally researched (animation and text), no instructor'
      : isResearchChecked(t) ? 'Instructionally researched (text only), no instructor'
        : 'Draft';
  return {
    t, d, status: status(d),
    cells: [
      `\`${t.id}\``, t.name, `${t.position} → ${t.endPosition ?? '–'}`, t.category, t.level, stripeOf(t.id),
      d ? `\`${d.id}\`${d.beingCorrected ? ' (being corrected)' : ''}` : 'none', status(d), anatomy(d), instruction,
      [sources, r?.research].filter(Boolean).join('; ') || 'none',
      r?.defects.join('; ') || (d ? 'none recorded' : 'no animation'),
      r?.corrections.join('; ') || (d ? '–' : 'author one'),
      r?.seen ?? t.researchChecked ?? 'never',
    ],
  };
});

const CLASSES = ['Missing', 'Incomplete', 'Draft', 'Mechanically validated', 'Visually reviewed', 'Instructionally researched', 'Qualified instructor verified'];
const count = (list: string[], v: string) => list.filter((x) => x === v).length;
const all = rows.map((r) => r.status);
const demoRows = ALL_DEMOS.map((d) => {
  const r = reviews[d.id], c = checked.get(d.id)!;
  return [`\`${d.id}\``, d.name, status(d), `${c.errors} / ${c.warns}`, `${c.pairsWithErrors} of ${bodies.length}`, r?.seen ?? 'never', r?.views ?? '–', r?.defects.join('; ') || 'none recorded', r?.corrections.join('; ') || '–'];
});
const table = (head: string[], body: string[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...body.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

const md = `# Technique inventory

Generated by \`npx tsx scripts/technique-inventory.ts\` on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand: change the
records, the demos or \`scripts/animation-review.json\` and run it again.

**No record and no animation has been verified by a qualified instructor.** "Researched" means compared with published
sources by the development team. "Mechanically validated" means the automatic checks pass; it says nothing about whether
the technique is right.

## Totals

${TECHNIQUES.length} technique records, ${ALL_DEMOS.length} demos.

${table(['Class', 'Records', 'Demos'], CLASSES.map((c) => [c, String(count(all, c)), String(count(ALL_DEMOS.map(status), c))]))}

"Instructionally researched" is shown per record in the instruction column, not as an animation class, so that a
researched text cannot hide a faulty animation.

## Demos

${table(['Demo', 'Name', 'Class', 'Errors / warnings (reference bodies)', 'Body pairs with errors', 'Looked at', 'Views', 'Defects still open', 'Corrections needed'], demoRows)}

## Records

${table(['Id', 'Name', 'From → to', 'Category', 'Belt', 'Stripe (curriculum)', 'Animation', 'Accuracy status', 'Anatomy validation', 'Instructional verification', 'Reference sources', 'Identified defects', 'Required corrections', 'Last review'], rows.map((r) => r.cells))}
`;
writeFileSync(new URL('../docs/technique-inventory.md', import.meta.url), md);
console.log('docs/technique-inventory.md written');
