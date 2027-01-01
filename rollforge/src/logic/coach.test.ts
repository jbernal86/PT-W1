import { describe, expect, it } from 'vitest';
import type {
  CurriculumMark, CurriculumStage, PositionId, Profile, ReviewLog, Session, SessionTechnique, Technique, TechniqueProgress, Tournament,
} from '../data/types';
import { addDays, isoDate, toLocalIso } from './dates';
import {
  COACH_DISCLAIMER, COACH_THRESHOLDS, CONFIDENCE_THRESHOLDS, RULES,
  CHECK_FIRST_ID, confidenceFromN, defensiveGaps, findCurrentStage, recommend,
  GOALS,
  type CoachInput, type Recommendation,
} from './coach';
import { barredForYouth, suggestGate, youthPlan } from './youth';
import { TECHNIQUES as LIBRARY } from '../data/techniques';
import { CURRICULUM } from '../data/curriculum';
import { newProgress } from './srs';

// ------------------------------------------------------------------------------------------------
// Fixtures

// Thursday 17 Dec 2026, 12:00 local. The week starts Monday 14 Dec.
const NOW = new Date(2026, 11, 17, 12, 0);
const daysAgo = (n: number, h = 19) => {
  const d = addDays(NOW, -n);
  return toLocalIso(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0));
};
const dueOn = (days: number) => `${isoDate(addDays(NOW, days))}T00:00:00`;

function tech(id: string, name: string, over: Partial<Technique> = {}): Technique {
  return {
    id, name, category: 'escape', position: 'mount', role: 'bottom', attire: 'both', level: 'white', difficulty: 1,
    summary: `${name} summary.`, objective: `${name} objective.`, steps: ['one', 'two', 'three'], keyDetails: [`${name} detail`], commonMistakes: [`${name} mistake`],
    tags: [], reviewStatus: 'draft', ...over,
  };
}

const TECHNIQUES: Technique[] = [
  tech('hip-escape', 'Hip Escape', { category: 'movement', position: 'solo', role: 'neutral' }),
  tech('bridge', 'Bridge', { category: 'movement', position: 'solo', role: 'neutral' }),
  tech('closed-guard-posture', 'Closed Guard Posture', { category: 'position', position: 'closed-guard', role: 'top' }),
  tech('mount-hold', 'Holding Mount', { category: 'position', position: 'mount', role: 'top' }),
  tech('upa-escape', 'Upa Escape', { category: 'escape', position: 'mount' }),
  tech('elbow-knee-escape', 'Elbow-Knee Escape', { category: 'escape', position: 'mount', difficulty: 2 }),
  tech('double-leg', 'Double Leg', { category: 'takedown', position: 'standing', role: 'neutral' }),
  tech('armbar', 'Armbar from Guard', { category: 'submission', position: 'closed-guard', level: 'blue', followUps: ['triangle'], counters: ['armbar-defense'] }),
  tech('triangle', 'Triangle Choke', { category: 'submission', position: 'closed-guard', level: 'blue', counters: ['posture-defense', 'not-in-encyclopedia'] }),
  tech('posture-defense', 'Posture Triangle Defense', { category: 'defense', position: 'closed-guard', role: 'top', level: 'blue' }),
  tech('armbar-defense', 'Stack Armbar Defense', { category: 'defense', position: 'closed-guard', role: 'top', level: 'blue' }),
  tech('kimura', 'Kimura', { category: 'submission', position: 'side-control', role: 'top', level: 'blue' }), // no counters listed
];

const STAGE: CurriculumStage = {
  id: 'adult:white:0', system: 'adult', belt: 'white', stripe: 0, title: 'White belt — first steps', theme: 'Survive', focus: ['escapes'],
  items: [
    { id: 'fact-1', origin: 'official', text: 'No minimum time at white belt.', source: 'doc' },
    { id: 'i1', techniqueId: 'hip-escape', origin: 'suggested' },
    { id: 'i2', techniqueId: 'bridge', origin: 'suggested' },
    { id: 'i3', techniqueId: 'upa-escape', origin: 'suggested' },
    { id: 'm1', text: 'Tap early', origin: 'suggested' },
  ],
};

const PROFILE: Profile = {
  id: 'me', name: 'Zebedee Quux', rank: { system: 'adult', belt: 'white', stripes: 0 }, academy: 'Hidden Valley Grappling', dominantSide: 'right', attire: 'gi',
  goals: ['compete at masters worlds'], weeklyTarget: 2, competes: false,
  look: {} as Profile['look'], opponentLook: {} as Profile['opponentLook'], environment: 'x' as Profile['environment'],
  quality: 'auto', reduceMotion: false, createdAt: '2026-01-01T00:00:00', onboarded: true,
};

let seq = 0;
function session(date: string, over: Partial<Session> = {}): Session {
  seq += 1;
  return {
    id: `s${String(seq).padStart(4, '0')}`, date, type: 'class', attire: 'gi', durationMin: 60, rounds: 4, intensity: 3, feel: 3, techniques: [], positions: ['mount', 'closed-guard', 'side-control'],
    subsFor: 0, subsAgainst: 0, notes: 'secret note about my shoulder', tags: ['private-tag'], createdAt: date, updatedAt: date, ...over,
  };
}
const st = (techniqueId: string, outcome: SessionTechnique['outcome'], count?: number): SessionTechnique => ({ techniqueId, outcome, count });
const prog = (techniqueId: string, state: TechniqueProgress['state'], over: Partial<TechniqueProgress> = {}): TechniqueProgress => ({
  ...newProgress(techniqueId, NOW), state, due: dueOn(20), ...over,
});

/** A log in which no rule has anything to say: target met this week, nothing due, no gaps, no tournament. */
function quiet(over: Partial<CoachInput> = {}): CoachInput {
  return {
    profile: PROFILE,
    sessions: [session(daysAgo(3)), session(daysAgo(1))], // Mon 14 and Wed 16 Dec
    progress: [
      prog('hip-escape', 'drilling'), prog('bridge', 'drilling'), prog('closed-guard-posture', 'drilling'),
      prog('mount-hold', 'introduced'), prog('upa-escape', 'drilling'), prog('elbow-knee-escape', 'introduced'),
    ],
    reviews: [],
    techniques: TECHNIQUES,
    curriculum: [STAGE],
    marks: [],
    tournaments: [],
    ...over,
  };
}

const ids = (recs: Recommendation[]) => recs.map((r) => r.id);
const byId = (recs: Recommendation[], id: string): Recommendation => {
  const r = recs.find((x) => x.id === id);
  if (!r) throw new Error(`expected recommendation "${id}", got [${ids(recs).join(', ')}]`);
  return r;
};
const tournament = (inDays: number, over: Partial<Tournament> = {}): Tournament => ({
  id: 'tour-1', name: 'Winter Open', date: isoDate(addDays(NOW, inDays)), rulesetId: 'ibjjf', attire: 'gi', status: 'planned', location: 'Secretville', createdAt: '2026-11-01T00:00:00', ...over,
});

