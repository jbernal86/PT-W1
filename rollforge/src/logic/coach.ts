// The ROLLFORGE coach: a transparent, rules-based recommender.
//
// There is no model and no network here. Each rule below is a small pure function that looks at what the
// user logged and, if its condition holds, returns a recommendation with the rule in plain words (`why`),
// the numbers it used (`evidence`), the sample size (`n`) and a confidence level.
//
// Honesty rules every rule follows:
// - every number in `evidence` is computed from the input — nothing is invented or rounded up to sound better;
// - small samples say so (confidence 'low', evidence prefixed with "Early signal");
// - no rule ever says the user should be promoted or has reached a belt or stripe — that is the
//   instructor's decision, and the coach has no way of judging it.

import type {
  AdultBelt,
  CurriculumItem,
  CurriculumMark,
  CurriculumStage,
  PositionId,
  Proficiency,
  Profile,
  ReviewLog,
  Session,
  Technique,
  TechniqueCategory,
  TechniqueProgress,
  Tournament,
} from '../data/types';
import { CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL } from '../data/types';
import {
  LOW_COVERAGE_SHARE,
  attireSplit,
  beltLevel,
  categoryCoverage,
  feelTrend,
  focusCategoriesForBelt,
  intensityTrend,
  isAtOrBelowLevel,
  isMatSession,
  outcomeByTechnique,
  positionExposure,
  proficiencyBreakdown,
  sessionDate,
  sessionsInLastDays,
  sortedSessions,
  streaks,
  submissionBalance,
} from './analytics';
import { dayDiff, isValidDate, isoDate, parseDate, startOfWeek } from './dates';
import { daysOverdue, dueQueue, isAtLeast, proficiencyRank, retention } from './srs';

// ------------------------------------------------------------------------------------------------
// Public types

export type Confidence = 'low' | 'medium' | 'high';
export type RecommendationKind =
  | 'review'
  | 'curriculum'
  | 'weakness'
  | 'balance'
  | 'consistency'
  | 'chain'
  | 'competition'
  | 'recovery'
  | 'getting-started';

export interface Recommendation {
  /** stable rule id + subject, e.g. 'review-due', 'gap:escape', 'curriculum:hip-escape' */
  id: string;
  /** which entry of RULES produced it (for a "how the coach thinks" link) */
  ruleId: string;
  kind: RecommendationKind;
  /** 0–100, higher first */
  priority: number;
  /** short, imperative */
  title: string;
  /** the rule in plain words */
  why: string;
  /** the numbers behind it */
  evidence: string;
  confidence: Confidence;
  /** sample size the rule used */
  n: number;
  /**
   * 'record' = read straight off a stored record (a due date, a tournament date, an empty log): the
   * confidence is 'high' because nothing is inferred. 'sample' = inferred from a sample of sessions or
   * records: the confidence comes from `n` via CONFIDENCE_THRESHOLDS.
   */
  basis: 'record' | 'sample';
  techniqueIds?: string[];
  /** in-app route string */
  action?: { label: string; route: string };
}

export interface CoachInput {
  profile: Profile;
  sessions: Session[];
  progress: TechniqueProgress[];
  reviews: ReviewLog[];
  techniques: Technique[];
  curriculum: CurriculumStage[];
  marks: CurriculumMark[];
  tournaments: Tournament[];
}

export const COACH_DISCLAIMER =
  'The coach is a rules engine, not an AI and not an instructor. It works only from what you have logged in this app, so it cannot see ' +
  'what actually happened on the mat, and it is only as accurate as your log. Every suggestion shows the rule and the numbers behind it. ' +
  'It never judges belts or stripes — promotion is your instructor’s decision — and it does not give medical advice. ' +
  'It does not replace your instructor: when the two disagree, listen to your instructor.';

// ------------------------------------------------------------------------------------------------
// Thresholds (exported so the UI can show them and tests can pin them)

/** Sample size → confidence for 'sample' rules: n < 5 low, 5–11 medium, 12+ high. */
export const CONFIDENCE_THRESHOLDS = { medium: 5, high: 12 } as const;

export function confidenceFromN(n: number): Confidence {
  if (n >= CONFIDENCE_THRESHOLDS.high) return 'high';
  if (n >= CONFIDENCE_THRESHOLDS.medium) return 'medium';
  return 'low';
}

export const COACH_THRESHOLDS = {
  /** fewer techniques than this at 'introduced' or better → getting-started */
  gettingStartedMinIntroduced: 3,
  /** how many curriculum items / follow-ups / counters one recommendation lists */
  listSize: 3,
  defensiveGapWindowDays: 60,
  defensiveGapMinCaught: 2,
  /** a focus category is a gap below this share at 'drilling' or better */
  categoryGapShare: LOW_COVERAGE_SHARE,
  /** attire balance looks at the most recent N mat sessions and needs at least `attireMinSessions` of them */
  attireLookbackSessions: 20,
  attireMinSessions: 10,
  /** preference 'gi' or 'nogi': skewed when the preferred attire is under this share */
  attirePreferredMinShare: 0.3,
  /** preference 'both': skewed when either attire is under this share */
  attireBothMinShare: 0.2,
  takedownWindowDays: 30,
  positionLookbackSessions: 20,
  positionMinSessions: 8,
  /** one position holding at least this share of all position entries is "heavily one-sided" */
  positionDominantShare: 0.6,
  returnGapDays: 10,
  recoveryWindowDays: 7,
  recoveryMinSessions: 5,
  recoveryMinMeanIntensity: 4,
  competitionWindowDays: 42,
} as const;

const T = COACH_THRESHOLDS;

/**
 * In-app routes the coach links to (hash-router paths; see app/App.tsx, screens/Train.tsx and
 * screens/compete/Compete.tsx). One place to change them if the router changes.
 */
