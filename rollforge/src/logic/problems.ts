// "What went wrong": what the journal shows about each problem, and a short plan for one of them.
//
// Evidence is only what the user recorded: the problem picked on a session, "stuck in" positions, "got caught"
// outcomes, sweeps attempted without landing, and the words typed under "struggled with". Nothing is inferred
// about a partner, and every count comes with the number of sessions it was counted from.
import type { CurriculumStage, Proficiency, Rank, Session, Technique, TechniqueProgress } from '../data/types';
import { POSITION_LABEL } from '../data/types';
import { PROBLEM_IDS, PROBLEM_NOTICE, problemById, type Problem, type ProblemId } from '../data/problems';
import { demoById, demoForTechnique } from '../demos';
import { isMatSession, sessionsInLastDays, sortedSessions } from './analytics';
import { dueQueue } from './srs';
import { isYouth, suggestGate, YOUTH_NOTE } from './youth';

export const PROBLEM_WINDOW_DAYS = 90;

export type EvidenceKind = 'picked' | 'stuck' | 'caught' | 'attempted' | 'wrote';
export interface EvidenceReason {
  kind: EvidenceKind;
  sessions: number;
  times: number;
  text: string;
}
export interface ProblemEvidence {
  problemId: ProblemId;
  /** mat sessions in the window that show it */
  sessions: number;
  /** mat sessions in the window: the sample size */
  of: number;
  windowDays: number;
  lastDate: string | null;
  reasons: EvidenceReason[];
  /** worth knowing, but not proof of this problem: never counted in `sessions` */
  related: EvidenceReason[];
}

// ------------------------------------------------------------------------------------------------
// Words typed under "struggled with". Narrow on purpose: a missed match costs less than a wrong one.

const gap = (n: number) => `[^.;,]{0,${n}}`;
const rx = (source: string) => new RegExp(source, 'i');
const ATTACK = String.raw`\b(?:submi\w+|subs?|armbar|arm bar|choke|kimura|americana|triangle|guillotine|attack\w*)\b`;
const LOST = String.raw`\b(?:lost|lose|losing|gave up)\b`;
const PLACE = String.raw`\b(?:position|mount|top|side control|the back)\b`;

const WORDS: Record<ProblemId, RegExp[]> = {
  'getting-mounted': [
    rx(String.raw`\b(?:got|get|gets|getting|been|being) mounted\b`),
    rx(String.raw`\bmount (?:escape|defen[cs]e)s?\b`),
    rx(String.raw`\b(?:stuck|under|out of|escap\w+)\b${gap(20)}\bmount\b`),
  ],
  'stuck-side-control': [
    rx(String.raw`\b(?:stuck|escap\w+|under|out of|crushed|pinned|flattened)\b${gap(30)}\bside[- ]?control\b`),
    rx(String.raw`\bside[- ]?control (?:escape|defen[cs]e)s?\b`),
  ],
  'guard-passed': [
    rx(String.raw`\b(?:got|get|gets|getting|been|being) passed\b`),
    rx(String.raw`\bguard\b${gap(15)}\bpassed\b`),
    rx(String.raw`\bpass(?:ed|ing|es)? my (?:\w+ )?guard\b`),
    rx(String.raw`\bguard retention\b`),
  ],
  'losing-back-control': [
    rx(String.raw`\b(?:lost|lose|losing|slipp?(?:ed|ing)? off|could(?:n't|n’t| not) (?:keep|hold)|can(?:'t|’t|not) (?:keep|hold))\b${gap(15)}\b(?:back control|(?:the|their|his|her) back)\b`),
  ],
  'unfinished-sweeps': [
    rx(String.raw`\b(?:could(?:n't|n’t| not)|can(?:'t|’t|not)|unable to|failed to|struggl\w+ (?:to|with)|finishing)\b${gap(25)}\bsweeps?\b`),
    rx(String.raw`\bsweeps?\b${gap(20)}\b(?:fail\w*|stall\w*|not (?:working|landing)|did(?:n't|n’t| not) (?:work|land))\b`),
  ],
  'under-heavier': [rx(String.raw`\b(?:heavier|bigger|larger)\b|\b(?:big|heavy) (?:guy|partner|opponent|person|people|one)s?\b`)],
  'no-grips': [rx(String.raw`\bgrip(?:s|ping|[- ]?fight\w*)?\b`)],
  'lost-position-attacking': [
    rx(String.raw`${ATTACK}${gap(30)}${LOST}${gap(20)}${PLACE}`),
    rx(String.raw`${LOST}${gap(20)}${PLACE}${gap(30)}${ATTACK}`),
  ],
};

