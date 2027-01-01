import { describe, expect, it } from 'vitest';
import type { Technique, TechniqueProgress } from '../data/types';
import { POSITION_LABEL } from '../data/types';
import { addDays, isoDate } from './dates';
import { QUIZ_OPTION_COUNT, buildQuiz, quizOrder, redactName, seededRng, type QuizQuestion } from './quiz';
import { newProgress } from './srs';

const NOW = new Date(2026, 11, 27, 10, 0);
const dueOn = (days: number) => `${isoDate(addDays(NOW, days))}T00:00:00`;

function tech(id: string, name: string, over: Partial<Technique> = {}): Technique {
  return {
    id, name, category: 'submission', position: 'closed-guard', role: 'bottom', attire: 'both', level: 'white', difficulty: 2,
    summary: `The ${name} is used when the opponent posts a hand. ${name} finishes with hip pressure.`,
    objective: `${name} objective`,
    steps: ['one', 'two', 'three'],
    keyDetails: [`${name}: detail A`, `${name}: detail B`],
    commonMistakes: [`${name}: mistake A`, `${name}: mistake B`],
    tags: [], reviewStatus: 'draft', ...over,
  };
}

const TECHNIQUES: Technique[] = [
  tech('armbar', 'Armbar', { aka: ['Juji Gatame'], followUps: ['triangle', 'omoplata'], summary: 'The armbar (juji gatame) hyperextends the elbow from guard.' }),
  tech('triangle', 'Triangle Choke', { followUps: ['armbar'] }),
  tech('omoplata', 'Omoplata', { position: 'open-guard' }),
  tech('kimura', 'Kimura', { position: 'side-control', role: 'top' }),
  tech('upa-escape', 'Upa Escape', { category: 'escape', position: 'mount' }),
  tech('elbow-knee-escape', 'Elbow-Knee Escape', { category: 'escape', position: 'mount' }),
  tech('scissor-sweep', 'Scissor Sweep', { category: 'sweep', position: 'closed-guard' }),
  tech('double-leg', 'Double Leg', { category: 'takedown', position: 'standing', role: 'neutral', followUps: ['ghost-id'] }),
  tech('hip-escape', 'Hip Escape', { category: 'movement', position: 'solo', role: 'neutral', keyDetails: [], commonMistakes: [] }),
];
const byId = new Map(TECHNIQUES.map((t) => [t.id, t]));
const prog = (techniqueId: string, state: TechniqueProgress['state'], due?: string): TechniqueProgress => ({ ...newProgress(techniqueId, NOW), state, due });

const PROGRESS: TechniqueProgress[] = [
  prog('kimura', 'drilling', dueOn(30)), // studied, not due
  prog('upa-escape', 'drilling', dueOn(-2)), // due
  prog('triangle', 'needs-review', dueOn(10)), // flagged, even though not due yet
  prog('scissor-sweep', 'introduced', dueOn(-8)), // most overdue
];

/** The set of strings that are correct answers for a question, read straight from the encyclopedia. */
function correctAnswers(q: QuizQuestion): string[] {
  const t = byId.get(q.techniqueId);
  if (!t) throw new Error(`unknown technique ${q.techniqueId}`);
  switch (q.kind) {
    case 'key-detail': return t.keyDetails;
    case 'common-mistake': return t.commonMistakes;
    case 'start-position': return [POSITION_LABEL[t.position]];
    case 'identify': return [t.name];
    case 'follow-up': return (t.followUps ?? []).flatMap((id) => byId.get(id)?.name ?? []);
  }
}

const SEEDS = [1, 2, 3, 7, 42, 99, 2026, 123456];
const quizzes = SEEDS.map((seed) => buildQuiz(TECHNIQUES, PROGRESS, NOW, 12, seededRng(seed)));

