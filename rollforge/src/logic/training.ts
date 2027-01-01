// What to do with what you recorded: one focus, what to read before class, what to note after it, this week's aim,
// what has gone quiet, where you struggle and what to ask. Fixed rules over your own log, never an instructor's judgment,
// never anything about rank. Everything carries the count it rests on.
import { POSITION_LABEL, type PositionId, type Proficiency, type Session, type StudyNote, type Technique } from '../data/types';
import { problemById, type ProblemId } from '../data/problems';
import { demoForTechnique } from '../demos';
import { isMatSession, LOW_DATA_MIN_SESSIONS, outcomeByTechnique, positionStruggles, sessionsInLastDays, sortedSessions } from './analytics';
import { CHECK_FIRST_ID, confidenceFromN, dueForReview, recommend, type CoachInput, type Confidence, type Recommendation } from './coach';
import { dayDiff, dayLabel, parseDate, startOfWeek } from './dates';
import { problemEvidence, problemPlan, problemsInSession, rankProblems, type ProblemEvidence } from './problems';
import { instructorQuestions, resurface, type Resurfaced } from './studyNotes';
import { suggestGate } from './youth';

export interface TrainingInput extends CoachInput { notes: StudyNote[] }

/** How many of your latest mat sessions "lately" means. */
export const FOCUS_WINDOW = 6;
/** Something is worth a focus once it shows up in this many of them. */
export const REPEATED = 2;
/** "What I want to work on next" stops being today's focus after this long. */
export const STATED_DAYS = 30;
export const FORGOTTEN_AFTER_DAYS = 45;
export const ANALYSIS_DAYS = 90;
export const FREQUENCY_WEEKS = 4;
export const STUDY_NOTICE = 'The app is a study aid. Drilling with a partner is what builds the skill.';

export interface TechniqueRef { id: string; name: string; demoId?: string }
export interface Focus {
  /** a tournament that is close, said beside the focus */
  event?: string;
  source: 'stated' | 'problem' | 'position' | 'coach';
  title: string;
  why: string;
  /** the count behind it */
  evidence: string;
  /** sample size */
  n: number;
  confidence: Confidence;
  /** the first one is the one to open */
  techniques: TechniqueRef[];
  problemId?: ProblemId;
  position?: PositionId;
  route?: string;
  /** what the button that follows `route` says */
  routeLabel?: string;
}

const s_ = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function tools(input: TrainingInput) {
  const byId = new Map(input.techniques.map((t) => [t.id, t]));
  const gate = suggestGate(input.profile.rank, input.curriculum);
  const ref = (t: Technique): TechniqueRef => {
    const demoId = demoForTechnique(t.id)?.id;
    return { id: t.id, name: t.name, ...(demoId ? { demoId } : {}) };
  };
  /** records only for ids that exist and may be suggested at this rank */
  const refs = (ids: string[], limit = 3): TechniqueRef[] => [...new Set(ids)].flatMap((id) => { const t = byId.get(id); return t && gate(t) ? [ref(t)] : []; }).slice(0, limit);
  return { byId, gate, refs, name: (id: string) => byId.get(id)?.name ?? id };
}

const matSessions = (sessions: Session[], now: Date) => sortedSessions(sessionsInLastDays(sessions, now, ANALYSIS_DAYS)).filter(isMatSession);

/** Coach cards that are jobs in the app (plan, set up, read rules, count sessions), not something to do on the mat. */
const APP_CHORES = new Set(['getting-started:first-session', 'getting-started:rate-known', 'balance:attire', 'consistency:weekly-target']);
const onTheMat = (r: Recommendation) => r.ruleId !== 'competition' && !APP_CHORES.has(r.id);

/** Where the drill of last resort comes from, in this order. */
const FUNDAMENTALS: Technique['category'][] = ['movement', 'escape', 'position'];

/**
 * One thing to work on today, and up to two more in case that one does not fit the class. Always something to do on the
 * mat (a technique, a drill or a review). What you wrote down comes before anything worked out from counts.
 */
