// What a person sees and calls broken: a joint bent the wrong way, a wrung forearm, a part that came off, a grip that skates.
// Every case takes a sound pose, breaks exactly one thing and expects the movement check to say so.
import { describe, expect, it, vi } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { ALL_DEMOS } from '../demos';
import { jointAngles, restArm } from './anatomy';
import { samplePose } from './demo';
import { mirrorClip, bakeDemo, sampleClip } from './motion';
import { checkMotion, type MotionIssue, type Sampler } from './motionCheck';
import { newSolved, solvePair, type SolvedAthlete } from './pose';
import { BONES, BONE_INDEX, DEFAULT_BODY, PARENT, buildRig, mirrorName } from './skeleton';
import { MOTION_LIMITS, validateMotion } from './validate';

vi.setConfig({ testTimeout: 60_000 });

const DEG = Math.PI / 180;
const demo = (id: string) => ALL_DEMOS.find((d) => d.id === id)!;
const mount = demo('pos-mount');
// the planned movement is what is played, so that is what is broken on purpose
let clip: ReturnType<typeof bakeDemo> | undefined;
const sound: Sampler = (t, A, B) => sampleClip((clip ??= bakeDemo(mount, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY })), t, A, B);
const angle = (s: SolvedAthlete, joint: string) => jointAngles(s).find((j) => j.joint === joint)!.angle;

/** turn a bone and everything that hangs from it about its own joint */
function turn(s: SolvedAthlete, bone: string, axis: Vector3, deg: number) {
  const q = new Quaternion().setFromAxisAngle(axis.clone().normalize(), deg * DEG);
  const pivot = s.pos[BONE_INDEX[bone]].clone(), inside = new Set([bone]);
  for (const b of BONES) if (PARENT[b] && inside.has(PARENT[b]!)) inside.add(b);
  for (const b of inside) {
    const i = BONE_INDEX[b];
    s.pos[i].sub(pivot).applyQuaternion(q).add(pivot);
    s.quat[i].premultiply(q);
  }
}
const along = (s: SolvedAthlete, from: string, to: string) => s.pos[BONE_INDEX[to]].clone().sub(s.pos[BONE_INDEX[from]]);
const broken = (f: (A: SolvedAthlete, B: SolvedAthlete) => void): Sampler => (t, A, B) => { sound(t, A, B); f(A, B); };
const found = (s: Sampler, kind: MotionIssue['kind']) => checkMotion(mount, 0.2, s).filter((i) => i.kind === kind && i.amount >= MOTION_LIMITS[kind][0]);

