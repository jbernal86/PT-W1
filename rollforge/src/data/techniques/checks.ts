// Curriculum consistency checks: the order things are taught in, belt labels, empty stages and permanent ids.
// Pure functions. Used by the unit tests and by scripts/check-curriculum.ts, so both always apply the same rules.
import type { CurriculumItem, CurriculumStage, Technique } from '../types';

/** Ids that have been published. Kept in src/data/idLedger.json. */
export interface IdLedger {
  techniques: readonly string[];
  /** "<stage id>:<item id>" -> technique id, or a note that the item is text */
  curriculumItems: Readonly<Record<string, string>>;
}

/** Black belt has milestones only, on purpose: the work there is refining and teaching what came before. */
export const STAGES_WITHOUT_TECHNIQUES: readonly string[] = ['adult:black:0'];

const techniqueIds = (stage: CurriculumStage): string[] => stage.items.flatMap((item) => (item.techniqueId ? [item.techniqueId] : []));

export function unknownTechniqueIds(stages: readonly CurriculumStage[], techniques: readonly Technique[]): string[] {
  const known = new Set(techniques.map((t) => t.id));
  return stages.flatMap((stage) =>
    techniqueIds(stage).filter((id) => !known.has(id)).map((id) => `${stage.id}: unknown technique id ${id}`),
  );
}

export function emptyStages(stages: readonly CurriculumStage[], exempt = STAGES_WITHOUT_TECHNIQUES): string[] {
  return stages.filter((stage) => !techniqueIds(stage).length && !exempt.includes(stage.id)).map((stage) => `${stage.id}: no technique in this stage`);
}

/**
 * Each system is read top to bottom, as a student would. A prerequisite must appear earlier: in a previous stage, or
 * higher up in the same one. A technique counts from the first place it appears.
 */
export function prerequisiteOrder(stages: readonly CurriculumStage[], techniques: readonly Technique[]): string[] {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const errs: string[] = [];
  for (const system of new Set(stages.map((stage) => stage.system))) {
    const order = stages.filter((stage) => stage.system === system).flatMap((stage) => techniqueIds(stage).map((id) => ({ id, stage: stage.id })));
    const first = new Map<string, number>();
    order.forEach(({ id }, i) => {
      if (!first.has(id)) first.set(id, i);
    });
    for (const [id, at] of first) {
      for (const need of byId.get(id)?.prerequisites ?? []) {
        const needAt = first.get(need);
        if (needAt === undefined) errs.push(`${order[at].stage}: ${id} needs ${need}, which the ${system} path never teaches`);
        else if (needAt > at) errs.push(`${order[at].stage}: ${id} needs ${need}, which comes later (${order[needAt].stage})`);
      }
    }
  }
  return errs;
}

/** A record's suggested belt is the belt of the adult stage that first teaches it. Youth stages have no adult belt. */
export function levelMismatches(stages: readonly CurriculumStage[], techniques: readonly Technique[]): string[] {
  const belts = new Map<string, string>();
  for (const stage of stages) {
    if (stage.system !== 'adult') continue;
    for (const id of techniqueIds(stage)) if (!belts.has(id)) belts.set(id, stage.belt);
  }
  return techniques.flatMap((t) => {
    const belt = belts.get(t.id);
    if (!belt) return [`${t.id}: not in any adult stage`];
    return belt === t.level ? [] : [`${t.id}: level is ${t.level} but its adult stage is ${belt}`];
  });
}

/**
 * Users' journals and ticks point at these ids, so none may vanish, change technique or go unrecorded.
 * `retired` holds item keys that were taken out on purpose.
 */
export function ledgerProblems(
  stages: readonly CurriculumStage[],
  techniques: readonly Technique[],
  ledger: IdLedger,
  retired: Readonly<Record<string, string>>,
  moved: Readonly<Record<string, string>> = {},
): string[] {
  const errs: string[] = [];
  const known = new Set(techniques.map((t) => t.id));
  const published = new Set(ledger.techniques);
  for (const id of published) if (!known.has(id)) errs.push(`technique id removed: ${id}`);
  for (const id of known) if (!published.has(id)) errs.push(`technique id not in src/data/idLedger.json: ${id}`);

  const items = new Map<string, CurriculumItem>(stages.flatMap((stage) => stage.items.map((item) => [`${stage.id}:${item.id}`, item] as const)));
  for (const [key, was] of Object.entries(ledger.curriculumItems)) {
    const item = items.get(key);
    if (!item) {
      if (!retired[key]) errs.push(`curriculum item removed without being retired: ${key}`);
      continue;
    }
    const now = item.techniqueId ?? `(${item.origin} text)`;
    if (retired[key]) errs.push(`retired curriculum item id used again: ${key}`);
    else if (now !== was) errs.push(`curriculum item id reused: ${key} was ${was}, now ${now}`);
  }
  for (const key of items.keys()) if (!(key in ledger.curriculumItems)) errs.push(`curriculum item not in src/data/idLedger.json: ${key}`);
  for (const [from, to] of Object.entries(moved)) {
    if (!retired[from]) errs.push(`moved item is not listed as retired: ${from}`);
    const target = items.get(to);
    if (!target) errs.push(`moved item points at a missing item: ${from} -> ${to}`);
    else if (ledger.curriculumItems[from] !== target.techniqueId) errs.push(`moved item changes technique: ${from} -> ${to}`);
  }
  return errs;
}

export interface CheckSection {
  name: string;
  problems: string[];
}

/** Every curriculum check in one call, grouped for printing. */
export function checkCurriculum(
  stages: readonly CurriculumStage[],
  techniques: readonly Technique[],
  ledger: IdLedger,
  retired: Readonly<Record<string, string>>,
  moved: Readonly<Record<string, string>>,
): CheckSection[] {
  return [
    { name: 'Stages use only known techniques', problems: unknownTechniqueIds(stages, techniques) },
    { name: 'Every stage has a technique (black belt exempt)', problems: emptyStages(stages) },
    { name: 'Prerequisites are taught first', problems: prerequisiteOrder(stages, techniques) },
    { name: 'Suggested belt matches the adult stage', problems: levelMismatches(stages, techniques) },
    { name: 'Published ids are intact and recorded', problems: ledgerProblems(stages, techniques, ledger, retired, moved) },
  ];
}
