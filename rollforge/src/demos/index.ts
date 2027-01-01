// Animation registry: every authored 3D demonstration, what the app shows of them, and lookups from encyclopedia records.
import type { TechniqueDemo } from '../engine/demo';
import { AVATAR_IDLE, POSITION_DEMOS as AUTHORED_POSITIONS } from './positions';
import { TECHNIQUE_DEMOS as AUTHORED_TECHNIQUES } from './techniques';

// position demos illustrate these encyclopedia records
const POSITION_LINK: Record<string, string> = {
  'pos-closed-guard': 'closed-guard-position',
  'pos-side-control': 'side-control-position',
  'pos-mount': 'mount-position',
  'pos-back-control': 'back-control-position',
};
for (const d of AUTHORED_POSITIONS) d.techniqueId ??= POSITION_LINK[d.id];

/**
 * Taken out of the app (owner, 1 January 2027: what is not good enough to show is removed, not labelled). These have no
 * player, list entry, count, link or 3D tag, and no notice in their place: the technique page shows its written steps.
 * The authored movement stays in the source so it can be repaired. The sentence is the reason, for the people who repair it;
 * no screen shows it. Take an entry out only when the demo has no error on any body pair and has been looked at.
 */
export const REMOVED_DEMOS: Record<string, string> = {
  'tech-rnc': 'Arms pass through the partner and through their own arms, and the choking arm leaves the neck (errors on all 11 body pairs).',
  'tech-scissor-sweep': 'A shin goes through the top player’s hips and hands spin or sink as the partner is tipped over (errors on 7 of 11 body pairs).',
};

/** Everything authored, shown or not: for repair work and for tests of the engine. Screens use the lists below. */
export const AUTHORED_DEMOS: TechniqueDemo[] = [...AUTHORED_POSITIONS, ...AUTHORED_TECHNIQUES];
const shown = (d: TechniqueDemo) => !Object.hasOwn(REMOVED_DEMOS, d.id);

export const POSITION_DEMOS = AUTHORED_POSITIONS.filter(shown);
export const TECHNIQUE_DEMOS = AUTHORED_TECHNIQUES.filter(shown);
export const ALL_DEMOS: TechniqueDemo[] = [...POSITION_DEMOS, ...TECHNIQUE_DEMOS];
export const demoById = (id: string) => ALL_DEMOS.find((d) => d.id === id);
export const demoForTechnique = (techniqueId: string) => ALL_DEMOS.find((d) => d.techniqueId === techniqueId);
/** what may be counted and badged as "in 3D" */
export const DEMO_TECHNIQUE_IDS = new Set(ALL_DEMOS.map((d) => d.techniqueId).filter((x): x is string => !!x));
export { AVATAR_IDLE };