export function todaysFocus(input: TrainingInput, now: Date): { focus: Focus; also: Focus[] } {
  const { refs, gate } = tools(input);
  const recent = matSessions(input.sessions, now);
  const lately = recent.slice(-FOCUS_WINDOW);
  const found: Focus[] = [];
  const recs = recommend(input, now);
  const fromCoach = (r: Recommendation): Focus => ({
    source: 'coach', title: r.title, why: r.why, evidence: r.evidence, n: r.n, confidence: r.confidence,
    techniques: refs(r.techniqueIds ?? []),
    ...(r.action && r.action.route !== '/train/log' ? { route: r.action.route, routeLabel: r.action.label } : {}),
  });

  // hurt or sick: getting it checked comes before anything to train, and only recall is offered beside it
  const check = recs.find((r) => r.id === CHECK_FIRST_ID);
  if (check) return { focus: fromCoach(check), also: recs.filter((r) => r.id === 'review-due').map(fromCoach) };

  const last = recent.at(-1);
  const fresh = !!last && dayDiff(parseDate(last.date), now) <= STATED_DAYS;
  const own = (title: string, why: string, techniques: TechniqueRef[]): Focus => ({
    source: 'stated', title, why, evidence: `From your own entry, ${dayLabel(parseDate(last!.date), now)}.`, n: 1, confidence: 'high', techniques,
  });
  if (last && fresh && (last.next?.trim() || last.nextTechniqueIds?.length)) {
    const techniques = refs(last.nextTechniqueIds ?? []);
    const words = last.next?.trim() || techniques.map((t) => t.name).join(', ');
    if (words) found.push(own('What you said you would work on', words, techniques));
  }

  const problems = lately.length
    ? rankProblems(lately, input.techniques, now, ANALYSIS_DAYS).filter((e) => e.sessions >= REPEATED)
    : [];
  const covered = new Set<PositionId>();
  for (const e of problems.slice(0, 2)) {
    const plan = problemPlan(e.problemId, { rank: input.profile.rank, sessions: input.sessions, progress: input.progress, techniques: input.techniques, curriculum: input.curriculum, now });
    covered.add(plan.problem.explore.position);
    found.push({
      source: 'problem', problemId: e.problemId, position: plan.problem.explore.position,
      title: `Work on: ${plan.problem.short.toLowerCase()}`,
      why: plan.steps.find((x) => x.when === 'now')?.text ?? plan.problem.drill,
      evidence: `Seen in ${e.sessions} of your last ${s_(lately.length, 'mat session')}.`,
      n: lately.length, confidence: confidenceFromN(lately.length),
      techniques: refs([...(plan.focus ? [plan.focus.id] : []), ...plan.techniques.map((t) => t.id)]),
    });
  }

  for (const row of positionStruggles(lately)) {
    if (row.stuck === 0 || covered.has(row.position)) continue;
    const times = lately.filter((s) => s.positionOutcomes?.some((o) => o.position === row.position && o.outcome === 'stuck')).length;
    if (times < REPEATED) continue;
    const label = POSITION_LABEL[row.position].toLowerCase();
    const from = input.techniques.filter((t) => t.position === row.position && (t.category === 'escape' || t.category === 'defense'));
    found.push({
      source: 'position', position: row.position, title: `Work on getting out of ${label}`,
      why: 'Start some rounds there and work one way out.',
      evidence: `Stuck there in ${times} of your last ${s_(lately.length, 'mat session')}.`,
      n: lately.length, confidence: confidenceFromN(lately.length), techniques: refs(from.sort((a, b) => a.difficulty - b.difficulty).map((t) => t.id)),
    });
  }

  // what you said you struggled with comes before a review or any other suggestion
  if (last && fresh && last.struggles?.trim() && !found.some((f) => f.source === 'stated')) {
    found.push(own('What you struggled with last time', last.struggles.trim(), []));
  }

  found.push(...recs.filter(onTheMat).slice(0, Math.max(0, 3 - found.length)).map(fromCoach));

  if (!found.length) {
    // nothing points anywhere: a basic movement is still worth drilling, and saying why claims no more than that
    const basic = input.techniques
      .filter((t) => t.level === 'white' && FUNDAMENTALS.includes(t.category) && gate(t))
      .sort((a, b) => FUNDAMENTALS.indexOf(a.category) - FUNDAMENTALS.indexOf(b.category) || a.difficulty - b.difficulty || a.id.localeCompare(b.id))[0];
    found.push({
      source: 'coach', title: basic ? `Drill a fundamental: ${basic.name}` : 'Drill one movement you already know',
      why: 'A few clean reps of a basic movement are always worth it.',
      evidence: `${s_(recent.length, 'mat session')} logged in the last ${ANALYSIS_DAYS} days.`, n: recent.length, confidence: confidenceFromN(recent.length),
      techniques: basic ? refs([basic.id]) : [],
    });
  }
  // a tournament within four weeks is said with whatever the focus is: it is why the work matters now
  const next = input.tournaments
    .filter((t) => t.status === 'planned')
    .map((t) => ({ name: t.name, days: dayDiff(now, parseDate(t.date)) }))
    .filter((t) => t.days >= 0 && t.days <= 28)
    .sort((a, b) => a.days - b.days)[0];
  const focus = next ? { ...found[0], event: `${next.name} is ${next.days === 0 ? 'today' : `in ${s_(next.days, 'day')}`}.` } : found[0];
  return { focus, also: found.slice(1, 3) };
}

