// One study level in full: the suggested guidance, the stage's techniques and milestones, mistakes from the records,
// what to bring back from earlier levels, and the rules kept apart from the suggestions. Nothing here says anything
// about promotion.
import type { CurriculumItem, CurriculumMark, CurriculumSection, CurriculumStage, Proficiency, Technique, TechniqueProgress } from '../data/types';
import { PROMOTION_DISCLAIMER, withMovedMarks, YOUTH_DISCLAIMER } from '../data/curriculum';
import { LEVEL_GUIDE, SECTION_LABEL } from '../data/curriculumGuide';
import { demoForTechnique } from '../demos';
import { dueQueue } from './srs';
import { studyItemDone } from './studyPlan';
import { suggestGate } from './youth';

export const REVIEW_LIMIT = 8;
export const GUIDE_NOTICE = 'Suggested study guidance, not a federation rule or your academy’s syllabus, and not reviewed by an instructor.';

export interface LevelItem {
  itemId: string;
  origin: CurriculumItem['origin'];
  text?: string;
  techniqueId?: string;
  done: boolean;
}
export interface LevelTechnique {
  id: string;
  itemId: string;
  origin: 'suggested';
  name: string;
  state: Proficiency;
  done: boolean;
  demoId?: string;
}
export interface ReviewItem { id: string; name: string; state: Proficiency; due: boolean; fromStageId: string }
export interface LevelView {
  stage: CurriculumStage;
  sections: { key: CurriculumSection; label: string; suggested: string[]; own: LevelItem[] }[];
  techniques: LevelTechnique[];
  milestones: LevelItem[];
  mistakes: { techniqueId: string; name: string; text: string }[];
  review: ReviewItem[];
  /** how many there are to bring back, before the cut to REVIEW_LIMIT */
  reviewTotal: number;
  buildsOn: { techniqueId: string; name: string; prerequisites: { id: string; name: string; listedAt?: string }[] }[];
  official: CurriculumItem[];
  legality: CurriculumItem[];
  /** items you added that are not filed under a part above */
  academy: LevelItem[];
  personal: LevelItem[];
  /** set aside, so they can be brought back */
  hidden: CurriculumItem[];
  notice: string;
  disclaimers: string[];
}

export interface LevelInput {
  curriculum: CurriculumStage[];
  techniques: Technique[];
  marks: CurriculumMark[];
  progress: TechniqueProgress[];
  now: Date;
}

const ORDER: Proficiency[] = ['needs-review', 'introduced', 'drilling', 'situational', 'live', 'unseen', 'reliable'];

