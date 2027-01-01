// The goals a person can pick. Kept apart from the coach so the first screens do not load all of it.
import type { TechniqueCategory } from '../data/types';

export interface GoalFocus {
  /** suggestions about these categories serve the goal */
  categories: TechniqueCategory[];
  /** rules that serve the goal whatever technique they name */
  rules: string[];
}

/** What each goal the user can pick changes. Every goal in the list must change something: a test checks it. */
export const GOAL_FOCUS: Record<string, GoalFocus> = {
  'Solid fundamentals': { categories: ['movement', 'position'], rules: ['curriculum-next'] },
  'Escapes and defence': { categories: ['escape', 'defense'], rules: ['defensive-gap'] },
  'Build a guard game': { categories: ['guard-retention', 'sweep'], rules: [] },
  'Guard passing': { categories: ['pass'], rules: [] },
  Submissions: { categories: ['submission'], rules: [] },
  Takedowns: { categories: ['takedown'], rules: [] },
  Competition: { categories: [], rules: ['competition'] },
  Fitness: { categories: [], rules: ['consistency'] },
  'Self-defence': { categories: ['takedown', 'escape'], rules: [] },
};
export const GOALS = Object.keys(GOAL_FOCUS);
/** What the screen shows. The names above are stored in profiles and never change; two of them use an older spelling. */
export const goalLabel = (goal: string): string => goal.replace(/defence/g, 'defense');
