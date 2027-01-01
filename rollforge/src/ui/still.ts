// A demo whose every keyframe is the same pose is a picture to look round, not a movement. The player leaves out its
// timeline and step counter, and the positions list keeps it apart from the moves.
import type { TechniqueDemo } from '../engine/demo';

export function isStill(demo: Pick<TechniqueDemo, 'keys'>): boolean {
  const pose = (k: TechniqueDemo['keys'][number]) => JSON.stringify({ ...k, t: 0 });
  const first = demo.keys[0] && pose(demo.keys[0]);
  return demo.keys.every((k) => pose(k) === first);
}
