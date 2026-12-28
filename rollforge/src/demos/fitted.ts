// The authored demos say what each athlete is doing; some of their key poses are then fitted numerically so that the
// movement between them stays inside joint ranges and out of the other body. The fit replaces the pose at a key's time.
// Draft either way: fitting makes a movement possible for a body, not correct as jiu-jitsu.
import type { TechniqueDemo } from '../engine/demo';
import { FITTED } from './fitted/index';

export function fitted(d: TechniqueDemo): TechniqueDemo {
  const fit = FITTED[d.id];
  if (!fit) return d;
  let was: unknown, now: TechniqueDemo['keys'][number]['pose'] | undefined;
  const keys = d.keys.map((k) => {
    // keys that hold one pose stay one object: that is how the movement knows to come to rest there
    const pose = k.pose === was && now ? now : fit[String(k.t)] ?? k.pose;
    was = k.pose;
    now = pose;
    return { ...k, pose };
  });
  return { ...d, keys };
}
