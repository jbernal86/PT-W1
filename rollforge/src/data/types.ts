// ROLLFORGE data model. Everything here is stored locally (IndexedDB) and travels in backups.
import type { AthleteLook } from '../engine/athlete';
import type { EnvironmentId } from '../engine/environments';
import type { TechniqueDemo } from '../engine/demo';

// ------------------------------------------------------------------------------------------------
// Rank

export type AdultBelt = 'white' | 'blue' | 'purple' | 'brown' | 'black';
/** IBJJF-style youth belt groups (each group has solid / white-stripe / black-stripe variants). */
export type YouthBelt =
  | 'white'
  | 'grey-white' | 'grey' | 'grey-black'
  | 'yellow-white' | 'yellow' | 'yellow-black'
  | 'orange-white' | 'orange' | 'orange-black'
  | 'green-white' | 'green' | 'green-black';
export type RankSystem = 'adult' | 'youth';
export interface Rank {
  system: RankSystem;
  belt: AdultBelt | YouthBelt;
  /** 0–4 stripes (black belt: degrees 0–10 are tracked in `degree`; the 7th to 10th are the coral and red belts) */
  stripes: number;
  degree?: number;
}

export const ADULT_BELTS: AdultBelt[] = ['white', 'blue', 'purple', 'brown', 'black'];

// ------------------------------------------------------------------------------------------------
// Technique encyclopedia

export type TechniqueCategory =
  | 'movement'      // solo fundamentals: shrimp, bridge, technical stand-up, breakfalls
  | 'position'      // a position and how to hold it
  | 'escape'
  | 'guard-retention'
  | 'sweep'
  | 'pass'
  | 'transition'    // positional advance (side control to mount, back take…)
  | 'control'       // pins, grips, pressure concepts
  | 'submission'
  | 'defense'       // submission defence
  | 'takedown';     // takedowns, throws, guard pulls

export type PositionId =
  | 'standing'
  | 'closed-guard' | 'open-guard' | 'half-guard' | 'butterfly-guard' | 'de-la-riva' | 'spider-lasso' | 'x-guard-slx' | 'seated-guard'
  | 'side-control' | 'north-south' | 'knee-on-belly' | 'mount' | 'back-control' | 'turtle' | 'front-headlock'
  | 'leg-entanglement'
  | 'solo';

export type RolePerspective = 'top' | 'bottom' | 'neutral' | 'attacking-back' | 'defending-back';
export type Attire = 'gi' | 'nogi' | 'both';
export type SubmissionType = 'blood-choke' | 'air-choke' | 'elbow-lock' | 'shoulder-lock' | 'wrist-lock' | 'straight-leg-lock' | 'twisting-leg-lock' | 'compression' | 'spine-neck';

/** Honest provenance of the text. 'draft' = written by the dev team from general knowledge, not checked by a qualified instructor. */
export type ReviewStatus = 'draft' | 'instructor-reviewed';

export interface TechniqueSource {
  title: string;
  /** only include a URL that was actually opened and checked */
  url?: string;
  note?: string;
  /** 'official' = federation, public body or published study; 'instructor' = a named instructor; 'secondary' = a general reference site */
  kind?: SourceKind;
  /** ISO date (YYYY-MM-DD) the page was opened and compared with the record */
  accessed?: string;
  /** which part of the record this source backs, and where it differs */
  supports?: string;
}

export type SourceKind = 'official' | 'instructor' | 'secondary';

/** The five content states the user sees. `contentStatus()` in src/data/techniques/status.ts picks one. */
export type ContentStatusLabel =
  | 'Draft'
  | 'Research checked'
  | 'Animation checked'
  | 'Instructor review required'
  | 'Instructor verified';

/** Competition legality note. Only `verified: true` when checked against the official rule book cited in docs/research. */
export interface LegalityNote {
  ruleset: 'ibjjf' | 'adcc' | 'general';
  /** e.g. "Illegal for white belts and ages under 18" */
  text: string;
  verified: boolean;
}