describe('anatomy checks', () => {
  it('pass a sound pose', () => {
    for (const kind of ['anatomy', 'wring', 'detach'] as const) expect(found(sound, kind), kind).toEqual([]);
  });

  it('see an elbow bent backwards', () => {
    const s = broken((A) => {
      const hinge = restArm(A.rig, 'R').hinge.applyQuaternion(A.quat[BONE_INDEX.upperArmR]);
      // straighten it, then carry on another 40 degrees the wrong way
      const bent = along(A, 'upperArmR', 'forearmR').angleTo(along(A, 'forearmR', 'handR')) / DEG;
      turn(A, 'forearmR', hinge, -bent - 40);
    });
    const hit = found(s, 'anatomy').find((i) => i.who === 'A' && i.part === 'elbowR')!;
    expect(hit.amount).toBeGreaterThan(30);
  });

  it('see a knee bent backwards', () => {
    const s = broken((_, B) => {
      const thigh = along(B, 'thighL', 'shinL').normalize(), shin = along(B, 'shinL', 'footL').normalize();
      const axis = new Vector3().crossVectors(thigh, shin);
      turn(B, 'shinL', axis, -thigh.angleTo(shin) / DEG - 35);
    });
    expect(found(s, 'anatomy').some((i) => i.who === 'B' && i.part === 'kneeL' && i.amount > 25)).toBe(true);
  });

  it('see a forearm turned further than forearms turn', () => {
    // left: turning the hand forward about its own forearm is more pronation
    const s = broken((A) => turn(A, 'handL', along(A, 'forearmL', 'handL'), 140 - angle(A, 'pronationL')));
    expect(found(s, 'anatomy').some((i) => i.who === 'A' && i.part === 'pronationL' && i.amount > 40)).toBe(true);
    expect(found(s, 'wring').some((i) => i.who === 'A' && i.part === 'forearmL')).toBe(true);
  });

  it('see an upper arm rolled inside out, which moves no joint at all', () => {
    const s = broken((A) => {
      const i = BONE_INDEX.upperArmR, axis = along(A, 'upperArmR', 'forearmR').normalize();
      // right: turning about the arm, shoulder to elbow, is outward rotation
      A.quat[i].premultiply(new Quaternion().setFromAxisAngle(axis, (170 - angle(A, 'shoulderRotR')) * DEG));
    });
    expect(found(s, 'anatomy').some((i) => i.who === 'A' && i.part === 'shoulderRotR' && i.amount > 40)).toBe(true);
  });

  it('see a hand bent back flat against its forearm', () => {
    const s = broken((_, B) => {
      const axis = restArm(B.rig, 'R').palm.cross(restArm(B.rig, 'R').a).applyQuaternion(B.quat[BONE_INDEX.handR]);
      turn(B, 'handR', axis, 130);
    });
    expect(found(s, 'anatomy').some((i) => i.who === 'B' && /^wrist/.test(i.part) && i.amount > 30)).toBe(true);
  });

  it('see a spine wrung like a cloth', () => {
    const s = broken((A) => turn(A, 'spine2', along(A, 'spine1', 'spine2'), 90));
    expect(found(s, 'anatomy').some((i) => i.who === 'A' && i.part === 'spineTwist' && i.amount > 30)).toBe(true);
  });

  it('see a hand that has come off its arm', () => {
    const s = broken((A) => { A.pos[BONE_INDEX.handR].x += 0.05; });
    expect(found(s, 'detach').some((i) => i.who === 'A' && i.part === 'handR')).toBe(true);
  });

  it('see a closed hand that skates along what it holds', () => {
    const stance = demo('pos-stance');
    const still: Sampler = (t, A, B) => solvePair(samplePose(stance, t), A, B);
    const sliding: Sampler = (t, A, B) => {
      still(t, A, B);
      const d = along(B, 'upperArmR', 'forearmR').normalize().multiplyScalar(t * 0.9);
      for (const b of ['handL', 'fingerAL', 'fingerBL', 'fingerCL', 'thumbAL', 'thumbBL']) A.pos[BONE_INDEX[b]].add(d);
    };
    const of = (s: Sampler) => checkMotion(stance, 0.3, s).filter((i) => i.kind === 'skate' && i.who === 'A' && i.part === 'handL');
    expect(of(still).filter((i) => i.amount > 0.3)).toEqual([]);
    expect(of(sliding)[0].amount).toBeGreaterThan(0.6);
  });

  it('are reported as errors by the validator', () => {
    const d = demo('pos-mount'), clip = bakeDemo(d, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY });
    const rig = buildRig(DEFAULT_BODY), A = newSolved(rig), B = newSolved(rig);
    // write an elbow bent backwards into every frame of the planned clip
    const bad = { ...clip, A: clip.A.slice() };
    for (let f = 0; f < clip.frames; f++) {
      sampleClip(clip, f / clip.fps, A, B);
      const hinge = restArm(rig, 'R').hinge.applyQuaternion(A.quat[BONE_INDEX.upperArmR]);
      turn(A, 'forearmR', hinge, -along(A, 'upperArmR', 'forearmR').angleTo(along(A, 'forearmR', 'handR')) / DEG - 40);
      for (let b = 0; b < BONES.length; b++) {
        const k = (f * BONES.length + b) * 7;
        bad.A.set([...A.pos[b].toArray(), ...A.quat[b].toArray()], k);
      }
    }
    expect(validateMotion(d, bad).some((w) => w.severity === 'error' && w.kind === 'joint' && w.part === 'elbowR')).toBe(true);
  });
});

describe('left and right', () => {
  it('a mirrored movement is the reflection, bone for bone, and as sound as the original', () => {
    const d = demo('tech-americana-mount'), clip = bakeDemo(d, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY }), mirrored = mirrorClip(clip);
    const rig = buildRig(DEFAULT_BODY), a = newSolved(rig), b = newSolved(rig), ma = newSolved(rig), mb = newSolved(rig);
    for (const t of [0, 2.5, 5]) {
      sampleClip(clip, t, a, b);
      sampleClip(mirrored, t, ma, mb);
      for (const [s, m] of [[a, ma], [b, mb]]) for (const bone of BONES) {
        const p = s.pos[BONE_INDEX[bone]], q = m.pos[BONE_INDEX[mirrorName(bone)]];
        expect(q.distanceTo(new Vector3(-p.x, p.y, p.z)), bone).toBeLessThan(1e-5);
      }
    }
    // the same joints are flagged, with the sides swapped
    const swap = (p: string) => p.replace(/[LR]$/, (x) => (x === 'L' ? 'R' : 'L'));
    const flagged = (mirror: boolean) => checkMotion(d, d.keys.at(-1)!.t, (t, A, B) => sampleClip(mirror ? mirrored : clip, t, A, B), { mirror })
      .filter((i) => i.kind === 'anatomy').map((i) => `${i.who} ${mirror ? swap(i.part) : i.part} ${Math.round(i.amount)}`).sort();
    expect(flagged(true)).toEqual(flagged(false));
  });
});