/** Which problems a "struggled with" text names, in the order of the problem list. */
export function problemsWritten(text: string | undefined): ProblemId[] {
  const t = (text ?? '').trim();
  return t ? PROBLEM_IDS.filter((id) => WORDS[id].some((w) => w.test(t))) : [];
}

// ------------------------------------------------------------------------------------------------
// Evidence

const STUCK: Partial<Record<ProblemId, string>> = { 'getting-mounted': 'mount', 'stuck-side-control': 'side-control' };
/** techniques that, logged as "got caught", show the user was in this trouble */
const CAUGHT: Partial<Record<ProblemId, (t: Technique) => boolean>> = {
  'getting-mounted': (t) => (t.position === 'mount' && t.role === 'top') || t.id === 'side-control-to-mount',
  'stuck-side-control': (t) => t.position === 'side-control' && t.role === 'top',
  'guard-passed': (t) => t.category === 'pass',
};

interface Hit { kind: EvidenceKind; times: number; names: string[] }
const count = (c: number | undefined) => (c !== undefined && Number.isFinite(c) && c >= 1 ? Math.floor(c) : 1);

/** Attempts of a category that did not also land in the same session. */
function unfinished(s: Session, byId: Map<string, Technique>, category: Technique['category']): Hit | null {
  const landed = new Set(s.techniques.filter((t) => t.outcome === 'hit').map((t) => t.techniqueId));
  const rows = s.techniques.filter((t) => t.outcome === 'attempted' && !landed.has(t.techniqueId) && byId.get(t.techniqueId)?.category === category);
  return rows.length ? { kind: 'attempted', times: rows.reduce((n, t) => n + count(t.count), 0), names: rows.map((t) => byId.get(t.techniqueId)!.name) } : null;
}

function sessionHits(id: ProblemId, s: Session, byId: Map<string, Technique>): Hit[] {
  const out: Hit[] = [];
  if (s.problems?.includes(id)) out.push({ kind: 'picked', times: 1, names: [] });
  const stuck = (s.positionOutcomes ?? []).filter((o) => o.outcome === 'stuck' && o.position === STUCK[id]);
  if (stuck.length) out.push({ kind: 'stuck', times: stuck.reduce((n, o) => n + count(o.count), 0), names: [] });
  const by = CAUGHT[id];
  if (by) {
    const caught = s.techniques.filter((t) => t.outcome === 'got-caught' && byId.has(t.techniqueId) && by(byId.get(t.techniqueId)!));
    if (caught.length) out.push({ kind: 'caught', times: caught.reduce((n, t) => n + count(t.count), 0), names: caught.map((t) => byId.get(t.techniqueId)!.name) });
  }
  if (id === 'unfinished-sweeps') {
    const hit = unfinished(s, byId, 'sweep');
    if (hit) out.push(hit);
  }
  if (problemsWritten(s.struggles).includes(id)) out.push({ kind: 'wrote', times: 1, names: [] });
  return out;
}

