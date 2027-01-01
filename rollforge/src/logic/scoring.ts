// Match scoring simulator. Pure: a match is a ruleset id, a few options and a log of events, and
// everything else is derived from those.
//
// What is modelled comes from src/data/rulesets.json and nothing else:
//   - point values, the advantages flag and the verified flag are read directly;
//   - the penalty ladder is parsed out of the ruleset's penalty text;
//   - tie-break orders are readings of that same text, each applied only while the sentence it was
//     read from is still present in the data.
// A ruleset that is unverified, or whose text does not support a rule, falls back to points only
// and says so in `caveat`.
//
// The simulator records what the referee awarded. It does not judge whether a position was held
// for the required count or whether two scores may be chained.
import { rulesetById, rulesetShortName } from '../data/rulesets';
import type { Ruleset, ScoringAction } from '../data/rulesets';

// ------------------------------------------------------------------------------------------------
// Public types

export type Side = 'me' | 'opp';

export interface MatchOptions {
  /** Regulation length in seconds. Needed to apply a no-points opening period (ADCC). */
  durationSec?: number;
  /** A final. Where the data says so (ADCC), negative points then count from the start. */
  final?: boolean;
  /** Use the under-15 penalty ladder where the data describes one (IBJJF). */
  under15?: boolean;
}

/** `atSec` is elapsed time on the match clock, in seconds. */
export type MatchEvent =
  | { type: 'score'; side: Side; actionId: string; atSec: number }
  | { type: 'advantage'; side: Side; atSec: number }
  /** a foul that goes on the cumulative penalty ladder; `side` committed it */
  | { type: 'penalty'; side: Side; atSec: number }
  /** the referee disqualified `side` outright */
  | { type: 'disqualification'; side: Side; atSec: number }
  /** `side` submitted the other athlete */
  | { type: 'submission'; side: Side; atSec: number; technique?: string }
  | { type: 'time'; atSec: number };

export type MatchEnd = 'submission' | 'disqualification' | 'time';

export interface Totals {
  points: number;
  advantages: number;
  penalties: number;
}
export type Scoreboard = Record<Side, Totals>;

export interface LogEntry {
  /** 1-based order of entry */
  seq: number;
  atSec: number;
  event: MatchEvent;
  label: string;
  /** what this event changed on the scoreboard */
  delta: Scoreboard;
  /** consequence in plain words, when there is one worth showing */
  detail: string | null;
  ends: MatchEnd | null;
}

export interface MatchState {
  readonly rulesetId: string;
  readonly options: { readonly durationSec: number | null; readonly final: boolean; readonly under15: boolean };
  readonly log: readonly LogEntry[];
}

export type PenaltyStep =
  | { kind: 'mark' }
  | { kind: 'advantage' }
  | { kind: 'points'; points: number }
  | { kind: 'disqualification' };

export type TieBreak =
  | 'advantages'
  | 'fewer-penalties'
  | 'highest-single-score'
  | 'last-to-score'
  /** JJWL: last to score, unless nobody scored or the tie exists only because of penalty points */
  | 'last-to-score-unless-penalty-tie';

export type DecidedBy =
  | 'submission'
  | 'disqualification'
  | 'points'
  | 'advantages'
  | 'penalties'
  | 'highest-single-score'
  | 'last-to-score'
  | 'referee-decision'
  | 'judges-decision'
  | 'undecided';

/** What the simulator applies for a ruleset. The UI can use it to decide which buttons to show. */
export interface MatchRules {
  rulesetId: string;
  verified: boolean;
  scoring: readonly ScoringAction[];
  /** advantage events are accepted */
  advantages: boolean;
  /** consequence of the 1st, 2nd, … penalty; null = penalties are only counted */
  penaltyLadder: readonly PenaltyStep[] | null;
  /** applied in order after points; empty = points only */
  tieBreaks: readonly TieBreak[];
  /** who decides when every modelled criterion is level */
  arbiter: 'referee' | 'judges' | null;
  /** positive points count from this second on; null = from the start */
  pointsStartSec: number | null;
  /** negative points ignore the no-points period */
  negativesFromStart: boolean;
  /** the ruleset's own penalty text */
  penaltyNote: string;
  caveats: readonly string[];
}

