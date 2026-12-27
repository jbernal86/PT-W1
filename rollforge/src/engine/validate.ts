// Demo validation: runs the solver across a demo's whole timeline and reports where the authored
// keyframes ask for something the bodies cannot do. Used by the pose editor (warnings panel),
// by `npm run check:demos` and by the unit tests. It checks mechanics, NOT technical BJJ accuracy.
import { DEFAULT_BODY, BONES, buildRig, type BodyParams } from './skeleton';
import { newSolved, solvePair, type SolveIssue } from './pose';
import { demoDuration, samplePose, type TechniqueDemo } from './demo';
import { newCapsules, pairOverlaps, updateCapsules } from './collide';

export interface DemoWarning {
  severity: 'error' | 'warn' | 'info';
  kind: 'reach' | 'ground' | 'timing' | 'structure' | 'overlap';
  t?: number;
  who?: 'A' | 'B';
  part?: string;
  amount?: number;
  message: string;
}

export interface ValidateOptions {
  bodyA?: BodyParams;
  bodyB?: BodyParams;
  /** seconds between samples */
  dt?: number;
  /** reach error (m) that counts as a warning / error */
  reachWarn?: number;
  reachError?: number;
}

const GROUND_TOL = -0.035;
// Body-through-body limits, measured on the contact capsules after the solver has resolved what it can.
// A grip or a tight pin overlaps a few centimetres; a limb passing through the other body overlaps far more.
const OVERLAP_WARN = 0.045;
const OVERLAP_ERROR = 0.07;
const OVERLAP_GRIP = 0.06;
const END_PART = /^(hand|foot)/;
const OVERLAP_ERROR_RATIO = 0.45;
const PART_LABEL: Record<string, string> = {
  hips: 'hips', waist: 'waist', ribs: 'ribs', chest: 'chest', neck: 'neck', head: 'head',
  upperArmL: 'left upper arm', upperArmR: 'right upper arm', forearmL: 'left forearm', forearmR: 'right forearm', handL: 'left hand', handR: 'right hand',
  thighL: 'left thigh', thighR: 'right thigh', shinL: 'left shin', shinR: 'right shin', footL: 'left foot', footR: 'right foot',
};

export function validateDemo(d: TechniqueDemo, o: ValidateOptions = {}): DemoWarning[] {
  const out: DemoWarning[] = [];
  const dt = o.dt ?? 0.1, reachWarn = o.reachWarn ?? 0.06, reachError = o.reachError ?? 0.15;

  // ---- structure / timing
  if (d.keys.length < 2) out.push({ severity: 'error', kind: 'structure', message: 'A demo needs at least two keyframes.' });
  for (let i = 1; i < d.keys.length; i++) {
    if (d.keys[i].t <= d.keys[i - 1].t) out.push({ severity: 'error', kind: 'timing', t: d.keys[i].t, message: `Keyframe ${i + 1} is not later than keyframe ${i}.` });
  }
  const dur = demoDuration(d);
  if (!d.steps.length) out.push({ severity: 'warn', kind: 'structure', message: 'No instructional steps.' });
  d.steps.forEach((s, i) => {
    if (s.to <= s.from) out.push({ severity: 'error', kind: 'timing', t: s.from, message: `Step ${i + 1} (“${s.title}”) has no duration.` });
    if (s.to > dur + 1e-6) out.push({ severity: 'warn', kind: 'timing', t: s.to, message: `Step ${i + 1} ends after the last keyframe.` });
    if (i > 0 && Math.abs(s.from - d.steps[i - 1].to) > 1e-6) out.push({ severity: 'warn', kind: 'timing', t: s.from, message: `Gap or overlap between steps ${i} and ${i + 1}.` });
    if (!s.cue.trim()) out.push({ severity: 'warn', kind: 'structure', t: s.from, message: `Step ${i + 1} has no coaching cue.` });
  });

  // ---- mechanics: solve the whole timeline
  const A = newSolved(buildRig(o.bodyA ?? DEFAULT_BODY));
  const B = newSolved(buildRig(o.bodyB ?? DEFAULT_BODY));
  const capsA = newCapsules(), capsB = newCapsules();
  const worst = new Map<string, DemoWarning>();
  const note = (w: DemoWarning) => {
    const k = `${w.kind}:${w.who}:${w.part}`;
    const prev = worst.get(k);
    if (!prev || (w.amount ?? 0) > (prev.amount ?? 0)) worst.set(k, w);
  };
  for (let t = 0; t <= dur + 1e-6; t += dt) {
    const issues: SolveIssue[] = [];
    solvePair(samplePose(d, t), A, B, issues);
    for (const is of issues) {
      if (d.solo && is.athlete === 'B') continue;
      if (is.kind === 'reach' && is.amount >= reachWarn) {
        note({ severity: is.amount >= reachError ? 'error' : 'warn', kind: 'reach', t, who: is.athlete, part: is.part, amount: is.amount,
          message: `${is.athlete} ${is.part} cannot reach its target (${(is.amount * 100).toFixed(0)} cm short) at ${t.toFixed(1)} s.` });
      }
    }
    if (!d.solo) {
      updateCapsules(A, capsA);
      updateCapsules(B, capsB);
      for (const o of pairOverlaps(capsA, capsB, OVERLAP_WARN)) {
        // a hand or foot holding on sits a little inside what it holds
        if (o.depth < OVERLAP_GRIP && (END_PART.test(o.a) || END_PART.test(o.b))) continue;
        const bad = o.depth >= OVERLAP_ERROR && o.ratio >= OVERLAP_ERROR_RATIO;
        note({ severity: bad ? 'error' : 'warn', kind: 'overlap', t, who: 'A', part: `${o.a}/${o.b}`, amount: o.depth,
          message: `A ${PART_LABEL[o.a] ?? o.a} is ${(o.depth * 100).toFixed(0)} cm inside B ${PART_LABEL[o.b] ?? o.b} at ${t.toFixed(1)} s.` });
      }
    }
    for (const [who, s] of [['A', A], ['B', B]] as const) {
      if (d.solo && who === 'B') continue;
      for (let i = 0; i < BONES.length; i++) {
        const y = s.pos[i].y;
        if (y < GROUND_TOL) {
          note({ severity: y < -0.08 ? 'error' : 'warn', kind: 'ground', t, who, part: BONES[i], amount: -y,
            message: `${who} ${BONES[i]} is ${(-y * 100).toFixed(0)} cm below the mat at ${t.toFixed(1)} s.` });
        }
      }
    }
  }
  out.push(...worst.values());
  return out.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
}

export const hasErrors = (w: DemoWarning[]) => w.some((x) => x.severity === 'error');
