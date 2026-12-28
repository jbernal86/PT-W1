// The position explorer: everything the library holds about one position from one side. Every technique, reaction
// and follow-up comes from the records; the only added text is the priorities in data/positionGuide.ts.
import type { CurriculumStage, PositionId, Proficiency, Rank, Technique, TechniqueCategory, TechniqueProgress } from '../data/types';
import { POSITION_LABEL } from '../data/types';
import { END_SIDE, EXPLORER_POSITIONS, HOLD_COACHES, LISTED_SIDE, type ExplorerPosition, type Side } from '../data/positionGuide';
import { demoById, demoForTechnique, POSITION_DEMOS } from '../demos';
import { sentenceCase } from '../ui/names';
import { isYouth, suggestGate, YOUTH_NOTE } from './youth';

export type { Side };

export interface Destination {
  position: PositionId;
  side: Side | 'either';
  /** the explorer position to open for it, when there is one */
  explore?: PositionId;
}
export interface ExplorerItem {
  id: string;
  name: string;
  category: TechniqueCategory;
  state: Proficiency;
  inGame: boolean;
  /** absent means "No 3D animation yet" */
  demoId?: string;
  to?: Destination;
}
export interface ExplorerDemo {
  id: string;
  name: string;
  /** where it opens: the written record when that is for this side, else the demonstration alone */
  to: string;
  /** said under the name when the words with it are not only for this side */
  note?: string;
}
export interface PositionView {
  position: PositionId;
  side: Side;
  label: string;
  sideLabel: string;
  priorities: string[];
  /** your ways forward: transitions, passes and takedowns */
  transitions: ExplorerItem[];
  /** what the other side can do to you here */
  threats: ExplorerItem[];
  /** defenses and guard retention */
  defenses: ExplorerItem[];
  /** techniques the records list as counters to the threats above, wherever they start */
  answers: ExplorerItem[];
  escapes: ExplorerItem[];
  sweeps: ExplorerItem[];
  submissions: ExplorerItem[];
  /** your techniques that change the position, each with where it leads */
  improvements: ExplorerItem[];
  /** positions, controls and movements */
  basics: ExplorerItem[];
  /** prerequisites and follow-ups of the above that belong elsewhere */
  related: ExplorerItem[];
  reactions: (ExplorerItem & { reactions: string[]; counters: ExplorerItem[] })[];
  followUps: (ExplorerItem & { next: ExplorerItem[] })[];
  demoIds: string[];
  /** the demonstrations, the ones coached for this side first */
  demos: ExplorerDemo[];
  /** the one to offer as "see it", absent when nothing here is coached for this side */
  main3d?: { demoId: string; to: string; label: string };
  youthNote?: string;
  notice: string;
}

export const EXPLORER_NOTICE = 'Built from the draft technique records. Where your instructor shows it differently, follow your instructor.';

const explorerFor = (position: PositionId): PositionId | undefined =>
  (EXPLORER_POSITIONS.find((p) => p.id === position) ?? EXPLORER_POSITIONS.find((p) => p.includes.includes(position)))?.id;

/** Which sides a record belongs to at its own position. */
function sidesOf(t: Technique): Side[] {
  if (LISTED_SIDE[t.id]) return LISTED_SIDE[t.id];
  if (t.role === 'top' || t.role === 'attacking-back') return ['top'];
  if (t.role === 'bottom' || t.role === 'defending-back') return ['bottom'];
  // neutral: a takedown is something you do to them
  return t.category === 'takedown' ? ['top'] : ['top', 'bottom'];
}

/** Where a technique leaves you, or null when it does not change the position. */
export function resultOf(t: Technique): Destination | null {
  const position = t.endPosition;
  if (!position || ['submission', 'movement', 'position', 'control'].includes(t.category)) return null;
  const start = sidesOf(t)[0];
  const side = END_SIDE[t.id] ?? (t.category === 'escape' ? 'bottom' : position === t.position && t.category === 'defense' ? start : 'top');
  if (position === t.position && side === start) return null;
  const explore = explorerFor(position);
  return { position, side, ...(explore ? { explore } : {}) };
}

/** The positions to offer. Leg entanglements are left out for youth belts. */
export function explorerPositions(rank: Pick<Rank, 'system' | 'belt'>): { id: PositionId; label: string; sides: Record<Side, string> }[] {
  return EXPLORER_POSITIONS.filter((p) => !(isYouth(rank) && p.id === 'leg-entanglement'))
    .map((p) => ({ id: p.id, label: POSITION_LABEL[p.id], sides: { top: p.sides.top.label, bottom: p.sides.bottom.label } }));
}

export interface ExplorerInput {
  rank: Pick<Rank, 'system' | 'belt'>;
  techniques: Technique[];
  curriculum: CurriculumStage[];
  progress: TechniqueProgress[];
}