export interface MatchSummary {
  rulesetId: string;
  rulesetName: string;
  verified: boolean;
  finished: boolean;
  endedBy: MatchEnd | null;
  me: Totals;
  opp: Totals;
  /** who is ahead as things stand; null when level or not decidable by the modelled rules */
  leader: Side | null;
  /** set only once the match is over and the modelled rules pick a winner */
  winner: Side | null;
  decidedBy: DecidedBy;
  /** plain-language explanation of `leader` / `winner` */
  reason: string;
  /** what is not modelled for this ruleset; null when nothing needs saying */
  caveat: string | null;
  caveats: readonly string[];
  penaltyNote: string;
  timeline: readonly LogEntry[];
}

// ------------------------------------------------------------------------------------------------
// Reading rules out of the data

const ORDINAL = String.raw`(\d+)(?:st|nd|rd|th)`;
// "1st = warning", "1st and 2nd penalties = referee signal only", "3rd offence = 1 point to the opponent"
const LADDER_STEP = new RegExp(
  String.raw`${ORDINAL}(?:\s+and\s+${ORDINAL})?(?:\s+(?:offenses?|penalt(?:y|ies)|fouls?))?\s*=\s*([^;.]*)`,
  'g',
);
const UNDER_15_LADDER = new RegExp(
  String.raw`Under-15 divisions:\s*${ORDINAL} and ${ORDINAL} fouls each give (\d+) points to the opponent, disqualification on the ${ORDINAL}`,
  'i',
);
const NO_POINTS_FIRST_HALF = /first half of regulation is a no-points period/i;
const NEGATIVES_FROM_START_IN_FINALS = /except in finals, where they apply from the start/i;
const NO_CHAINING = /\bno chaining\b/i;

function stepFromText(text: string): PenaltyStep | null {
  if (/disqualif/i.test(text)) return { kind: 'disqualification' };
  const points = /(\d+) points? to (?:the )?opponent/i.exec(text);
  if (points) return { kind: 'points', points: Number(points[1]) };
  if (/advantage to (?:the )?opponent/i.test(text)) return { kind: 'advantage' };
  if (/warning|penalty marked|signal/i.test(text)) return { kind: 'mark' };
  return null;
}

/**
 * Reads "1st = …; 2nd = …; Nth = disqualification" out of a penalty description. Returns null
 * unless the steps are numbered 1..N without gaps, every consequence is understood, and the last
 * one is a disqualification: a partly understood ladder is not applied.
 */
export function parsePenaltyLadder(description: string): PenaltyStep[] | null {
  const ladder: PenaltyStep[] = [];
  for (const match of description.matchAll(LADDER_STEP)) {
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    const step = stepFromText(match[3] ?? '');
    if (!step || from !== ladder.length + 1 || to < from) return null;
    for (let n = from; n <= to; n++) ladder.push(step);
  }
  return ladder.at(-1)?.kind === 'disqualification' ? ladder : null;
}

/** The under-15 variant: the standard ladder with its last steps replaced as the text states. */
function parseUnder15Ladder(description: string, standard: readonly PenaltyStep[]): PenaltyStep[] | null {
  const match = UNDER_15_LADDER.exec(description);
  if (!match) return null;
  const [from, to, points, disqualifiedOn] = [match[1], match[2], match[3], match[4]].map(Number);
  if (from < 1 || from > standard.length || to < from || disqualifiedOn !== to + 1) return null;
  const pointSteps = Array.from({ length: to - from + 1 }, (): PenaltyStep => ({ kind: 'points', points }));
  return [...standard.slice(0, from - 1), ...pointSteps, { kind: 'disqualification' }];
}

interface TieBreakReading {
  /** the sentence in the ruleset's penalty text that this reading comes from */
  evidence: string;
  order: readonly TieBreak[];
  arbiter: 'referee' | 'judges' | null;
  /** the ruleset settles a level score in overtime first, which is not modelled */
  overtime: boolean;
}

const TIE_BREAK_READINGS: readonly TieBreakReading[] = [
  {
    evidence: 'Result order: submission, points, advantages, fewer penalties, referee decision',
    order: ['advantages', 'fewer-penalties'],
    arbiter: 'referee',
    overtime: false,
  },
  {
    evidence: 'Tie on points: fewer penalties wins, then referee decision',
    order: ['fewer-penalties'],
    arbiter: 'referee',
    overtime: false,
  },
  {
    evidence: 'Tie-breakers in order: fewest penalties, highest single point value scored, last to score',
    order: ['fewer-penalties', 'highest-single-score', 'last-to-score'],
    arbiter: null,
    overtime: false,
  },
  {
    evidence:
      'a draw on points goes to the last athlete to score; if there are no points, or the tie comes from penalties, the referee decides',
    order: ['last-to-score-unless-penalty-tie'],
    arbiter: 'referee',
    overtime: false,
  },
  {
    evidence: 'If tied after overtime, judges decide',
    order: [],
    arbiter: 'judges',
    overtime: true,
  },
  {
    evidence: "a tie goes to 'sudden death' overtime",
    order: [],
    arbiter: null,
    overtime: true,
  },
];

