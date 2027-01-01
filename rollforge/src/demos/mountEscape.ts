// Elbow-knee escape from mount, following the written record 'elbow-knee-mount-escape' step by step: frames and elbows first,
// bottom leg flat, hips away, bottom knee out under the top player's ankle into half guard, then the same for the other leg,
// and the guard is closed. A is on top, B escapes (turning onto B's left side first).
// Content status: written by the dev team from widely taught fundamentals. NOT reviewed by a qualified instructor.
import type { TechniqueDemo } from '../engine/demo';
import { pose } from './author';
import { MOUNT } from './positions';
import { MOUNT_ESCAPE_KEYS, MOUNT_ESCAPE_TIMES } from './mountEscapeKeys';

// a pose named at two times is one object: that is how the movement knows to come to rest there
const poses = { mount: pose(MOUNT), ...MOUNT_ESCAPE_KEYS };

export const MOUNT_ESCAPE: TechniqueDemo = {
  id: 'tech-mount-escape', name: 'Elbow-knee mount escape', techniqueId: 'elbow-knee-mount-escape', kind: 'technique', attire: 'both',
  roles: { A: 'Top — mount', B: 'Escaping' }, review: 'draft', camera: 'iso',
  keys: MOUNT_ESCAPE_TIMES.map(([t, n]) => ({ t, pose: poses[n as keyof typeof poses] })),
  steps: [
    { title: 'Frame and turn', from: 0, to: 3.0, cue: 'Elbows in, frame on their hip and turn onto one side.', camera: 'iso', view: [0.8, 0.6, -0.5],
      highlight: { B: ['armL', 'armR'] },
      details: ['A frame is a stiff forearm or hand that holds the space; it does not push them off', 'Elbows stay close to your ribs'] },
    { title: 'Bottom leg flat', from: 3.0, to: 3.8, cue: 'Lay your bottom leg flat on the mat.', camera: 'iso', view: [0.9, 0.65, 0.35],
      highlight: { B: ['legL'] }, details: ['A raised bottom knee leaves their leg nowhere to go'] },
    { title: 'Hips away', from: 3.8, to: 5.0, cue: 'Hold their knee with your elbow and forearm and shrimp your hips away.', camera: 'iso', view: [1, 0.3, 0.1],
      highlight: { B: ['armL', 'hips'] }, details: ['Move yourself out from under them; do not try to lift them off'] },
    { title: 'Knee through', from: 5.0, to: 8.6, cue: 'Slide your bottom knee out under their ankle and trap that leg in half guard.', camera: 'iso', view: [0.75, 0.55, 0.65],
      highlight: { B: ['legL', 'legR'] }, details: ['The bottom knee comes out first, then the top leg closes over their ankle', 'One of their legs is now between yours'] },
    { title: 'Frame the other side', from: 8.6, to: 11.4, cue: 'Turn the other way and frame on their other hip.', camera: 'iso', view: [-1, 0.25, -0.1],
      highlight: { B: ['armR'] }, details: ['Now the other arm holds the space', 'The leg you already freed keeps their leg trapped'] },
    { title: 'Free the second leg', from: 11.4, to: 14.8, cue: 'Shrimp again and free your second leg.', camera: 'iso', view: [-0.75, 0.6, 0.6],
      highlight: { B: ['legR'] }, details: ['The top leg unhooks, comes back inside, and its knee goes out under their other ankle'] },
    { title: 'Close the guard', from: 14.8, to: 19.8, cue: 'Bring both knees up beside their hips and close your guard.', camera: 'iso', view: [0.8, 0.6, 0.4],
      highlight: { B: ['legL', 'legR'] }, details: ['Cross your ankles behind their back', 'Your hands finish on their chest, holding them off while you lock the guard'] },
  ],
};
