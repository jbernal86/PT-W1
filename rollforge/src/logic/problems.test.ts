import { describe, expect, it } from 'vitest';
import { PROBLEMS, PROBLEM_IDS } from '../data/problems';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES } from '../data/techniques';
import { ALL_DEMOS, AUTHORED_DEMOS } from '../demos';
import type { Rank, Session, TechniqueProgress } from '../data/types';
import { problemEvidence, problemPlan, problemsInSession, problemsWritten, rankProblems, sampleLine } from './problems';
import { suggestGate } from './youth';

const NOW = new Date(2026, 4, 20, 12);
let n = 0;
const session = (date: string, patch: Partial<Session> = {}): Session => ({
  id: `s${++n}`, date: `${date}T19:00:00`, type: 'class', attire: 'gi', durationMin: 90, rounds: 5, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0,
  notes: '', tags: [], createdAt: `${date}T20:00:00`, updatedAt: `${date}T20:00:00`, ...patch,
});
const rank = (belt: Rank['belt'] = 'white', system: Rank['system'] = 'adult'): Rank => ({ system, belt, stripes: 0 });
const input = (sessions: Session[], patch: { rank?: Rank; progress?: TechniqueProgress[] } = {}) =>
  ({ rank: patch.rank ?? rank(), sessions, progress: patch.progress ?? [], techniques: TECHNIQUES, curriculum: CURRICULUM, now: NOW });

describe('the problem list', () => {
  it('has every example from the brief, with permanent ids', () => {
    expect(PROBLEM_IDS).toEqual(['getting-mounted', 'stuck-side-control', 'guard-passed', 'losing-back-control', 'unfinished-sweeps', 'under-heavier', 'no-grips', 'lost-position-attacking']);
    expect(PROBLEMS.map((p) => p.title)).toEqual([
      'I keep getting mounted', 'I cannot escape side control', 'My guard keeps getting passed', 'I keep losing back control', 'I cannot finish my sweeps',
      'I get stuck underneath heavier opponents', 'I cannot establish grips', 'I lose position when attempting submissions',
    ]);
  });

  it('connects each problem to concepts, understanding, real techniques, mistakes, a drill, questions and real demos', () => {
    const ids = new Set(TECHNIQUES.map((t) => t.id));
    // the data may name a demo that is authored but taken out of the app; problemPlan leaves it out
    const demos = new Set(AUTHORED_DEMOS.map((d) => d.id));
    for (const p of PROBLEMS) {
      expect(p.concepts.length, p.id).toBeGreaterThanOrEqual(3);
      expect(p.understanding.length, p.id).toBeGreaterThan(60);
      expect(p.techniques.length, p.id).toBeGreaterThanOrEqual(3);
      for (const t of p.techniques) expect(ids.has(t.id), `${p.id}: ${t.id}`).toBe(true);
      expect(new Set(p.techniques.map((t) => t.id)).size, p.id).toBe(p.techniques.length);
      expect(p.mistakes.length, p.id).toBeGreaterThanOrEqual(2);
      expect(p.drill.length, p.id).toBeGreaterThan(40);
      expect(p.questions.length, p.id).toBeGreaterThanOrEqual(3);
      expect(p.demoIds.length, p.id).toBeGreaterThanOrEqual(1);
      for (const d of p.demoIds) expect(demos.has(d), `${p.id}: ${d}`).toBe(true);
    }
  });
});

