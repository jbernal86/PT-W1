// Learning exercises built only from what the records and demonstrations already say: positional questions, what to
// expect next, grips, spotting a mistake, related techniques. Nothing here writes a new fact about a technique.
import { POSITION_LABEL, type CurriculumStage, type PositionId, type Rank, type Technique } from '../data/types';
import { demoById, demoForTechnique } from '../demos';
import { explorePosition, explorerPositions } from './positionExplorer';
import { EXPLORER_POSITIONS } from '../data/positionGuide';
import { QUIZ_OPTION_COUNT, type QuizQuestion } from './quiz';
import { suggestGate } from './youth';

export const LEARN_KINDS = ['position-answer', 'what-happens-next', 'grips', 'spot-the-mistake'] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];
export const LEARN_KIND_LABEL: Record<LearnKind, string> = {
  'position-answer': 'Positional quiz', 'what-happens-next': 'What happens next', grips: 'Grips', 'spot-the-mistake': 'Spot the mistake',
};

/** Shaped like a QuizQuestion, so the same card can show it. */
export type LearnQuestion = Omit<QuizQuestion, 'kind'> & { kind: LearnKind; position?: PositionId; side?: 'top' | 'bottom' };

export interface LearnInput {
  techniques: Technique[];
  rank: Pick<Rank, 'system' | 'belt'>;
  curriculum: CurriculumStage[];
  count: number;
  rng: () => number;
  kinds?: readonly LearnKind[];
  /** keep to one position */
  position?: PositionId;
}

type Draft = Omit<LearnQuestion, 'id' | 'options' | 'answerIndex' | 'kind'> & { answer: string; wrong: string[] };

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const distinct = (items: string[], not: readonly string[]) => {
  const seen = new Set(not.map(key));
  return items.flatMap((x) => { const k = key(x); if (!k || seen.has(k)) return []; seen.add(k); return [x.trim()]; });
};

/** one draft per thing that can be asked, for one kind */
function drafts(kind: LearnKind, input: LearnInput, pool: Technique[]): (() => Draft | null)[] {
  const { rng } = input;
  const here = pool.filter((t) => !input.position || t.position === input.position);
  switch (kind) {
    case 'position-answer': {
      const ctx = { rank: input.rank, techniques: input.techniques, curriculum: input.curriculum, progress: [] };
      return explorerPositions(input.rank)
        .filter((p) => !input.position || p.id === input.position)
        .flatMap((p) => (['top', 'bottom'] as const).flatMap((side) => {
          const view = explorePosition(p.id, side, ctx);
          const groups = [['gets you out', view.escapes], ['sweeps from here', view.sweeps], ['is a finish from here', view.submissions], ['moves you on from here', view.transitions]] as const;
          const listed = [...view.escapes, ...view.sweeps, ...view.submissions, ...view.transitions, ...view.defenses, ...view.improvements, ...view.threats].map((i) => i.name);
          const covers = EXPLORER_POSITIONS.find((e) => e.id === p.id)!.includes;
          const fromHere = new Set(input.techniques.filter((t) => covers.includes(t.position)).map((t) => t.name));
          const wrongPool = pool.map((t) => t.name).filter((n) => !listed.includes(n) && !fromHere.has(n));
          return groups.flatMap(([verb, items]) => items.map((item) => (): Draft => ({
            techniqueId: item.id, position: p.id, side,
            prompt: `${view.label}, ${view.sideLabel.toLowerCase()}: which of these ${verb}?`,
            answer: item.name, wrong: shuffle(wrongPool, rng),
            explain: `ROLLFORGE’s records list ${item.name} for ${view.label.toLowerCase()} (${view.sideLabel.toLowerCase()}). The others belong to other positions.`,
          })));
        }));
    }
    case 'what-happens-next':
      return here.filter((t) => t.commonReactions?.length).map((t) => () => {
        const answer = t.commonReactions![Math.floor(rng() * t.commonReactions!.length) % t.commonReactions!.length];
        // reactions recorded for techniques from elsewhere, so that a wrong option is unlikely to also happen here
        const wrong = shuffle(pool.filter((o) => o.position !== t.position).flatMap((o) => o.commonReactions ?? []), rng);
        const next = (t.followUps ?? []).flatMap((id) => { const f = pool.find((o) => o.id === id); return f ? [f.name] : []; });
        return {
          techniqueId: t.id, prompt: `You go for the ${t.name}. Which reaction should you expect?`,
          answer, wrong: distinct(wrong, t.commonReactions!),
          explain: `Recorded reactions: ${t.commonReactions!.join('; ')}.${next.length ? ` Listed follow-ups: ${next.join(', ')}. The record does not say which follow-up answers which reaction.` : ''}`,
        };
      });
    case 'grips':
      return here.filter((t) => t.grips?.length).map((t) => () => {
        const say = (o: Technique) => o.grips!.join('; ');
        const wrong = shuffle(pool.filter((o) => o.grips?.length && o.position !== t.position).map(say), rng);
        return {
          techniqueId: t.id, prompt: `Which grips belong to the ${t.name}?`,
          answer: say(t), wrong: distinct(wrong, [say(t)]),
          explain: `The record for ${t.name} lists: ${say(t)}.`,
        };
      });
    case 'spot-the-mistake':
      // every wrong option is something the same record says to do, so none of them can also be a mistake
      return here.flatMap((t) => t.commonMistakes.map((mistake) => () => ({
        techniqueId: t.id, prompt: `${t.name}: which of these is a mistake?`,
        answer: mistake.trim(), wrong: distinct([...shuffle(t.keyDetails, rng), ...shuffle(t.steps, rng)], t.commonMistakes),
        explain: `The record lists this as a common mistake in ${t.name}. The other three are from its key details and steps.`,
      })));
  }
}