export function levelView(stageId: string, input: LevelInput): LevelView | undefined {
  const stage = input.curriculum.find((s) => s.id === stageId);
  if (!stage) return undefined;
  const byId = new Map(input.techniques.map((t) => [t.id, t]));
  const states = new Map(input.progress.map((p) => [p.techniqueId, p]));
  const state = (id: string): Proficiency => states.get(id)?.state ?? 'unseen';
  const marks = withMovedMarks(input.marks);
  const mine = marks.filter((m) => m.stageId === stage.id);
  const hiddenIds = new Set(mine.filter((m) => m.hidden).map((m) => m.itemId));
  const custom = mine.filter((m) => m.custom).map((m) => m.custom!);
  const gate = suggestGate({ system: stage.system, belt: stage.belt }, input.curriculum);

  const asItem = (i: CurriculumItem): LevelItem => ({
    itemId: i.id, origin: i.origin, done: studyItemDone(stage.id, i, marks, states),
    ...(i.text ? { text: i.text } : {}), ...(i.techniqueId ? { techniqueId: i.techniqueId } : {}),
  });
  const shown = stage.items.filter((i) => !hiddenIds.has(i.id));
  const own = custom.filter((i) => !hiddenIds.has(i.id));
  const techniques = shown.flatMap((i): LevelTechnique[] => {
    const t = i.origin === 'suggested' ? byId.get(i.techniqueId ?? '') : undefined;
    if (!t) return [];
    const demoId = demoForTechnique(t.id)?.id;
    return [{ id: t.id, itemId: i.id, origin: 'suggested', name: t.name, state: state(t.id), done: studyItemDone(stage.id, i, marks, states), ...(demoId ? { demoId } : {}) }];
  });

  // earlier levels of the same system, each technique at the first stage that lists it
  const ladder = input.curriculum.filter((s) => s.system === stage.system);
  const earlier = ladder.slice(0, ladder.indexOf(stage));
  const listedAt = new Map<string, string>();
  for (const s of ladder) for (const i of s.items) if (i.origin === 'suggested' && i.techniqueId && !listedAt.has(i.techniqueId)) listedAt.set(i.techniqueId, s.id);
  const here = new Set(stage.items.map((i) => i.techniqueId));
  const due = new Set(dueQueue(input.progress, input.now).map((p) => p.techniqueId));
  const stageIndex = new Map(ladder.map((s, i) => [s.id, i]));
  const rank = (r: ReviewItem) => (r.due || r.state === 'needs-review' ? -1 : ORDER.indexOf(r.state));
  const review = [...new Set(earlier.flatMap((s) => s.items.flatMap((i) => (i.origin === 'suggested' && i.techniqueId ? [i.techniqueId] : []))))]
    .flatMap((id): ReviewItem[] => {
      const t = byId.get(id);
      return t && !here.has(id) && gate(t) ? [{ id, name: t.name, state: state(id), due: due.has(id), fromStageId: listedAt.get(id)! }] : [];
    })
    .filter((r) => r.due || r.state !== 'reliable')
    .sort((a, b) => rank(a) - rank(b) || stageIndex.get(b.fromStageId)! - stageIndex.get(a.fromStageId)! || a.id.localeCompare(b.id));

  const buildsOn = techniques.flatMap(({ id, name }) => {
    const prerequisites = (byId.get(id)!.prerequisites ?? []).flatMap((p) => {
      const t = byId.get(p);
      return t && gate(t) ? [{ id: p, name: t.name, ...(listedAt.has(p) ? { listedAt: listedAt.get(p)! } : {}) }] : [];
    });
    return prerequisites.length ? [{ techniqueId: id, name, prerequisites }] : [];
  });

  const guide = LEVEL_GUIDE[stage.id];
  return {
    stage,
    sections: (Object.keys(SECTION_LABEL) as CurriculumSection[]).map((key) => ({
      key, label: SECTION_LABEL[key], suggested: guide?.[key] ?? [], own: own.filter((i) => i.section === key).map(asItem),
    })),
    techniques,
    milestones: shown.filter((i) => i.origin === 'suggested' && !i.techniqueId).map(asItem),
    mistakes: techniques.flatMap(({ id, name }) => byId.get(id)!.commonMistakes.slice(0, 1).map((text) => ({ techniqueId: id, name, text }))),
    review: review.slice(0, REVIEW_LIMIT),
    reviewTotal: review.length,
    buildsOn,
    official: stage.items.filter((i) => i.origin === 'official'),
    legality: stage.items.filter((i) => i.origin === 'legality'),
    academy: own.filter((i) => i.origin === 'academy' && !i.section).map(asItem),
    personal: own.filter((i) => i.origin === 'personal' && !i.section).map(asItem),
    hidden: [...stage.items, ...custom].filter((i) => hiddenIds.has(i.id)),
    notice: GUIDE_NOTICE,
    disclaimers: stage.system === 'youth' ? [PROMOTION_DISCLAIMER, YOUTH_DISCLAIMER] : [PROMOTION_DISCLAIMER],
  };
}

export interface StageRef { stageId: string; belt: string; stripe: number }
/** The first stage that suggests studying a technique, for adults and for youth. A study suggestion, never a requirement. */
export function recommendedStages(techniqueId: string, curriculum: CurriculumStage[]): { adult?: StageRef; youth?: StageRef } {
  const first = (system: CurriculumStage['system']) => curriculum.find((s) => s.system === system && s.items.some((i) => i.origin === 'suggested' && i.techniqueId === techniqueId));
  const ref = (s: CurriculumStage): StageRef => ({ stageId: s.id, belt: s.belt, stripe: s.stripe });
  const adult = first('adult'), youth = first('youth');
  return { ...(adult ? { adult: ref(adult) } : {}), ...(youth ? { youth: ref(youth) } : {}) };
}
