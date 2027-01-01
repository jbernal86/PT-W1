// Competition rulesets and the IBJJF graduation table, typed.
//
// `rulesets.json` is a byte-for-byte copy of docs/research/rulesets.json (the research file is not
// inside the bundle root). When the research changes, copy it again; scoring.test.ts fails if the
// two files drift apart.
import raw from './rulesets.json';
import type { AdultBelt } from './types';

// ------------------------------------------------------------------------------------------------
// Shape of the JSON

export interface ScoringAction {
  /** label as the organiser words it */
  action: string;
  /** stable within one ruleset; the same id can carry different points in another ruleset */
  id: string;
  /** negative for rulesets that score fouls as negative points (ADCC, SJJIF) */
  points: number;
  note: string;
}

/** Penalties are recorded as prose only. logic/scoring.ts reads the ladder out of this text. */
export interface PenaltyRules {
  description: string;
}

export interface MatchDuration {
  division: string;
  /** 'all', one belt, or a comma-separated list such as 'purple, brown, black' */
  belt: string;
  /** null = not confirmed or not defined; the division text says which */
  minutes: number | null;
}

export type RulesetAttire = 'gi' | 'nogi';
export type RulesetSex = 'male' | 'female';

export interface WeightClass {
  attire: RulesetAttire;
  sex: RulesetSex;
  name: string;
  /** null = no upper limit */
  maxKg: number | null;
  maxLb: number | null;
}

export interface IllegalTechnique {
  technique: string;
  appliesTo: string;
  note: string;
}

export interface Ruleset {
  id: string;
  name: string;
  sourceUrl: string;
  edition: string;
  /** true only when the numbers were read from the organiser's own current document */
  verified: boolean;
  /** when this one was read on another day than the rest of the file */
  accessedOn?: string;
  scoring: ScoringAction[];
  advantages: boolean;
  penalties: PenaltyRules;
  matchDurations: MatchDuration[];
  /** empty = not collected, not "none" */
  weightClasses: WeightClass[];
  /** empty = not collected, not "none" */
  illegal: IllegalTechnique[];
  notes: string;
}

export interface AdultGraduation {
  belt: string;
  /** null = no minimum age */
  minAge: number | null;
  /** minimum time at this belt before the next one; null = undefined by IBJJF */
  minTimeMonths: number | null;
  note: string;
}

export interface YouthGraduation {
  belt: string;
  minAge: number;
  maxAge: number;
  note: string;
}

export interface BlackBeltDegree {
  degree: number;
  /** null = not attainable by time served */
  minYearsAtPrevious: number | null;
  note: string;
}

export interface Graduation {
  sourceUrl: string;
  adult: AdultGraduation[];
  youth: YouthGraduation[];
  blackBeltDegrees: BlackBeltDegree[];
}

export interface RulesetsFile {
  /** ISO date on which every source was opened */
  accessedOn: string;
  rulesets: Ruleset[];
  graduation: Graduation;
}

// ------------------------------------------------------------------------------------------------
// Typed access

/** The JSON importer widens string literals to `string`; this is the interface with the same widening. */
type Widen<T> =
  T extends string ? string
  : T extends number ? number
  : T extends boolean ? boolean
  : T extends null ? null
  : T extends readonly (infer U)[] ? Widen<U>[]
  : { [K in keyof T]: Widen<T[K]> };

// Compile-time check that the file still has the declared shape. Only the literal unions
// (attire, sex) are taken on trust here; scoring.test.ts checks those at run time.
const checked: Widen<RulesetsFile> = raw;
const data = checked as RulesetsFile;

export const RULESETS: readonly Ruleset[] = data.rulesets;
export const GRADUATION: Graduation = data.graduation;
/** ISO date the sources were opened, for "verified against official source on <date>". */
export const RULES_ACCESSED_ON: string = data.accessedOn;

/**
 * The rulesets a screen may offer: every list and picker uses this one. The others stay in RULESETS
 * so that tournaments and matches already saved against them still open through `rulesetById`.
 */
export const VERIFIED_RULESETS: readonly Ruleset[] = RULESETS.filter((r) => r.verified);

export function rulesetById(id: string): Ruleset | undefined {
  return RULESETS.find((r) => r.id === id);
}

const SHORT_NAME: Record<string, string> = {
  ibjjf: 'IBJJF', adcc: 'ADCC', 'grappling-industries': 'Grappling Industries', agf: 'AGF', jjwl: 'JJWL',
  'naga-nogi': 'NAGA no-gi', 'naga-gi': 'NAGA gi', sjjif: 'SJJIF', 'sub-only-ebi': 'EBI submission-only',
};
/** The name people say, for use inside a sentence. */
export const rulesetShortName = (id: string): string => SHORT_NAME[id] ?? rulesetById(id)?.name ?? id;

/** ISO date this ruleset's source was opened. */
export const rulesetAccessedOn = (ruleset: Ruleset): string => ruleset.accessedOn ?? RULES_ACCESSED_ON;

/** The one-line provenance label the UI shows next to every ruleset. */
export function rulesetVerificationLabel(ruleset: Ruleset): string {
  return ruleset.verified
    ? `Verified against official source on ${rulesetAccessedOn(ruleset)}`
    : "Check the organizer's rules for your event";
}

// ------------------------------------------------------------------------------------------------
// Match length lookup

const normalise = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function beltMatches(entryBelt: string, belt: AdultBelt): boolean {
  const listed = entryBelt.toLowerCase();
  return listed.startsWith('all') || listed.split(',').some((b) => b.trim() === belt);
}

/**
 * First duration entry whose division contains `ageDivision` (matched at a word start, ignoring
 * case and punctuation) and whose belt column covers `belt`.
 *
 * Division names are the organiser's own, so pass text that appears in them: 'adult', 'master 2',
 * 'juvenile', 'teen', 'no-gi'. Returns null when the ruleset or division is unknown.
 */
export function matchDuration(rulesetId: string, belt: AdultBelt, ageDivision = 'adult'): MatchDuration | null {
  const ruleset = rulesetById(rulesetId);
  const wanted = normalise(ageDivision);
  if (!ruleset || !wanted) return null;
  return (
    ruleset.matchDurations.find(
      (d) => ` ${normalise(d.division)}`.includes(` ${wanted}`) && beltMatches(d.belt, belt),
    ) ?? null
  );
}

/** Regulation minutes, or null when the data has no confirmed figure for that division and belt. */
export function matchMinutes(rulesetId: string, belt: AdultBelt, ageDivision = 'adult'): number | null {
  return matchDuration(rulesetId, belt, ageDivision)?.minutes ?? null;
}