describe('buildQuiz — answers', () => {
  it('always includes the correct answer among the options, at answerIndex', () => {
    for (const quiz of quizzes) {
      expect(quiz).toHaveLength(12);
      for (const q of quiz) {
        expect(q.answerIndex, q.id).toBeGreaterThanOrEqual(0);
        expect(q.answerIndex, q.id).toBeLessThan(q.options.length);
        expect(correctAnswers(q), q.id).toContain(q.options[q.answerIndex]);
      }
    }
  });

  it('offers 2–4 unique options and exactly one correct one', () => {
    for (const quiz of quizzes) {
      for (const q of quiz) {
        expect(q.options.length, q.id).toBeGreaterThanOrEqual(2);
        expect(q.options.length, q.id).toBeLessThanOrEqual(QUIZ_OPTION_COUNT);
        expect(new Set(q.options.map((o) => o.toLowerCase())).size, q.id).toBe(q.options.length);
        const right = correctAnswers(q);
        expect(q.options.filter((o) => right.includes(o)), q.id).toHaveLength(1);
      }
    }
  });

  it('uses only text that exists in the encyclopedia — nothing is made up', () => {
    const known = new Set<string>([
      ...TECHNIQUES.flatMap((t) => [t.name, ...t.keyDetails, ...t.commonMistakes]),
      ...Object.values(POSITION_LABEL),
    ]);
    for (const quiz of quizzes) for (const q of quiz) for (const o of q.options) expect(known.has(o), `${q.id}: ${o}`).toBe(true);
  });

  it('has a prompt and an explanation that quotes the record', () => {
    for (const q of quizzes[0]) {
      const t = byId.get(q.techniqueId);
      expect(q.prompt.endsWith('?'), q.id).toBe(true);
      expect(q.explain, q.id).toContain(t?.name ?? '???');
      expect(q.explain, q.id).toContain(q.options[q.answerIndex]);
    }
  });
});

describe('buildQuiz — no question answers itself', () => {
  it('never asks where a position starts, or asks it of a name that holds the answer', () => {
    const all = SEEDS.flatMap((seed) => buildQuiz(TECHNIQUES, [], NOW, 60, seededRng(seed))).filter((q) => q.kind === 'start-position');
    expect(all.length).toBeGreaterThan(5);
    for (const q of all) {
      const t = byId.get(q.techniqueId)!;
      expect(t.category, t.name).not.toBe('position');
      expect(t.name.toLowerCase(), t.name).not.toContain(POSITION_LABEL[t.position].toLowerCase());
    }
  });
});

