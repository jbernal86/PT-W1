import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES } from '../data/techniques';
import type { Profile, Rank, Session, StudyNote, TechniqueProgress } from '../data/types';
import { blankSession } from '../data/actions';
import { afterClass, beforeClass, forgottenTechniques, suggestedQuestions, techniqueToOpen, todaysFocus, weaknessAnalysis, weeklyObjective, type TrainingInput } from './training';
import { barredForYouth, suggestGate } from './youth';
import { recommend } from './coach';

// Wednesday 20 May 2026
const NOW = new Date(2026, 4, 20, 12);
const at = (daysAgo: number) => `2026-05-${String(20 - daysAgo).padStart(2, '0')}T10:00:00`;
const session = (id: string, daysAgo: number, patch: Partial<Session> = {}): Session => ({ ...blankSession(), id, date: at(daysAgo), createdAt: at(daysAgo), ...patch });
const stuck = (position: 'side-control' | 'mount' | 'turtle') => ({ positionOutcomes: [{ position, outcome: 'stuck' as const }] });
const profile = (rank: Rank = { system: 'adult', belt: 'white', stripes: 1 }): Profile => ({
  id: 'me', name: 'Test', rank, dominantSide: 'right', attire: 'gi', goals: [], weeklyTarget: 3, competes: false,
  look: {} as Profile['look'], opponentLook: {} as Profile['look'], environment: 'academy', quality: 'auto', reduceMotion: false, createdAt: at(10), onboarded: true,
});
const input = (patch: Partial<TrainingInput> = {}): TrainingInput => ({ profile: profile(), sessions: [], progress: [], reviews: [], techniques: TECHNIQUES, curriculum: CURRICULUM, marks: [], tournaments: [], notes: [], ...patch });
const rated = (techniqueId: string, state: TechniqueProgress['state'], due = '2026-12-01T00:00:00'): TechniqueProgress => ({ techniqueId, state, inGame: false, favourite: false, intervalDays: 3, ease: 2.5, reps: 1, lapses: 0, due, updatedAt: at(1) });
const note = (id: string, patch: Partial<StudyNote>): StudyNote => ({ id, kind: 'note', text: id, status: 'open', createdAt: at(3), updatedAt: at(3), ...patch });

const pinned = [session('a', 12), session('b', 10, stuck('side-control')), session('c', 8, stuck('side-control')), session('d', 6), session('e', 4, stuck('side-control')), session('f', 2, stuck('side-control'))];