// ------------------------------------------------------------------------------------------------

describe('baseline', () => {
  it('says nothing when no rule has grounds to speak', () => {
    expect(recommend(quiet(), NOW)).toEqual([]);
  });

  it('exports the rule book for the "how the coach thinks" screen', () => {
    expect(RULES.map((r) => r.id)).toEqual([
      'getting-started', 'review-due', 'curriculum-next', 'defensive-gap', 'category-gap', 'chain', 'balance', 'consistency', 'recovery', 'competition',
    ]);
    for (const rule of RULES) {
      expect(rule.description.length).toBeGreaterThan(40);
      expect(typeof rule.run).toBe('function');
    }
  });

  it('maps sample size to confidence with exported thresholds', () => {
    expect(CONFIDENCE_THRESHOLDS).toEqual({ medium: 5, high: 12 });
    expect([0, 4, 5, 11, 12, 500].map(confidenceFromN)).toEqual(['low', 'low', 'medium', 'medium', 'high', 'high']);
  });

  it('states what the coach is and is not', () => {
    expect(COACH_DISCLAIMER).toMatch(/fixed rules\. It is not an AI and not an instructor/i);
    expect(COACH_DISCLAIMER).toMatch(/only from what you have logged/i);
    expect(COACH_DISCLAIMER).toMatch(/does not replace your instructor/i);
  });
});

describe('rule 1 — getting started', () => {
  it('asks for a first session when the log is empty', () => {
    const recs = recommend(quiet({ sessions: [] }), NOW);
    const r = byId(recs, 'getting-started:first-session');
    expect(r).toMatchObject({ kind: 'getting-started', priority: 100, n: 0, title: 'Log your first session', evidence: '0 sessions logged.' });
    expect(r.action).toEqual({ label: 'Log a session', route: '/train/log' });
    expect(recs[0]).toBe(r);
  });

  it('points at the first curriculum items when fewer than 3 techniques are introduced', () => {
    const recs = recommend(quiet({ progress: [prog('hip-escape', 'introduced'), prog('bridge', 'unseen')] }), NOW);
    const r = byId(recs, 'getting-started:first-techniques');
    expect(r.techniqueIds).toEqual(['hip-escape', 'bridge', 'upa-escape']);
    expect(r.n).toBe(1);
    expect(r.evidence).toBe('1 technique is marked introduced or better.');
    const [a, b, c] = ['hip-escape', 'bridge', 'upa-escape'].map((id) => TECHNIQUES.find((t) => t.id === id)!.name);
    expect(r.title).toBe(`Start with ${a}, ${b} and ${c}`);
    expect(r.action?.route).toBe('/learn/curriculum');
    // the curriculum and category rules stay quiet until this is satisfied
    expect(recs.some((x) => x.ruleId === 'curriculum-next' || x.ruleId === 'category-gap')).toBe(false);
  });

  it('does not send someone with a log back to the beginner list ahead of what the log shows', () => {
    const stuck = Array.from({ length: 6 }, (_, i) => session(daysAgo(i * 2 + 1), { positions: ['mount'], positionOutcomes: [{ position: 'mount', outcome: 'stuck', count: 2 }] }));
    const recs = recommend(quiet({ progress: [], sessions: stuck }), NOW);
    expect(recs.some((r) => r.id === 'getting-started:first-techniques')).toBe(false);
    expect(recs[0].ruleId).toBe('defensive-gap');
    expect(byId(recs, 'getting-started:rate-known').priority).toBeLessThan(recs[0].priority);
  });

  it('falls back to the simplest white-belt-level records when there is no curriculum', () => {
    const r = byId(recommend(quiet({ progress: [], curriculum: [] }), NOW), 'getting-started:first-techniques');
    expect(r.techniqueIds).toEqual(['bridge', 'closed-guard-posture', 'double-leg']);
    expect(r.action?.route).toBe('/learn/t/bridge');
  });

  it('does not fire once there are sessions and 3 introduced techniques', () => {
    expect(recommend(quiet(), NOW).some((r) => r.kind === 'getting-started')).toBe(false);
  });
});

describe('rule 2 — review due', () => {
  it('counts due techniques, most overdue first', () => {
    const progress = [
      prog('hip-escape', 'drilling', { due: dueOn(-2) }),
      prog('bridge', 'drilling', { due: dueOn(-9) }),
      prog('upa-escape', 'drilling', { due: dueOn(0) }),
      prog('closed-guard-posture', 'drilling', { due: dueOn(5) }),
      prog('mount-hold', 'unseen', { due: dueOn(-50) }),
    ];
    const reviews: ReviewLog[] = [
      { id: 'a', techniqueId: 'bridge', date: daysAgo(2), grade: 'good', source: 'recall' },
      { id: 'b', techniqueId: 'bridge', date: daysAgo(3), grade: 'again', source: 'quiz' },
    ];
    const r = byId(recommend(quiet({ progress, reviews }), NOW), 'review-due');
    expect(r).toMatchObject({ kind: 'review', n: 3, confidence: 'high', basis: 'record', title: 'Review 3 techniques that are due' });
    expect(r.techniqueIds).toEqual(['bridge', 'hip-escape', 'upa-escape']);
    expect(r.evidence).toBe(
      '3 techniques are due as of Dec 17; the most overdue is Bridge, 9 days past due. Recall over the last 30 days: 1 of 2 reviews graded good or easy (50%).',
    );
    expect(r.action?.route).toBe('/train/review');
  });

  it('keeps the first round small after a break and in a long queue', () => {
    const many = Array.from({ length: 30 }, (_, i) => tech(`t${i}`, `T${i}`));
    const progress = many.map((t) => prog(t.id, 'drilling', { due: dueOn(-1) }));
    const regular = byId(recommend(quiet({ techniques: many, progress }), NOW), 'review-due');
    expect(regular.title).toBe('Review 10 of the 30 techniques that are due');
    const back = byId(recommend(quiet({ techniques: many, progress, sessions: [session(daysAgo(40))] }), NOW), 'review-due');
    expect(back.title).toBe('Review 5 of the 30 techniques that are due');
    expect(back.techniqueIds).toHaveLength(5);
    expect(back.n).toBe(30);
    expect(back.why).toMatch(/you can carry on after it/);
  });

  it('uses the singular and stays silent when nothing is due', () => {
    const one = quiet();
    one.progress = one.progress.map((p) => (p.techniqueId === 'bridge' ? { ...p, due: dueOn(-1) } : p));
    expect(byId(recommend(one, NOW), 'review-due').title).toBe('Review 1 technique that is due');
    expect(ids(recommend(quiet(), NOW))).not.toContain('review-due');
  });
});