interface Model extends MatchRules {
  ruleset: Ruleset;
  overtime: boolean;
}

function buildModel(ruleset: Ruleset, options: MatchState['options']): Model {
  const text = ruleset.penalties.description;
  const caveats: string[] = [];
  const base = {
    ruleset,
    rulesetId: ruleset.id,
    verified: ruleset.verified,
    scoring: ruleset.scoring,
    advantages: ruleset.advantages,
    penaltyNote: text,
  };
  const pointsOnly = {
    penaltyLadder: null,
    tieBreaks: [],
    arbiter: null,
    pointsStartSec: null,
    negativesFromStart: false,
    overtime: false,
  };

  if (ruleset.scoring.length === 0) {
    caveats.push(
      'The data lists no scoring actions for this ruleset, so only a submission or a disqualification decides a ' +
        'match here. Overtime formats are not modeled.',
    );
  }
  if (!ruleset.verified) {
    caveats.push(
      `The current ${rulesetShortName(ruleset.id)} rules could not be confirmed, so this simulator counts points only: ` +
        `penalties are counted without consequences${ruleset.advantages ? ', advantages are counted but do not break ties' : ''}, ` +
        "and no tie-break is applied. Check the organizer's rules.",
    );
    return { ...base, ...pointsOnly, caveats };
  }

  // Penalty ladder
  let penaltyLadder = parsePenaltyLadder(text);
  if (penaltyLadder?.some((step) => step.kind === 'advantage') && !ruleset.advantages) penaltyLadder = null;
  if (penaltyLadder && options.under15) {
    const under15 = parseUnder15Ladder(text, penaltyLadder);
    if (under15) penaltyLadder = under15;
    else caveats.push('The data describes no under-15 penalty ladder for this ruleset; the standard ladder is used.');
  }
  if (!penaltyLadder) {
    caveats.push(
      'The data does not give a step-by-step penalty ladder for this ruleset, so penalties are counted without ' +
        'consequences.' +
        (ruleset.scoring.some((action) => action.points < 0)
          ? ' Enter fouls that cost points with the negative-point scoring actions.'
          : ''),
    );
  }

  // Tie-breaks
  const reading = TIE_BREAK_READINGS.find((r) => text.includes(r.evidence));
  if (!reading) caveats.push('The data does not give a tie-break order for this ruleset; a level score is left undecided.');
  if (reading?.overtime) {
    caveats.push(
      'Overtime is not modeled as a separate period: keep logging overtime scores before you end the match.' +
        (reading.arbiter === 'judges' ? ' A score that is still level goes to the judges.' : ''),
    );
  }
  if (NO_CHAINING.test(text)) {
    caveats.push('The no-chaining rule is not enforced: enter only the scores the referee awards.');
  }

  // No-points opening period
  let pointsStartSec: number | null = null;
  if (NO_POINTS_FIRST_HALF.test(text)) {
    if (options.durationSec === null) {
      caveats.push(
        'This ruleset has a no-points period (the first half of regulation). No match length was given, so every ' +
          'score is counted.',
      );
    } else {
      pointsStartSec = options.durationSec / 2;
    }
  }

  return {
    ...base,
    penaltyLadder,
    tieBreaks: reading?.order ?? [],
    arbiter: reading?.arbiter ?? null,
    overtime: reading?.overtime ?? false,
    pointsStartSec,
    negativesFromStart: options.final && NEGATIVES_FROM_START_IN_FINALS.test(text),
    caveats,
  };
}

function requireRuleset(rulesetId: string): Ruleset {
  const ruleset = rulesetById(rulesetId);
  if (!ruleset) throw new RangeError(`Unknown ruleset: ${rulesetId}`);
  return ruleset;
}

const modelFor = (state: MatchState): Model => buildModel(requireRuleset(state.rulesetId), state.options);

// ------------------------------------------------------------------------------------------------
// Small helpers

