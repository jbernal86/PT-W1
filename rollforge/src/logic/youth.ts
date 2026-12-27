// Which techniques the app may point a young athlete at.
//
// The app never asks for an age, only for a belt, and a youth belt says little about it: white and grey cover ages 4–15,
// even green starts at 13. So every youth belt is treated as the youngest age it allows, and anything not known to be fine is
// left out: submissions, takedowns, throws, sweeps, passes and back takes are suggested only when the youth study plan lists them
// for that belt or an earlier one. A barred move is never suggested because a note is missing, and a new record is not
// suggested to a child until someone puts it in the plan.
//
// This only limits what the app SUGGESTS (coach, starter plans, quiz, reviews). It hides nothing from the library: a coach
// may teach something else, and the legality note on the page says what the rule book bars.
import type { CurriculumStage, Rank, Technique, TechniqueCategory, YouthBelt } from '../data/types';

const GROUPS = ['white', 'grey', 'yellow', 'orange', 'green'] as const;
type Group = (typeof GROUPS)[number];

const groupOf = (belt: string): Group | undefined => GROUPS.find((g) => g === belt.split('-')[0]);

export const isYouth = (rank: Pick<Rank, 'system'>): boolean => rank.system === 'youth';

/** The library's own note says this technique is illegal for an age between 4 and 15. */
export function barredForYouth(t: Technique): boolean {
  if (t.category !== 'submission') return false; // on a defence, a pass or a position the note is about what the partner does
  return (t.legality ?? []).some((l) => {
    const text = l.text.toLowerCase();
    return /illegal[^.]*(ages? 4|aged 4|aged 1[0-7] and under|1[0-7] and under|under 1[0-8])/.test(text) || /illegal in every (youth|kids?) division/.test(text);
  });
}

/** What a child does alone, holds, or does to get safe. Every other category is done to a partner and must be in the plan. */
const OPEN_CATEGORIES: TechniqueCategory[] = ['movement', 'position', 'escape', 'defense', 'guard-retention', 'control'];

/** Puts a partner on the floor, whatever category the record was filed under. */
const takesDown = (t: Technique): boolean =>
  t.category === 'takedown' || (t.position === 'standing' && t.endPosition !== undefined) || t.tags.some((x) => /^(throw|slam|jump|sacrifice|scissor-takedown)/i.test(x));

/** Techniques the youth curriculum lists up to and including the current belt group. */
export function youthPlan(belt: YouthBelt | string, curriculum: CurriculumStage[]): Set<string> {
  const at = groupOf(belt);
  const upTo = at ? GROUPS.indexOf(at) : 0; // unknown belt → the first group
  const out = new Set<string>();
  for (const s of curriculum) {
    const g = s.system === 'youth' ? groupOf(s.belt) : undefined;
    if (!g || GROUPS.indexOf(g) > upTo) continue;
    for (const i of s.items) if (i.techniqueId && i.origin !== 'official' && i.origin !== 'legality') out.add(i.techniqueId);
  }
  return out;
}

export type SuggestGate = (t: Technique) => boolean;

/** May the app suggest this technique to someone of this rank? Always yes for adult belts. */
export function suggestGate(rank: Pick<Rank, 'system' | 'belt'>, curriculum: CurriculumStage[]): SuggestGate {
  if (!isYouth(rank)) return () => true;
  const listed = youthPlan(rank.belt, curriculum);
  return (t) => {
    if (barredForYouth(t)) return false;
    if (listed.has(t.id)) return true;
    if (!OPEN_CATEGORIES.includes(t.category) || takesDown(t)) return false;
    return t.level !== 'purple' && t.level !== 'brown' && t.level !== 'black';
  };
}

export const YOUTH_NOTE = 'For youth belts, attacks and takedowns are suggested only when the study plan for your belt lists them. Rules for children differ by age and event, so ask your coach first.';