describe('rule 3 — curriculum next', () => {
  const stage: CurriculumStage = {
    ...STAGE,
    items: [
      ...STAGE.items,
      { id: 'i4', techniqueId: 'elbow-knee-escape', origin: 'suggested' },
      { id: 'i5', techniqueId: 'mount-hold', origin: 'suggested' },
      { id: 'i6', techniqueId: 'closed-guard-posture', origin: 'suggested' },
      { id: 'i7', techniqueId: 'double-leg', origin: 'suggested' },
      { id: 'i8', techniqueId: 'ghost-technique', origin: 'suggested' }, // not in the encyclopedia
    ],
  };

  it('lists the next unstudied items of the stage matching the profile rank', () => {
    const r = byId(recommend(quiet({ curriculum: [stage] }), NOW), 'curriculum:elbow-knee-escape');
    expect(r).toMatchObject({ kind: 'curriculum', n: 3, confidence: 'high', title: 'Study the next 3 items in your current stage' });
    expect(r.techniqueIds).toEqual(['elbow-knee-escape', 'mount-hold', 'double-leg']);
    expect(r.evidence).toBe('3 of 7 technique items in this stage are still unseen or introduced and not checked off.');
    expect(r.action).toEqual({ label: 'Open Elbow-Knee Escape', route: '/learn/t/elbow-knee-escape' });
  });

  it('skips items the user checked off or hid, and includes items they added', () => {
    const marks: CurriculumMark[] = [
      { id: 'adult:white:0:i4', stageId: 'adult:white:0', itemId: 'i4', done: true, updatedAt: daysAgo(1) },
      { id: 'adult:white:0:i5', stageId: 'adult:white:0', itemId: 'i5', done: false, hidden: true, updatedAt: daysAgo(1) },
      { id: 'adult:white:0:c1', stageId: 'adult:white:0', itemId: 'c1', done: false, custom: { id: 'c1', techniqueId: 'kimura', origin: 'academy' }, updatedAt: daysAgo(1) },
      { id: 'adult:blue:0:i7', stageId: 'adult:blue:0', itemId: 'i7', done: true, updatedAt: daysAgo(1) }, // another stage: ignored
    ];
    const r = byId(recommend(quiet({ curriculum: [stage], marks }), NOW), 'curriculum:double-leg');
    expect(r.techniqueIds).toEqual(['double-leg', 'kimura']);
    expect(r.n).toBe(2);
    expect(r.evidence).toBe('2 of 7 technique items in this stage are still unseen or introduced and not checked off.');
  });

  it('stays silent when the stage is finished or the rank has no stage', () => {
    expect(recommend(quiet(), NOW).some((r) => r.kind === 'curriculum')).toBe(false);
    const purple = quiet({ curriculum: [stage], profile: { ...PROFILE, rank: { system: 'adult', belt: 'purple', stripes: 2 } } });
    expect(recommend(purple, NOW).some((r) => r.kind === 'curriculum')).toBe(false);
  });

  it('resolves the stage ids the built-in curriculum uses for youth groups and black belt', () => {
    const youth: CurriculumStage = { ...STAGE, id: 'youth:grey:0', system: 'youth', belt: 'grey' };
    const black: CurriculumStage = { ...STAGE, id: 'adult:black:0', belt: 'black' };
    expect(findCurrentStage({ ...PROFILE, rank: { system: 'youth', belt: 'grey-white', stripes: 3 } }, [STAGE, youth, black])).toBe(youth);
    expect(findCurrentStage({ ...PROFILE, rank: { system: 'adult', belt: 'black', stripes: 0, degree: 2 } }, [STAGE, youth, black])).toBe(black);
    expect(findCurrentStage(PROFILE, [youth, black])).toBeUndefined();
  });
});

describe('rule 4 — defensive gap', () => {
  const caught = (count: number, daysBack: number[]) => daysBack.map((d) => session(daysAgo(d), { techniques: [st('triangle', 'got-caught', count)] }));

  it('fires at 2 catches in 60 days and points at the listed counters, flagged as an early signal', () => {
    const input = quiet();
    input.sessions = [...input.sessions, ...caught(1, [5, 40])];
    const r = byId(recommend(input, NOW), 'defence:triangle');
    expect(r).toMatchObject({ kind: 'weakness', ruleId: 'defensive-gap', n: 2, confidence: 'low', basis: 'sample', title: 'Shore up your defense against Triangle Choke' });
    expect(r.techniqueIds).toEqual(['posture-defense']); // the unknown counter id is dropped
    expect(r.evidence).toBe('Early signal (small sample, n=2): Caught by Triangle Choke 2 times in your 4 sessions of the last 60 days.');
    expect(r.why).toContain('Posture Triangle Defense');
    expect(r.action?.route).toBe('/learn/t/posture-defense');
  });

  it('raises confidence and drops the early-signal wording as the count grows', () => {
    const input = quiet();
    input.sessions = [...input.sessions, ...caught(3, [5, 12])];
    const r = byId(recommend(input, NOW), 'defence:triangle');
    expect(r).toMatchObject({ n: 6, confidence: 'medium' });
    expect(r.evidence).toBe('Caught by Triangle Choke 6 times in your 4 sessions of the last 60 days.');
  });

  it('does not fire for a single catch or for catches older than 60 days', () => {
    const once = quiet();
    once.sessions = [...once.sessions, ...caught(1, [5])];
    expect(recommend(once, NOW).some((r) => r.ruleId === 'defensive-gap')).toBe(false);
    const old = quiet();
    old.sessions = [...old.sessions, ...caught(1, [61, 90])];
    expect(recommend(old, NOW).some((r) => r.ruleId === 'defensive-gap')).toBe(false);
  });

  it('is honest when the encyclopedia lists no counters', () => {
    const input = quiet();
    input.sessions = [...input.sessions, session(daysAgo(4), { techniques: [st('kimura', 'got-caught', 2)] })];
    const r = byId(recommend(input, NOW), 'defence:kimura');
    expect(r.why).toMatch(/lists no counters/);
    expect(r.techniqueIds).toEqual(['kimura']);
    expect(r.action).toBeUndefined(); // not a link to the page that teaches the attack
  });

  it('falls back to defenses from the same position when a record lists no counters', () => {
    const input = quiet({ techniques: [...TECHNIQUES, tech('side-escape', 'Side Escape', { category: 'escape', position: 'side-control' })] });
    input.sessions = [...input.sessions, session(daysAgo(4), { techniques: [st('kimura', 'got-caught', 7)] })];
    const r = byId(recommend(input, NOW), 'defence:kimura');
    expect(r.techniqueIds).toEqual(['side-escape']);
    expect(r.action?.route).toBe('/learn/t/side-escape');
    expect(r.why).toMatch(/lists no counters.*same position/);
  });

  it('exposes the underlying numbers', () => {
    const sessions = [...caught(2, [3]), session(daysAgo(6), { techniques: [st('armbar', 'got-caught', 5)] })];
    expect(defensiveGaps(sessions, TECHNIQUES, [], NOW)).toEqual([
      { techniqueId: 'armbar', caught: 5, defences: ['armbar-defense'], windowDays: 60, sessions: 2 },
      { techniqueId: 'triangle', caught: 2, defences: ['posture-defense'], windowDays: 60, sessions: 2 },
    ]);
  });
});

