// Multiple-choice quiz built ONLY from encyclopedia fields.
//
// Nothing here writes a fact: every prompt, correct answer and distractor is text that already exists in
// a Technique record (name, position, summary, keyDetails, commonMistakes, followUps). The module only
// selects and shuffles. That keeps the quiz exactly as trustworthy as the encyclopedia — no more, no less.
//
// Known limit, stated honestly: distractors are other techniques' details, filtered only for exact
// duplicates. Two techniques can share a true detail in different words ("keep your elbows tight" vs
// "elbows in"), so a distractor is occasionally also true of the quizzed technique. Distractors come
// from the same category where possible, which makes the question harder and this more likely; the
// `explain` text always quotes the record so the user can see what the encyclopedia actually says.
//
// Pure and deterministic: pass `now` and an `rng`; the same inputs and the same rng sequence give the
// same quiz.

import type { Technique, TechniqueProgress } from '../data/types';
import { POSITION_LABEL } from '../data/types';
import { dueQueue } from './srs';

export type QuizKind = 'key-detail' | 'start-position' | 'identify' | 'common-mistake' | 'follow-up';

export interface QuizQuestion {
  /** `q<index>:<techniqueId>:<kind>` — unique within one quiz */
  id: string;
  techniqueId: string;
  kind: QuizKind;
  prompt: string;
  options: string[];
  answerIndex: number;
  /** shown after answering; quotes the encyclopedia record */
  explain: string;
}

export const QUIZ_OPTION_COUNT = 4;
const BLANK = '_____';
const KINDS: QuizKind[] = ['key-detail', 'start-position', 'identify', 'common-mistake', 'follow-up'];

/** Small seeded PRNG (mulberry32) for repeatable quizzes and tests: `buildQuiz(…, seededRng(42))`. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Pick up to `count` distractors. Pools are tried in order (same category first, then everything else);
 * within a pool the order is random. Anything equal to the answer or to another of the technique's own
 * correct entries (`own`) is skipped, as are duplicates.
 */
