import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES } from '../data/techniques';
import type { Rank } from '../data/types';
import { gripGuide, learnQuiz, LEARN_KINDS, mistakeComparison, relatedTechniques, type LearnKind } from './learning';
import { explorePosition } from './positionExplorer';
import { seededRng } from './quiz';
import { barredForYouth, suggestGate } from './youth';

const ADULT: Rank = { system: 'adult', belt: 'blue', stripes: 0 };
const YOUTH: Rank = { system: 'youth', belt: 'grey', stripes: 0 };
const byId = (id: string) => TECHNIQUES.find((t) => t.id === id)!;
const quiz = (kind: LearnKind, rank = ADULT, seed = 7, count = 12) => learnQuiz({ techniques: TECHNIQUES, rank, curriculum: CURRICULUM, kinds: [kind], count, rng: seededRng(seed) });

describe('quizzes from the records', () => {
  it('always has four different options with one marked right, for every kind', () => {
    for (const kind of LEARN_KINDS) {
      const qs = quiz(kind);
      expect(qs.length, kind).toBe(12);
      for (const q of qs) {
        expect(q.options, q.prompt).toHaveLength(4);
        expect(new Set(q.options.map((o) => o.toLowerCase())).size, q.prompt).toBe(4);
        expect(q.options[q.answerIndex]).toBeDefined();
        expect(q.kind).toBe(kind);
      }
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    }
  });

  it('asks positional questions whose wrong answers are not also right', () => {
    for (const q of quiz('position-answer', ADULT, 3, 30)) {
      const view = explorePosition(q.position!, q.side!, { rank: ADULT, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: [] });
      const listed = new Set([...view.escapes, ...view.sweeps, ...view.submissions, ...view.transitions, ...view.defenses, ...view.improvements].map((i) => i.name));
      const fromHere = new Set(TECHNIQUES.filter((t) => t.position === q.position).map((t) => t.name));
      q.options.forEach((o, i) => expect(i === q.answerIndex ? listed.has(o) : listed.has(o) || fromHere.has(o), `${q.prompt} → ${o}`).toBe(i === q.answerIndex));
    }
  });

  it('asks what to expect using the recorded reactions, and does not tie a follow-up to one of them', () => {
    for (const q of quiz('what-happens-next')) {
      const t = byId(q.techniqueId);
      expect(t.commonReactions).toContain(q.options[q.answerIndex]);
      expect(q.options.filter((o) => t.commonReactions!.includes(o))).toHaveLength(1);
      if (t.followUps?.length) expect(q.explain).toMatch(/does not say which follow-up/i);
    }
  });

  it('spots the mistake among the same technique’s own key details and steps', () => {
    for (const q of quiz('spot-the-mistake')) {
      const t = byId(q.techniqueId);
      q.options.forEach((o, i) => expect((i === q.answerIndex ? t.commonMistakes : [...t.keyDetails, ...t.steps]).map((x) => x.trim()), o).toContain(o));
    }
  });

  it('is repeatable with the same seed and can be kept to one position', () => {
    expect(quiz('grips', ADULT, 5)).toEqual(quiz('grips', ADULT, 5));
    const qs = learnQuiz({ techniques: TECHNIQUES, rank: ADULT, curriculum: CURRICULUM, count: 6, position: 'closed-guard', rng: seededRng(1) });
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) expect(q.position ?? byId(q.techniqueId).position).toBe('closed-guard');
  });

  it('keeps a child’s quiz inside what may be suggested', () => {
    const gate = suggestGate(YOUTH, CURRICULUM);
    for (const kind of LEARN_KINDS) {
      for (const q of quiz(kind, YOUTH)) {
        const t = byId(q.techniqueId);
        expect(gate(t) && !barredForYouth(t), q.prompt).toBe(true);
        for (const o of q.options) {
          const named = TECHNIQUES.find((x) => x.name === o);
          if (named) expect(gate(named), o).toBe(true);
        }
      }
    }
  });
});

describe('grips of a demonstration', () => {
  it('says who holds what, step by step, from the demonstration itself', () => {
    const g = gripGuide('tech-scissor-sweep')!;
    expect(g.hasGrips).toBe(true);
    expect(g.steps[0].grips).toContainEqual({ who: 'Bottom — sweeping', hand: 'right', label: 'Cross collar' });
    expect(gripGuide('tech-hip-escape')!.hasGrips).toBe(false);
    expect(gripGuide('no-such-demo')).toBeUndefined();
  });
});

describe('common mistakes beside what to do', () => {
  it('lists the record’s own lines and says what the demonstration does not show', () => {
    const c = mistakeComparison(byId('scissor-sweep'));
    expect(c.mistakes).toEqual(byId('scissor-sweep').commonMistakes);
    expect(c.instead).toEqual(byId('scissor-sweep').keyDetails);
    expect(c.note).toMatch(/not the mistakes/i);
    expect(c.demoId).toBe('tech-scissor-sweep');
  });
});

describe('related techniques', () => {
  const related = (id: string, rank = ADULT, limit?: number) => relatedTechniques(id, { techniques: TECHNIQUES, rank, curriculum: CURRICULUM, ...(limit ? { limit } : {}) });

  it('says how each one is related, each listed once, never the technique itself', () => {
    const r = related('scissor-sweep', ADULT, 40);
    const rel = (id: string) => r.find((x) => x.id === id)?.relation;
    expect(rel('hip-escape')).toBe('builds-on');
    expect(rel('mount-position')).toBe('comes-next');
    expect(rel('knee-slice-pass')).toBe('answer-to-it');
    expect(r.some((x) => x.id === 'scissor-sweep')).toBe(false);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
    expect(r.every((x) => x.reason.length > 0)).toBe(true);
    expect(related('scissor-sweep')).toHaveLength(6);
  });

  it('respects the youth gate and unknown ids', () => {
    const gate = suggestGate(YOUTH, CURRICULUM);
    expect(related('mount-position', YOUTH, 40).every((x) => gate(byId(x.id)))).toBe(true);
    expect(related('nope')).toEqual([]);
  });
});