// ------------------------------------------------------------------------------------------------
// Before class

/**
 * The technique the main button opens. Only ever one that belongs to today's focus: a due technique that has nothing to do
 * with it stays in its own list further down.
 */
export function techniqueToOpen(focus: Pick<Focus, 'techniques'>): TechniqueRef | undefined {
  return focus.techniques.find((t) => t.demoId) ?? focus.techniques[0];
}

export interface BeforeClass {
  focus: Focus;
  daysSinceLast: number | null;
  lastSession?: {
    id: string; date: string; wins?: string; struggles?: string; next?: string;
    problems: { id: string; short: string }[]; stuck: PositionId[]; caughtBy: TechniqueRef[];
  };
  due: { items: TechniqueRef[]; total: number };
  notes: { items: Resurfaced[]; waiting: number };
  questions: StudyNote[];
  /** one technique to look at before going in */
  technique?: TechniqueRef;
  notice: string;
}

export function beforeClass(input: TrainingInput, now: Date): BeforeClass {
  const { refs, gate } = tools(input);
  const { focus } = todaysFocus(input, now);
  const last = sortedSessions(input.sessions).filter((s) => isMatSession(s) && parseDate(s.date).getTime() <= now.getTime()).at(-1);
  const due = dueForReview(input.progress, input.techniques, gate, now);
  const dueRefs = refs(due.map((p) => p.techniqueId));
  const notes = resurface({
    notes: input.notes, sessions: input.sessions, techniques: input.techniques, now,
    next: {
      techniqueIds: focus.techniques.map((t) => t.id), ...(focus.position ? { positions: [focus.position] } : {}),
      ...(focus.problemId ? { problemIds: [focus.problemId] } : {}), ...(last?.planId ? { planId: last.planId } : {}),
    },
  });
  const technique = techniqueToOpen(focus);
  return {
    focus,
    daysSinceLast: last ? Math.max(0, dayDiff(parseDate(last.date), now)) : null,
    ...(last ? {
      lastSession: {
        id: last.id, date: last.date,
        ...(last.wins ? { wins: last.wins } : {}), ...(last.struggles ? { struggles: last.struggles } : {}), ...(last.next ? { next: last.next } : {}),
        problems: (last.problems ?? []).flatMap((id) => { const p = problemById(id); return p ? [{ id: p.id, short: p.short }] : []; }),
        stuck: [...new Set((last.positionOutcomes ?? []).filter((o) => o.outcome === 'stuck').map((o) => o.position))],
        caughtBy: last.techniques.filter((t) => t.outcome === 'got-caught').flatMap((t) => { const x = input.techniques.find((y) => y.id === t.techniqueId); return x ? [{ id: x.id, name: x.name }] : []; }),
      },
    } : {}),
    due: { items: dueRefs, total: due.length },
    notes: { items: notes.items.slice(0, 5), waiting: notes.waiting + Math.max(0, notes.items.length - 5) },
    questions: instructorQuestions(input.notes).open,
    ...(technique ? { technique } : {}),
    notice: STUDY_NOTICE,
  };
}

