// My Game: the user's own choices beside what the app has recorded, and the places where their game does not
// connect. It suggests from the technique records and offers several options; it does not prescribe a style.
//
// The choices are one stored setting (MY_GAME_KEY), so backups carry them like any other setting.
import type {
  Attire, CurriculumStage, GamePlan, PlanContext, PositionId, Proficiency, Rank, Session, Technique, TechniqueCategory, TechniqueProgress,
} from '../data/types';
import { POSITION_LABEL } from '../data/types';
import { demoForTechnique } from '../demos';
import { beltLevel, strengthsAndWeaknesses } from './analytics';
import { resultOf } from './positionExplorer';
import { isYouth, suggestGate, YOUTH_NOTE } from './youth';

export const MY_GAME_KEY = 'myGame';

export interface MyGame {
  startPosition?: PositionId;
  guard?: PositionId;
  /** technique ids */
  passing: string[];
  controls: string[];
  escapes: string[];
  submissions: string[];
  /** the user's own view, shown beside what the log shows */
  strongest: PositionId[];
  weakest: PositionId[];
  note?: string;
  updatedAt?: string;
}
export const emptyMyGame = (): MyGame => ({ passing: [], controls: [], escapes: [], submissions: [], strongest: [], weakest: [] });

const isPosition = (x: unknown): x is PositionId => typeof x === 'string' && Object.hasOwn(POSITION_LABEL, x);

/** Read the stored setting, keeping only what this version understands. */
export function normalizeMyGame(value: unknown, techniques: Technique[]): MyGame {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const known = new Set(techniques.map((t) => t.id));
  const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((id): id is string => typeof id === 'string' && known.has(id)))] : []);
  const positions = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter(isPosition))] : []);
  return {
    ...(isPosition(v.startPosition) ? { startPosition: v.startPosition } : {}),
    ...(isPosition(v.guard) ? { guard: v.guard } : {}),
    passing: ids(v.passing), controls: ids(v.controls), escapes: ids(v.escapes), submissions: ids(v.submissions),
    strongest: positions(v.strongest), weakest: positions(v.weakest),
    ...(typeof v.note === 'string' && v.note ? { note: v.note.slice(0, 500) } : {}),
    ...(typeof v.updatedAt === 'string' ? { updatedAt: v.updatedAt } : {}),
  };
}

export interface GameItem { id: string; name: string; demoId?: string }
const item = (t: Technique): GameItem => {
  const demoId = demoForTechnique(t.id)?.id;
  return { id: t.id, name: t.name, ...(demoId ? { demoId } : {}) };
};

const GUARDS: PositionId[] = ['closed-guard', 'half-guard', 'open-guard', 'butterfly-guard', 'de-la-riva', 'spider-lasso', 'x-guard-slx', 'seated-guard'];

export interface GameOptions {
  startPositions: PositionId[];
  guards: PositionId[];
  passing: GameItem[];
  controls: GameItem[];
  escapes: GameItem[];
  submissions: GameItem[];
}
/** What the pickers offer at this rank. */
export function gameOptions(techniques: Technique[], rank: Pick<Rank, 'system' | 'belt'>, curriculum: CurriculumStage[]): GameOptions {
  const gate = suggestGate(rank, curriculum);
  const open = techniques.filter(gate);
  const guards = GUARDS.filter((g) => open.some((t) => t.position === g));
  return {
    startPositions: ['standing', ...guards],
    guards,
    passing: open.filter((t) => t.category === 'pass').map(item),
    controls: open.filter((t) => t.category === 'control' || (t.category === 'position' && (t.role === 'top' || t.role === 'attacking-back'))).map(item),
    escapes: open.filter((t) => t.category === 'escape').map(item),
    submissions: open.filter((t) => t.category === 'submission').map(item),
  };
}

// ------------------------------------------------------------------------------------------------
// Missing connections

export type GapKind = 'escape' | 'retention' | 'passing' | 'start' | 'guard' | 'unreached' | 'next';
export interface Gap {
  id: string;
  kind: GapKind;
  text: string;
  position?: PositionId;
  techniqueId?: string;
  /** more than one wherever the records allow, so no single style is pushed */
  suggestions: GameItem[];
}