describe('today’s focus', () => {
  it('names a repeated problem with how often out of how many', () => {
    const { focus } = todaysFocus(input({ sessions: pinned }), NOW);
    expect(focus.source).toBe('problem');
    expect(focus.problemId).toBe('stuck-side-control');
    expect(focus.evidence).toBe('Seen in 4 of your last 6 mat sessions.');
    expect(focus.n).toBe(6);
    expect(focus.techniques.length).toBeGreaterThan(0);
  });

  it('explains the problem in words when no record can be offered', () => {
    // nothing from the problem's list is available, so there is no technique to "read now"
    const none = TECHNIQUES.filter((t) => t.position !== 'side-control' && !['hip-escape', 'bridge-upa-movement', 'side-control-guard-recovery', 'side-control-underhook-escape', 'guard-recovery-frames'].includes(t.id));
    const { focus } = todaysFocus(input({ sessions: pinned, techniques: none }), NOW);
    expect(focus.source).toBe('problem');
    expect(focus.why.split(' ').length).toBeGreaterThan(8);
  });

  it('puts what you said you would work on first', () => {
    const sessions = [...pinned, session('g', 1, { next: 'Scissor sweep from a collar grip', nextTechniqueIds: ['scissor-sweep'] })];
    const { focus, also } = todaysFocus(input({ sessions }), NOW);
    expect(focus.source).toBe('stated');
    expect(focus.why).toContain('Scissor sweep from a collar grip');
    expect(focus.techniques[0].id).toBe('scissor-sweep');
    expect(also.map((f) => f.source)).toContain('problem');
  });

  it('does not carry an old intention for ever', () => {
    const sessions = [{ ...session('old', 0, { next: 'Armbar' }), date: '2026-03-01T10:00:00' }];
    expect(todaysFocus(input({ sessions }), NOW).focus.source).not.toBe('stated');
  });

  it('covers a position with no listed problem', () => {
    const { focus } = todaysFocus(input({ sessions: [session('a', 4, stuck('turtle')), session('b', 2, stuck('turtle'))] }), NOW);
    expect([focus.source, focus.position]).toEqual(['position', 'turtle']);
    expect(focus.evidence).toContain('2 of your last 2');
  });

  it('still has something honest to say when nothing points anywhere', () => {
    // everything rated reliable and not due, one tidy session: the coach itself has no suggestion
    const data = input({ sessions: [session('a', 1)], progress: TECHNIQUES.map((t) => rated(t.id, 'reliable', '2027-01-01T00:00:00')), profile: { ...profile(), weeklyTarget: 1 } });
    expect(recommend(data, NOW)).toEqual([]);
    const { focus } = todaysFocus(data, NOW);
    expect(focus.title.length).toBeGreaterThan(5);
    expect(beforeClass(data, NOW).focus).toEqual(focus);
    expect(weeklyObjective(data, NOW).title.length).toBeGreaterThan(5);
  });

  it('falls back to the coach and makes nothing up with an empty journal', () => {
    const { focus, also } = todaysFocus(input(), NOW);
    expect(focus.source).toBe('coach');
    expect([focus, ...also].every((f) => f.source === 'coach')).toBe(true);
    expect(focus.evidence.length).toBeGreaterThan(10);
  });
});

describe('today’s focus is something to do on the mat', () => {
  const competitor = { ...profile(), competes: true, goals: ['Competition'] };
  const open = { id: 't1', name: 'Open', date: '2026-05-23', rulesetId: 'ibjjf', attire: 'gi' as const, status: 'planned' as const, createdAt: at(10) };
  const nogi = Array.from({ length: 12 }, (_, i) => session(`n${i}`, i + 1, { attire: 'nogi' }));
  const states: [string, TrainingInput][] = [
    ['new user', input()],
    ['competing with a tournament in three days', input({ profile: competitor, tournaments: [open], sessions: [session('a', 1)] })],
    ['goal to compete, nothing planned', input({ profile: competitor, sessions: [session('a', 1)] })],
    ['gi on the profile, no-gi in the log', input({ sessions: nogi })],
    ['weekly target not met', input({ profile: { ...profile(), weeklyTarget: 7 }, sessions: [session('a', 1)] })],
    ['long log, nothing rated', input({ sessions: pinned })],
    ['back after a break', input({ sessions: [session('a', 15)] })],
    ['nothing to go on', input({ sessions: [session('a', 1)], progress: TECHNIQUES.map((t) => rated(t.id, 'reliable', '2027-01-01T00:00:00')), profile: { ...profile(), weeklyTarget: 1 } })],
  ];
  const all = (data: TrainingInput) => { const t = todaysFocus(data, NOW); return [t.focus, ...t.also]; };

  it('is never a job in the app', () => {
    for (const [state, data] of states) {
      for (const f of all(data)) {
        expect(`${f.title} ${f.why}`, state).not.toMatch(/log (your|a|one)|game plan|ruleset|simulator|tournament|\brate\b|preference|back ?up|sessions? (for next|this) week|hit your target/i);
        expect(f.route ?? '', state).not.toMatch(/^\/(game|compete|settings|train\/log)/);
      }
    }
  });

  it('gives each reason in one short sentence', () => {
    for (const [state, data] of states) {
      for (const f of all(data).filter((x) => x.source !== 'stated')) {
        expect(f.why.match(/[.!?](\s|$)/g), `${state}: ${f.why}`).toHaveLength(1);
        expect(f.why.length, `${state}: ${f.why}`).toBeLessThanOrEqual(200);
        expect(f.why, state).not.toMatch(/SM-2|spaced/i);
      }
    }
  });

  it('puts what you struggled with ahead of a due review, and your next-time note ahead of both', () => {
    // three rated, one of them due: enough that the starter list is not the top suggestion
    const due = [rated('hip-escape', 'drilling', at(3)), rated('scissor-sweep', 'drilling'), rated('armbar-from-mount', 'drilling')];
    const struggled = todaysFocus(input({ progress: due, sessions: [session('a', 1, { struggles: 'Kept getting flattened' })] }), NOW);
    expect([struggled.focus.source, struggled.focus.why]).toEqual(['stated', 'Kept getting flattened']);
    expect(struggled.also.map((f) => f.route)).toContain('/train/review');
    const meant = todaysFocus(input({ progress: due, sessions: [session('a', 1, { struggles: 'Kept getting flattened', next: 'Frames first' })] }), NOW);
    expect(meant.focus.why).toBe('Frames first');
    expect(todaysFocus(input({ progress: due, sessions: [session('a', 1)] }), NOW).focus.route).toBe('/train/review');
  });

  it('does not count sessions against words it cannot match', () => {
    const o = weeklyObjective(input({ sessions: [session('a', 9, { next: 'Relax more' }), session('b', 1)] }), NOW);
    expect(o.evidence).not.toMatch(/included it/);
  });

  it('says to get it checked, not to train, after a day marked hurt', () => {
    const sessions = [...pinned, session('g', 1, { next: 'Scissor sweep', struggles: 'Knee' })];
    const data = input({ sessions, progress: [rated('hip-escape', 'drilling', at(1))], daysOff: [{ id: '2026-05-18', reason: 'hurt', updatedAt: at(2) }] });
    const { focus, also } = todaysFocus(data, NOW);
    expect(focus.title).toBe('Get it checked before you train');
    expect(focus.techniques).toEqual([]);
    expect(also.map((f) => f.route)).toEqual(['/train/review']);
    const week = weeklyObjective(data, NOW);
    expect(week.title).toBe(focus.title);
    expect(week.evidence).not.toMatch(/target is/);
  });
});