/** Problems one session shows, for the after-class screen. */
export function problemsInSession(s: Session, techniques: Technique[]): ProblemId[] {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  return PROBLEM_IDS.filter((id) => sessionHits(id, s, byId).length > 0);
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function reasonText(id: ProblemId, kind: EvidenceKind, sessions: number, times: number, names: string[]): string {
  const where = plural(sessions, 'session');
  switch (kind) {
    case 'picked': return `You picked it in ${where}.`;
    case 'stuck': return `Logged as stuck in ${POSITION_LABEL[STUCK[id] as keyof typeof POSITION_LABEL].toLowerCase()} ${plural(times, 'time')} in ${where}.`;
    case 'caught': return `Got caught ${plural(times, 'time')} in ${where}: ${names.join(', ')}.`;
    case 'attempted': return `Attempted without landing it ${plural(times, 'time')} in ${where}: ${names.join(', ')}.`;
    case 'wrote': return `Written under "struggled with" in ${where}.`;
  }
}

const KINDS: EvidenceKind[] = ['picked', 'stuck', 'caught', 'attempted', 'wrote'];
function reasonsFrom(id: ProblemId, perSession: Hit[][]): EvidenceReason[] {
  return KINDS.flatMap((kind) => {
    const hits = perSession.flatMap((h) => h.filter((x) => x.kind === kind));
    if (!hits.length) return [];
    const times = hits.reduce((n, h) => n + h.times, 0);
    return [{ kind, sessions: hits.length, times, text: reasonText(id, kind, hits.length, times, [...new Set(hits.flatMap((h) => h.names))]) }];
  });
}

export function problemEvidence(problemId: ProblemId, sessions: Session[], techniques: Technique[], now: Date, windowDays = PROBLEM_WINDOW_DAYS): ProblemEvidence {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const recent = sortedSessions(sessionsInLastDays(sessions, now, windowDays)).filter(isMatSession);
  const direct = recent.map((s) => ({ s, hits: sessionHits(problemId, s, byId) })).filter((x) => x.hits.length);
  const related = problemId === 'lost-position-attacking' ? recent.flatMap((s) => unfinished(s, byId, 'submission') ?? []) : [];
  return {
    problemId, windowDays, of: recent.length, sessions: direct.length,
    lastDate: direct.length ? direct[direct.length - 1].s.date : null,
    reasons: reasonsFrom(problemId, direct.map((x) => x.hits)),
    related: related.length
      ? [{ kind: 'attempted', sessions: related.length, times: related.reduce((n, h) => n + h.times, 0), text: `Submissions attempted and not finished in ${plural(related.length, 'session')}. The log does not say whether position was lost.` }]
      : [],
  };
}

/** The line that goes under a problem: how often, out of how many. */
export function sampleLine(e: ProblemEvidence): string {
  if (e.of === 0) return `No mat sessions logged in the last ${e.windowDays} days.`;
  if (e.sessions === 0) return `Nothing logged about this in your ${plural(e.of, 'mat session')} in the last ${e.windowDays} days.`;
  return `Seen in ${e.sessions} of your ${plural(e.of, 'mat session')} in the last ${e.windowDays} days.`;
}

/** Every problem, the ones the journal shows most first; ties go to the most recent, then the order of the list. */
export function rankProblems(sessions: Session[], techniques: Technique[], now: Date, windowDays = PROBLEM_WINDOW_DAYS): ProblemEvidence[] {
  return PROBLEM_IDS.map((id) => problemEvidence(id, sessions, techniques, now, windowDays))
    .sort((a, b) => b.sessions - a.sessions || (b.lastDate ?? '').localeCompare(a.lastDate ?? '') || PROBLEM_IDS.indexOf(a.problemId) - PROBLEM_IDS.indexOf(b.problemId));
}

// ------------------------------------------------------------------------------------------------
// The plan for one problem

export interface PlanTechnique {
  id: string;
  name: string;
  why: string;
  state: Proficiency;
  due: boolean;
  /** absent means "No 3D animation yet" */
  demoId?: string;
}
export interface FromRecord { text: string; techniqueId?: string }
export type PlanWhen = 'now' | 'next-class' | 'ask' | 'after-class' | 'later';
export interface PlanStep { when: PlanWhen; text: string; techniqueId?: string }

export interface ProblemPlan {
  problem: Problem;
  evidence: ProblemEvidence;
  /** the one technique to start with; absent only when nothing may be suggested at this rank */
  focus?: PlanTechnique;
  techniques: PlanTechnique[];
  mistakes: FromRecord[];
  drills: FromRecord[];
  questions: string[];
  demoIds: string[];
  steps: PlanStep[];
  youthNote?: string;
  notice: string;
}

export interface ProblemInput {
  rank: Pick<Rank, 'system' | 'belt'>;
  sessions: Session[];
  progress: TechniqueProgress[];
  techniques: Technique[];
  curriculum: CurriculumStage[];
  now: Date;
  windowDays?: number;
}

/** How many of the listed techniques lend their mistakes and drills to the plan. */
const FROM_RECORDS = 3;

export function problemPlan(problemId: ProblemId, input: ProblemInput): ProblemPlan {
  const problem = problemById(problemId)!;
  const evidence = problemEvidence(problemId, input.sessions, input.techniques, input.now, input.windowDays);
  const gate = suggestGate(input.rank, input.curriculum);
  const byId = new Map(input.techniques.map((t) => [t.id, t]));
  const state = new Map(input.progress.map((p) => [p.techniqueId, p.state]));
  const due = new Set(dueQueue(input.progress, input.now).map((p) => p.techniqueId));

  const listed = problem.techniques.flatMap((x) => {
    const t = byId.get(x.id);
    return t && gate(t) ? [{ t, why: x.why }] : [];
  });
  const techniques: PlanTechnique[] = listed.map(({ t, why }) => {
    const demoId = demoForTechnique(t.id)?.id;
    return { id: t.id, name: t.name, why, state: state.get(t.id) ?? 'unseen', due: due.has(t.id), ...(demoId ? { demoId } : {}) };
  });
  const focus = techniques.find((t) => t.due || t.state === 'needs-review') ?? techniques.find((t) => t.state !== 'reliable') ?? techniques[0];
  const first = listed.slice(0, FROM_RECORDS);
  const questions = evidence.sessions
    ? [`I logged this in ${evidence.sessions} of my ${plural(evidence.of, 'mat session')} in the last ${evidence.windowDays} days. What is the first thing you would change?`, ...problem.questions]
    : problem.questions;
  // a demo that was taken out of the app (demos/index.ts) is not offered
  const demoIds = problem.demoIds.filter((d) => {
    const demo = demoById(d);
    if (!demo) return false;
    const shown = byId.get(demo.techniqueId ?? '');
    return !shown || gate(shown);
  });
  const steps: PlanStep[] = [
    ...(focus ? [{ when: 'now' as const, text: `Read ${focus.name}: the key details and the common mistakes.`, techniqueId: focus.id }] : []),
    { when: 'next-class', text: problem.drill, ...(focus ? { techniqueId: focus.id } : {}) },
    { when: 'ask', text: questions[0] },
    { when: 'after-class', text: 'Log the session and say whether it happened again.' },
    { when: 'later', text: 'Look at this again before your next class and decide whether to keep the same focus.' },
  ];

  return {
    problem, evidence, ...(focus ? { focus } : {}), techniques,
    mistakes: [...problem.mistakes.map((text) => ({ text })), ...first.flatMap(({ t }) => t.commonMistakes.slice(0, 2).map((text) => ({ text, techniqueId: t.id })))],
    drills: [{ text: problem.drill }, ...first.flatMap(({ t }) => (t.drills ?? []).slice(0, 1).map((text) => ({ text, techniqueId: t.id })))],
    questions, demoIds, steps,
    ...(isYouth(input.rank) ? { youthNote: YOUTH_NOTE } : {}),
    notice: PROBLEM_NOTICE,
  };
}