function pickDistractors(answer: string, own: readonly string[], pools: readonly (readonly string[])[], rng: () => number, count: number): string[] {
  const taken = new Set<string>([norm(answer), ...own.map(norm)]);
  const out: string[] = [];
  for (const pool of pools) {
    for (const candidate of shuffled(pool, rng)) {
      if (out.length >= count) return out;
      const key = norm(candidate);
      if (!key || taken.has(key)) continue;
      taken.add(key);
      out.push(candidate.trim());
    }
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Replace the technique's name and aliases in a text with a blank, longest first, ignoring case. */
export function redactName(text: string, technique: Pick<Technique, 'name' | 'aka'>): string {
  const names = [technique.name, ...(technique.aka ?? [])].map((n) => n.trim()).filter((n) => n.length > 0);
  names.sort((a, b) => b.length - a.length);
  let out = text;
  for (const n of names) out = out.replace(new RegExp(escapeRegExp(n), 'gi'), BLANK);
  return out;
}

interface Draft {
  prompt: string;
  answer: string;
  distractors: string[];
  explain: string;
}

function draft(kind: QuizKind, t: Technique, all: Technique[], byId: Map<string, Technique>, rng: () => number): Draft | null {
  const others = all.filter((o) => o.id !== t.id);
  const sameCategory = others.filter((o) => o.category === t.category);
  const otherCategory = others.filter((o) => o.category !== t.category);
  const need = QUIZ_OPTION_COUNT - 1;

  switch (kind) {
    case 'key-detail': {
      const own = t.keyDetails.filter((d) => d.trim());
      if (own.length === 0) return null;
      const answer = own[Math.min(own.length - 1, Math.floor(rng() * own.length))];
      const distractors = pickDistractors(answer, own, [sameCategory.flatMap((o) => o.keyDetails), otherCategory.flatMap((o) => o.keyDetails)], rng, need);
      return { prompt: `Which of these is a key detail of ${t.name}?`, answer, distractors, explain: `The encyclopedia lists this as a key detail of ${t.name}: "${answer.trim()}"` };
    }
    case 'common-mistake': {
      const own = t.commonMistakes.filter((d) => d.trim());
      if (own.length === 0) return null;
      const answer = own[Math.min(own.length - 1, Math.floor(rng() * own.length))];
      const distractors = pickDistractors(answer, own, [sameCategory.flatMap((o) => o.commonMistakes), otherCategory.flatMap((o) => o.commonMistakes)], rng, need);
      return { prompt: `What is a common mistake in ${t.name}?`, answer, distractors, explain: `The encyclopedia lists this as a common mistake in ${t.name}: "${answer.trim()}"` };
    }
    case 'start-position': {
      const answer = POSITION_LABEL[t.position];
      // a position starts from itself, and a name that holds the answer gives it away
      if (t.category === 'position' || t.name.toLowerCase().includes(answer.toLowerCase())) return null;
      const label = (o: Technique) => POSITION_LABEL[o.position];
      const distractors = pickDistractors(answer, [], [sameCategory.map(label), otherCategory.map(label), Object.values(POSITION_LABEL)], rng, need);
      return { prompt: `${t.name} starts from which position?`, answer, distractors, explain: `${t.name} starts from ${answer}. ${t.summary.trim()}` };
    }
    case 'identify': {
      const summary = t.summary.trim();
      if (!summary) return null;
      const distractors = pickDistractors(t.name, t.aka ?? [], [sameCategory.map((o) => o.name), otherCategory.map((o) => o.name)], rng, need);
      return { prompt: `Which technique is described: "${redactName(summary, t)}"?`, answer: t.name, distractors, explain: `${t.name}: ${summary}` };
    }
    case 'follow-up': {
      const follow = (t.followUps ?? []).map((id) => byId.get(id)).filter((f): f is Technique => f !== undefined && f.id !== t.id);
      if (follow.length === 0) return null;
      const answer = follow[Math.min(follow.length - 1, Math.floor(rng() * follow.length))];
      const notFollowUps = others.filter((o) => !follow.some((f) => f.id === o.id));
      const distractors = pickDistractors(
        answer.name,
        follow.map((f) => f.name),
        [notFollowUps.filter((o) => o.category === answer.category).map((o) => o.name), notFollowUps.map((o) => o.name)],
        rng,
        need,
      );
      return {
        prompt: `Which technique commonly follows ${t.name}?`,
        answer: answer.name,
        distractors,
        explain: `The encyclopedia lists ${answer.name} as a follow-up to ${t.name}${follow.length > 1 ? ` (all listed follow-ups: ${follow.map((f) => f.name).join(', ')})` : ''}.`,
      };
    }
  }
}

/**
 * Order in which techniques are quizzed:
 * 1. 'needs-review', 2. due or overdue (most overdue first), 3. other studied techniques, 4. unseen.
 * Groups 3 and 4 are shuffled; 1 and 2 keep their urgency order.
 */
export function quizOrder(techniques: Technique[], progress: TechniqueProgress[], now: Date, rng: () => number): Technique[] {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const state = new Map(progress.map((p) => [p.techniqueId, p.state]));
  const placed = new Set<string>();
  const out: Technique[] = [];
  const place = (id: string) => {
    const t = byId.get(id);
    if (t && !placed.has(id)) {
      placed.add(id);
      out.push(t);
    }
  };
  const due = dueQueue(progress, now);
  for (const p of due) if (p.state === 'needs-review') place(p.techniqueId);
  for (const p of [...progress].sort((a, b) => a.techniqueId.localeCompare(b.techniqueId))) if (p.state === 'needs-review') place(p.techniqueId);
  for (const p of due) place(p.techniqueId);
  const rest = techniques.filter((t) => !placed.has(t.id));
  for (const t of shuffled(rest.filter((t) => (state.get(t.id) ?? 'unseen') !== 'unseen'), rng)) place(t.id);
  for (const t of shuffled(rest.filter((t) => (state.get(t.id) ?? 'unseen') === 'unseen'), rng)) place(t.id);
  return out;
}

/**
 * Build up to `count` questions. Techniques are taken in `quizOrder`, one question each per pass, so a
 * short quiz covers the due / needs-review techniques first; later passes ask a different kind of
 * question about the same technique. A kind is skipped for a technique when its record cannot support
 * it (no follow-ups, an empty list, or no distractor available). Returns fewer than `count` questions
 * when the encyclopedia cannot supply more — it never pads.
 */
export function buildQuiz(techniques: Technique[], progress: TechniqueProgress[], now: Date, count: number, rng: () => number): QuizQuestion[] {
  const total = Math.max(0, Math.floor(count));
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const order = quizOrder(techniques, progress, now, rng);
  const tried = new Map<string, Set<QuizKind>>();
  const questions: QuizQuestion[] = [];

  while (questions.length < total) {
    let added = false;
    for (const t of order) {
      if (questions.length >= total) break;
      const used = tried.get(t.id) ?? new Set<QuizKind>();
      tried.set(t.id, used);
      for (const kind of shuffled(KINDS.filter((k) => !used.has(k)), rng)) {
        used.add(kind);
        const d = draft(kind, t, techniques, byId, rng);
        if (!d || d.distractors.length === 0) continue;
        const options = shuffled([d.answer.trim(), ...d.distractors], rng);
        questions.push({
          id: `q${questions.length}:${t.id}:${kind}`,
          techniqueId: t.id,
          kind,
          prompt: d.prompt,
          options,
          answerIndex: options.indexOf(d.answer.trim()),
          explain: d.explain,
        });
        added = true;
        break;
      }
    }
    if (!added) break;
  }
  return questions;
}
