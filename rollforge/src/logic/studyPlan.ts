// What counts as done in the study plan. Home and the study plan screen both use this, so they always show the same count.
// It describes study only: it never says anything about a belt or a stripe.
import type { CurriculumItem, CurriculumMark, CurriculumStage, Proficiency } from '../data/types';

type States = ReadonlyMap<string, { state: Proficiency }>;

/** Your own tick (or un-tick) wins. Without one, a technique counts once you have rated it "Drilling" or better. */
export function studyItemDone(stageId: string, item: CurriculumItem, marks: readonly CurriculumMark[], states: States): boolean {
  const mark = marks.find((m) => m.id === `${stageId}:${item.id}`);
  if (mark) return mark.done;
  const s = item.techniqueId ? states.get(item.techniqueId)?.state : undefined;
  return !!s && s !== 'unseen' && s !== 'introduced';
}

/** Items that can be ticked: suggested, academy and personal ones, with those the user added, without those set aside. Rules are facts, not tasks. */
export function studyItems(stage: CurriculumStage, marks: readonly CurriculumMark[]): CurriculumItem[] {
  const mine = marks.filter((m) => m.stageId === stage.id);
  const own = mine.filter((m) => m.custom).map((m) => m.custom!);
  const aside = new Set(mine.filter((m) => m.hidden).map((m) => m.itemId));
  return [...stage.items, ...own].filter((i) => i.origin !== 'official' && i.origin !== 'legality' && !aside.has(i.id));
}

/** `marks` must already have been through withMovedMarks(). */
export function studyCount(stage: CurriculumStage, marks: readonly CurriculumMark[], states: States): { done: number; total: number } {
  const items = studyItems(stage, marks);
  return { done: items.filter((i) => studyItemDone(stage.id, i, marks, states)).length, total: items.length };
}