describe('stuck positions', () => {
  const stuck = (count: number, escaped = 0) => Array.from({ length: count + escaped }, (_, i) => session(daysAgo(i + 1), { positionOutcomes: [{ position: 'mount', outcome: i < count ? 'stuck' : 'escaped' }] }));

  it('turns "stuck in" taps into a way out, with the counts', () => {
    const r = byId(recommend(quiet({ sessions: stuck(5, 1) }), NOW), 'stuck:mount');
    expect(r).toMatchObject({ kind: 'weakness', ruleId: 'defensive-gap', n: 6, confidence: 'medium', title: 'Work on getting out of mount' });
    expect(r.techniqueIds).toEqual(['elbow-knee-escape', 'upa-escape']); // least studied first
    expect(r.evidence).toBe('Stuck in mount 5 times, got out 1 time, in your 6 sessions of the last 60 days.');
  });

  it('stays silent for one bad round, or when the user usually gets out', () => {
    expect(ids(recommend(quiet({ sessions: stuck(1) }), NOW)).some((id) => id.startsWith('stuck:'))).toBe(false);
    expect(ids(recommend(quiet({ sessions: stuck(2, 2) }), NOW)).some((id) => id.startsWith('stuck:'))).toBe(false);
  });
});

describe('goals', () => {
  const history = () => {
    const input = quiet({ profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 0 } } });
    input.sessions = [...input.sessions, session(daysAgo(4), { techniques: [st('triangle', 'got-caught', 2)] })];
    return input;
  };
  const withGoals = (goals: string[]) => { const i = history(); return recommend({ ...i, profile: { ...i.profile, goals } }, NOW); };

  it('gives two people with the same log and different goals different advice, and says why', () => {
    const escapes = withGoals(['Escapes and defence']);
    const attacks = withGoals(['Takedowns', 'Submissions']);
    expect(ids(escapes)).not.toEqual(ids(attacks));
    const goal = byId(attacks, 'goal:takedowns');
    expect(goal.techniqueIds).toEqual(['double-leg']);
    expect(goal.why).toContain('"Takedowns" is one of the goals on your profile');
    expect(byId(attacks, 'goal:submissions').techniqueIds).toContain('armbar');
    expect(byId(escapes, 'goal:escapes-and-defence').techniqueIds).toEqual(['elbow-knee-escape', 'armbar-defense', 'posture-defense']);
  });

  it('moves what serves a goal up and explains it on the card', () => {
    const plain = byId(withGoals([]), 'defence:triangle');
    const boosted = byId(withGoals(['Escapes and defence']), 'defence:triangle');
    expect(boosted.priority).toBe(plain.priority + COACH_THRESHOLDS.goalBoost);
    expect(boosted.goal).toBe('Escapes and defence');
    expect(boosted.evidence).toContain('Moved up because "Escapes and defense" is one of your goals.');
    expect(plain.evidence).not.toContain('goal');
    expect(boosted.why).toBe(plain.why);
  });

  it('never lifts anything over the training-load rule', () => {
    const input = quiet({ sessions: [0, 1, 2, 3, 4, 5].map((d) => session(daysAgo(d), { intensity: 5, techniques: [st('triangle', 'got-caught', 4)] })), profile: { ...PROFILE, goals: ['Escapes and defence'] } });
    const recs = recommend(input, NOW);
    expect(byId(recs, 'defence:triangle').priority).toBeLessThanOrEqual(byId(recs, 'recovery:load').priority);
  });

  it('has an effect for every goal the user can pick', () => {
    const plain = JSON.stringify(withGoals([]).map((r) => [r.id, r.priority]));
    const short = (goals: string[]) => { const i = history(); return recommend({ ...i, techniques: [...TECHNIQUES, tech('knee-slice', 'Knee Slice', { category: 'pass' }), tech('scissor', 'Scissor', { category: 'sweep' })], sessions: i.sessions.slice(1), profile: { ...i.profile, goals } }, NOW); };
    const base = JSON.stringify(short([]).map((r) => [r.id, r.priority]));
    for (const g of GOALS) expect(JSON.stringify(short([g]).map((r) => [r.id, r.priority])), g).not.toBe(base);
    expect(plain).toBe(JSON.stringify(withGoals(['something typed by hand']).map((r) => [r.id, r.priority])));
  });
});

