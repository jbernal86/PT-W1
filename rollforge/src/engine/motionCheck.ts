// Motion quality checks on a finished clip: pass-through, mat, snapping, joint limits, sliding feet, slipping grips.
// These are mechanical checks on simplified bodies. Passing them does not make a technique correct or good looking.
import { Quaternion, Vector3 } from 'three';
import { BONE_INDEX, DEFAULT_BODY, SIDES, buildRig, type BodyParams } from './skeleton';
import { newSolved, targetWorld, type SolvedAthlete } from './pose';
import { samplePose, type TechniqueDemo } from './demo';
import { newCapsules, pairOverlaps, updateCapsules } from './collide';
import { HIP_LIMIT, hipRotation, sampleClip, type MotionClip } from './motion';

export type MotionIssueKind = 'overlap' | 'ground' | 'snap' | 'joint' | 'slide' | 'grip';
export interface MotionIssue {
  kind: MotionIssueKind;
  who: 'A' | 'B';
  part: string;
  t: number;
  /** metres, m/s² or degrees depending on kind */
  amount: number;
  /** overlap only: depth as a share of the two radii */
  ratio?: number;
}
export type Sampler = (t: number, A: SolvedAthlete, B: SolvedAthlete) => void;

const JOINTS = ['pelvis', 'spine2', 'head', 'forearmL', 'forearmR', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR'];
const deg = (a: number) => (a * 180) / Math.PI;

/** Worst value of each (kind, who, part) over the clip. */
export function checkMotion(d: TechniqueDemo, duration: number, sample: Sampler, o: { bodyA?: BodyParams; bodyB?: BodyParams; dt?: number; mirror?: boolean } = {}): MotionIssue[] {
  const dt = o.dt ?? 1 / 30, n = Math.round(duration / dt) + 1;
  const rigA = buildRig(o.bodyA ?? DEFAULT_BODY), rigB = buildRig(o.bodyB ?? DEFAULT_BODY);
  const A = newSolved(rigA), B = newSolved(rigB), ca = newCapsules(), cb = newCapsules();
  const worst = new Map<string, MotionIssue>();
  const note = (i: MotionIssue) => {
    const k = `${i.kind}:${i.who}:${i.part}`, p = worst.get(k);
    if (!p || i.amount > p.amount) worst.set(k, i);
  };
  const hist: Vector3[][][] = [[], []];
  const v = new Vector3(), w = new Vector3(), h = new Vector3(), q = new Quaternion();
  for (let f = 0; f < n; f++) {
    const t = Math.min(f * dt, duration);
    sample(t, A, B);
    if (!d.solo) {
      updateCapsules(A, ca);
      updateCapsules(B, cb);
      for (const x of pairOverlaps(ca, cb, 0.02)) note({ kind: 'overlap', who: 'A', part: `${x.a}/${x.b}`, t, amount: x.depth, ratio: x.ratio });
    }
    const pose = samplePose(d, t, o.mirror);
    for (const [k, s, other] of [[0, A, B], [1, B, A]] as const) {
      const who = k ? 'B' : 'A';
      if (k && d.solo) continue;
      const row = JOINTS.map((j) => s.pos[BONE_INDEX[j]].clone());
      hist[k].push(row);
      const H = hist[k];
      for (const p of ['pelvis', 'spine2', 'head', 'forearmL', 'forearmR', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR']) {
        const y = s.pos[BONE_INDEX[p]].y;
        if (y < -0.005) note({ kind: 'ground', who, part: p, t, amount: -y });
      }
      if (H.length >= 3) for (let j = 0; j < JOINTS.length; j++) {
        const a = v.copy(H[f][j]).addScaledVector(H[f - 1][j], -2).add(H[f - 2][j]).length() / (dt * dt);
        note({ kind: 'snap', who, part: JOINTS[j], t, amount: a });
      }
      for (const side of SIDES) {
        const I = BONE_INDEX, hip = s.pos[I['thigh' + side]], knee = s.pos[I['shin' + side]], ankle = s.pos[I['foot' + side]];
        v.subVectors(knee, hip).normalize();
        w.subVectors(ankle, knee).normalize();
        const bend = Math.acos(Math.min(1, Math.max(-1, v.dot(w))));
        if (bend > 2.72) note({ kind: 'joint', who, part: 'knee' + side, t, amount: deg(bend) });
        if (bend > 0.25) {
          const hinge = new Vector3().crossVectors(v, w).normalize();
          const tw = hipRotation(s.quat[I.pelvis], v, hinge, side);
          const lim = tw > 0 ? HIP_LIMIT.external : HIP_LIMIT.internal;
          if (Math.abs(tw) > lim + 0.17) note({ kind: 'joint', who, part: (tw > 0 ? 'hipOut' : 'hipIn') + side, t, amount: deg(Math.abs(tw)) });
        }
        v.applyQuaternion(q.copy(s.quat[I.pelvis]).invert());
        const ext = Math.atan2(-v.z, Math.hypot(v.x, v.y));
        if (ext > 0.62) note({ kind: 'joint', who, part: 'hipBack' + side, t, amount: deg(ext) });
        const sh = s.pos[I['upperArm' + side]], el = s.pos[I['forearm' + side]], wr = s.pos[I['hand' + side]];
        v.subVectors(el, sh).normalize();
        w.subVectors(wr, el).normalize();
        const eb = Math.acos(Math.min(1, Math.max(-1, v.dot(w))));
        if (eb > 2.72) note({ kind: 'joint', who, part: 'elbow' + side, t, amount: deg(eb) });
        // a hand authored onto the other athlete has to arrive there
        const arm = side === 'L' ? pose[who].armL : pose[who].armR;
        const bl = arm.t as { b?: unknown };
        if (!bl.b && arm.t.a?.startsWith('opp') && arm.hand === 'grip') {
          const want = targetWorld(arm.t, s, other, h);
          const palm = new Vector3().lerpVectors(s.pos[I['hand' + side]], s.pos[I['fingerA' + side]], 0.8);
          note({ kind: 'grip', who, part: 'hand' + side, t, amount: palm.distanceTo(want) });
        }
        const leg = side === 'L' ? pose[who].legL : pose[who].legR;
        if (H.length > 1 && !(leg.t as { b?: unknown }).b && (!leg.t.a || leg.t.a === 'world') && leg.t.p[1] < 0.1) {
          const j = JOINTS.indexOf('foot' + side), pr = H[f - 1][j], nw = H[f][j];
          if (nw.y < 0.1 * s.rig.s && pr.y < 0.1 * s.rig.s) {
            const sp = Math.hypot(nw.x - pr.x, nw.z - pr.z) / dt;
            if (sp > 0.12) note({ kind: 'slide', who, part: 'foot' + side, t, amount: sp });
          }
        }
      }
    }
  }
  return [...worst.values()];
}

export const clipSampler = (c: MotionClip): Sampler => (t, A, B) => sampleClip(c, t, A, B);