// ------------------------------------------------------------------------------------------------
// After class

export interface AfterPrompt {
  kind: 'tried' | 'ask' | 'review' | 'went-wrong' | 'next';
  text: string;
  techniqueId?: string;
  noteId?: string;
}

/** At most four short questions about the session just logged. Nothing that the entry already answers. */
export function afterClass(input: TrainingInput, session: Session, now: Date): { prompts: AfterPrompt[]; notice: string } {
  const { refs, gate, byId } = tools(input);
  const earlier = input.sessions.filter((s) => s.id !== session.id && s.date <= session.date);
  const prompts: AfterPrompt[] = [];

  if (earlier.length) {
    const { focus } = todaysFocus({ ...input, sessions: earlier }, parseDate(session.date));
    const done = new Set(session.techniques.map((t) => t.techniqueId));
    if (focus.source !== 'coach' && focus.techniques.length && !focus.techniques.some((t) => done.has(t.id))) {
      prompts.push({ kind: 'tried', text: `Did you try ${focus.techniques[0].name}?`, techniqueId: focus.techniques[0].id });
    }
  }
  for (const q of instructorQuestions(input.notes).open.slice(0, 1)) prompts.push({ kind: 'ask', text: `Did you ask: “${q.text}”`, noteId: q.id });
  const caught = refs(session.techniques.filter((t) => t.outcome === 'got-caught').map((t) => t.techniqueId), 1)[0];
  if (caught && gate(byId.get(caught.id)!)) prompts.push({ kind: 'review', text: `You were caught with ${caught.name}. Add it to your review queue?`, techniqueId: caught.id });
  const wrong = !!(session.struggles?.trim() || session.problems?.length || session.positionOutcomes?.some((o) => o.outcome === 'stuck'));
  if (!wrong) prompts.push({ kind: 'went-wrong', text: 'Did anything go wrong? Pick it, so it can be reviewed.' });
  if (!session.next?.trim() && !session.nextTechniqueIds?.length) prompts.push({ kind: 'next', text: 'What will you work on next time?' });
  return { prompts: prompts.slice(0, 4), notice: STUDY_NOTICE };
}

// ------------------------------------------------------------------------------------------------
// This week

export interface WeeklyObjective {
  focus: Focus;
  title: string;
  target: number;
  done: number;
  sessionsThisWeek: number;
  evidence: string;
}

/** One aim for the week, chosen from what was known when it started so that it does not change under your feet. */
export function weeklyObjective(input: TrainingInput, now: Date): WeeklyObjective {
  const start = startOfWeek(now);
  const week = sortedSessions(input.sessions).filter((s) => isMatSession(s) && parseDate(s.date).getTime() >= start.getTime() && parseDate(s.date).getTime() <= now.getTime() + 86_400_000);
  const target = Math.max(1, input.profile.weeklyTarget);
  if (recommend(input, now).some((r) => r.id === CHECK_FIRST_ID)) {
    const { focus } = todaysFocus(input, now);
    return { focus, target, done: week.length, sessionsThisWeek: week.length, title: focus.title, evidence: 'Your weekly target waits while you are hurt or sick.' };
  }
  const before = input.sessions.filter((s) => parseDate(s.date).getTime() < start.getTime());
  let { focus } = todaysFocus({ ...input, sessions: before }, start);
  if (focus.source === 'coach') focus = todaysFocus(input, now).focus;
  const ids = new Set(focus.techniques.map((t) => t.id));
  // words with no technique, position or problem attached cannot be matched against a session, so they are not counted
  const about = ids.size > 0 || !!focus.problemId || !!focus.position;
  // with techniques to work on, only a session that records one counts: getting caught there again is not working on it
  const touches = (s: Session) =>
    ids.size > 0
      ? s.techniques.some((t) => ids.has(t.techniqueId))
      : (!!focus.problemId && problemsInSession(s, input.techniques).includes(focus.problemId)) ||
        (!!focus.position && s.positions.includes(focus.position));
  const done = about ? week.filter(touches).length : week.length;
  return {
    focus, target, done, sessionsThisWeek: week.length,
    title: !about ? `Log ${s_(target, 'mat session')} this week`
      : focus.source === 'stated' ? 'Work on what you wrote down, in every session this week'
        : `${focus.title}, in every session this week`,
    evidence: about
      ? `${done} of your ${s_(week.length, 'mat session')} this week included it. Your weekly target is ${target}.`
      : `${done} of ${target} logged so far this week.`,
  };
}