export interface Technique {
  /** kebab-case, stable forever (journal entries and game plans reference it) */
  id: string;
  name: string;
  /** other common names, including Portuguese / Japanese names where commonly used */
  aka?: string[];
  category: TechniqueCategory;
  /** where it starts */
  position: PositionId;
  /** where you are if it works (omit for submissions / movements) */
  endPosition?: PositionId;
  /** the role of the person performing it */
  role: RolePerspective;
  attire: Attire;
  /** suggested belt at which it is usually introduced (a suggestion, never an official requirement) */
  level: AdultBelt;
  /** 1 = fundamental … 5 = advanced */
  difficulty: 1 | 2 | 3 | 4 | 5;
  submissionType?: SubmissionType;
  /** one or two sentences: what it is and when you use it */
  summary: string;
  /** what "success" means */
  objective: string;
  /** numbered how-to, 3–8 short steps written for the performer */
  steps: string[];
  /** the details that make it work */
  keyDetails: string[];
  commonMistakes: string[];
  /** partner-safety notes; required for every submission, throw and neck/spine/knee technique */
  safety?: string[];
  grips?: string[];
  /** ids of techniques that should be learned first */
  prerequisites?: string[];
  /** ids of techniques that naturally follow when this one works or is defended */
  followUps?: string[];
  /** typical defensive reactions, in plain words */
  commonReactions?: string[];
  /** ids of techniques the opponent typically uses to counter */
  counters?: string[];
  drills?: string[];
  legality?: LegalityNote[];
  tags: string[];
  sources?: TechniqueSource[];
  reviewStatus: ReviewStatus;
  reviewedBy?: string;
  /** ISO date the text was compared with every source listed. Never set without complete `sources`. Not an instructor review. */
  researchChecked?: string;
  /** why a qualified instructor must look at this record before anyone relies on it (for example, sources disagree) */
  needsInstructor?: string;
}

// ------------------------------------------------------------------------------------------------
// Curriculum

/** Where a requirement comes from. The UI always shows this label. */
export type RequirementOrigin =
  | 'official'      // a published federation rule (time-in-grade, minimum age) — cites its source
  | 'legality'      // competition legality at this level
  | 'suggested'     // ROLLFORGE's suggested milestone (not an official requirement of any federation)
  | 'academy'       // added by the user for their own academy
  | 'personal';     // the user's own development goal

export interface CurriculumItem {
  id: string;
  /** technique id from the encyclopedia, or omitted for a free-text milestone */
  techniqueId?: string;
  text?: string;
  origin: RequirementOrigin;
  source?: string;
  /**
   * 'belt' = the same fact, under the same id, is repeated on every stripe of this belt. Screens may show it once per
   * belt. It stays on each stage because users' ticks are stored per stage and item id.
   */
  scope?: 'belt';
  /** which part of a level an item you added yourself belongs to; absent on the built-in items */
  section?: CurriculumSection;
}
/** The parts of a curriculum level that have their own heading, so an academy can add to each. */
export type CurriculumSection = 'concept' | 'positional' | 'defensive' | 'offensive' | 'movement' | 'priority';
export interface CurriculumStage {
  /** e.g. "adult:white:0" (belt + stripes held while working on this stage) */
  id: string;
  system: RankSystem;
  belt: AdultBelt | YouthBelt;
  stripe: number;
  title: string;
  theme: string;
  focus: string[];
  items: CurriculumItem[];
}

// ------------------------------------------------------------------------------------------------
// User records

export interface Profile {
  id: 'me';
  name: string;
  rank: Rank;
  /** ISO date the current belt was awarded (by the user's instructor) */
  beltSince?: string;
  startedTraining?: string;
  academy?: string;
  dominantSide: 'right' | 'left';
  attire: Attire;
  goals: string[];
  weeklyTarget: number;
  competes: boolean;
  look: AthleteLook;
  opponentLook: AthleteLook;
  environment: EnvironmentId;
  quality: 'auto' | 'low' | 'medium' | 'high';
  reduceMotion: boolean;
  createdAt: string;
  onboarded: boolean;
}