describe('buildQuiz — determinism', () => {
  it('gives the same quiz for the same seed', () => {
    for (const seed of SEEDS) {
      expect(buildQuiz(TECHNIQUES, PROGRESS, NOW, 12, seededRng(seed))).toEqual(buildQuiz(TECHNIQUES, PROGRESS, NOW, 12, seededRng(seed)));
    }
  });

  it('gives different quizzes for different seeds', () => {
    const fingerprints = new Set(quizzes.map((quiz) => JSON.stringify(quiz)));
    expect(fingerprints.size).toBeGreaterThan(1);
  });

  it('seededRng stays inside [0, 1) and repeats for a seed', () => {
    const a = seededRng(5);
    const b = seededRng(5);
    for (let i = 0; i < 200; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('survives a degenerate rng', () => {
    for (const rng of [() => 0, () => 0.999999, () => 1]) {
      const quiz = buildQuiz(TECHNIQUES, PROGRESS, NOW, 12, rng);
      expect(quiz.length).toBeGreaterThan(0);
      for (const q of quiz) expect(correctAnswers(q)).toContain(q.options[q.answerIndex]);
    }
  });
});

describe('buildQuiz — selection', () => {
  it('asks about needs-review and due techniques first', () => {
    for (const quiz of quizzes) {
      expect(quiz.slice(0, 3).map((q) => q.techniqueId)).toEqual(['triangle', 'scissor-sweep', 'upa-escape']);
    }
    expect(quizOrder(TECHNIQUES, PROGRESS, NOW, seededRng(1)).slice(0, 4).map((t) => t.id)).toEqual(['triangle', 'scissor-sweep', 'upa-escape', 'kimura']);
  });

  it('a short quiz is entirely about what needs attention', () => {
    const quiz = buildQuiz(TECHNIQUES, PROGRESS, NOW, 2, seededRng(11));
    expect(quiz.map((q) => q.techniqueId)).toEqual(['triangle', 'scissor-sweep']);
  });

  it('never repeats the same kind of question about the same technique', () => {
    for (const quiz of quizzes) {
      const keys = quiz.map((q) => `${q.techniqueId}:${q.kind}`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(quiz.map((q) => q.id)).size).toBe(quiz.length);
    }
  });

  it('stops when the encyclopedia runs out instead of padding', () => {
    const all = buildQuiz(TECHNIQUES, PROGRESS, NOW, 500, seededRng(3));
    // 9 techniques: 7 support key-detail/start/identify/mistake (4 each); armbar and triangle add a follow-up;
    // double-leg's only follow-up is not in the encyclopedia; hip-escape has no details or mistakes (2 kinds).
    expect(all).toHaveLength(8 * 4 + 2 + 2);
    expect(buildQuiz(TECHNIQUES, PROGRESS, NOW, 0, seededRng(3))).toEqual([]);
    expect(buildQuiz([], [], NOW, 5, seededRng(3))).toEqual([]);
    expect(buildQuiz([TECHNIQUES[0]], [], NOW, 5, seededRng(3)).every((q) => q.kind === 'start-position')).toBe(true);
  });
});

describe('buildQuiz — question kinds', () => {
  const all = buildQuiz(TECHNIQUES, PROGRESS, NOW, 500, seededRng(8));
  const ofKind = (kind: QuizQuestion['kind']) => all.filter((q) => q.kind === kind);

  it('asks about follow-ups only where the record lists ones that exist', () => {
    expect(ofKind('follow-up').map((q) => q.techniqueId).sort()).toEqual(['armbar', 'triangle']);
    const armbar = ofKind('follow-up').find((q) => q.techniqueId === 'armbar');
    expect(armbar?.prompt).toBe('Which technique commonly follows Armbar?');
    expect(['Triangle Choke', 'Omoplata']).toContain(armbar?.options[armbar.answerIndex]);
    // the other listed follow-up is never offered as a wrong answer
    expect(armbar?.options.filter((o) => o === 'Triangle Choke' || o === 'Omoplata')).toHaveLength(1);
    expect(armbar?.options).not.toContain('Armbar');
  });

  it('redacts the name and aliases from the description question', () => {
    const q = ofKind('identify').find((x) => x.techniqueId === 'armbar');
    expect(q?.prompt).toBe('Which technique is described: "The _____ (_____) hyperextends the elbow from guard."?');
    for (const question of ofKind('identify')) {
      const t = byId.get(question.techniqueId);
      expect(question.prompt.toLowerCase(), question.id).not.toContain((t?.name ?? '').toLowerCase());
    }
    expect(redactName('Kimura grip, then the kimura.', { name: 'Kimura' })).toBe('_____ grip, then the _____.');
  });

  it('never uses one of the technique’s own details as a wrong answer', () => {
    for (const q of [...ofKind('key-detail'), ...ofKind('common-mistake')]) {
      const own = correctAnswers(q);
      expect(q.options.filter((o) => own.includes(o)), q.id).toHaveLength(1);
    }
  });

  it('prefers distractors from the same category', () => {
    const q = ofKind('key-detail').find((x) => x.techniqueId === 'armbar');
    // three other submissions exist, each with two details: all three distractors can come from submissions
    for (const o of q?.options ?? []) expect(o.startsWith('Armbar') || o.startsWith('Triangle') || o.startsWith('Omoplata') || o.startsWith('Kimura'), o).toBe(true);
  });

  it('asks where a technique starts using the position labels', () => {
    const q = ofKind('start-position').find((x) => x.techniqueId === 'upa-escape');
    expect(q?.prompt).toBe('Upa Escape starts from which position?');
    expect(q?.options[q.answerIndex]).toBe('Mount');
    expect(q?.options).toHaveLength(4);
  });
});