/** Up to `count` questions, taking the kinds in turn. Fewer when the records cannot supply more; it never pads. */
export function learnQuiz(input: LearnInput): LearnQuestion[] {
  const gate = suggestGate(input.rank, input.curriculum);
  const pool = input.techniques.filter(gate);
  const queues = (input.kinds ?? LEARN_KINDS).map((kind) => ({ kind, todo: shuffle(drafts(kind, input, pool), input.rng) }));
  const out: LearnQuestion[] = [];
  const asked = new Set<string>();
  while (out.length < input.count && queues.some((q) => q.todo.length)) {
    for (const q of queues) {
      while (q.todo.length && out.length < input.count) {
        const d = q.todo.pop()!();
        if (!d || d.wrong.length < QUIZ_OPTION_COUNT - 1) continue;
        const once = `${q.kind}:${d.techniqueId}`;
        if (asked.has(once)) continue;
        asked.add(once);
        const { answer, wrong, ...rest } = d;
        const options = shuffle([answer, ...wrong.slice(0, QUIZ_OPTION_COUNT - 1)], input.rng);
        out.push({ ...rest, id: `l${out.length}:${d.techniqueId}:${q.kind}`, kind: q.kind, options, answerIndex: options.indexOf(answer) });
        break;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Grips, mistakes, related

export interface GripStep { step: number; title: string; cue: string; grips: { who: string; hand: 'left' | 'right'; label: string }[] }

export function gripGuide(demoId: string): { demoId: string; hasGrips: boolean; steps: GripStep[] } | undefined {
  const demo = demoById(demoId);
  if (!demo) return undefined;
  const steps = demo.steps.map((s, step) => ({
    step, title: s.title, cue: s.cue,
    grips: (s.grips ?? []).map((g) => ({ who: demo.roles[g.who], hand: g.hand === 'L' ? 'left' as const : 'right' as const, label: g.label })),
  }));
  return { demoId, hasGrips: steps.some((s) => s.grips.length > 0), steps };
}

export function mistakeComparison(technique: Technique): { mistakes: string[]; instead: string[]; demoId?: string; note: string } {
  const demoId = demoForTechnique(technique.id)?.id;
  return {
    mistakes: technique.commonMistakes, instead: technique.keyDetails, ...(demoId ? { demoId } : {}),
    note: demoId ? 'The mistake is not animated. The demonstration shows only the movement as written.' : 'No 3D animation yet, so the mistake is not animated either.',
  };
}

export type Relation = 'builds-on' | 'comes-next' | 'answer-to-it' | 'leads-here' | 'used-against' | 'builds-toward' | 'same-position';
export interface Related { id: string; name: string; relation: Relation; reason: string; demoId?: string }

export function relatedTechniques(id: string, input: { techniques: Technique[]; rank: Pick<Rank, 'system' | 'belt'>; curriculum: CurriculumStage[]; limit?: number }): Related[] {
  const t = input.techniques.find((x) => x.id === id);
  if (!t) return [];
  const gate = suggestGate(input.rank, input.curriculum);
  const others = input.techniques.filter((o) => o.id !== id && gate(o));
  const has = (ids: string[] | undefined, x: string) => !!ids?.includes(x);
  // the order here is the order shown, and the first relation found is the one given
  const groups: [Relation, string, (o: Technique) => boolean][] = [
    ['builds-on', 'Learn this first: it builds on it', (o) => has(t.prerequisites, o.id)],
    ['comes-next', 'A listed follow-up', (o) => has(t.followUps, o.id)],
    ['answer-to-it', 'What a partner can answer it with', (o) => has(t.counters, o.id)],
    ['leads-here', 'Lists this as its follow-up', (o) => has(o.followUps, id)],
    ['used-against', 'This answers it', (o) => has(o.counters, id)],
    ['builds-toward', 'Builds on this one', (o) => has(o.prerequisites, id)],
    ['same-position', `Also from ${POSITION_LABEL[t.position].toLowerCase()}`, (o) => o.position === t.position && o.role === t.role],
  ];
  const taken = new Set<string>();
  // one from each relation in turn, so that a long list of one kind does not crowd out the others
  const queues = groups.map(([relation, reason, is]) => others.filter(is).map((o): Related => {
    const demoId = demoForTechnique(o.id)?.id;
    return { id: o.id, name: o.name, relation, reason, ...(demoId ? { demoId } : {}) };
  }));
  const out: Related[] = [];
  const limit = input.limit ?? 6;
  while (out.length < limit && queues.some((q) => q.length)) {
    for (const q of queues) {
      while (q.length && taken.has(q[0].id)) q.shift();
      if (q.length && out.length < limit) { const next = q.shift()!; taken.add(next.id); out.push(next); }
    }
  }
  return out;
}