describe('youth belts', () => {
  const RANKS = ['white', 'grey-white', 'grey', 'grey-black', 'yellow-white', 'yellow', 'yellow-black', 'orange-white', 'orange', 'orange-black', 'green-white', 'green', 'green-black'] as const;
  // what the app's own rule data bars at 4–15 (docs/research/rulesets.json, IBJJF v7.0 illegal moves)
  const BARRED = ['triangle-choke', 'guillotine-choke', 'arm-triangle-choke', 'ezekiel-choke', 'omoplata', 'straight-ankle-lock', 'kneebar', 'toe-hold', 'bicep-slicer', 'calf-slicer', 'mounted-triangle', 'triangle-from-side-control', 'wrist-lock'];

  it('reads every barred submission from the library’s own legality notes', () => {
    expect(LIBRARY.filter(barredForYouth).map((t) => t.id).sort()).toEqual([...BARRED].sort());
  });

  /** What the coach names or links to. */
  const named = (recs: Recommendation[]) =>
    recs.flatMap((r) => {
      const linked = r.action?.route.match(/^\/learn\/t\/(.+)$/)?.[1];
      return [...(r.techniqueIds ?? []), ...(linked ? [linked] : [])].map((id) => ({ id, from: r.id }));
    });
  /** Read from the curriculum itself, not through the gate under test. */
  const planUpTo = (belt: string) => {
    const order = ['white', 'grey', 'yellow', 'orange', 'green'];
    const upTo = order.indexOf(belt.split('-')[0]);
    return new Set(CURRICULUM.filter((st) => st.system === 'youth' && order.indexOf(st.belt.split('-')[0]) <= upTo).flatMap((st) => st.items.flatMap((i) => i.techniqueId ?? [])));
  };
  const DONE_TO_A_PARTNER = ['submission', 'takedown', 'sweep', 'pass', 'transition'];
  const check = (belt: string, recs: Recommendation[]) => {
    const plan = planUpTo(belt);
    for (const { id, from } of named(recs)) {
      const t = LIBRARY.find((x) => x.id === id)!;
      if (BARRED.includes(id) || id === 'osoto-gari' || id === 'o-goshi') throw new Error(`${belt}: ${from} points at ${id}`);
      if (DONE_TO_A_PARTNER.includes(t.category) && !plan.has(id)) throw new Error(`${belt}: ${from} points at ${id} (${t.category}), which is not in the plan`);
    }
  };

  it('walks every youth belt through every technique without naming one that is barred or not in the plan', () => {
    let seen = 0;
    for (const belt of RANKS) {
      const base = { ...PROFILE, rank: { system: 'youth' as const, belt, stripes: 0 }, competes: true };
      for (const t of LIBRARY) {
        // caught by it, hit it, stuck where it starts, it is due, it is live and in the game, and it was added to the plan by hand
        const sessions = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => session(daysAgo(d), {
          positions: [t.position], positionOutcomes: t.position === 'solo' ? [] : [{ position: t.position, outcome: 'stuck' }], techniques: d < 5 ? [st(t.id, 'got-caught')] : [],
        }));
        const marks: CurriculumMark[] = [{ id: 'x', stageId: `youth:${belt.split('-')[0]}:0`, itemId: 'mine', done: false, updatedAt: daysAgo(1), custom: { id: 'mine', techniqueId: t.id, origin: 'academy' } }];
        const others = LIBRARY.filter((x) => x.id !== t.id && x.category === t.category).slice(0, 3).map((x) => prog(x.id, 'introduced'));
        for (const state of ['introduced', 'live'] as const) {
          const recs = recommend({ profile: { ...base, goals: ['Takedowns', 'Submissions'] }, sessions, progress: [prog(t.id, state, { due: dueOn(-3), inGame: true }), ...others], reviews: [], techniques: LIBRARY, curriculum: CURRICULUM, marks, tournaments: [] }, NOW);
          check(belt, recs);
          seen += named(recs).length;
        }
        // it was part of the game long ago and has gone quiet
        const quietLog = [...[1, 3, 5, 7, 9, 11, 13, 15].map((d) => session(daysAgo(d))), session(daysAgo(90), { techniques: [st(t.id, 'hit')] })];
        check(belt, recommend({ profile: { ...base, goals: [] }, sessions: quietLog, progress: [prog(t.id, 'reliable', { inGame: true })], reviews: [], techniques: LIBRARY, curriculum: CURRICULUM, marks: [], tournaments: [] }, NOW));
      }
    }
    expect(seen).toBeGreaterThan(5000); // the walk really made the coach speak
  }, 60_000);

  it('holds for every goal, with and without a history', () => {
    for (const belt of RANKS) {
      for (const goals of [[], ...GOALS.map((g) => [g])]) {
        const profile: Profile = { ...PROFILE, rank: { system: 'youth', belt, stripes: 0 }, goals, competes: true };
        const common = { profile, reviews: [], techniques: LIBRARY, marks: [], tournaments: [] };
        const progress = LIBRARY.filter((_, i) => i % 3 !== 0).map((t) => prog(t.id, 'live', { due: dueOn(-3), inGame: true }));
        check(belt, recommend({ ...common, sessions: [session(daysAgo(1))], progress, curriculum: CURRICULUM }, NOW));
        check(belt, recommend({ ...common, sessions: [], progress: [], curriculum: CURRICULUM }, NOW));
        check(belt, recommend({ ...common, sessions: [], progress: [], curriculum: [] }, NOW)); // no plan to go by: nothing risky at all
      }
    }
  });

  it('never suggests throws to a child, and pulling guard only where the plan has it', () => {
    const gate = (belt: (typeof RANKS)[number]) => suggestGate({ system: 'youth', belt }, CURRICULUM);
    const at = (id: string) => LIBRARY.find((t) => t.id === id)!;
    for (const belt of RANKS) for (const id of ['osoto-gari', 'o-goshi']) expect(gate(belt)(at(id)), `${belt} ${id}`).toBe(false);
    expect(RANKS.filter((b) => gate(b)(at('guard-pull')))).toEqual(['green-white', 'green', 'green-black']);
    // a throw filed under another category is still a throw
    const odd = [tech('x1', 'X', { category: 'control', position: 'standing', endPosition: 'mount' }), tech('x2', 'X', { category: 'movement', position: 'solo', tags: ['throw'] }), tech('x3', 'X', { category: 'escape', position: 'standing', endPosition: 'side-control' })];
    for (const t of odd) expect(gate('green')(t), t.id).toBe(false);
  });

  it('fails safe: no submissions at all until the plan lists one, and an unknown belt is treated as the first', () => {
    expect([...youthPlan('grey', CURRICULUM)].filter((id) => LIBRARY.find((t) => t.id === id)?.category === 'submission')).toEqual([]);
    const gate = suggestGate({ system: 'youth', belt: 'mystery' as never }, CURRICULUM);
    expect(LIBRARY.filter((t) => t.category === 'submission' && gate(t))).toEqual([]);
    expect(LIBRARY.every(suggestGate({ system: 'adult', belt: 'white' }, CURRICULUM))).toBe(true);
  });
});

describe('techniques that went quiet', () => {
  const log = (n: number) => Array.from({ length: n }, (_, i) => session(daysAgo(i + 1)));
  it('brings back part of the user’s game without calling it a weakness', () => {
    const input = quiet({ sessions: [...log(9), session(daysAgo(90), { techniques: [st('armbar', 'hit')] })] });
    input.progress = [...input.progress, prog('armbar', 'reliable', { inGame: true })];
    const r = byId(recommend(input, NOW), 'quiet:armbar');
    expect(r).toMatchObject({ kind: 'review', n: 9, title: 'Bring Armbar from Guard back into a round' });
    expect(r.why).toMatch(/did not write it down/);
    expect(ids(recommend({ ...input, sessions: input.sessions.slice(3) }, NOW))).not.toContain('quiet:armbar'); // too few sessions to say
  });
});

describe('rule 5 — category gap', () => {
  it('fires for a focus category under 30% at drilling or better', () => {
    const input = quiet();
    input.progress = input.progress.map((p) => (p.techniqueId === 'upa-escape' ? { ...p, state: 'introduced' } : p));
    const r = byId(recommend(input, NOW), 'gap:escape');
    expect(r).toMatchObject({ kind: 'weakness', ruleId: 'category-gap', n: 2, confidence: 'low', title: 'Drill more escape techniques' });
    expect(r.evidence).toBe('Early signal (small sample, n=2): 0 of the 2 escape techniques you have started are at drilling or better (0%).');
    expect(r.techniqueIds).toEqual(['upa-escape', 'elbow-knee-escape']);
  });

  it('only looks at categories and techniques for the user’s level', () => {
    // a white belt is not nagged about submissions (0 of 3 blue-level records)…
    expect(recommend(quiet(), NOW).some((r) => r.ruleId === 'category-gap')).toBe(false);
    // …a blue belt is, about the ones they started
    const rank: Profile['rank'] = { system: 'adult', belt: 'blue', stripes: 0 };
    const blue = quiet({ profile: { ...PROFILE, rank } });
    blue.progress = [...blue.progress, prog('triangle', 'introduced'), prog('kimura', 'introduced')];
    const recs = recommend(blue, NOW).filter((r) => r.ruleId === 'category-gap');
    expect(ids(recs)).toEqual(['gap:submission']);
    expect(byId(recs, 'gap:submission').n).toBe(2);
    expect(byId(recs, 'gap:submission').evidence).toContain('0 of the 2 submission techniques you have started are at drilling or better (0%)');
  });

  it('never turns the size of the library into evidence about the user', () => {
    const blue = quiet({ profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 0 } } });
    expect(recommend(blue, NOW).some((r) => r.ruleId === 'category-gap')).toBe(false); // nothing started in sweeps, passes, submissions…
  });
});