export type SessionType = 'class' | 'open-mat' | 'drilling' | 'private' | 'competition' | 'seminar' | 'solo' | 'conditioning';
export type TechniqueOutcome = 'learned' | 'drilled' | 'hit' | 'attempted' | 'got-caught' | 'defended';
export interface SessionTechnique {
  techniqueId: string;
  outcome: TechniqueOutcome;
  count?: number;
}
/** What happened with a position, as opposed to a technique: pinned or held there, or got out of it. */
export type PositionOutcome = 'stuck' | 'escaped';
export interface SessionPositionOutcome {
  position: PositionId;
  outcome: PositionOutcome;
  count?: number;
}
export interface Session {
  id: string;
  /** ISO date-time (local) */
  date: string;
  type: SessionType;
  attire: 'gi' | 'nogi';
  durationMin: number;
  /** live rounds sparred */
  rounds: number;
  /** 1–5 */
  /** 1 to 5; 0 means not rated (the app never fills a rating in) */
  intensity: number;
  /** 1–5 how it felt */
  feel: number;
  techniques: SessionTechnique[];
  positions: PositionId[];
  /** added later, so older entries do not have it: absent means "not recorded", never "no trouble" */
  positionOutcomes?: SessionPositionOutcome[];
  subsFor: number;
  subsAgainst: number;
  notes: string;
  wins?: string;
  struggles?: string;
  instructor?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  // Added with version 2 of the stored data. All optional: absent means "not recorded".
  /** ids from the problem list (data/problems.ts): what went wrong, picked by the user */
  problems?: string[];
  /** what to work on next time, in the user's words */
  next?: string;
  /** techniques to work on next time */
  nextTechniqueIds?: string[];
  /** the game plan this session was about */
  planId?: string;
  /** an earlier session this one carries on from */
  previousSessionId?: string;
}

/** Proficiency states for a technique, in order. `needs-review` is set by the review engine or by mat evidence. */
export type Proficiency = 'unseen' | 'introduced' | 'drilling' | 'situational' | 'live' | 'reliable' | 'needs-review';
export const PROFICIENCY_ORDER: Proficiency[] = ['unseen', 'introduced', 'drilling', 'situational', 'live', 'reliable'];

export interface TechniqueProgress {
  techniqueId: string;
  state: Proficiency;
  /** saved to "my game" */
  inGame: boolean;
  favourite: boolean;
  note?: string;
  // spaced repetition
  due?: string;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  lastReviewed?: string;
  updatedAt: string;
}
export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
export interface ReviewLog {
  id: string;
  techniqueId: string;
  date: string;
  grade: ReviewGrade;
  /** 'recall' = flashcard/quiz, 'mat' = inferred from a logged session */
  source: 'recall' | 'quiz' | 'mat';
}

// Game plans (decision trees)
export type GameNodeKind = 'position' | 'technique' | 'reaction' | 'goal' | 'note';
export interface GameNode {
  id: string;
  kind: GameNodeKind;
  techniqueId?: string;
  label: string;
  x: number;
  y: number;
}
export type GameEdgeKind = 'then' | 'if-defended' | 'if-success' | 'counter';
export interface GameEdge {
  id: string;
  from: string;
  to: string;
  kind: GameEdgeKind;
  label?: string;
}
export interface GamePlan {
  id: string;
  name: string;
  description?: string;
  attire: Attire;
  nodes: GameNode[];
  edges: GameEdge[];
  createdAt: string;
  updatedAt: string;
  /** added with version 2: what the plan is for. Absent means a general plan. Gi or no-gi is `attire`. */
  context?: PlanContext;
  /** added with version 2: the training objective the plan serves, in the user's words */
  objective?: string;
}
export type PlanContext = 'general' | 'competition' | 'open-mat' | 'objective';

// Study notes (added with version 2 of the stored data)