describe('evidence from the journal', () => {
  it('counts sessions, not repeats, and says out of how many', () => {
    const e = problemEvidence('getting-mounted', [
      session('2026-05-18', { positionOutcomes: [{ position: 'mount', outcome: 'stuck', count: 3 }] }),
      session('2026-05-11', { techniques: [{ techniqueId: 'americana-from-mount', outcome: 'got-caught' }], problems: ['getting-mounted'] }),
      session('2026-05-04'),
      session('2026-01-02', { positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] }), // older than the window
    ], TECHNIQUES, NOW);
    expect([e.sessions, e.of, e.windowDays, e.lastDate]).toEqual([2, 3, 90, '2026-05-18T19:00:00']);
    expect(e.reasons.map((r) => [r.kind, r.sessions, r.times])).toEqual([['picked', 1, 1], ['stuck', 1, 3], ['caught', 1, 1]]);
    expect(sampleLine(e)).toBe('Seen in 2 of your 3 mat sessions in the last 90 days.');
  });

  it('says so when there is nothing to go on', () => {
    expect(sampleLine(problemEvidence('no-grips', [], TECHNIQUES, NOW))).toBe('No mat sessions logged in the last 90 days.');
    expect(sampleLine(problemEvidence('no-grips', [session('2026-05-18')], TECHNIQUES, NOW))).toBe('Nothing logged about this in your 1 mat session in the last 90 days.');
  });

  it('counts an attempted sweep that did not land, but not one that did', () => {
    const e = problemEvidence('unfinished-sweeps', [
      session('2026-05-18', { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'attempted', count: 2 }] }),
      session('2026-05-17', { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'attempted' }, { techniqueId: 'scissor-sweep', outcome: 'hit' }] }),
    ], TECHNIQUES, NOW);
    expect([e.sessions, e.reasons.map((r) => [r.kind, r.sessions, r.times])]).toEqual([1, [['attempted', 1, 2]]]);
  });

  it('keeps an unfinished submission as a related note, not as proof that position was lost', () => {
    const e = problemEvidence('lost-position-attacking', [session('2026-05-18', { techniques: [{ techniqueId: 'armbar-from-mount', outcome: 'attempted' }] })], TECHNIQUES, NOW);
    expect(e.sessions).toBe(0);
    expect(e.related.map((r) => [r.kind, r.sessions])).toEqual([['attempted', 1]]);
  });

  it('reads being passed from getting caught by a pass', () => {
    const e = problemEvidence('guard-passed', [session('2026-05-18', { techniques: [{ techniqueId: 'knee-slice-pass', outcome: 'got-caught' }] })], TECHNIQUES, NOW);
    expect([e.sessions, e.reasons[0].kind]).toEqual([1, 'caught']);
  });

  it('never guesses how heavy a partner was', () => {
    const e = problemEvidence('under-heavier', [session('2026-05-18', { positionOutcomes: [{ position: 'side-control', outcome: 'stuck' }] })], TECHNIQUES, NOW);
    expect(e.sessions).toBe(0);
  });
});

describe('what was written under "what went wrong"', () => {
  const read = (text: string) => problemsWritten(text);
  it.each([
    ['Kept getting mounted again', ['getting-mounted']],
    ['mount escapes were bad', ['getting-mounted']],
    ['stuck under side control the whole round', ['stuck-side-control']],
    ['my guard got passed a lot', ['guard-passed']],
    ['they kept passing my guard', ['guard-passed']],
    ['lost the back twice', ['losing-back-control']],
    ["couldn't keep back control", ['losing-back-control']],
    ["couldn't finish my sweeps", ['unfinished-sweeps']],
    ['the bigger guys just sat on me', ['under-heavier']],
    ['grip fighting was losing every time', ['no-grips']],
    ['went for the armbar and lost mount', ['lost-position-attacking']],
  ])('%s', (text, expected) => expect(read(text)).toEqual(expected));

  it.each([
    'I mounted them twice', "couldn't pass their guard", 'kept mount the whole round', 'got swept from half guard', 'lower back is sore', 'side control top was good', '',
  ])('reads nothing into "%s"', (text) => expect(read(text)).toEqual([]));

  it('only reads the "struggled with" field, never wins or notes', () => {
    const s = session('2026-05-18', { wins: 'escaped side control', notes: 'guard got passed' });
    expect(problemsInSession(s, TECHNIQUES)).toEqual([]);
    expect(problemsInSession(session('2026-05-18', { struggles: 'guard got passed' }), TECHNIQUES)).toEqual(['guard-passed']);
  });
});