describe('before class', () => {
  const data = input({
    sessions: [...pinned.slice(0, 5), session('f', 2, { ...stuck('side-control'), struggles: 'Flattened again', techniques: [{ techniqueId: 'rear-naked-choke', outcome: 'got-caught' }] })],
    progress: [rated('hip-escape', 'drilling', at(1))],
    notes: [note('q1', { kind: 'question', text: 'Where does my elbow go?', position: 'side-control' }), note('done', { status: 'done' })],
  });
  const b = beforeClass(data, NOW);

  it('brings last session, due reviews, notes and questions together on one screen', () => {
    expect(b.lastSession).toMatchObject({ id: 'f', struggles: 'Flattened again', stuck: ['side-control'] });
    expect(b.lastSession!.caughtBy.map((t) => t.id)).toEqual(['rear-naked-choke']);
    expect(b.daysSinceLast).toBe(2);
    expect(b.due).toMatchObject({ total: 1, items: [{ id: 'hip-escape' }] });
    expect(b.notes.items.map((i) => i.note.id)).toEqual(['q1']);
    expect(b.questions.map((q) => q.id)).toEqual(['q1']);
  });

  it('offers one technique to watch, with its demonstration when one exists', () => {
    expect(b.technique).toBeDefined();
    expect(b.focus.techniques.map((t) => t.id)).toContain(b.technique!.id);
    expect(b.technique!.demoId ?? b.focus.techniques.every((t) => !t.demoId)).toBeTruthy();
  });

  it('does not put an unrelated review technique beside a focus that is somewhere else', () => {
    const own = { id: 'x', name: 'X' };
    expect(techniqueToOpen({ techniques: [own, { id: 'y', name: 'Y', demoId: 'd' }] })?.id).toBe('y');
    expect(techniqueToOpen({ techniques: [own] })?.id).toBe('x');
    expect(techniqueToOpen({ techniques: [] })).toBeUndefined();
    // the same rule on the whole screen: with an empty journal the technique offered is one of the focus's own
    const fresh = beforeClass(input({ progress: [rated('hip-escape', 'drilling', at(1))] }), NOW);
    expect(fresh.focus.route).not.toBe('/train/log');
    expect(fresh.focus.techniques.map((t) => t.id)).toContain(fresh.technique!.id);
    expect(fresh.due.total).toBe(1);
  });

  it('is calm and empty for a new user', () => {
    const e = beforeClass(input(), NOW);
    expect([e.lastSession, e.daysSinceLast, e.due.total, e.questions.length, e.notes.items.length]).toEqual([undefined, null, 0, 0, 0]);
  });
});

