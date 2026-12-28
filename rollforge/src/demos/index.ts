// Animation registry: every authored 3D demonstration, plus lookups from encyclopedia records.
import type { TechniqueDemo } from '../engine/demo';
import { AVATAR_IDLE, POSITION_DEMOS } from './positions';
import { TECHNIQUE_DEMOS } from './techniques';

// position demos illustrate these encyclopedia records
const POSITION_LINK: Record<string, string> = {
  'pos-closed-guard': 'closed-guard-position',
  'pos-side-control': 'side-control-position',
  'pos-mount': 'mount-position',
  'pos-back-control': 'back-control-position',
};
for (const d of POSITION_DEMOS) d.techniqueId ??= POSITION_LINK[d.id];

export const ALL_DEMOS: TechniqueDemo[] = [...POSITION_DEMOS, ...TECHNIQUE_DEMOS];
export const demoById = (id: string) => ALL_DEMOS.find((d) => d.id === id);
export const demoForTechnique = (techniqueId: string) => ALL_DEMOS.find((d) => d.techniqueId === techniqueId);
// what may be counted and badged as "in 3D": a withheld movement is not shown, so it does not count
export const DEMO_TECHNIQUE_IDS = new Set(ALL_DEMOS.filter((d) => !d.withheld).map((d) => d.techniqueId).filter((x): x is string => !!x));
export { AVATAR_IDLE, POSITION_DEMOS, TECHNIQUE_DEMOS };
