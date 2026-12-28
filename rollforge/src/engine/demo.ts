// Technique demo format: authored keyframes of paired poses + instructional steps.
// This is the whole authoring pipeline's data contract — the pose editor exports exactly this.
import { blendPair, mirrorPair, type AthleteId, type PairPose, type Target } from './pose';
import { mirrorName } from './skeleton';

export type Ease = 'io' | 'in' | 'out' | 'lin' | 'hold';
export type CameraPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'povA' | 'povB' | 'low';

export interface DemoKey {
  /** seconds */
  t: number;
  pose: PairPose;
  /** easing INTO this key from the previous one. Left out: the movement flows through keys and only settles where the pose holds. */
  ease?: Ease;
  label?: string;
}
export interface ArrowSpec {
  who: AthleteId;
  from: Target;
  /** left out: the arrow draws the way `from` really goes in the rest of the step, so it cannot point the wrong way */
  to?: Target;
  /** arc height in metres */
  lift?: number;
}
export interface GripSpec {
  who: AthleteId;
  hand: 'L' | 'R';
  label: string;
}
export interface ContactSpec {
  who: AthleteId;
  at: Target;
  label: string;
}
export interface DemoStep {
  title: string;
  from: number;
  to: number;
  cue: string;
  details?: string[];
  camera?: CameraPreset;
  /** a viewing direction (from the point of interest toward the camera) that shows this step better than any preset; `camera` is the fallback */
  view?: [number, number, number];
  /** the point of the step is small (a grip, a lock): frame the marked parts and grips closely instead of both whole bodies */
  close?: boolean;
  highlight?: { A?: string[]; B?: string[] };
  arrows?: ArrowSpec[];
  grips?: GripSpec[];
  contacts?: ContactSpec[];
}
export interface TechniqueDemo {
  id: string;
  name: string;
  /** encyclopedia record this demonstrates (if any) */
  techniqueId?: string;
  kind: 'position' | 'technique';
  attire: 'gi' | 'nogi' | 'both';
  /** who is who, in plain words */
  roles: { A: string; B: string };
  keys: DemoKey[];
  steps: DemoStep[];
  camera?: CameraPreset;
  /** solo drill: only athlete A is shown */
  solo?: boolean;
  /** chest-to-back demos: a shorter athlete A sits higher so the shoulders still line up */
  level?: boolean;
  /** honest content status: authored by the dev team, not yet checked by a qualified instructor */
  review: 'draft' | 'instructor-reviewed';
  /** set when the movement is known to be wrong: one plain sentence saying what, for the app to show instead of trusting it */
  beingCorrected?: string;
  /** wrong enough that playing it would teach the fault: the player covers the scene and shows only the written steps */
  withheld?: boolean;
  notes?: string;
}

export const demoDuration = (d: TechniqueDemo) => d.keys[d.keys.length - 1].t;

function ease(kind: Ease | undefined, x: number): number {
  switch (kind) {
    case 'lin': return x;
    case 'in': return x * x;
    case 'out': return 1 - (1 - x) * (1 - x);
    case 'hold': return x < 1 ? 0 : 1;
    default: return x * x * (3 - 2 * x);
  }
}

/** True where the exchange rests: clip ends and either side of a hold. */
function restsAt(k: DemoKey[], i: number): boolean {
  return i <= 0 || i >= k.length - 1 || k[i].pose === k[i - 1].pose || k[i].pose === k[i + 1].pose;
}
/** Carry speed through intermediate keys (cubic Hermite with end slopes), so a move does not stop at every key. */
const FLOW = 0.8;
function flow(x: number, m0: number, m1: number): number {
  const x2 = x * x, x3 = x2 * x;
  return (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) + (x3 - x2) * m1;
}

/** Evaluate the paired pose of a demo at time t. */
export function samplePose(d: TechniqueDemo, t: number, mirror = false): PairPose {
  const k = d.keys;
  let pose: PairPose;
  if (t <= k[0].t) pose = k[0].pose;
  else if (t >= k[k.length - 1].t) pose = k[k.length - 1].pose;
  else {
    let i = 1;
    while (k[i].t < t) i++;
    const a = k[i - 1], b = k[i];
    const x = (t - a.t) / Math.max(b.t - a.t, 1e-6);
    pose = blendPair(a.pose, b.pose, b.ease ? ease(b.ease, x) : flow(x, restsAt(k, i - 1) ? 0 : FLOW, restsAt(k, i) ? 0 : FLOW));
  }
  return mirror ? mirrorPair(pose) : pose;
}

export function stepAt(d: TechniqueDemo, t: number): number {
  for (let i = d.steps.length - 1; i >= 0; i--) if (t >= d.steps[i].from - 1e-6) return i;
  return 0;
}

export function mirrorTargetSpec(t: Target): Target {
  let a = t.a;
  if (a && a !== 'world') {
    const [who, name] = a.split(':');
    a = who + ':' + mirrorName(name);
  }
  return { a, p: [-t.p[0], t.p[1], t.p[2]] };
}

export function mirrorParts(parts: string[] | undefined): string[] | undefined {
  return parts?.map((p) => (/L$/.test(p) ? p.slice(0, -1) + 'R' : /R$/.test(p) ? p.slice(0, -1) + 'L' : p));
}