describe('rule 6 — chain', () => {
  it('suggests an unstudied follow-up of a technique that works live', () => {
    const input = quiet({ profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 0 } } });
    input.progress = [...input.progress, prog('armbar', 'live')];
    const r = byId(recommend(input, NOW), 'chain:armbar');
    expect(r).toMatchObject({ kind: 'chain', n: 1, confidence: 'high', title: 'Add a follow-up to Armbar from Guard: Triangle Choke' });
    expect(r.techniqueIds).toEqual(['triangle']);
    expect(r.evidence).toBe('Armbar from Guard is marked "Hitting live"; 1 of its 1 listed follow-up is still unseen or introduced.');
  });

  it('does not offer a follow-up above the belt on the profile', () => {
    const input = quiet(); // white belt; the only listed follow-up is a blue-level record
    input.progress = [...input.progress, prog('armbar', 'live')];
    expect(recommend(input, NOW).some((r) => r.kind === 'chain')).toBe(false);
  });

  it('does not fire when the follow-up is already being drilled, or the source is not live yet', () => {
    const drilled = quiet({ profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 0 } } });
    drilled.progress = [...drilled.progress, prog('armbar', 'reliable'), prog('triangle', 'drilling')];
    expect(recommend(drilled, NOW).some((r) => r.kind === 'chain')).toBe(false);
    const early = quiet({ profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 0 } } });
    early.progress = [...early.progress, prog('armbar', 'situational')];
    expect(recommend(early, NOW).some((r) => r.kind === 'chain')).toBe(false);
  });
});

describe('rule 7 — balance', () => {
  const run = (count: number, over: Partial<Session>) => Array.from({ length: count }, (_, i) => session(daysAgo(i + 1), over));

  it('flags an attire mix far from the profile preference over 10+ sessions', () => {
    const r = byId(recommend(quiet({ sessions: [...run(11, { attire: 'nogi' }), ...run(1, { attire: 'gi' })] }), NOW), 'balance:attire');
    expect(r).toMatchObject({ kind: 'balance', n: 12, confidence: 'high', basis: 'sample' });
    expect(r.evidence).toBe('1 gi and 11 no-gi in your last 12 mat sessions (8% gi); profile preference: gi.');
  });

  it('never nags about attire when the preference is "both", which is what a new profile starts with', () => {
    expect(ids(recommend(quiet({ sessions: run(20, { attire: 'gi' }), profile: { ...PROFILE, attire: 'both' } }), NOW))).not.toContain('balance:attire');
  });

  it('does not tell someone to leave a position that is working for them', () => {
    const sessions = run(10, { positions: ['closed-guard'], techniques: [st('armbar', 'hit')] });
    expect(ids(recommend(quiet({ sessions }), NOW))).not.toContain('balance:positions');
    const losing = run(10, { positions: ['closed-guard'], techniques: [st('triangle', 'got-caught')] });
    expect(ids(recommend(quiet({ sessions: losing }), NOW))).toContain('balance:positions');
  });

  it('does not judge attire on fewer than 10 sessions or when the mix matches', () => {
    expect(ids(recommend(quiet({ sessions: run(9, { attire: 'nogi' }) }), NOW))).not.toContain('balance:attire');
    expect(ids(recommend(quiet({ sessions: run(12, { attire: 'gi' }) }), NOW))).not.toContain('balance:attire');
    const both = quiet({ sessions: [...run(6, { attire: 'nogi' }), ...run(6, { attire: 'gi' })], profile: { ...PROFILE, attire: 'both' } });
    expect(ids(recommend(both, NOW))).not.toContain('balance:attire');
  });

  it('flags missing takedown work for a competitor', () => {
    const input = quiet({ profile: { ...PROFILE, competes: true } });
    const r = byId(recommend(input, NOW), 'balance:takedown');
    expect(r).toMatchObject({ n: 2, confidence: 'low', title: 'Put some takedown work in' });
    expect(r.evidence).toBe('Early signal (small sample, n=2): 0 of your 2 mat sessions in the last 30 days logged a takedown technique or the standing position.');
    expect(r.techniqueIds).toEqual(['double-leg']);
  });

  it('accepts either a takedown technique or the standing position as takedown work, and ignores non-competitors', () => {
    const competes = { ...PROFILE, competes: true };
    const standing = quiet({ profile: competes });
    standing.sessions = [...standing.sessions, session(daysAgo(2), { positions: ['standing'] })];
    expect(ids(recommend(standing, NOW))).not.toContain('balance:takedown');
    const drilled = quiet({ profile: competes });
    drilled.sessions = [...drilled.sessions, session(daysAgo(2), { techniques: [st('double-leg', 'drilled')] })];
    expect(ids(recommend(drilled, NOW))).not.toContain('balance:takedown');
    expect(ids(recommend(quiet(), NOW))).not.toContain('balance:takedown');
  });

  it('flags one position dominating the log, only with 8+ sessions', () => {
    const only = (count: number, positions: PositionId[]) => run(count, { positions });
    const r = byId(recommend(quiet({ sessions: only(8, ['closed-guard']) }), NOW), 'balance:positions');
    expect(r).toMatchObject({ n: 8, confidence: 'medium', title: 'Start some rounds away from closed guard' });
    expect(r.evidence).toBe('Closed guard is 8 of 8 position entries (100%) across your last 8 sessions with positions logged.');
    expect(r.why).toContain('Mount'); // a white-level position that never appears
    expect(ids(recommend(quiet({ sessions: only(7, ['closed-guard']) }), NOW))).not.toContain('balance:positions');
    expect(ids(recommend(quiet({ sessions: only(8, ['closed-guard', 'mount', 'side-control']) }), NOW))).not.toContain('balance:positions');
  });
});