export const COACH_ROUTES = {
  log: '/train/log',
  review: '/train/review',
  curriculum: '/learn/curriculum',
  technique: (id: string) => `/learn/t/${id}`,
  competitionRules: (rulesetId: string) => `/compete/rules/${encodeURIComponent(rulesetId)}`,
  competitionSimulator: '/compete/sim',
  gamePlans: '/game',
} as const;

// ------------------------------------------------------------------------------------------------
// Shared context (built once per `recommend` call)

export interface RuleContext {
  input: CoachInput;
  now: Date;
  techniqueById: Map<string, Technique>;
  progressById: Map<string, TechniqueProgress>;
  /** dated today or earlier, oldest first */
  sessions: Session[];
  matSessions: Session[];
  /** adult-level equivalent of the profile rank, used to pick "at your level" material */
  level: AdultBelt;
  /** progress records at 'introduced' or better */
  introducedCount: number;
}

export function buildRuleContext(input: CoachInput, now: Date): RuleContext {
  const sessions = sortedSessions(input.sessions).filter((s) => dayDiff(sessionDate(s), now) >= 0);
  return {
    input,
    now,
    techniqueById: new Map(input.techniques.map((t) => [t.id, t])),
    progressById: new Map(input.progress.map((p) => [p.techniqueId, p])),
    sessions,
    matSessions: sessions.filter(isMatSession),
    level: beltLevel(input.profile.rank),
    introducedCount: input.progress.filter((p) => isAtLeast(p.state, 'introduced')).length,
  };
}

function stateOf(ctx: RuleContext, techniqueId: string): Proficiency {
  return ctx.progressById.get(techniqueId)?.state ?? 'unseen';
}

function isUnstudied(state: Proficiency): boolean {
  return state === 'unseen' || state === 'introduced';
}

