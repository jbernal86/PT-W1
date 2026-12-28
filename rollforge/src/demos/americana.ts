// Americana from mount, B's right arm. Status: draft, not reviewed by a qualified instructor.
// Mechanics follow docs/research/americana-from-mount.md (sources and the points still unverified are listed there).
// The key poses below were fitted numerically so that, on the reference bodies, every joint stays inside its range
// (src/engine/anatomy.ts), the two grips sit on what they hold, the threading arm passes under the upper arm and the
// trapped arm keeps its "L". A hand-edited number here can break any of those: re-run `npm run check:demos -- americana`.
import { AMERICANA_KEYS as K } from './americanaKeys';
import { change, on, pose } from './author';
import { MOUNT } from './positions';
import type { TechniqueDemo } from '../engine/demo';
import type { PairPose } from '../engine/pose';

// the movement starts and ends in the mount position itself. A's knees and B's far arm are the base: they stay put
const START = pose(change(MOUNT, { legL: { ...MOUNT.A.legL, pinned: true }, legR: { ...MOUNT.A.legR, pinned: true } }));

// B's free hand on its way out to the mat (and back): lifted wide, so that it clears A's reaching arm instead of going through it
const CLEAR: PairPose = { A: K.over.A, B: { ...K.over.B, armR: { t: { p: [-0.5, 0.45, -0.32] }, hand: 'relaxed', pole: [-0.968, 0.135, -0.213], poleWorld: true } } };

export const AMERICANA: TechniqueDemo = {
  id: 'tech-americana-mount', name: 'Americana from mount', techniqueId: 'americana-from-mount', kind: 'technique', attire: 'both',
  roles: { A: 'Top — attacking', B: 'Bottom' }, review: 'draft', camera: 'iso',
  beingCorrected: 'The top athlete’s arm still presses into the partner’s arm and chest as it goes under to lock, most on very big athletes.',
  keys: [
    // wait, then take the wrist to the mat
    { t: 0, pose: START }, { t: 0.8, pose: START }, { t: 0.97, pose: CLEAR }, { t: 1.15, pose: K.over }, { t: 1.5, pose: K.drift }, { t: 1.95, pose: K.reach }, { t: 2.25, pose: K.grip }, { t: 2.6, pose: K.pin }, { t: 3, pose: K.pin },
    // the second hand goes beside the arm, under the upper arm and takes the own wrist
    { t: 3.2, pose: K.side }, { t: 3.35, pose: K.mid }, { t: 3.5, pose: K.round }, { t: 3.8, pose: K.thread }, { t: 4.15, pose: K.close }, { t: 4.46, pose: K.lock }, { t: 4.9, pose: K.lock },
    // slide toward the hip, then lift a few centimetres; the free hand taps
    { t: 5.9, pose: K.slide }, { t: 6.9, pose: K.lift }, { t: 7.2, pose: K.lift },
    { t: 7.45, pose: K.tap }, { t: 7.65, pose: K.tapOff }, { t: 7.85, pose: K.tap }, { t: 8.05, pose: K.tapOff }, { t: 8.25, pose: K.tap },
    // everything comes undone in the order it was made
    { t: 8.85, pose: K.slide }, { t: 9.15, pose: K.lock }, { t: 9.33, pose: K.close }, { t: 9.5, pose: K.unclose }, { t: 9.9, pose: K.thread }, { t: 10.2, pose: K.round }, { t: 10.32, pose: K.mid }, { t: 10.5, pose: K.side }, { t: 10.7, pose: K.pin },
    { t: 11, pose: K.grip }, { t: 11.2, pose: K.reach }, { t: 11.52, pose: K.drift }, { t: 11.7, pose: K.over }, { t: 11.85, pose: CLEAR }, { t: 12, pose: START }, { t: 12.2, pose: START },
  ],
  steps: [
    { title: 'Stable mount', from: 0, to: 0.8, cue: 'Hips heavy, knees beside the ribs. Wait for an arm to drift away from the body.', camera: 'iso', view: [-0.6, 0.6, 0.5] },
    { title: 'Pin the wrist', from: 0.8, to: 3.0, cue: 'Same-side hand takes the wrist, palm down. Drive it to the mat with your elbow by their ear.', camera: 'back', view: [-0.5, 1.2, 0.65], close: true,
      highlight: { B: ['upperArmR', 'forearmR'] },
      details: ['The other hand helps near their elbow, then lets go', 'Their arm makes an “L”: back of the hand down, fingers past their head', 'Bring your chest down with the hand'],
      grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }] },
    { title: 'Figure-four', from: 3.0, to: 4.9, cue: 'Thread your other hand under their upper arm and take your own wrist.', camera: 'back', view: [-0.5, 1.25, 0.65], close: true,
      highlight: { B: ['upperArmR', 'forearmR'] },
      details: ['Your first hand never leaves their wrist', 'Thumbs on the same side as the fingers', 'Head low, clear of both grips'],
      grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'Slide toward the hip', from: 4.9, to: 5.9, cue: 'Drag the back of their hand along the mat toward their hip.', camera: 'top', view: [-0.3, 1.35, 0.7], close: true,
      highlight: { B: ['upperArmR', 'forearmR'] },
      details: ['The hand stays on the mat', 'Their elbow comes in toward the ribs and stays bent'],
      arrows: [{ who: 'B', from: on('self:handR') }],
      grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'Lift the elbow, slowly', from: 5.9, to: 7.2, cue: 'Keep the hand down and raise the elbow only a few centimeters.', camera: 'right', view: [-0.8, 0.45, 0.55], close: true,
      highlight: { B: ['upperArmR', 'forearmR'] },
      details: ['Slow enough for them to tap', 'Their shoulder stays on the mat'],
      arrows: [{ who: 'B', from: on('self:elbowR') }],
      grips: [{ who: 'A', hand: 'L', label: 'Wrist pin' }, { who: 'A', hand: 'R', label: 'Own wrist' }] },
    { title: 'The tap', from: 7.2, to: 8.25, cue: 'Two clear taps. Stop adding pressure at once.', camera: 'back', view: [0.3, 0.8, -0.55],
      highlight: { B: ['upperArmL', 'forearmL'] },
      details: ['A spoken “tap” or a foot tapping the mat means the same'] },
    { title: 'Let go safely', from: 8.25, to: 12.2, cue: 'Elbow down first, then your hand out from under, then the wrist. Sit up and reset.', camera: 'back', view: [-0.55, 0.72, -0.42],
      details: ['Never drop or throw the arm', 'Let them bring the arm back themselves'] },
  ],
};
