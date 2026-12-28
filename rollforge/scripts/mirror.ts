// A demo with left and right swapped, as it is authored (the app mirrors the planned clip instead: mirrorClip).
// Used by `check-demos -- --mirror` to show that nothing in the planner or the checks favours one side.
import { mirrorParts, mirrorTargetSpec, type TechniqueDemo } from '../src/engine/demo';
import { mirrorPair } from '../src/engine/pose';
import { mirrorName } from '../src/engine/skeleton';
import type { HoldSpec } from '../src/engine/validate';

const other = (h: 'L' | 'R') => (h === 'L' ? 'R' : 'L');

export function mirrorDemo(d: TechniqueDemo): TechniqueDemo {
  return {
    ...d,
    keys: d.keys.map((k) => ({ ...k, pose: mirrorPair(k.pose) })),
    steps: d.steps.map((s) => ({
      ...s,
      view: s.view && [-s.view[0], s.view[1], s.view[2]],
      highlight: s.highlight && { A: mirrorParts(s.highlight.A), B: mirrorParts(s.highlight.B) },
      grips: s.grips?.map((g) => ({ ...g, hand: other(g.hand) })),
      contacts: s.contacts?.map((c) => ({ ...c, at: mirrorTargetSpec(c.at) })),
      arrows: s.arrows?.map((a) => ({ ...a, from: mirrorTargetSpec(a.from), ...(a.to && { to: mirrorTargetSpec(a.to) }) })),
    })),
  };
}

/** `self:wristL` keeps its prefix; `mat` and the trunk's parts have no side. */
const flip = (s: string) => (s.startsWith('self:') ? 'self:' + mirrorName(s.slice(5)) : mirrorName(s));

export function mirrorHold(h: HoldSpec): HoldSpec {
  return { ...h, part: flip(h.part), on: flip(h.on) };
}