const ESCAPE_FROM: PositionId[] = ['mount', 'side-control', 'back-control', 'north-south', 'knee-on-belly'];
const FINISH_FROM: PositionId[] = ['mount', 'side-control', 'back-control', 'knee-on-belly'];
const ON_TOP = (t: Technique) => t.role === 'top' || t.role === 'attacking-back';
const lower = (p: PositionId) => POSITION_LABEL[p].toLowerCase();
const outOf = (p: PositionId) => (p === 'mount' ? 'from under mount' : `of ${lower(p)}`);

function findGaps(game: MyGame, mine: Technique[], techniques: Technique[], gate: (t: Technique) => boolean): Gap[] {
  const gaps: Gap[] = [];
  const has = (f: (t: Technique) => boolean) => mine.some(f);
  const inGame = new Set(mine.map((t) => t.id));
  const add = (g: Omit<Gap, 'suggestions'>, options: Technique[]) => {
    const suggestions = options.filter((t) => gate(t) && !inGame.has(t.id)).map(item);
    if (suggestions.length) gaps.push({ ...g, suggestions });
  };

  for (const p of ESCAPE_FROM) {
    if (has((t) => t.category === 'escape' && t.position === p)) continue;
    const who = p === 'back-control' ? 'gets your back free' : `gets you out ${outOf(p)}`;
    add({ id: `escape:${p}`, kind: 'escape', position: p, text: `Nothing in your game ${who}.` }, techniques.filter((t) => t.category === 'escape' && t.position === p));
  }
  if (!has((t) => t.category === 'guard-retention')) {
    add({ id: 'retention', kind: 'retention', text: 'Nothing in your game is for keeping your guard when they start to pass.' }, techniques.filter((t) => t.category === 'guard-retention'));
  }
  if (!has((t) => t.category === 'pass')) {
    add({ id: 'passing', kind: 'passing', text: 'Your game has no way past a guard.' }, techniques.filter((t) => t.category === 'pass'));
  }
  if (game.startPosition === 'standing' && !has((t) => t.category === 'takedown')) {
    add({ id: 'start', kind: 'start', position: 'standing', text: 'You like to start standing, but your game has no takedown or guard pull.' }, techniques.filter((t) => t.category === 'takedown'));
  }
  if (game.guard) {
    const attacks: TechniqueCategory[] = ['sweep', 'submission', 'transition'];
    const atGuard = (t: Technique) => t.position === game.guard && t.role === 'bottom' && attacks.includes(t.category);
    if (!has(atGuard)) {
      add({ id: 'guard-attack', kind: 'guard', position: game.guard, text: `You prefer ${lower(game.guard)}, but your game has no sweep, back take or submission from it.` }, techniques.filter(atGuard));
    }
  }
  for (const p of FINISH_FROM) {
    const uses = has((t) => t.position === p && ON_TOP(t) && ['submission', 'control', 'transition'].includes(t.category));
    const leads = (t: Technique) => resultOf(t)?.position === p && resultOf(t)?.side === 'top';
    if (uses && !has(leads)) {
      add({ id: `unreached:${p}`, kind: 'unreached', position: p, text: `You have something to do from ${lower(p)}, but nothing in your game gets you there.` }, techniques.filter(leads));
    }
  }
  const byId = new Map(techniques.map((t) => [t.id, t]));
  for (const t of mine) {
    if (t.category === 'submission' || t.category === 'position' || t.category === 'movement') continue;
    const followUps = (t.followUps ?? []).flatMap((id) => byId.get(id) ?? []);
    if (!followUps.length || followUps.some((f) => inGame.has(f.id))) continue;
    // something of yours that starts where this one ends is a next step too, listed or not
    const to = resultOf(t);
    if (to && mine.some((x) => x.id !== t.id && x.position === to.position && (to.side === 'either' || (to.side === 'top') === ON_TOP(x)))) continue;
    add({ id: `next:${t.id}`, kind: 'next', techniqueId: t.id, text: `After ${t.name} your game has no next step.` }, followUps);
  }
  return gaps;
}

// ------------------------------------------------------------------------------------------------
// The whole view

export interface LogPosition { position: PositionId; evidence: string; n: number }
export interface MyGameView {
  game: MyGame;
  /** nothing has been chosen or marked yet: no gaps are listed */
  empty: boolean;
  /** what the user chose, marked "in my game", starred, or has at "reliable" */
  techniques: GameItem[];
  reliable: GameItem[];
  developing: (GameItem & { state: Proficiency })[];
  strongest: { yours: PositionId[]; log: LogPosition[] };
  weakest: { yours: PositionId[]; log: LogPosition[] };
  logSample: { sessions: number; enough: boolean; windowDays: number };
  gaps: Gap[];
  youthNote?: string;
}