function nameOf(ctx: RuleContext, techniqueId: string): string {
  return ctx.techniqueById.get(techniqueId)?.name ?? techniqueId;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

type Draft = Omit<Recommendation, 'confidence'>;

function finish(d: Draft): Recommendation {
  const confidence: Confidence = d.basis === 'record' ? 'high' : confidenceFromN(d.n);
  const evidence = d.basis === 'sample' && confidence === 'low' ? `Early signal (small sample, n=${d.n}): ${d.evidence}` : d.evidence;
  return { ...d, evidence, confidence, priority: Math.max(0, Math.min(100, Math.round(d.priority))) };
}

// ------------------------------------------------------------------------------------------------
// Curriculum helpers

/**
 * The curriculum stage for the rank on the profile. Tries `${system}:${belt}:${stripes}` first, then the
 * ids the built-in curriculum uses for ranks without per-stripe stages: stripes clamped to 0–4, a single
 * stage for black belt, and one stage per youth belt group ('grey-white' → 'youth:grey:0').
 */
export function findCurrentStage(profile: Profile, curriculum: CurriculumStage[]): CurriculumStage | undefined {
  const { system, belt, stripes } = profile.rank;
  const clamped = Number.isFinite(stripes) ? Math.min(4, Math.max(0, Math.trunc(stripes))) : 0;
  const candidates = [`${system}:${belt}:${stripes}`, `${system}:${belt}:${clamped}`];
  if (system === 'youth') candidates.push(`youth:${belt.split('-')[0]}:0`);
  if (system === 'adult' && belt === 'black') candidates.push('adult:black:0');
  for (const id of candidates) {
    const stage = curriculum.find((s) => s.id === id);
    if (stage) return stage;
  }
  return undefined;
}

/** Visible items of a stage (built-in plus user-added, minus hidden), each with its done flag. */
function stageItems(stage: CurriculumStage, marks: CurriculumMark[]): { item: CurriculumItem; done: boolean }[] {
  const mine = marks.filter((m) => m.stageId === stage.id);
  const byItem = new Map(mine.map((m) => [m.itemId, m]));
  const builtIn = new Set(stage.items.map((i) => i.id));
  const out: { item: CurriculumItem; done: boolean }[] = [];
  for (const item of stage.items) {
    const mark = byItem.get(item.id);
    if (!mark?.hidden) out.push({ item, done: mark?.done ?? false });
  }
  for (const m of mine) {
    if (m.custom && !builtIn.has(m.itemId) && !m.hidden) out.push({ item: m.custom, done: m.done });
  }
  return out;
}

/** Technique ids of a stage's study items that are in the encyclopedia, not checked off, and still unseen/introduced. */
function openStudyTechniques(ctx: RuleContext, stage: CurriculumStage): string[] {
  const out: string[] = [];
  for (const { item, done } of stageItems(stage, ctx.input.marks)) {
    if (done || !item.techniqueId) continue;
    if (item.origin === 'official' || item.origin === 'legality') continue; // rules, not study items
    if (!ctx.techniqueById.has(item.techniqueId) || out.includes(item.techniqueId)) continue;
    if (isUnstudied(stateOf(ctx, item.techniqueId))) out.push(item.techniqueId);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Rule 1 — getting started

export function ruleGettingStarted(ctx: RuleContext): Recommendation[] {
  const out: Recommendation[] = [];
  const { input } = ctx;

  if (input.sessions.length === 0) {
    out.push(
      finish({
        id: 'getting-started:first-session',
        ruleId: 'getting-started',
        kind: 'getting-started',
        priority: 100,
        title: 'Log your first session',
        why: 'The coach works only from what you log, and nothing has been logged yet. One session is enough to start.',
        evidence: '0 sessions logged.',
        n: 0,
        basis: 'record',
        action: { label: 'Log a session', route: COACH_ROUTES.log },
      }),
    );
  }

  if (ctx.introducedCount < T.gettingStartedMinIntroduced) {
    const stage =
      findCurrentStage(input.profile, input.curriculum) ??
      input.curriculum.find((s) => s.system === input.profile.rank.system) ??
      input.curriculum[0];
    let ids = stage ? openStudyTechniques(ctx, stage).slice(0, T.listSize) : [];
    const fromCurriculum = ids.length > 0;
    if (!fromCurriculum) {
      // No usable curriculum: fall back to the simplest white-belt-level records in the encyclopedia.
      ids = input.techniques
        .filter((t) => t.level === 'white' && isUnstudied(stateOf(ctx, t.id)))
        .sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
        .slice(0, T.listSize)
        .map((t) => t.id);
    }
    if (ids.length > 0) {
      out.push(
        finish({
          id: 'getting-started:first-techniques',
          ruleId: 'getting-started',
          kind: 'getting-started',
          priority: 90,
          title: fromCurriculum
            ? ids.length === 1
              ? 'Start with the first curriculum item'
              : `Start with the first ${ids.length} curriculum items`
            : `Start with ${plural(ids.length, 'fundamental')}`,
          why:
            `With fewer than ${T.gettingStartedMinIntroduced} techniques marked as studied there is nothing to schedule or analyse yet. ` +
            (fromCurriculum
              ? `These are the first open items of the curriculum stage "${stage?.title ?? ''}": ${listNames(ids.map((id) => nameOf(ctx, id)))}.`
              : `These are the lowest-difficulty white-belt-level records in the encyclopedia: ${listNames(ids.map((id) => nameOf(ctx, id)))}.`),
          evidence: `${plural(ctx.introducedCount, 'technique is', 'techniques are')} marked introduced or better.`,
          n: ctx.introducedCount,
          basis: 'record',
          techniqueIds: ids,
          action: fromCurriculum ? { label: 'Open the curriculum', route: COACH_ROUTES.curriculum } : { label: `Open ${nameOf(ctx, ids[0])}`, route: COACH_ROUTES.technique(ids[0]) },
        }),
      );
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Rule 2 — reviews due

export function ruleReviewDue(ctx: RuleContext): Recommendation[] {
  const due = dueQueue(ctx.input.progress, ctx.now);
  if (due.length === 0) return [];
  const worst = due[0];
  const overdue = daysOverdue(worst, ctx.now);
  const kept = retention(ctx.input.reviews, ctx.now, 30);
  let evidence =
    `${plural(due.length, 'technique is', 'techniques are')} due as of ${isoDate(ctx.now)}; ` +
    (overdue > 0 ? `the most overdue is ${nameOf(ctx, worst.techniqueId)}, ${plural(overdue, 'day')} past due.` : `none is more than a day late.`);
  if (kept.rate !== null) evidence += ` Recall over the last 30 days: ${kept.good} of ${plural(kept.n, 'review')} graded good or easy (${pct(kept.rate)}).`;
  return [
    finish({
      id: 'review-due',
      ruleId: 'review-due',
      kind: 'review',
      priority: 70 + Math.min(15, due.length),
      title: `Review ${plural(due.length, 'technique')} that ${due.length === 1 ? 'is' : 'are'} due`,
      why: 'The spaced-repetition schedule (SM-2 style) says these are at the point where a refresh does the most good. Most overdue first.',
      evidence,
      n: due.length,
      basis: 'record',
      techniqueIds: due.slice(0, 10).map((p) => p.techniqueId),
      action: { label: 'Start review', route: COACH_ROUTES.review },
    }),
  ];
}

// ------------------------------------------------------------------------------------------------
// Rule 3 — next curriculum items

export function ruleCurriculumNext(ctx: RuleContext): Recommendation[] {
  if (ctx.introducedCount < T.gettingStartedMinIntroduced) return []; // getting-started already points at the curriculum
  const stage = findCurrentStage(ctx.input.profile, ctx.input.curriculum);
  if (!stage) return [];
  const open = openStudyTechniques(ctx, stage);
  if (open.length === 0) return [];
  const next = open.slice(0, T.listSize);
  const studyItems = stageItems(stage, ctx.input.marks).filter(({ item }) => item.techniqueId && ctx.techniqueById.has(item.techniqueId)).length;
  return [
    finish({
      id: `curriculum:${next[0]}`,
      ruleId: 'curriculum-next',
      kind: 'curriculum',
      priority: 55,
      title: `Study the next ${plural(next.length, 'item')} in your current stage`,
      why:
        `Next unstudied items, in order, of the stage that matches the rank on your profile ("${stage.title}"): ${listNames(next.map((id) => nameOf(ctx, id)))}. ` +
        'Stage items are suggested study milestones, not official requirements.',
      evidence: `${open.length} of ${plural(studyItems, 'technique item')} in this stage ${open.length === 1 ? 'is' : 'are'} still unseen or introduced and not checked off.`,
      n: open.length,
      basis: 'record',
      techniqueIds: next,
      action: { label: `Open ${nameOf(ctx, next[0])}`, route: COACH_ROUTES.technique(next[0]) },
    }),
  ];
}

// ------------------------------------------------------------------------------------------------
// Rule 4 — defensive gaps

export interface DefensiveGap {
  techniqueId: string;
  /** times caught in the window */
  caught: number;
  /** ids from the technique's `counters` that exist in the encyclopedia, least-studied first */
  defences: string[];
  windowDays: number;
  /** mat sessions in the window */
  sessions: number;
}

/** Techniques the user logged being caught by at least `minCaught` times in the last `windowDays`, most-caught first. */
export function defensiveGaps(
  sessions: Session[],
  techniques: Technique[],
  progress: TechniqueProgress[],
  now: Date,
  windowDays: number = COACH_THRESHOLDS.defensiveGapWindowDays,
  minCaught: number = COACH_THRESHOLDS.defensiveGapMinCaught,
): DefensiveGap[] {
  const recent = sessionsInLastDays(sessions, now, windowDays).filter(isMatSession);
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const state = new Map(progress.map((p) => [p.techniqueId, p.state]));
  return Object.entries(outcomeByTechnique(recent).byTechnique)
    .filter(([, c]) => c['got-caught'] >= minCaught)
    .sort((a, b) => b[1]['got-caught'] - a[1]['got-caught'] || a[0].localeCompare(b[0]))
    .map(([techniqueId, c]) => ({
      techniqueId,
      caught: c['got-caught'],
      defences: (byId.get(techniqueId)?.counters ?? [])
        .filter((id, i, all) => byId.has(id) && all.indexOf(id) === i)
        .sort((a, b) => proficiencyRank(state.get(a) ?? 'unseen') - proficiencyRank(state.get(b) ?? 'unseen')),
      windowDays,
      sessions: recent.length,
    }));
}

export function ruleDefensiveGap(ctx: RuleContext): Recommendation[] {
  return defensiveGaps(ctx.sessions, ctx.input.techniques, ctx.input.progress, ctx.now)
    .slice(0, T.listSize)
    .map((gap) => {
      const name = nameOf(ctx, gap.techniqueId);
      const defences = gap.defences.slice(0, T.listSize);
      const hasDefences = defences.length > 0;
      return finish({
        id: `defence:${gap.techniqueId}`,
        ruleId: 'defensive-gap',
        kind: 'weakness',
        priority: 65 + Math.min(20, gap.caught * 3),
        title: `Shore up your defence against ${name}`,
        why: hasDefences
          ? `You logged being caught by the same technique ${T.defensiveGapMinCaught} or more times in ${T.defensiveGapWindowDays} days. ` +
            `The encyclopedia lists these as its usual counters, so they are the defences to study: ${listNames(defences.map((id) => nameOf(ctx, id)))}.`
          : `You logged being caught by the same technique ${T.defensiveGapMinCaught} or more times in ${T.defensiveGapWindowDays} days. ` +
            'The encyclopedia lists no counters for it yet, so study how the attack works and ask your instructor for the defence.',
        evidence: `Caught by ${name} ${gap.caught} times in your ${plural(gap.sessions, 'session')} of the last ${gap.windowDays} days.`,
        n: gap.caught,
        basis: 'sample',
        techniqueIds: hasDefences ? defences : ctx.techniqueById.has(gap.techniqueId) ? [gap.techniqueId] : undefined,
        action: hasDefences
          ? { label: `Open ${nameOf(ctx, defences[0])}`, route: COACH_ROUTES.technique(defences[0]) }
          : ctx.techniqueById.has(gap.techniqueId)
            ? { label: `Open ${name}`, route: COACH_ROUTES.technique(gap.techniqueId) }
            : undefined,
      });
    });
}

// ------------------------------------------------------------------------------------------------
// Rule 5 — category gaps

export function ruleCategoryGap(ctx: RuleContext): Recommendation[] {
  if (ctx.introducedCount < T.gettingStartedMinIntroduced) return []; // everything is a gap on day one; getting-started covers it
  const coverage = categoryCoverage(ctx.input.progress, ctx.input.techniques, { maxLevel: ctx.level }).categories;
  const gaps = focusCategoriesForBelt(ctx.level)
    .map((category) => ({ category, row: coverage[category] }))
    .filter(({ row }) => row.total > 0 && row.drillingShare !== null && row.drillingShare < T.categoryGapShare)
    .sort((a, b) => (a.row.drillingShare ?? 0) - (b.row.drillingShare ?? 0) || b.row.total - a.row.total || a.category.localeCompare(b.category))
    .slice(0, 2);

  return gaps.map(({ category, row }) => {
    const label = CATEGORY_LABEL[category].toLowerCase();
    const next = ctx.input.techniques
      .filter((t) => t.category === category && isAtOrBelowLevel(t.level, ctx.level) && !isAtLeast(stateOf(ctx, t.id), 'drilling'))
      .sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
      .slice(0, T.listSize)
      .map((t) => t.id);
    return finish({
      id: `gap:${category}`,
      ruleId: 'category-gap',
      kind: 'weakness',
      priority: 45 + Math.round((T.categoryGapShare - (row.drillingShare ?? 0)) * 20),
      title: `Drill more ${label} techniques`,
      why:
        `${CATEGORY_LABEL[category]} is one of the categories the coach treats as a priority at your level, and under ${pct(T.categoryGapShare)} of its ` +
        `at-level records are at "${PROFICIENCY_LABEL.drilling}" or better.` +
        (next.length > 0 ? ` Lowest-difficulty ones still open: ${listNames(next.map((id) => nameOf(ctx, id)))}.` : ''),
      evidence: `${row.drilling} of ${plural(row.total, `${label} technique`)} at your level ${row.drilling === 1 ? 'is' : 'are'} at drilling or better (${pct(row.drillingShare ?? 0)}).`,
      n: row.total,
      basis: 'sample',
      techniqueIds: next.length > 0 ? next : undefined,
      action: next.length > 0 ? { label: `Open ${nameOf(ctx, next[0])}`, route: COACH_ROUTES.technique(next[0]) } : undefined,
    });
  });
}

// ------------------------------------------------------------------------------------------------
// Rule 6 — chains

export function ruleChain(ctx: RuleContext): Recommendation[] {
  const sources = ctx.input.progress
    .filter((p) => p.state === 'live' || p.state === 'reliable')
    .map((p) => {
      const t = ctx.techniqueById.get(p.techniqueId);
      const listed = (t?.followUps ?? []).filter((id, i, all) => id !== p.techniqueId && ctx.techniqueById.has(id) && all.indexOf(id) === i);
      return { p, listed, open: listed.filter((id) => isUnstudied(stateOf(ctx, id))) };
    })
    .filter((s) => s.open.length > 0)
    .sort((a, b) => Number(b.p.inGame) - Number(a.p.inGame) || Number(b.p.favourite) - Number(a.p.favourite) || a.p.techniqueId.localeCompare(b.p.techniqueId))
    .slice(0, T.listSize);

  return sources.map(({ p, listed, open }) => {
    const name = nameOf(ctx, p.techniqueId);
    const next = open.slice(0, T.listSize);
    return finish({
      id: `chain:${p.techniqueId}`,
      ruleId: 'chain',
      kind: 'chain',
      priority: 40 + (p.inGame ? 5 : 0),
      title: `Add a follow-up to ${name}: ${nameOf(ctx, next[0])}`,
      why:
        `${name} already works for you in live rolling, and the encyclopedia lists follow-ups for when it works or is defended. ` +
        `Not studied yet: ${listNames(next.map((id) => nameOf(ctx, id)))}.`,
      evidence: `${name} is marked "${PROFICIENCY_LABEL[p.state]}"; ${open.length} of its ${plural(listed.length, 'listed follow-up')} ${open.length === 1 ? 'is' : 'are'} still unseen or introduced.`,
      n: open.length,
      basis: 'record',
      techniqueIds: next,
      action: { label: `Open ${nameOf(ctx, next[0])}`, route: COACH_ROUTES.technique(next[0]) },
    });
  });
}

// ------------------------------------------------------------------------------------------------
// Rule 7 — balance

function isTakedownWork(ctx: RuleContext, s: Session): boolean {
  return s.positions.includes('standing') || s.techniques.some((st) => ctx.techniqueById.get(st.techniqueId)?.category === 'takedown');
}

export function ruleBalance(ctx: RuleContext): Recommendation[] {
  const out: Recommendation[] = [];
  const { profile } = ctx.input;

  // (a) attire split vs. the profile preference
  const lastMat = ctx.matSessions.slice(-T.attireLookbackSessions);
  if (lastMat.length >= T.attireMinSessions) {
    const split = attireSplit(lastMat);
    const gi = split.giShare ?? 0;
    const nogi = split.nogiShare ?? 0;
    const skewed =
      profile.attire === 'gi' ? gi < T.attirePreferredMinShare : profile.attire === 'nogi' ? nogi < T.attirePreferredMinShare : Math.min(gi, nogi) < T.attireBothMinShare;
    if (skewed) {
      const short = profile.attire === 'gi' ? 'gi' : profile.attire === 'nogi' ? 'no-gi' : gi < nogi ? 'gi' : 'no-gi';
      const preference = profile.attire === 'gi' ? 'gi' : profile.attire === 'nogi' ? 'no-gi' : 'both gi and no-gi';
      out.push(
        finish({
          id: 'balance:attire',
          ruleId: 'balance',
          kind: 'balance',
          priority: 40,
          title: `Add ${short} sessions, or update your attire preference`,
          why:
            `Your profile says you train ${preference}, but your recent log is far from that. ` +
            'Either the mix has drifted or the profile is out of date — the coach cannot tell which.',
          evidence: `${split.gi} gi and ${split.nogi} no-gi in your last ${split.n} mat sessions (${pct(gi)} gi); profile preference: ${preference}.`,
          n: split.n,
          basis: 'sample',
          action: { label: 'Log a session', route: COACH_ROUTES.log },
        }),
      );
    }
  }

  // (b) no takedown work while the profile says the user competes
  if (profile.competes) {
    const recent = sessionsInLastDays(ctx.matSessions, ctx.now, T.takedownWindowDays);
    if (recent.length > 0 && !recent.some((s) => isTakedownWork(ctx, s))) {
      const ids = ctx.input.techniques
        .filter((t) => t.category === 'takedown' && isAtOrBelowLevel(t.level, ctx.level))
        .sort((a, b) => proficiencyRank(stateOf(ctx, a.id)) - proficiencyRank(stateOf(ctx, b.id)) || a.difficulty - b.difficulty || a.id.localeCompare(b.id))
        .slice(0, T.listSize)
        .map((t) => t.id);
      out.push(
        finish({
          id: 'balance:takedown',
          ruleId: 'balance',
          kind: 'balance',
          priority: 50,
          title: 'Put some takedown work in',
          why:
            `Your profile says you compete, and matches start standing, but nothing standing was logged in the last ${T.takedownWindowDays} days. ` +
            'If you did train it, add the standing position or the takedown to those sessions.',
          evidence: `0 of your ${plural(recent.length, 'mat session')} in the last ${T.takedownWindowDays} days logged a takedown technique or the standing position.`,
          n: recent.length,
          basis: 'sample',
          techniqueIds: ids.length > 0 ? ids : undefined,
          action: ids.length > 0 ? { label: `Open ${nameOf(ctx, ids[0])}`, route: COACH_ROUTES.technique(ids[0]) } : { label: 'Log a session', route: COACH_ROUTES.log },
        }),
      );
    }
  }

  // (c) one position dominating everything logged
  const withPositions = ctx.matSessions
    .filter((s) => s.positions.some((p) => p !== 'solo') || s.techniques.some((st) => (ctx.techniqueById.get(st.techniqueId)?.position ?? 'solo') !== 'solo'))
    .slice(-T.positionLookbackSessions);
  if (withPositions.length >= T.positionMinSessions) {
    const exposure = positionExposure(withPositions, ctx.input.techniques);
    const ranked = exposure.ranked.filter((r) => r.position !== 'solo');
    const entries = ranked.reduce((sum, r) => sum + r.sessions, 0);
    const top = ranked[0];
    if (top && entries > 0 && top.sessions / entries >= T.positionDominantShare) {
      const atLevel = new Map<PositionId, number>();
      for (const t of ctx.input.techniques) {
        if (t.position !== 'solo' && isAtOrBelowLevel(t.level, ctx.level)) atLevel.set(t.position, (atLevel.get(t.position) ?? 0) + 1);
      }
      const untouched = [...atLevel.entries()]
        .filter(([p]) => exposure.counts[p] === 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, T.listSize)
        .map(([p]) => POSITION_LABEL[p]);
      const topLabel = POSITION_LABEL[top.position];
      out.push(
        finish({
          id: 'balance:positions',
          ruleId: 'balance',
          kind: 'balance',
          priority: 35,
          title: `Start some rounds away from ${topLabel.toLowerCase()}`,
          why:
            `One position makes up ${pct(T.positionDominantShare)} or more of everything you logged recently. ` +
            (untouched.length > 0 ? `Positions with techniques at your level that do not appear at all: ${listNames(untouched)}.` : 'Positional rounds from somewhere else would even it out.'),
          evidence: `${topLabel} is ${top.sessions} of ${plural(entries, 'position entry', 'position entries')} (${pct(top.sessions / entries)}) across your last ${withPositions.length} sessions with positions logged.`,
          n: withPositions.length,
          basis: 'sample',
          action: { label: 'Log a session', route: COACH_ROUTES.log },
        }),
      );
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Rule 8 — consistency

export function ruleConsistency(ctx: RuleContext): Recommendation[] {
  if (ctx.sessions.length === 0) return []; // getting-started covers an empty log
  const last = ctx.sessions[ctx.sessions.length - 1];
  const gap = dayDiff(sessionDate(last), ctx.now);

  if (gap >= T.returnGapDays) {
    return [
      finish({
        id: 'consistency:return',
        ruleId: 'consistency',
        kind: 'consistency',
        priority: 80,
        title: 'Ease back in with a light session',
        why:
          `It has been ${T.returnGapDays} or more days since your last logged session. A lighter first session back — drilling or easy flow rounds — ` +
          'is a common way to restart. This is a general training-load observation, not medical advice.',
        evidence: `Last logged session: ${isoDate(sessionDate(last))}, ${plural(gap, 'day')} ago (${plural(ctx.sessions.length, 'session')} in the log).`,
        n: ctx.sessions.length,
        basis: 'record',
        action: { label: 'Log a session', route: COACH_ROUTES.log },
      }),
    ];
  }

  const target = Math.floor(ctx.input.profile.weeklyTarget);
  if (!Number.isFinite(target) || target < 1) return [];
  const run = streaks(ctx.sessions, ctx.now, target);
  const needed = target - run.thisWeek;
  if (needed <= 0) return [];
  const daysLeft = 7 - dayDiff(startOfWeek(ctx.now), ctx.now); // including today
  const tight = needed >= daysLeft;
  return [
    finish({
      id: 'consistency:weekly-target',
      ruleId: 'consistency',
      kind: 'consistency',
      priority: tight ? 60 : 35,
      title: `Train ${needed === 1 ? 'once more' : `${needed} more times`} this week to hit your target`,
      why: `Your own weekly target is ${plural(target, 'session')}. Weeks run Monday to Sunday.`,
      evidence:
        `${run.thisWeek} of ${target} logged this week (week starting ${isoDate(startOfWeek(ctx.now))}), ${plural(daysLeft, 'day')} left including today. ` +
        `Current run of weeks at target: ${run.current}; best: ${run.best}.`,
      n: run.thisWeek,
      basis: 'record',
      action: { label: 'Log a session', route: COACH_ROUTES.log },
    }),
  ];
}

// ------------------------------------------------------------------------------------------------
// Rule 9 — recovery (training load, not medicine)

export function ruleRecovery(ctx: RuleContext): Recommendation[] {
  const week = sessionsInLastDays(ctx.sessions, ctx.now, T.recoveryWindowDays).filter((s) => Number.isFinite(s.intensity));
  if (week.length < T.recoveryMinSessions) return [];
  const meanIntensity = week.reduce((sum, s) => sum + s.intensity, 0) / week.length;
  if (meanIntensity < T.recoveryMinMeanIntensity) return [];
  return [
    finish({
      id: 'recovery:load',
      ruleId: 'recovery',
      kind: 'recovery',
      priority: 85,
      title: 'Make the next session a light or drilling day',
      why:
        `Training-load observation: ${T.recoveryMinSessions} or more sessions in ${T.recoveryWindowDays} days at an average intensity of ` +
        `${T.recoveryMinMeanIntensity}+ out of 5 is a heavy week by your own ratings. This is not medical advice — if something hurts or feels wrong, see a qualified professional.`,
      evidence: `${week.length} sessions in the last ${T.recoveryWindowDays} days, mean intensity ${meanIntensity.toFixed(1)} out of 5.`,
      n: week.length,
      basis: 'sample',
    }),
  ];
}

// ------------------------------------------------------------------------------------------------
// Rule 10 — competition countdown

export function ruleCompetition(ctx: RuleContext): Recommendation[] {
  const upcoming = ctx.input.tournaments
    .filter((t) => t.status === 'planned' && isValidDate(parseDate(t.date)))
    .map((t) => ({ t, days: dayDiff(ctx.now, parseDate(t.date)) }))
    .filter(({ days }) => days >= 0 && days <= T.competitionWindowDays)
    .sort((a, b) => a.days - b.days || a.t.id.localeCompare(b.t.id))
    .slice(0, 2);

  const out: Recommendation[] = [];
  for (const { t, days } of upcoming) {
    const base = 60 + Math.round(((T.competitionWindowDays - days) / T.competitionWindowDays) * 30);
    const phase = days <= 7 ? 'final' : days <= 14 ? 'late' : days <= 28 ? 'mid' : 'early';
    const when = days === 0 ? 'is today' : `is in ${plural(days, 'day')}`;
    const facts = `${t.name} ${when} (${isoDate(parseDate(t.date))}); ruleset "${t.rulesetId}", ${t.attire === 'gi' ? 'gi' : 'no-gi'}${t.division ? `, division "${t.division}"` : ''}.`;
    const hasPlan = Boolean(t.gamePlanId);
    // Far out, knowing the rules comes first; from four weeks in, the plan and scoring practice lead.
    const order = phase === 'early' ? { ruleset: 2, plan: 1, simulator: 0 } : phase === 'final' ? { plan: 2, ruleset: 1, simulator: 0 } : { plan: 2, simulator: 1, ruleset: 0 };

    out.push(
      finish({
        id: `competition:${t.id}:ruleset`,
        ruleId: 'competition',
        kind: 'competition',
        priority: base + order.ruleset,
        title: phase === 'final' ? `Re-check the ruleset for ${t.name}` : `Review the ruleset for ${t.name}`,
        why:
          phase === 'final'
            ? 'In the last week, a final read of scoring, legal techniques for your division and match length removes surprises on the day.'
            : `A planned tournament is within ${T.competitionWindowDays} days. Knowing how points, advantages and penalties work, and what is legal in your division, shapes everything else you prepare.`,
        evidence: facts,
        n: 1,
        basis: 'record',
        action: { label: 'Open the ruleset', route: COACH_ROUTES.competitionRules(t.rulesetId) },
      }),
      finish({
        id: `competition:${t.id}:game-plan`,
        ruleId: 'competition',
        kind: 'competition',
        priority: base + order.plan,
        title: hasPlan ? `Confirm your game plan for ${t.name}` : `Build a game plan for ${t.name}`,
        why: hasPlan
          ? phase === 'final' || phase === 'late'
            ? 'With two weeks or less to go, walk through the linked game plan and check that each branch is something you are actually hitting in training.'
            : 'A game plan is linked to this tournament. Check it still matches what is working for you in training.'
          : 'No game plan is linked to this tournament. A short plan — how you start, your A-game from top and bottom, and what you do when it is defended — gives your training a target.',
        evidence: `${facts} ${hasPlan ? 'A game plan is linked.' : 'No game plan is linked.'}`,
        n: 1,
        basis: 'record',
        action: { label: hasPlan ? 'Open the game plan' : 'Build a game plan', route: COACH_ROUTES.gamePlans },
      }),
      finish({
        id: `competition:${t.id}:simulator`,
        ruleId: 'competition',
        kind: 'competition',
        priority: base + order.simulator,
        title: phase === 'early' ? 'Start scoring-simulator practice' : phase === 'final' ? 'Run a few scoring-simulator rounds' : 'Practise with the scoring simulator',
        why: `Scoring a match yourself under this ruleset makes it easier to know the score while you are in one. Suggested because a planned tournament is within ${T.competitionWindowDays} days.`,
        evidence: facts,
        n: 1,
        basis: 'record',
        action: { label: 'Open the scoring simulator', route: COACH_ROUTES.competitionSimulator },
      }),
    );
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// The rule book

export interface CoachRule {
  id: string;
  kind: RecommendationKind;
  /** shown in the UI under "how the coach thinks" */
  description: string;
  run: (ctx: RuleContext) => Recommendation[];
}

export const RULES: CoachRule[] = [
  {
    id: 'getting-started',
    kind: 'getting-started',
    description:
      `If no session is logged, suggest logging the first one. If fewer than ${T.gettingStartedMinIntroduced} techniques are marked introduced or better, ` +
      'point at the first open items of your curriculum stage.',
    run: ruleGettingStarted,
  },
  {
    id: 'review-due',
    kind: 'review',
    description: 'If any studied technique is due or overdue in the spaced-repetition schedule (SM-2 style), suggest a review, most overdue first.',
    run: ruleReviewDue,
  },
  {
    id: 'curriculum-next',
    kind: 'curriculum',
    description:
      `Look up the curriculum stage for the rank on your profile and list the next ${T.listSize} technique items that are still unseen or introduced and not checked off. ` +
      'Silent until getting-started is satisfied. Stage items are suggestions, not official requirements.',
    run: ruleCurriculumNext,
  },
  {
    id: 'defensive-gap',
    kind: 'weakness',
    description:
      `If you logged "got caught" by the same technique ${T.defensiveGapMinCaught} or more times in the last ${T.defensiveGapWindowDays} days, ` +
      'suggest the techniques the encyclopedia lists as its counters.',
    run: ruleDefensiveGap,
  },
  {
    id: 'category-gap',
    kind: 'weakness',
    description:
      `Each belt level has a list of priority categories (white: movement, position, escape; blue adds sweep, pass, submission, defence; purple adds guard retention, transition, takedown; brown adds control). ` +
      `If under ${Math.round(T.categoryGapShare * 100)}% of a priority category's at-level techniques are at drilling or better, suggest drilling more of it. The category list is a study heuristic, not a requirement.`,
    run: ruleCategoryGap,
  },
  {
    id: 'chain',
    kind: 'chain',
    description: 'If a technique is marked hitting live or reliable and one of its listed follow-ups is still unseen or introduced, suggest learning the follow-up.',
    run: ruleChain,
  },
  {
    id: 'balance',
    kind: 'balance',
    description:
      `Three checks: (1) over your last ${T.attireMinSessions}–${T.attireLookbackSessions} mat sessions, the gi / no-gi mix is far from your profile preference; ` +
      `(2) your profile says you compete and no takedown or standing work was logged in ${T.takedownWindowDays} days; ` +
      `(3) with at least ${T.positionMinSessions} sessions that logged positions, one position is ${Math.round(T.positionDominantShare * 100)}% or more of all position entries.`,
    run: ruleBalance,
  },
  {
    id: 'consistency',
    kind: 'consistency',
    description:
      `If your last session was ${T.returnGapDays} or more days ago, suggest an easy session back. Otherwise compare sessions logged this week (Monday–Sunday) with your weekly target.`,
    run: ruleConsistency,
  },
  {
    id: 'recovery',
    kind: 'recovery',
    description:
      `If you logged ${T.recoveryMinSessions} or more sessions in the last ${T.recoveryWindowDays} days with a mean intensity of ${T.recoveryMinMeanIntensity} or more out of 5, ` +
      'suggest a light or drilling day. A training-load observation from your own ratings, not medical advice.',
    run: ruleRecovery,
  },
  {
    id: 'competition',
    kind: 'competition',
    description:
      `If a planned tournament is within ${T.competitionWindowDays} days, show a checklist — review the ruleset, build or confirm a game plan, practise with the scoring simulator — with priority rising as the date gets closer.`,
    run: ruleCompetition,
  },
];

/** Run every rule and return the recommendations, highest priority first (ties broken by id, so the order is stable). */
export function recommend(input: CoachInput, now: Date): Recommendation[] {
  const ctx = buildRuleContext(input, now);
  return RULES.flatMap((rule) => rule.run(ctx)).sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}

// ------------------------------------------------------------------------------------------------
// Optional external-AI seam
//
// NOTHING IN THE APP CALLS THIS BY DEFAULT, and this module makes no network request. ROLLFORGE is
// local-first with no backend. `buildCoachContext` only exists so that a future, explicitly opt-in AI
// integration has one reviewed place that decides what may leave the device.
//
// Privacy review of the payload — included: rank, attire preference, weekly target, competes flag,
// aggregate counts and means, encyclopedia technique ids, rule ids. Deliberately excluded: name, academy,
// goals, every free-text field (session notes, wins, struggles, instructor, tags, technique notes),
// tournament names / locations / divisions, exact session dates, and any technique id that is not in the
// encyclopedia (a hand-typed id could be free text).

export interface CoachContext {
  schema: 1;
  /** local "YYYY-MM-DD" */
  generatedOn: string;
  rank: { system: string; belt: string; stripes: number };
  preferences: { attire: string; weeklyTarget: number; competes: boolean };
  volume: {
    sessionsTotal: number;
    sessionsLast30Days: number;
    minutesLast30Days: number;
    roundsLast30Days: number;
    sessionsThisWeek: number;
    weeksAtTargetCurrent: number;
    weeksAtTargetBest: number;
    daysSinceLastSession: number | null;
  };
  load: { meanIntensityLast10: number | null; meanFeelLast10: number | null; n: number };
  attire: { gi: number; nogi: number; n: number };
  submissions: { windowDays: number; subsFor: number; subsAgainst: number; rounds: number };
  proficiency: Record<Proficiency, number>;
  coverage: Partial<Record<TechniqueCategory, { total: number; drilling: number; live: number }>>;
  review: { due: number; retention30Days: number | null; retentionN: number };
  topHit: { techniqueId: string; count: number }[];
  topCaughtBy: { techniqueId: string; count: number }[];
  nextTournament: { inDays: number; rulesetId: string; attire: string } | null;
  recommendations: { rule: string; kind: RecommendationKind; priority: number; confidence: Confidence; n: number; techniqueIds: string[] }[];
}

export function buildCoachContext(input: CoachInput, now: Date): CoachContext {
  const ctx = buildRuleContext(input, now);
  const known = (id: string) => ctx.techniqueById.has(id);
  const last30 = sessionsInLastDays(ctx.sessions, now, 30);
  const run = streaks(ctx.sessions, now, input.profile.weeklyTarget);
  const intensity = intensityTrend(ctx.sessions, 10);
  const feel = feelTrend(ctx.sessions, 10);
  const split = attireSplit(ctx.sessions);
  const subs = submissionBalance(ctx.sessions, 60, now);
  const kept = retention(input.reviews, now, 30);
  const coverageAll = categoryCoverage(input.progress, input.techniques, { maxLevel: ctx.level }).categories;
  const coverage: CoachContext['coverage'] = {};
  for (const c of Object.keys(coverageAll) as TechniqueCategory[]) {
    const row = coverageAll[c];
    if (row.total > 0) coverage[c] = { total: row.total, drilling: row.drilling, live: row.live };
  }
  const outcomes = Object.entries(outcomeByTechnique(sessionsInLastDays(ctx.matSessions, now, 180)).byTechnique).filter(([id]) => known(id));
  const top = (key: 'hit' | 'got-caught') =>
    outcomes
      .filter(([, c]) => c[key] > 0)
      .sort((a, b) => b[1][key] - a[1][key] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([techniqueId, c]) => ({ techniqueId, count: c[key] }));
  const next = input.tournaments
    .filter((t) => t.status === 'planned' && isValidDate(parseDate(t.date)))
    .map((t) => ({ t, days: dayDiff(now, parseDate(t.date)) }))
    .filter(({ days }) => days >= 0)
    .sort((a, b) => a.days - b.days)[0];
  const last = ctx.sessions[ctx.sessions.length - 1];

  return {
    schema: 1,
    generatedOn: isoDate(now),
    rank: { system: input.profile.rank.system, belt: input.profile.rank.belt, stripes: input.profile.rank.stripes },
    preferences: { attire: input.profile.attire, weeklyTarget: input.profile.weeklyTarget, competes: input.profile.competes },
    volume: {
      sessionsTotal: ctx.sessions.length,
      sessionsLast30Days: last30.length,
      minutesLast30Days: last30.reduce((sum, s) => sum + (Number.isFinite(s.durationMin) ? Math.max(0, s.durationMin) : 0), 0),
      roundsLast30Days: last30.reduce((sum, s) => sum + (Number.isFinite(s.rounds) ? Math.max(0, s.rounds) : 0), 0),
      sessionsThisWeek: run.thisWeek,
      weeksAtTargetCurrent: run.current,
      weeksAtTargetBest: run.best,
      daysSinceLastSession: last ? dayDiff(sessionDate(last), now) : null,
    },
    load: { meanIntensityLast10: intensity.mean, meanFeelLast10: feel.mean, n: intensity.n },
    attire: { gi: split.gi, nogi: split.nogi, n: split.n },
    submissions: { windowDays: subs.days, subsFor: subs.subsFor, subsAgainst: subs.subsAgainst, rounds: subs.rounds },
    proficiency: proficiencyBreakdown(input.progress, input.techniques).overall,
    coverage,
    review: { due: dueQueue(input.progress, now).filter((p) => known(p.techniqueId)).length, retention30Days: kept.rate, retentionN: kept.n },
    topHit: top('hit'),
    topCaughtBy: top('got-caught'),
    nextTournament: next ? { inDays: next.days, rulesetId: next.t.rulesetId, attire: next.t.attire } : null,
    recommendations: RULES.flatMap((rule) => rule.run(ctx))
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
      .map((r) => ({ rule: r.ruleId, kind: r.kind, priority: r.priority, confidence: r.confidence, n: r.n, techniqueIds: (r.techniqueIds ?? []).filter(known) })),
  };
}