describe('rule 8 — consistency', () => {
  it('suggests an easy return after 10+ days off, instead of the weekly nag', () => {
    const recs = recommend(quiet({ sessions: [session(daysAgo(30)), session(daysAgo(12))] }), NOW);
    const r = byId(recs, 'consistency:return');
    expect(r).toMatchObject({ kind: 'consistency', n: 2, confidence: 'high', title: 'Ease back in with a light session' });
    expect(r.evidence).toBe('Last logged session: Dec 5, 12 days ago (2 sessions in the log).');
    expect(r.why).toMatch(/not medical advice/);
    expect(ids(recs)).not.toContain('consistency:weekly-target');
  });

  it('compares this week with the weekly target', () => {
    const r = byId(recommend(quiet({ sessions: [session(daysAgo(9)), session(daysAgo(8)), session(daysAgo(1))] }), NOW), 'consistency:weekly-target');
    expect(r).toMatchObject({ n: 1, title: 'Train once more this week to hit your target', priority: 35 });
    expect(r.evidence).toBe('1 of 2 logged this week (week starting Dec 14), 4 days left including today. Current run of weeks at target: 1; best: 1.');
  });

  it('raises the priority when the remaining days are only just enough', () => {
    const sunday = new Date(2026, 11, 20, 9, 0);
    const r = byId(recommend(quiet({ sessions: [session('2026-12-15T19:00')] }), sunday), 'consistency:weekly-target');
    expect(r.priority).toBe(60);
    expect(r.evidence).toContain('1 day left including today');
  });

  it('talks about next week when the target cannot be reached any more', () => {
    const sunday = new Date(2026, 11, 20, 9, 0);
    const r = byId(recommend(quiet({ sessions: [session('2026-12-15T19:00')], profile: { ...PROFILE, weeklyTarget: 3 } }), sunday), 'consistency:weekly-target');
    expect(r).toMatchObject({ title: 'Plan 3 sessions for next week', n: 1, priority: 20 });
    expect(r.title + r.why).not.toMatch(/this week to hit/);
    // already trained today, so today is used up
    const done = byId(recommend(quiet({ sessions: [session('2026-12-20T07:00')] }), sunday), 'consistency:weekly-target');
    expect(done.title).toBe('Plan 2 sessions for next week');
  });

  it('is silent when the target is met or there is no target', () => {
    expect(recommend(quiet(), NOW).some((r) => r.kind === 'consistency')).toBe(false);
    const noTarget = quiet({ sessions: [session(daysAgo(1))], profile: { ...PROFILE, weeklyTarget: 0 } });
    expect(recommend(noTarget, NOW).some((r) => r.kind === 'consistency')).toBe(false);
  });
});

describe('rule 9 — recovery', () => {
  const week = (intensities: number[]) => intensities.map((intensity, i) => session(daysAgo(i), { intensity }));

  it('observes a heavy week: 5+ sessions in 7 days at mean intensity 4+', () => {
    const r = byId(recommend(quiet({ sessions: week([5, 4, 4, 4, 4, 5]) }), NOW), 'recovery:load');
    expect(r).toMatchObject({ kind: 'recovery', n: 6, confidence: 'medium', title: 'Make the next session a light or drilling day' });
    expect(r.evidence).toBe('6 sessions in the last 7 days, mean intensity 4.3 out of 5.');
    expect(r.why).toMatch(/heavy week/);
    expect(r.why).toMatch(/not medical advice/);
  });

  it('does not fire below either threshold', () => {
    expect(recommend(quiet({ sessions: week([5, 5, 5, 5]) }), NOW).some((r) => r.kind === 'recovery')).toBe(false);
    expect(recommend(quiet({ sessions: week([4, 4, 4, 4, 3]) }), NOW).some((r) => r.kind === 'recovery')).toBe(false);
    const spread = [0, 2, 4, 8, 9].map((d) => session(daysAgo(d), { intensity: 5 })); // only 3 inside 7 days
    expect(recommend(quiet({ sessions: spread }), NOW).some((r) => r.kind === 'recovery')).toBe(false);
  });
});

describe('a day marked hurt or sick', () => {
  const off = (ago: number, reason: 'hurt' | 'sick' | 'rest' | 'busy' | 'skipped') => ({ id: isoDate(addDays(NOW, -ago)), reason, updatedAt: daysAgo(ago) });
  const training = /^(consistency|balance|recovery:load|defence|stuck|gap|quiet)/;

  it('replaces every card that asks for training with "get it checked"', () => {
    const before = recommend(busy(), NOW);
    expect(before.filter((r) => training.test(r.id)).length).toBeGreaterThan(3);
    for (const mark of [off(0, 'sick'), off(2, 'hurt'), off(COACH_THRESHOLDS.unwellDays, 'hurt')]) {
      const recs = recommend({ ...busy(), daysOff: [mark] }, NOW);
      expect(recs[0]).toMatchObject({ id: CHECK_FIRST_ID, title: 'Get it checked before you train', priority: 100 });
      expect(ids(recs).filter((id) => training.test(id))).toEqual([]);
      expect(ids(recs)).toContain('review-due'); // recall costs nothing on the mat
    }
  });

  it('also speaks when there is nothing else to say, and after a long break', () => {
    expect(ids(recommend(quiet({ daysOff: [off(1, 'hurt')] }), NOW))).toEqual([CHECK_FIRST_ID]);
    expect(ids(recommend(quiet({ sessions: [session(daysAgo(30))], daysOff: [off(1, 'sick')] }), NOW))).not.toContain('consistency:return');
  });

  it('ignores old marks, future marks and other reasons', () => {
    const plain = ids(recommend(busy(), NOW));
    for (const mark of [off(COACH_THRESHOLDS.unwellDays + 1, 'hurt'), off(-1, 'sick'), off(0, 'rest'), off(1, 'busy'), off(2, 'skipped')]) {
      expect(ids(recommend({ ...busy(), daysOff: [mark] }, NOW))).toEqual(plain);
    }
  });
});

describe('rule 10 — competition', () => {
  it('builds a three-item checklist for a planned tournament within 42 days', () => {
    const recs = recommend(quiet({ tournaments: [tournament(20)] }), NOW).filter((r) => r.kind === 'competition');
    expect(ids(recs)).toEqual(['competition:tour-1:game-plan', 'competition:tour-1:simulator', 'competition:tour-1:ruleset']);
    for (const r of recs) {
      expect(r).toMatchObject({ n: 1, confidence: 'high', basis: 'record' });
      expect(r.evidence).toContain('Winter Open is in 20 days (Jan 6, 2027), under IBJJF rules, gi.');
    }
    expect(byId(recs, 'competition:tour-1:game-plan').title).toBe('Build a game plan for Winter Open');
    expect(byId(recs, 'competition:tour-1:game-plan').evidence).toContain('No game plan is linked.');
    expect(recs.map((r) => r.action?.route)).toEqual(['/game', '/compete/sim', '/compete/rules/ibjjf']);
  });

  it('scales priority and wording with the days remaining', () => {
    const at = (days: number, over: Partial<Tournament> = {}) => recommend(quiet({ tournaments: [tournament(days, over)] }), NOW).filter((r) => r.kind === 'competition');
    const far = at(40);
    const near = at(3, { gamePlanId: 'gp-1' });
    expect(ids(far)[0]).toBe('competition:tour-1:ruleset'); // rules first when it is far out
    expect(ids(near)[0]).toBe('competition:tour-1:game-plan');
    expect(Math.min(...near.map((r) => r.priority))).toBeGreaterThan(Math.max(...far.map((r) => r.priority)));
    expect(byId(near, 'competition:tour-1:game-plan').title).toBe('Confirm your game plan for Winter Open');
    expect(byId(near, 'competition:tour-1:ruleset').title).toBe('Re-check the ruleset for Winter Open');
    expect(byId(at(0), 'competition:tour-1:ruleset').evidence).toContain('Winter Open is today');
    expect(byId(at(1), 'competition:tour-1:ruleset').evidence).toContain('is in 1 day (');
  });

  it('ignores tournaments that are too far off, past, done or withdrawn', () => {
    const none = (t: Tournament) => expect(recommend(quiet({ tournaments: [t] }), NOW).some((r) => r.kind === 'competition')).toBe(false);
    none(tournament(COACH_THRESHOLDS.competitionWindowDays + 1));
    none(tournament(-1));
    none(tournament(10, { status: 'done' }));
    none(tournament(10, { status: 'withdrawn' }));
    expect(recommend(quiet({ tournaments: [tournament(COACH_THRESHOLDS.competitionWindowDays)] }), NOW).filter((r) => r.kind === 'competition')).toHaveLength(3);
  });
});

