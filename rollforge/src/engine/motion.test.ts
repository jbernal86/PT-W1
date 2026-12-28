import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { SIDE_TO_MOUNT } from '../demos/techniques';
import saved from '../logic/fixtures/demos.build2.json';
import { demoDuration, samplePose, type TechniqueDemo } from './demo';
import { bakeDemo, hipRotation, mirrorClip, sampleClip } from './motion';
import { checkMotion, clipSampler, type MotionIssue } from './motionCheck';
import { newSolved, solvePair } from './pose';
import { BONE_INDEX, DEFAULT_BODY, buildRig } from './skeleton';
import { validateDemo, validateMotion } from './validate';

const I = new Quaternion();
/** hip rotation in degrees for a left thigh direction and shin direction; also checks the right side mirrors it */
function rot(d: [number, number, number], s: [number, number, number]) {
  const one = (m: number) => {
    const D = new Vector3(m * d[0], d[1], d[2]).normalize(), S = new Vector3(m * s[0], s[1], s[2]);
    // hinge = thigh x shin, as the knee folds the shin back
    const h = new Vector3().crossVectors(D, S).normalize();
    return Math.round((hipRotation(I, D, h, m > 0 ? 'L' : 'R') * 180) / Math.PI) + 0; // + 0 turns -0 into 0
  };
  expect(one(-1)).toBe(one(1));
  return one(1);
}

describe('hipRotation', () => {
  it('is zero where the knee folds straight', () => {
    expect(rot([0, -1, 0], [0, -0.5, -0.7])).toBe(0); // standing, heel to seat
    expect(rot([0, 0, 1], [0, -1, 0])).toBe(0); // on a chair
    expect(rot([0.7, 0, 0.7], [0, -1, 0])).toBe(0); // on a chair, knees apart
  });
  it('is external cross-legged and internal in a W sit', () => {
    expect(rot([0.7, 0, 0.7], [-1, -0.2, 0])).toBeGreaterThan(45);
    expect(rot([0.3, 0, 1], [1, 0, -0.6])).toBeLessThan(-45);
  });
});

/**
 * The defect that started this: in build 2 "Side control to mount" sent the top player's leg straight through the partner.
 * `before` is that demo as it shipped; `across` is the same movement as it is authored now.
 */
const before = (saved as unknown as TechniqueDemo[]).find((d) => d.id === 'tech-side-to-mount')!;
const across = SIDE_TO_MOUNT, end = demoDuration(across);
const worst = (l: MotionIssue[], kind: MotionIssue['kind'], part = /./) => Math.max(0, ...l.filter((i) => i.kind === kind && part.test(i.part)).map((i) => i.amount));
const bodies = { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY };

describe('planned movement', () => {
  const clip = bakeDemo(across, bodies);

  it('takes the leg over the partner where build 2 sent it through', () => {
    const legs = /^(thigh|shin|foot)[LR]\//;
    const old = checkMotion(before, demoDuration(before), (t, A, B) => solvePair(samplePose(before, t), A, B));
    const now = checkMotion(across, end, clipSampler(clip));
    expect(worst(old, 'overlap', legs)).toBeGreaterThan(0.12); // the check sees the old fault
    expect(worst(now, 'overlap', legs)).toBeLessThan(0.06);
    expect(worst(now, 'ground')).toBeLessThan(0.035);
  });

  // planning cannot rescue every set of keys, so the check has to say so: build 2 passed its own check with this fault in it
  it('reports the old keys as passing through the partner', () => {
    const errors = validateDemo(before).filter((x) => x.severity === 'error');
    expect(errors.some((x) => x.kind === 'overlap')).toBe(true);
  });

  it('is reported as an error if a clip does pass through', () => {
    const ghost = { ...clip, A: clip.A.slice() };
    // drop the whole of athlete A by 25 cm, into the partner
    for (let i = 1; i < ghost.A.length; i += 7) ghost.A[i] -= 0.25;
    const w = validateMotion(across, ghost, bodies);
    expect(w.some((x) => x.kind === 'overlap' && x.severity === 'error')).toBe(true);
    expect(w.some((x) => x.kind === 'ground' && x.severity === 'error')).toBe(true);
  });

  it('is the same every time and the same at any playback rate', () => {
    const again = bakeDemo(across, bodies);
    expect(again.A).toEqual(clip.A);
    const rig = buildRig(DEFAULT_BODY), a = newSolved(rig), b = newSolved(rig);
    let last: Vector3 | null = null;
    for (let t = 0; t <= end; t += 1 / 240) {
      sampleClip(clip, t, a, b);
      const p = a.pos[BONE_INDEX.footR].clone();
      if (last) expect(p.distanceTo(last) * 240).toBeLessThan(5); // m/s, no jump between any two frames
      last = p;
    }
  });

  it('is the same movement at every height, only bigger or smaller', () => {
    const tall = { ...DEFAULT_BODY, height: 1.98 }, big = bakeDemo(across, { bodyA: tall, bodyB: tall });
    expect(big.frames).toBe(clip.frames);
    let off = 0;
    for (let k = 0; k < big.A.length; k += 7) for (let c = 0; c < 3; c++) off = Math.max(off, Math.abs(big.A[k + c] - clip.A[k + c] * 1.1), Math.abs(big.B[k + c] - clip.B[k + c] * 1.1));
    expect(off).toBeLessThan(1e-5);
  });

  it('mirrors left and right exactly, and twice is the original', () => {
    const m = mirrorClip(clip), rig = buildRig(DEFAULT_BODY), a = newSolved(rig), b = newSolved(rig), c = newSolved(rig), d = newSolved(rig);
    sampleClip(clip, 3.3, a, b);
    sampleClip(m, 3.3, c, d);
    const l = a.pos[BONE_INDEX.footL], r = c.pos[BONE_INDEX.footR];
    expect([r.x, r.y, r.z]).toEqual([-l.x, l.y, l.z]);
    const back = mirrorClip(m);
    expect(Math.max(...back.A.map((x, i) => Math.abs(x - clip.A[i])))).toBeLessThan(1e-6);
  });
});