describe('after class', () => {
  const before = session('a', 3, { next: 'Elbow escape', nextTechniqueIds: ['elbow-knee-mount-escape'] });

  it('asks whether you tried what you planned, and for what is missing', () => {
    const now = session('b', 0, { techniques: [{ techniqueId: 'armbar-from-mount', outcome: 'got-caught' }] });
    const r = afterClass(input({ sessions: [before, now], notes: [note('q', { kind: 'question', text: 'Is my base too narrow?' })] }), now, NOW);
    expect(r.prompts.map((p) => p.kind)).toEqual(['tried', 'ask', 'review', 'went-wrong']);
    expect(r.prompts[0].techniqueId).toBe('elbow-knee-mount-escape');
    expect(r.prompts[1].noteId).toBe('q');
    expect(r.notice).toMatch(/drilling/i);
  });

  it('asks nothing that is already recorded', () => {
    const now = session('b', 0, { techniques: [{ techniqueId: 'elbow-knee-mount-escape', outcome: 'drilled' }], struggles: 'Slow', next: 'Same again' });
    expect(afterClass(input({ sessions: [before, now] }), now, NOW).prompts).toEqual([]);
  });
});

describe('this week’s objective', () => {
  const weekStartStable = [session('a', 12, stuck('side-control')), session('b', 9, stuck('side-control'))];

  it('is set from what was known when the week began and counts this week’s sessions', () => {
    const id = weeklyObjective(input({ sessions: weekStartStable }), NOW).focus.techniques[0].id;
    const onIt = session('c', 1, { ...stuck('side-control'), techniques: [{ techniqueId: id, outcome: 'drilled' }] });
    const o = weeklyObjective(input({ sessions: [...weekStartStable, onIt, session('d', 0, { techniques: [{ techniqueId: 'armbar-from-mount', outcome: 'drilled' }] })] }), NOW);
    expect(o.focus.problemId).toBe('stuck-side-control');
    expect(o).toMatchObject({ target: 3, done: 1, sessionsThisWeek: 2 });
    expect(o.evidence).toContain('1 of your 2 mat sessions this week');
  });

  it('does not count getting caught there again as working on it', () => {
    const o = weeklyObjective(input({ sessions: [...weekStartStable, session('c', 1, stuck('side-control'))] }), NOW);
    expect(o.focus.techniques.length).toBeGreaterThan(0);
    expect(o).toMatchObject({ done: 0, sessionsThisWeek: 1 });
    const id = o.focus.techniques[0].id;
    const worked = weeklyObjective(input({ sessions: [...weekStartStable, session('c', 1, { techniques: [{ techniqueId: id, outcome: 'drilled' }] })] }), NOW);
    expect(worked.done).toBe(1);
  });

  it('asks only for showing up when there is nothing to work from', () => {
    const o = weeklyObjective(input(), NOW);
    expect([o.done, o.target]).toEqual([0, 3]);
    expect(o.title).toMatch(/session/i);
  });
});