// ------------------------------------------------------------------------------------------------
// Cross-cutting honesty checks on a log that triggers as many rules as possible

function busy(): CoachInput {
  const heavy = [0, 1, 2, 3, 4, 5].map((d) =>
    session(daysAgo(d), { attire: 'nogi', intensity: 5, positions: ['closed-guard'], techniques: [st('triangle', 'got-caught', 2), st('kimura', 'got-caught')] }),
  );
  const older = [9, 11, 13, 16, 18, 20].map((d) => session(daysAgo(d), { attire: 'nogi', positions: ['closed-guard'], techniques: [st('armbar', 'hit')] }));
  return {
    profile: { ...PROFILE, rank: { system: 'adult', belt: 'blue', stripes: 1 }, competes: true, weeklyTarget: 9 },
    sessions: [...heavy, ...older],
    progress: [
      prog('hip-escape', 'drilling', { due: dueOn(-4) }), prog('bridge', 'introduced', { due: dueOn(-1) }), prog('upa-escape', 'introduced'), prog('elbow-knee-escape', 'introduced'),
      prog('armbar', 'live', { inGame: true }), prog('closed-guard-posture', 'drilling'),
    ],
    reviews: [{ id: 'r1', techniqueId: 'hip-escape', date: daysAgo(1), grade: 'hard', source: 'recall' }],
    techniques: TECHNIQUES,
    curriculum: [{ ...STAGE, id: 'adult:blue:1', belt: 'blue', stripe: 1, title: 'Blue belt, 1 stripe', items: [{ id: 'b1', techniqueId: 'triangle', origin: 'suggested' }, { id: 'b2', techniqueId: 'kimura', origin: 'suggested' }] }],
    marks: [],
    tournaments: [tournament(10)],
  };
}

describe('every recommendation', () => {
  const recs = recommend(busy(), NOW);

  it('covers every kind except getting-started in the busy fixture', () => {
    expect([...new Set(recs.map((r) => r.kind))].sort()).toEqual(['balance', 'chain', 'competition', 'consistency', 'curriculum', 'recovery', 'review', 'weakness']);
    expect([...new Set(recs.map((r) => r.ruleId))].sort()).toEqual(RULES.map((r) => r.id).filter((id) => id !== 'getting-started').sort());
  });

  it('has a title, a why, evidence and a sane n, priority and confidence', () => {
    const ruleIds = new Set(RULES.map((r) => r.id));
    for (const r of recs) {
      expect(r.title.trim().length, r.id).toBeGreaterThan(0);
      expect(r.why.trim().length, r.id).toBeGreaterThan(20);
      expect(r.evidence.trim().length, r.id).toBeGreaterThan(10);
      expect(r.evidence, r.id).toMatch(/\d/); // evidence always carries a number
      expect(Number.isInteger(r.n) && r.n >= 0, r.id).toBe(true);
      expect(Number.isInteger(r.priority) && r.priority >= 0 && r.priority <= 100, r.id).toBe(true);
      expect(ruleIds.has(r.ruleId), r.id).toBe(true);
      expect(r.confidence, r.id).toBe(r.basis === 'record' ? 'high' : confidenceFromN(r.n));
      expect(r.evidence.startsWith('Early signal'), r.id).toBe(r.basis === 'sample' && r.confidence === 'low');
      if (r.action) expect(r.action.route, r.id).toMatch(/^\/[a-z]/);
      for (const id of r.techniqueIds ?? []) expect(TECHNIQUES.some((t) => t.id === id), `${r.id} → ${id}`).toBe(true);
    }
  });

  it('gives its reason in one short plain sentence, with no scheduler jargon', () => {
    const all = [...recs, ...recommend(quiet({ sessions: [], progress: [] }), NOW), ...recommend(quiet({ sessions: [session(daysAgo(15))] }), NOW), ...recommend(quiet({ daysOff: [{ id: isoDate(NOW), reason: 'hurt', updatedAt: daysAgo(0) }] }), NOW)];
    for (const r of all) {
      expect(r.why.match(/[.!?](\s|$)/g), `${r.id}: ${r.why}`).toHaveLength(1);
      expect(r.why.length, `${r.id}: ${r.why}`).toBeLessThanOrEqual(170);
      expect(r.why, r.id).not.toMatch(/SM-2|spaced|encyclopedia/i);
    }
    for (const rule of RULES) expect(rule.description, rule.id).not.toMatch(/SM-2/);
  });

  it('is sorted by priority with unique ids, and is deterministic', () => {
    expect(new Set(ids(recs)).size).toBe(recs.length);
    for (let i = 1; i < recs.length; i++) expect(recs[i - 1].priority).toBeGreaterThanOrEqual(recs[i].priority);
    expect(recommend(busy(), NOW).map((r) => [r.id, r.priority, r.evidence])).toEqual(recs.map((r) => [r.id, r.priority, r.evidence]));
  });

  it('keeps n consistent with the fixture', () => {
    expect(byId(recs, 'review-due').n).toBe(2);
    expect(byId(recs, 'defence:triangle').n).toBe(12); // 6 sessions × 2
    expect(byId(recs, 'defence:triangle').confidence).toBe('high');
    expect(byId(recs, 'defence:kimura').n).toBe(6);
    expect(byId(recs, 'recovery:load').n).toBe(6);
    expect(byId(recs, 'balance:attire').n).toBe(12);
    expect(byId(recs, 'balance:takedown').n).toBe(12);
    expect(byId(recs, 'balance:positions').n).toBe(12);
    expect(byId(recs, 'chain:armbar').n).toBe(1);
    expect(byId(recs, 'curriculum:triangle').n).toBe(2);
    expect(byId(recs, 'consistency:weekly-target').n).toBe(4); // Mon–Thu this week
  });

  it('never talks about belts or stripes being due, deserved or achieved', () => {
    const banned = /ready for|ready to (?:be|get|test|grade)|\bearn(?:ed|s|ing)?\b|deserv|promot|eligible|qualif(?:y|ied) for|next belt|next stripe/i;
    const all = [...recs, ...recommend(quiet({ sessions: [], progress: [] }), NOW), ...recommend(quiet({ sessions: [session(daysAgo(15))] }), NOW)];
    expect(all.length).toBeGreaterThan(recs.length);
    for (const r of all) {
      for (const text of [r.title, r.why, r.evidence, r.action?.label ?? '']) expect(text, r.id).not.toMatch(banned);
    }
    for (const rule of RULES) expect(rule.description, rule.id).not.toMatch(banned);
  });
});