// ------------------------------------------------------------------------------------------------
// Gone quiet

export interface Forgotten { id: string; name: string; state: Proficiency; lastSeen: string; daysSince: number; demoId?: string }

/** Techniques you rated drilling or better that have not appeared in a session or a review for a while. */
export function forgottenTechniques(input: TrainingInput, now: Date, days = FORGOTTEN_AFTER_DAYS): { items: Forgotten[]; total: number; checked: number; days: number } {
  const { gate, byId } = tools(input);
  const seen = new Map<string, string>();
  const see = (id: string, date: string) => { if (date > (seen.get(id) ?? '')) seen.set(id, date); };
  for (const s of input.sessions) for (const t of s.techniques) see(t.techniqueId, s.date);
  for (const r of input.reviews) see(r.techniqueId, r.date);
  const dated = input.progress.filter((p) => p.state !== 'unseen' && p.state !== 'introduced' && seen.has(p.techniqueId) && byId.has(p.techniqueId));
  const items = dated
    .flatMap((p): Forgotten[] => {
      const t = byId.get(p.techniqueId)!;
      const lastSeen = seen.get(t.id)!;
      const daysSince = dayDiff(parseDate(lastSeen), now);
      const demoId = demoForTechnique(t.id)?.id;
      return gate(t) && daysSince >= days ? [{ id: t.id, name: t.name, state: p.state, lastSeen, daysSince, ...(demoId ? { demoId } : {}) }] : [];
    })
    .sort((a, b) => b.daysSince - a.daysSince || a.id.localeCompare(b.id));
  return { items, total: items.length, checked: dated.length, days };
}

// ------------------------------------------------------------------------------------------------
// Where you struggle

export interface WeaknessAnalysis {
  /** mat sessions in the window */
  n: number;
  windowDays: number;
  /** false until there are LOW_DATA_MIN_SESSIONS: show the counts, but do not call anything a weakness */
  enough: boolean;
  confidence: Confidence;
  positions: { position: PositionId; stuck: number; escaped: number; sessions: number }[];
  caughtBy: { id: string; name: string; count: number }[];
  unfinished: { id: string; name: string; attempted: number; hit: number }[];
  worked: { id: string; name: string; count: number }[];
  /** positions that come up most in your log */
  often: { position: PositionId; sessions: number }[];
  problems: ProblemEvidence[];
  /** techniques you rate as needing review */
  shaky: TechniqueRef[];
  frequency: { sessions: number; weeks: number; perWeek: number; target: number };
}