const other = (side: Side): Side => (side === 'me' ? 'opp' : 'me');
const noChange = (): Scoreboard => ({
  me: { points: 0, advantages: 0, penalties: 0 },
  opp: { points: 0, advantages: 0, penalties: 0 },
});

function scoreboard(log: readonly LogEntry[]): Scoreboard {
  const board = noChange();
  for (const { delta } of log) {
    for (const side of ['me', 'opp'] as const) {
      board[side].points += delta[side].points;
      board[side].advantages += delta[side].advantages;
      board[side].penalties += delta[side].penalties;
    }
  }
  return board;
}

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const subject = (side: Side): string => (side === 'me' ? 'You' : 'Your opponent');
/** "You lead" / "Your opponent leads" */
const says = (side: Side, verb: string): string => `${subject(side)} ${verb}${side === 'me' ? '' : 's'}`;

function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const lastEntry = (state: MatchState): LogEntry | undefined => state.log[state.log.length - 1];
const endOf = (state: MatchState): MatchEnd | null => lastEntry(state)?.ends ?? null;

// ------------------------------------------------------------------------------------------------
// Events

function countsNow(model: Model, points: number, atSec: number): boolean {
  if (model.pointsStartSec === null || atSec >= model.pointsStartSec) return true;
  return points < 0 && model.negativesFromStart;
}

function resolveScore(model: Model, event: Extract<MatchEvent, { type: 'score' }>): Pick<LogEntry, 'label' | 'delta' | 'detail' | 'ends'> {
  const action = model.scoring.find((a) => a.id === event.actionId);
  if (!action) throw new RangeError(`${model.ruleset.name} has no scoring action "${event.actionId}"`);
  const delta = noChange();
  const counted = countsNow(model, action.points, event.atSec);
  if (counted) delta[event.side].points = action.points;
  return {
    label: action.action,
    delta,
    detail: counted ? null : `Not counted: no-points period until ${clock(model.pointsStartSec ?? 0)}`,
    ends: null,
  };
}

function resolvePenalty(
  model: Model,
  board: Scoreboard,
  event: Extract<MatchEvent, { type: 'penalty' }>,
): Pick<LogEntry, 'label' | 'delta' | 'detail' | 'ends'> {
  const delta = noChange();
  delta[event.side].penalties = 1;
  const count = board[event.side].penalties + 1;
  const label = `Penalty (${ordinal(count)})`;
  const ladder = model.penaltyLadder;
  if (!ladder) return { label, delta, detail: 'Counted only: consequences are not modeled for this ruleset', ends: null };

  const step = ladder[Math.min(count, ladder.length) - 1];
  const opponent = other(event.side);
  switch (step?.kind) {
    case 'advantage':
      delta[opponent].advantages = 1;
      return { label, delta, detail: `Advantage to ${opponent === 'me' ? 'you' : 'your opponent'}`, ends: null };
    case 'points':
      delta[opponent].points = step.points;
      return {
        label,
        delta,
        detail: `${step.points} ${step.points === 1 ? 'point' : 'points'} to ${opponent === 'me' ? 'you' : 'your opponent'}`,
        ends: null,
      };
    case 'disqualification':
      return { label, delta, detail: 'Disqualification', ends: 'disqualification' };
    default:
      return { label, delta, detail: 'Penalty marked', ends: null };
  }
}

function resolve(model: Model, board: Scoreboard, event: MatchEvent): Pick<LogEntry, 'label' | 'delta' | 'detail' | 'ends'> {
  switch (event.type) {
    case 'score':
      return resolveScore(model, event);
    case 'advantage': {
      if (!model.advantages) throw new RangeError(`${model.ruleset.name} has no advantages`);
      const delta = noChange();
      delta[event.side].advantages = 1;
      return { label: 'Advantage', delta, detail: null, ends: null };
    }
    case 'penalty':
      return resolvePenalty(model, board, event);
    case 'disqualification':
      return { label: 'Disqualification', delta: noChange(), detail: null, ends: 'disqualification' };
    case 'submission':
      return {
        label: event.technique ? `Submission: ${event.technique}` : 'Submission',
        delta: noChange(),
        detail: null,
        ends: 'submission',
      };
    case 'time':
      return { label: 'Time', delta: noChange(), detail: null, ends: 'time' };
  }
}