export function explorePosition(positionId: PositionId, side: Side, input: ExplorerInput): PositionView {
  const guide: ExplorerPosition = EXPLORER_POSITIONS.find((p) => p.id === positionId) ?? EXPLORER_POSITIONS.find((p) => p.includes.includes(positionId)) ?? EXPLORER_POSITIONS[0];
  const gate = suggestGate(input.rank, input.curriculum);
  const byId = new Map(input.techniques.map((t) => [t.id, t]));
  const progress = new Map(input.progress.map((p) => [p.techniqueId, p]));
  const item = (t: Technique): ExplorerItem => {
    const demoId = demoForTechnique(t.id)?.id;
    const to = resultOf(t);
    return {
      id: t.id, name: t.name, category: t.category, state: progress.get(t.id)?.state ?? 'unseen', inGame: progress.get(t.id)?.inGame ?? false,
      ...(demoId ? { demoId } : {}), ...(to ? { to } : {}),
    };
  };
  const found = (ids: readonly string[] | undefined) => (ids ?? []).flatMap((id) => {
    const t = byId.get(id);
    return t && gate(t) ? [t] : [];
  });

  const here = input.techniques.filter((t) => guide.includes.includes(t.position) && gate(t));
  const also = found(guide.sides[side].also);
  const mine = [...here.filter((t) => sidesOf(t).includes(side)), ...also];
  const unique = [...new Map(mine.map((t) => [t.id, t])).values()];
  const theirs = here.filter((t) => !unique.includes(t) && sidesOf(t).includes(side === 'top' ? 'bottom' : 'top'));

  const of = (list: Technique[], ...categories: TechniqueCategory[]) => list.filter((t) => categories.includes(t.category)).map(item);
  const shown = new Set(unique.map((t) => t.id));
  const related = [...new Set(unique.flatMap((t) => [...(t.prerequisites ?? []), ...(t.followUps ?? [])]))].filter((id) => !shown.has(id));

  const positionDemos = POSITION_DEMOS.filter((d) => {
    const t = byId.get(d.techniqueId ?? '');
    return t ? guide.includes.includes(t.position) && gate(t) : guide.id === 'standing' && d.id === 'pos-stance';
  }).map((d) => d.id);
  const demoIds = [...new Set([...positionDemos, ...unique.flatMap((t) => demoForTechnique(t.id)?.id ?? [])])].filter((id) => demoById(id));
  const seen = demoIds.map((id) => {
    const d = demoById(id)!;
    const t = byId.get(d.techniqueId ?? '');
    const coaches = HOLD_COACHES[id];
    // a technique's demonstration is listed here only when the record is this side's own
    const coached = !coaches || coaches.includes(side);
    const written = !!t && (!coaches || sidesOf(t).includes(side));
    const note = !coached ? `Shows the position. Its cue is for the ${side === 'top' ? 'bottom' : 'top'} player.`
      : coaches && t && !written ? 'Both players. The written notes are not for this side.' : undefined;
    const demo: ExplorerDemo = { id, name: d.name, to: written ? `/learn/t/${t.id}` : `/lab/d/${id}`, ...(note ? { note } : {}) };
    const label = !coaches ? `${sentenceCase(d.name)} in 3D` : note ? 'See both players in 3D' : 'See it in 3D';
    return { demo, coached, label };
  });
  const own = seen.find((x) => x.coached);

  return {
    position: guide.id, side, label: POSITION_LABEL[guide.id], sideLabel: guide.sides[side].label, priorities: guide.sides[side].priorities,
    transitions: of(unique, 'transition', 'pass', 'takedown'),
    threats: of(theirs, 'submission', 'sweep', 'pass', 'transition', 'takedown'),
    defenses: of(unique, 'defense', 'guard-retention'),
    answers: found([...new Set(theirs.flatMap((t) => t.counters ?? []))].filter((id) => !shown.has(id))).map(item),
    escapes: of(unique, 'escape'),
    sweeps: of(unique, 'sweep'),
    submissions: of(unique, 'submission'),
    improvements: unique.map(item).filter((x) => x.to),
    basics: of(unique, 'position', 'control', 'movement'),
    related: found(related).map(item),
    reactions: unique.filter((t) => t.commonReactions?.length).map((t) => ({ ...item(t), reactions: t.commonReactions!, counters: found(t.counters).map(item) })),
    followUps: unique.filter((t) => found(t.followUps).length).map((t) => ({ ...item(t), next: found(t.followUps).map(item) })),
    demoIds,
    demos: [...seen].sort((a, b) => Number(b.coached) - Number(a.coached)).map((x) => x.demo),
    ...(own ? { main3d: { demoId: own.demo.id, to: own.demo.to, label: own.label } } : {}),
    ...(isYouth(input.rank) ? { youthNote: YOUTH_NOTE } : {}),
    notice: EXPLORER_NOTICE,
  };
}