/** A moment inside an authored 3D demo: the step (0-based) and, if the user paused inside it, the time in seconds. */
export interface DemoMoment {
  demoId: string;
  step: number;
  time?: number;
}
export type NoteKind = 'note' | 'question' | 'bookmark';
/** A note, a question for the instructor or a bookmark, with whatever it is about. */
export interface StudyNote {
  id: string;
  kind: NoteKind;
  text: string;
  /** 'done' = read and finished with, or answered */
  status: 'open' | 'done';
  /** what the instructor said, for a question */
  answer?: string;
  techniqueId?: string;
  moment?: DemoMoment;
  position?: PositionId;
  planId?: string;
  nodeId?: string;
  sessionId?: string;
  /** an id from the problem list */
  problemId?: string;
  /** ISO date from which it should be shown again; absent means before the next relevant session */
  due?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** The user's own set of things to review together. */
export interface ReviewCollection {
  id: string;
  name: string;
  description?: string;
  techniqueIds: string[];
  noteIds?: string[];
  createdAt: string;
  updatedAt: string;
}

// Competition
export interface Tournament {
  id: string;
  name: string;
  date: string;
  rulesetId: string;
  division?: string;
  weightClass?: string;
  location?: string;
  attire: 'gi' | 'nogi';
  status: 'planned' | 'done' | 'withdrawn';
  placing?: string;
  notes?: string;
  gamePlanId?: string;
  createdAt: string;
}
export type MatchMethod = 'submission' | 'points' | 'advantages' | 'decision' | 'dq' | 'walkover';
export interface MatchRecord {
  id: string;
  tournamentId?: string;
  date: string;
  result: 'win' | 'loss' | 'draw';
  method: MatchMethod;
  pointsFor: number;
  pointsAgainst: number;
  /** technique id or free text */
  finish?: string;
  durationSec?: number;
  notes?: string;
  createdAt: string;
}

/** User edits to the curriculum (added items, hidden items, check-offs). */
export interface CurriculumMark {
  /** `${stageId}:${itemId}` */
  id: string;
  stageId: string;
  itemId: string;
  done: boolean;
  hidden?: boolean;
  /** user-added item (origin academy/personal) */
  custom?: CurriculumItem;
  updatedAt: string;
}

/** A demo authored or modified in the pose editor. */
export interface CustomDemo {
  id: string;
  demo: TechniqueDemo;
  updatedAt: string;
}

export interface KV {
  key: string;
  value: unknown;
}

/** Why there was no training that day, as the user marked it. A day with nothing on it is "nothing logged", never "skipped". */
export type DayOffReason = 'rest' | 'hurt' | 'sick' | 'busy' | 'skipped';
export interface DayOff {
  /** the day itself, YYYY-MM-DD (local) */
  id: string;
  reason: DayOffReason;
  updatedAt: string;
}
export const DAY_OFF_LABEL: Record<DayOffReason, string> = { rest: 'Rest day', hurt: 'Hurt', sick: 'Sick', busy: 'Busy', skipped: 'Skipped it' };

export interface BackupFile {
  app: 'rollforge';
  schema: number;
  exportedAt: string;
  data: {
    profile: Profile[];
    sessions: Session[];
    progress: TechniqueProgress[];
    reviews: ReviewLog[];
    gamePlans: GamePlan[];
    tournaments: Tournament[];
    matches: MatchRecord[];
    curriculumMarks: CurriculumMark[];
    customDemos: CustomDemo[];
    kv: KV[];
    notes: StudyNote[];
    collections: ReviewCollection[];
    daysOff: DayOff[];
  };
}

// ------------------------------------------------------------------------------------------------
// Labels

export const CATEGORY_LABEL: Record<TechniqueCategory, string> = {
  movement: 'Movement', position: 'Position', escape: 'Escape', 'guard-retention': 'Guard retention', sweep: 'Sweep', pass: 'Guard pass',
  transition: 'Transition', control: 'Control', submission: 'Submission', defense: 'Defense', takedown: 'Takedown',
};
export const POSITION_LABEL: Record<PositionId, string> = {
  standing: 'Standing', 'closed-guard': 'Closed guard', 'open-guard': 'Open guard', 'half-guard': 'Half guard', 'butterfly-guard': 'Butterfly guard',
  'de-la-riva': 'De La Riva', 'spider-lasso': 'Spider / lasso', 'x-guard-slx': 'X-guard / single-leg X', 'seated-guard': 'Seated guard',
  'side-control': 'Side control', 'north-south': 'North-south', 'knee-on-belly': 'Knee on belly', mount: 'Mount', 'back-control': 'Back control',
  turtle: 'Turtle', 'front-headlock': 'Front headlock', 'leg-entanglement': 'Leg entanglement', solo: 'Solo',
};
export const PROFICIENCY_LABEL: Record<Proficiency, string> = {
  unseen: 'Unseen', introduced: 'Introduced', drilling: 'Drilling', situational: 'Situational', live: 'Hitting live', reliable: 'Reliable', 'needs-review': 'Needs review',
};
export const PROFICIENCY_HELP: Record<Proficiency, string> = {
  unseen: 'Not studied yet', introduced: 'Seen it, know what it is', drilling: 'Can do it on a cooperating partner', situational: 'Works in positional sparring',
  live: 'Have hit it in free rolling', reliable: 'Works on resisting partners at my level', 'needs-review': 'Slipping — due for a refresh',
};
export const SESSION_LABEL: Record<SessionType, string> = {
  class: 'Class', 'open-mat': 'Open mat', drilling: 'Drilling', private: 'Private', competition: 'Competition', seminar: 'Seminar', solo: 'Solo', conditioning: 'S&C',
};
export const OUTCOME_LABEL: Record<TechniqueOutcome, string> = {
  learned: 'Learned', drilled: 'Drilled', hit: 'Hit it live', attempted: 'Attempted', 'got-caught': 'Got caught', defended: 'Defended it',
};