export function weaknessAnalysis(input: TrainingInput, now: Date): WeaknessAnalysis {
  const { name, byId, refs } = tools(input);
  const recent = matSessions(input.sessions, now);
  const outcomes = Object.entries(outcomeByTechnique(recent).byTechnique).filter(([id]) => byId.has(id));
  const often = new Map<PositionId, number>();
  for (const s of recent) for (const p of new Set(s.positions)) often.set(p, (often.get(p) ?? 0) + 1);
  const top = (key: 'hit' | 'got-caught') => outcomes.filter(([, c]) => c[key] > 0)
    .map(([id, c]) => ({ id, name: name(id), count: c[key] })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)).slice(0, 5);
  const month = sessionsInLastDays(input.sessions, now, FREQUENCY_WEEKS * 7).filter(isMatSession).length;
  return {
    n: recent.length, windowDays: ANALYSIS_DAYS, enough: recent.length >= LOW_DATA_MIN_SESSIONS, confidence: confidenceFromN(recent.length),
    positions: positionStruggles(recent).filter((r) => r.stuck > 0).map(({ position, stuck, escaped, sessions }) => ({ position, stuck, escaped, sessions })),
    caughtBy: top('got-caught'),
    unfinished: outcomes.filter(([, c]) => c.attempted > c.hit)
      .map(([id, c]) => ({ id, name: name(id), attempted: c.attempted, hit: c.hit })).sort((a, b) => b.attempted - b.hit - (a.attempted - a.hit) || a.id.localeCompare(b.id)).slice(0, 5),
    worked: top('hit'),
    often: [...often].map(([position, sessions]) => ({ position, sessions })).sort((a, b) => b.sessions - a.sessions || a.position.localeCompare(b.position)).slice(0, 3),
    problems: rankProblems(input.sessions, input.techniques, now).filter((e) => e.sessions > 0),
    shaky: refs(input.progress.filter((p) => p.state === 'needs-review').map((p) => p.techniqueId), 5),
    frequency: { sessions: month, weeks: FREQUENCY_WEEKS, perWeek: Math.round((month / FREQUENCY_WEEKS) * 10) / 10, target: input.profile.weeklyTarget },
  };
}

// ------------------------------------------------------------------------------------------------
// Questions for the instructor

export interface SuggestedQuestion {
  text: string;
  why: string;
  /** set when it is a question you wrote yourself */
  noteId?: string;
  problemId?: ProblemId;
  techniqueId?: string;
}

export function suggestedQuestions(input: TrainingInput, now: Date, limit = 5): SuggestedQuestion[] {
  const { name, byId } = tools(input);
  const recent = matSessions(input.sessions, now);
  const own: SuggestedQuestion[] = instructorQuestions(input.notes).open.map((n) => ({ text: n.text, why: 'You wrote this down.', noteId: n.id }));
  const fromLog: SuggestedQuestion[] = [];
  const covered = new Set<PositionId>();
  const problems = rankProblems(input.sessions, input.techniques, now).filter((e) => e.sessions >= REPEATED);
  for (const e of problems.slice(0, 2)) {
    const p = problemById(e.problemId)!;
    const evidence = problemEvidence(e.problemId, input.sessions, input.techniques, now);
    covered.add(p.explore.position);
    fromLog.push({ text: p.questions[0], why: `${p.short}: seen in ${evidence.sessions} of your ${s_(evidence.of, 'mat session')} in the last ${evidence.windowDays} days.`, problemId: e.problemId });
  }
  const caught = Object.entries(outcomeByTechnique(recent).byTechnique)
    .filter(([id, c]) => byId.has(id) && c['got-caught'] >= REPEATED)
    .sort((a, b) => b[1]['got-caught'] - a[1]['got-caught'] || a[0].localeCompare(b[0]));
  for (const [id, c] of caught.slice(0, 2)) {
    fromLog.push({ text: `What should I notice earlier when someone is setting up the ${name(id).toLowerCase()}?`, why: `Caught ${c['got-caught']} times in the last ${ANALYSIS_DAYS} days.`, techniqueId: id });
  }
  for (const r of positionStruggles(recent).filter((x) => x.stuck >= REPEATED && !covered.has(x.position)).slice(0, 1)) {
    const label = POSITION_LABEL[r.position].toLowerCase();
    fromLog.push({ text: `What should I do first when I get stuck in ${label}?`, why: `Stuck there ${r.stuck} times in the last ${ANALYSIS_DAYS} days.` });
  }
  return [...own, ...fromLog].slice(0, limit);
}