describe('ranking', () => {
  it('puts what the journal shows most first, then keeps the catalogue order', () => {
    const ranked = rankProblems([
      session('2026-05-18', { problems: ['guard-passed'] }),
      session('2026-05-17', { problems: ['guard-passed', 'no-grips'] }),
      session('2026-05-16', { problems: ['no-grips'] }),
      session('2026-05-15', { problems: ['guard-passed'] }),
    ], TECHNIQUES, NOW);
    expect(ranked.map((r) => r.problemId).slice(0, 4)).toEqual(['guard-passed', 'no-grips', 'getting-mounted', 'stuck-side-control']);
    expect(ranked).toHaveLength(8);
  });
});

describe('the plan for one problem', () => {
  const logged = [session('2026-05-18', { positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] })];

  it('gives one focus, mistakes from the records, a drill, questions with the count, and steps', () => {
    const plan = problemPlan('getting-mounted', input(logged));
    expect(plan.focus?.id).toBe('elbow-knee-mount-escape');
    expect(plan.focus?.demoId).toBe('tech-mount-escape');
    expect(plan.techniques.find((t) => t.id === 'hip-escape')?.demoId).toBe('tech-hip-escape');
    const elbow = TECHNIQUES.find((t) => t.id === 'elbow-knee-mount-escape')!;
    expect(plan.mistakes).toContainEqual({ text: elbow.commonMistakes[0], techniqueId: elbow.id });
    expect(plan.drills[0].text).toBe(PROBLEMS[0].drill);
    expect(plan.questions[0]).toBe('I logged this in 1 of my 1 mat session in the last 90 days. What is the first thing you would change?');
    expect(plan.steps.map((s) => s.when)).toEqual(['now', 'next-class', 'ask', 'after-class', 'later']);
    expect(plan.steps[0].techniqueId).toBe('elbow-knee-mount-escape');
  });

  it('asks without a count when nothing is logged', () => {
    const plan = problemPlan('getting-mounted', input([]));
    expect(plan.questions).toEqual(PROBLEMS[0].questions);
  });

  it('puts a technique that is due for review first', () => {
    const due: TechniqueProgress = { techniqueId: 'trap-and-roll-mount-escape', state: 'drilling', inGame: false, favourite: false, due: '2026-05-01', intervalDays: 3, ease: 2.5, reps: 1, lapses: 0, updatedAt: '2026-04-28T10:00:00' };
    const plan = problemPlan('getting-mounted', input(logged, { progress: [due] }));
    expect(plan.focus).toMatchObject({ id: 'trap-and-roll-mount-escape', due: true, state: 'drilling' });
  });

  it('suggests to youth belts only what the youth gate allows', () => {
    for (const belt of ['white', 'grey', 'yellow', 'orange', 'green'] as const) {
      const gate = suggestGate(rank(belt, 'youth'), CURRICULUM);
      for (const id of PROBLEM_IDS) {
        const plan = problemPlan(id, input(logged, { rank: rank(belt, 'youth') }));
        const named = [...plan.techniques.map((t) => t.id), ...plan.mistakes.flatMap((m) => (m.techniqueId ? [m.techniqueId] : [])), ...plan.drills.flatMap((d) => (d.techniqueId ? [d.techniqueId] : []))];
        for (const t of named) expect(gate(TECHNIQUES.find((x) => x.id === t)!), `${belt} ${id}: ${t}`).toBe(true);
        for (const d of plan.demoIds) {
          const shown = ALL_DEMOS.find((x) => x.id === d)!.techniqueId;
          if (shown) expect(gate(TECHNIQUES.find((x) => x.id === shown)!), `${belt} ${id}: demo ${d}`).toBe(true);
        }
        expect(plan.youthNote).toBeTruthy();
      }
    }
    expect(problemPlan('getting-mounted', input(logged)).youthNote).toBeUndefined();
  });
});