describe('forgotten techniques', () => {
  it('lists rated techniques not seen for a while, longest first, with the dates it used', () => {
    const r = forgottenTechniques(input({
      sessions: [{ ...session('old', 0, { techniques: [{ techniqueId: 'scissor-sweep', outcome: 'hit' }] }), date: '2026-02-01T10:00:00' }, session('new', 3, { techniques: [{ techniqueId: 'hip-escape', outcome: 'drilled' }] })],
      reviews: [{ id: 'r', techniqueId: 'back-escape', date: '2026-03-10T10:00:00', grade: 'good', source: 'recall' }],
      progress: [rated('scissor-sweep', 'live'), rated('back-escape', 'drilling'), rated('hip-escape', 'drilling'), rated('flower-sweep', 'drilling'), rated('armbar-from-mount', 'introduced')],
    }), NOW);
    expect(r.items.map((i) => i.id)).toEqual(['scissor-sweep', 'back-escape']);
    expect(r.items[0]).toMatchObject({ daysSince: 108 });
    expect([r.checked, r.total]).toEqual([3, 2]);
  });
});

describe('weakness analysis', () => {
  it('shows counts with their sample, and says when there is too little to judge', () => {
    const w = weaknessAnalysis(input({ sessions: [...pinned, session('g', 1, { techniques: [{ techniqueId: 'rear-naked-choke', outcome: 'got-caught', count: 2 }, { techniqueId: 'scissor-sweep', outcome: 'attempted' }] })] }), NOW);
    expect([w.enough, w.n]).toEqual([true, 7]);
    expect(w.positions[0]).toMatchObject({ position: 'side-control', stuck: 4, sessions: 4 });
    expect(w.caughtBy).toEqual([{ id: 'rear-naked-choke', name: 'Rear Naked Choke', count: 2 }]);
    expect(w.unfinished).toMatchObject([{ id: 'scissor-sweep', attempted: 1, hit: 0 }]);
    expect(w.problems[0].problemId).toBe('stuck-side-control');
    expect(w.frequency).toMatchObject({ sessions: 7, weeks: 4, target: 3 });
    expect(weaknessAnalysis(input({ sessions: pinned.slice(0, 2) }), NOW).enough).toBe(false);
  });
});

describe('questions for the instructor', () => {
  it('come from your own open questions and from what keeps happening', () => {
    const q = suggestedQuestions(input({
      sessions: [...pinned, session('g', 1, { techniques: [{ techniqueId: 'rear-naked-choke', outcome: 'got-caught', count: 2 }] })],
      notes: [note('own', { kind: 'question', text: 'Can I use this in no-gi?' })],
    }), NOW);
    expect(q[0]).toMatchObject({ noteId: 'own', text: 'Can I use this in no-gi?' });
    expect(q.map((x) => x.problemId)).toContain('stuck-side-control');
    expect(q.find((x) => x.techniqueId === 'rear-naked-choke')!.why).toContain('2 times');
  });
  it('suggests none without a record to base them on', () => {
    expect(suggestedQuestions(input(), NOW)).toEqual([]);
  });
});

describe('youth', () => {
  it('never puts a barred technique forward', () => {
    const rank: Rank = { system: 'youth', belt: 'grey', stripes: 0 };
    const gate = suggestGate(rank, CURRICULUM);
    const data = input({
      profile: profile(rank),
      sessions: [...pinned, session('g', 1, { nextTechniqueIds: ['heel-hook-basics', 'rear-naked-choke'], next: 'chokes', techniques: [{ techniqueId: 'armbar-from-mount', outcome: 'got-caught', count: 3 }] })],
      progress: [rated('rear-naked-choke', 'drilling', at(1))],
    });
    const b = beforeClass(data, NOW);
    const { focus, also } = todaysFocus(data, NOW);
    const ids = [...[focus, ...also].flatMap((f) => f.techniques), ...b.due.items, ...(b.technique ? [b.technique] : [])].map((t) => t.id);
    for (const id of ids) {
      const t = TECHNIQUES.find((x) => x.id === id)!;
      expect(gate(t) && !barredForYouth(t), id).toBe(true);
    }
  });
});