export interface MyGameInput {
  game: MyGame;
  progress: TechniqueProgress[];
  sessions: Session[];
  techniques: Technique[];
  curriculum: CurriculumStage[];
  rank: Pick<Rank, 'system' | 'belt'>;
  now: Date;
}

const DEVELOPING: Proficiency[] = ['drilling', 'situational', 'live', 'needs-review'];

export function myGameView(input: MyGameInput): MyGameView {
  const { game, techniques } = input;
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const progress = input.progress.filter((p) => byId.has(p.techniqueId));
  const chosen = [...game.passing, ...game.controls, ...game.escapes, ...game.submissions];
  const marked = progress.filter((p) => p.inGame || p.favourite || p.state === 'reliable').map((p) => p.techniqueId);
  const mine = [...new Set([...chosen, ...marked])].flatMap((id) => byId.get(id) ?? []);
  const empty = mine.length === 0;
  const sw = strengthsAndWeaknesses(input.sessions, input.progress, techniques, input.now, { belt: beltLevel(input.rank) });
  const positions = (list: typeof sw.strengths): LogPosition[] => list.filter((x) => x.kind === 'position').map((x) => ({ position: x.id as PositionId, evidence: x.evidence, n: x.n }));

  return {
    game, empty,
    techniques: mine.map(item),
    reliable: progress.filter((p) => p.state === 'reliable').map((p) => item(byId.get(p.techniqueId)!)),
    developing: progress.filter((p) => DEVELOPING.includes(p.state) || (p.inGame && p.state !== 'reliable')).map((p) => ({ ...item(byId.get(p.techniqueId)!), state: p.state })),
    strongest: { yours: game.strongest, log: positions(sw.strengths) },
    weakest: { yours: game.weakest, log: positions(sw.weaknesses) },
    logSample: { sessions: sw.n, enough: !sw.lowData, windowDays: sw.windowDays },
    gaps: empty ? [] : findGaps(game, mine, techniques, suggestGate(input.rank, input.curriculum)),
    ...(isYouth(input.rank) ? { youthNote: YOUTH_NOTE } : {}),
  };
}

// ------------------------------------------------------------------------------------------------
// Game plans

export const PLAN_CONTEXT_LABEL: Record<PlanContext, string> = { general: 'General', competition: 'Competition', 'open-mat': 'Open mat', objective: 'Training objective' };

export function plansFor(plans: GamePlan[], filter: { attire?: Attire; context?: PlanContext }): GamePlan[] {
  return plans.filter((p) => (!filter.attire || filter.attire === 'both' || p.attire === 'both' || p.attire === filter.attire)
    && (!filter.context || (p.context ?? 'general') === filter.context));
}

export type PlanGapKind = 'unanswered-reaction' | 'stops' | 'attire';
export interface PlanGap { kind: PlanGapKind; nodeId: string; text: string }

/** Loose ends in one plan. */
export function planGaps(plan: Pick<GamePlan, 'nodes' | 'edges' | 'attire'>, techniques: Technique[]): PlanGap[] {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const out = new Set(plan.edges.map((e) => e.from));
  const name = (label: string, id?: string) => label.trim() || byId.get(id ?? '')?.name || 'this step';
  const reactions = plan.nodes.filter((n) => n.kind === 'reaction' && !out.has(n.id))
    .map((n): PlanGap => ({ kind: 'unanswered-reaction', nodeId: n.id, text: `No answer yet to "${name(n.label)}".` }));
  const stops = plan.nodes.filter((n) => n.kind === 'technique' && !out.has(n.id) && byId.get(n.techniqueId ?? '')?.category !== 'submission')
    .map((n): PlanGap => ({ kind: 'stops', nodeId: n.id, text: `Nothing follows "${name(n.label, n.techniqueId)}".` }));
  const wrong = plan.attire === 'both' ? [] : plan.nodes.flatMap((n): PlanGap[] => {
    const t = byId.get(n.techniqueId ?? '');
    return t && t.attire !== 'both' && t.attire !== plan.attire
      ? [{ kind: 'attire', nodeId: n.id, text: `${t.name} ${t.attire === 'gi' ? 'needs the gi, and this is a no-gi plan' : 'is a no-gi version, and this is a gi plan'}.` }]
      : [];
  });
  return [...reactions, ...stops, ...wrong];
}
