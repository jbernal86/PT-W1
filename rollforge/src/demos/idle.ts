// The athlete standing easy on the setup, settings and Home screens. Kept apart from the technique demos so that
// the first screen does not have to download them.
import type { TechniqueDemo } from '../engine/demo';
import { leg, on, pose, supine, w } from './author';

// ---------------------------------------------------------------------------------------------
// Solo idle used for the profile avatar (dashboard, onboarding, customisation preview). Not a technique.
const PARKED = supine({ root: { p: [3, 0.165, 3], r: [0, -90, 0] }, legL: { t: on('self:pelvis', 0.2, -0.5, 0.3) }, legR: { t: on('self:pelvis', -0.2, -0.5, 0.3) } });
const idle = (sink: number, sway: number) => pose({
  A: {
    // standing easy, holding the belt either side of the knot with the elbows down; the weight drifts from one leg to the other and the chest breathes
    root: { p: [sway, 0.962 - sink, 0], r: [1 + sink * 60, 7 + sway * 120, sway * -60] },
    spine: [2 - sink * 90, -2, sway * 50],
    head: [2 + sink * 60, -4 - sway * 90, 0],
    armL: { t: on('self:pelvis', 0.075, 0.06, 0.17), hand: 'fist', pole: [0.5, -0.8, -0.6] },
    armR: { t: on('self:pelvis', -0.075, 0.06, 0.17), hand: 'fist', pole: [-0.5, -0.8, -0.6] },
    legL: { t: w(0.15, 0.085, 0.045), footRot: [0, 16] },
    legR: { t: w(-0.15, 0.085, -0.045), footRot: [0, 18] },
  },
  B: PARKED,
});
export const AVATAR_IDLE: TechniqueDemo = {
  id: 'avatar-idle', name: 'Standing easy', kind: 'position', attire: 'both', solo: true, roles: { A: '', B: '' }, review: 'draft', camera: 'front',
  keys: [{ t: 0, pose: idle(0, 0) }, { t: 1.7, pose: idle(0.025, 0.012) }, { t: 3.4, pose: idle(0, 0) }],
  steps: [{ title: 'Standing easy', from: 0, to: 3.4, cue: 'Standing easy, hands on the belt.' }],
};