/** Starts an empty match. Throws RangeError for an unknown ruleset id or a non-positive duration. */
export function createMatch(rulesetId: string, opts: MatchOptions = {}): MatchState {
  requireRuleset(rulesetId);
  const { durationSec = null, final = false, under15 = false } = opts;
  if (durationSec !== null && !(Number.isFinite(durationSec) && durationSec > 0)) {
    throw new RangeError('durationSec must be a positive number of seconds');
  }
  return { rulesetId, options: { durationSec, final, under15 }, log: [] };
}

/**
 * Returns a new state with the event logged and its consequences applied.
 *
 * Once a match has ended (submission, disqualification or time) further events are ignored and the
 * same state is returned; `undo` re-opens it. Throws RangeError for an event the ruleset cannot
 * take: an unknown scoring action, an advantage where there are none, or a bad clock value.
 */
export function applyEvent(state: MatchState, event: MatchEvent): MatchState {
  if (endOf(state)) return state;
  if (!(Number.isFinite(event.atSec) && event.atSec >= 0)) throw new RangeError('atSec must be zero or more seconds');
  const resolved = resolve(modelFor(state), scoreboard(state.log), event);
  const entry: LogEntry = { seq: state.log.length + 1, atSec: event.atSec, event, ...resolved };
  return { ...state, log: [...state.log, entry] };
}

/** Removes the most recent event. A no-op on an empty match. */
export function undo(state: MatchState): MatchState {
  return state.log.length === 0 ? state : { ...state, log: state.log.slice(0, -1) };
}

/** What the simulator applies for this ruleset and these options. */
export function matchRules(rulesetId: string, opts: MatchOptions = {}): MatchRules {
  const { ruleset: _ruleset, overtime: _overtime, ...rules } = modelFor(createMatch(rulesetId, opts));
  return rules;
}

// ------------------------------------------------------------------------------------------------
// Result

interface Verdict {
  side: Side | null;
  by: DecidedBy;
  reason: string;
}

const scoringEntries = (log: readonly LogEntry[], side: Side): LogEntry[] =>
  log.filter((entry) => entry.event.type === 'score' && entry.delta[side].points > 0);

function highestSingleScore(log: readonly LogEntry[], side: Side): number {
  return Math.max(0, ...scoringEntries(log, side).map((entry) => entry.delta[side].points));
}

function lastToScore(log: readonly LogEntry[]): Side | null {
  const lastSeq = (side: Side): number => scoringEntries(log, side).at(-1)?.seq ?? 0;
  const me = lastSeq('me');
  const opp = lastSeq('opp');
  if (me === opp) return null;
  return me > opp ? 'me' : 'opp';
}

/** Points from scoring actions only, leaving out points awarded through the penalty ladder. */
function pointsFromScoring(log: readonly LogEntry[], side: Side): number {
  return log.reduce((sum, entry) => (entry.event.type === 'score' ? sum + entry.delta[side].points : sum), 0);
}

interface TieBreakOutcome {
  side: Side | null;
  by: DecidedBy;
  /** "on advantages, 1–0" */
  how: (side: Side) => string;
  /** shown in the "Level on …" list when this criterion does not separate the athletes */
  level: string | null;
}

function applyTieBreak(tieBreak: TieBreak, board: Scoreboard, log: readonly LogEntry[]): TieBreakOutcome {
  const ahead = (me: number, opp: number): Side | null => (me === opp ? null : me > opp ? 'me' : 'opp');
  switch (tieBreak) {
    case 'advantages':
      return {
        side: ahead(board.me.advantages, board.opp.advantages),
        by: 'advantages',
        how: (side) => `on advantages, ${board[side].advantages}–${board[other(side)].advantages}`,
        level: `advantages (${board.me.advantages}–${board.opp.advantages})`,
      };
    case 'fewer-penalties':
      return {
        side: ahead(board.opp.penalties, board.me.penalties),
        by: 'penalties',
        how: (side) => `with fewer penalties, ${board[side].penalties} against ${board[other(side)].penalties}`,
        level: `penalties (${board.me.penalties}–${board.opp.penalties})`,
      };
    case 'highest-single-score': {
      const best = { me: highestSingleScore(log, 'me'), opp: highestSingleScore(log, 'opp') };
      return {
        side: ahead(best.me, best.opp),
        by: 'highest-single-score',
        how: (side) => `on the highest single score, ${best[side]} against ${best[other(side)]}`,
        level: 'highest single score',
      };
    }
    case 'last-to-score':
      return { side: lastToScore(log), by: 'last-to-score', how: () => 'as the last to score', level: null };
    case 'last-to-score-unless-penalty-tie': {
      // "The tie comes from penalties" is read as: the scores would not be level without the
      // points awarded through the penalty ladder.
      const levelWithoutPenalties = pointsFromScoring(log, 'me') === pointsFromScoring(log, 'opp');
      return {
        side: levelWithoutPenalties ? lastToScore(log) : null,
        by: 'last-to-score',
        how: () => 'as the last to score',
        level: null,
      };
    }
  }
}

function verdictOnScore(model: Model, board: Scoreboard, log: readonly LogEntry[], finished: boolean): Verdict {
  const { me, opp } = board;
  if (me.points !== opp.points) {
    const side: Side = me.points > opp.points ? 'me' : 'opp';
    return {
      side,
      by: 'points',
      reason: `${says(side, finished ? 'win' : 'lead')} on points, ${board[side].points}–${board[other(side)].points}.`,
    };
  }

  const level = [`points (${me.points}–${opp.points})`];
  const levelOn = (): string => `Level on ${listOf(level)}.`;

  if (model.scoring.length === 0) {
    return {
      side: null,
      by: 'undecided',
      reason: finished
        ? 'No submission. The data has no points for this format, and how a draw is settled is not modeled.'
        : 'No submission yet. The data has no points for this format.',
    };
  }
  if (!model.verified) {
    return { side: null, by: 'undecided', reason: `${levelOn()} Tie-breaks are not modeled for this ruleset.` };
  }

  for (const tieBreak of model.tieBreaks) {
    const outcome = applyTieBreak(tieBreak, board, log);
    if (outcome.side) {
      return {
        side: outcome.side,
        by: outcome.by,
        reason: `${levelOn()} ${says(outcome.side, finished ? 'win' : 'lead')} ${outcome.how(outcome.side)}.`,
      };
    }
    if (outcome.level) level.push(outcome.level);
  }

  if (model.arbiter === 'referee') {
    return {
      side: null,
      by: 'referee-decision',
      reason: `${levelOn()} ${finished ? 'The referee decides.' : 'As it stands, the referee would decide.'}`,
    };
  }
  if (model.arbiter === 'judges') {
    const overtime = model.overtime ? 'the match goes to overtime and, if still level, to the judges' : 'the judges decide';
    return { side: null, by: 'judges-decision', reason: `${levelOn()} Under this ruleset ${overtime}.` };
  }
  if (model.overtime) {
    return { side: null, by: 'undecided', reason: `${levelOn()} Under this ruleset the match goes to sudden death overtime.` };
  }
  return { side: null, by: 'undecided', reason: `${levelOn()} The data lists no further tie-break for this ruleset.` };
}

function verdict(model: Model, state: MatchState, board: Scoreboard): Verdict {
  const last = lastEntry(state);
  if (last?.ends === 'submission' && last.event.type === 'submission') {
    const { side, technique } = last.event;
    return {
      side,
      by: 'submission',
      reason: `${says(side, 'win')} by submission${technique ? ` (${technique})` : ''} at ${clock(last.atSec)}.`,
    };
  }
  if (last?.ends === 'disqualification' && (last.event.type === 'penalty' || last.event.type === 'disqualification')) {
    const disqualified = last.event.side;
    const cause = last.event.type === 'penalty' ? ` on the ${ordinal(board[disqualified].penalties)} penalty` : '';
    return {
      side: other(disqualified),
      by: 'disqualification',
      reason: `${says(other(disqualified), 'win')}: ${disqualified === 'me' ? 'you were' : 'your opponent was'} disqualified${cause}.`,
    };
  }
  return verdictOnScore(model, board, state.log, last?.ends === 'time');
}

/** Scoreboard, who is ahead and why, and what is not modelled for this ruleset. */
export function summary(state: MatchState): MatchSummary {
  const model = modelFor(state);
  const board = scoreboard(state.log);
  const endedBy = endOf(state);
  const result = verdict(model, state, board);
  return {
    rulesetId: model.rulesetId,
    rulesetName: model.ruleset.name,
    verified: model.verified,
    finished: endedBy !== null,
    endedBy,
    me: board.me,
    opp: board.opp,
    leader: result.side,
    winner: endedBy ? result.side : null,
    decidedBy: result.by,
    reason: result.reason,
    caveat: model.caveats.length > 0 ? model.caveats.join(' ') : null,
    caveats: model.caveats,
    penaltyNote: model.penaltyNote,
    timeline: state.log,
  };
}
