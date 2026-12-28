import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { RANGES, anatomizeArm, attachment, excess, handAngles, handFromAngles, jointAngles, limitHand, neutralForearm, restArm } from './anatomy';
import { newSolved, type SolvedAthlete } from './pose';
import { BONES, BONE_INDEX, DEFAULT_BODY, PARENT, buildRig, type Side } from './skeleton';

const DEG = Math.PI / 180;
const rig = buildRig(DEFAULT_BODY);
const angle = (s: SolvedAthlete, joint: string) => jointAngles(s).find((j) => j.joint === joint)!.angle;

/** Forward kinematics: turn a bone and everything that hangs from it about its own joint. */
function turn(s: SolvedAthlete, bone: string, q: Quaternion) {
  const pivot = s.pos[BONE_INDEX[bone]].clone(), inside = new Set([bone]);
  for (const b of BONES) if (PARENT[b] && inside.has(PARENT[b]!)) inside.add(b);
  for (const b of inside) {
    const i = BONE_INDEX[b];
    s.pos[i].sub(pivot).applyQuaternion(q).add(pivot);
    s.quat[i].premultiply(q);
  }
}
const about = (axis: Vector3, deg: number) => new Quaternion().setFromAxisAngle(axis.clone().normalize(), deg * DEG);
const bendElbow = (s: SolvedAthlete, side: Side, deg: number) => turn(s, 'forearm' + side, about(restArm(rig, side).hinge.applyQuaternion(s.quat[BONE_INDEX['upperArm' + side]]), deg));
const armDir = (side: Side) => restArm(rig, side).a;

describe('anatomical joint angles', () => {
  it('reads the rest pose as neutral', () => {
    const s = newSolved(rig);
    for (const j of jointAngles(s)) expect(Math.abs(j.angle), j.joint).toBeLessThan(j.joint.startsWith('shoulderRot') ? 6 : 4);
    for (const a of attachment(s)) expect(a.gap + a.stretch, a.bone).toBeLessThan(1e-6);
  });

  it('measures a bent elbow, and calls one bent backwards negative on both sides', () => {
    for (const side of ['L', 'R'] as const) {
      const s = newSolved(rig);
      // flexion brings the forearm to the front
      bendElbow(s, side, 90);
      expect(s.pos[BONE_INDEX['hand' + side]].z).toBeGreaterThan(0.2);
      expect(angle(s, 'elbow' + side)).toBeCloseTo(90, 0);
      expect(excess(RANGES.elbow, angle(s, 'elbow' + side))).toBe(0);
      bendElbow(s, side, -120);
      expect(angle(s, 'elbow' + side)).toBeCloseTo(-30, 0);
      expect(excess(RANGES.elbow, angle(s, 'elbow' + side))).toBeGreaterThan(20);
    }
  });

  it('measures the forearm turning palm down as pronation, the same on both arms', () => {
    for (const side of ['L', 'R'] as const) {
      const s = newSolved(rig);
      // the elbow at a right angle, forearm forward: the neutral hand has the thumb up and the palm in
      turn(s, 'upperArm' + side, new Quaternion().setFromUnitVectors(armDir(side), new Vector3(0, -1, 0)));
      bendElbow(s, side, 90);
      expect(angle(s, 'pronation' + side)).toBeCloseTo(0, 0);
      const fore = s.pos[BONE_INDEX['hand' + side]].clone().sub(s.pos[BONE_INDEX['forearm' + side]]).normalize();
      turn(s, 'hand' + side, about(fore, side === 'L' ? 60 : -60));
      const palm = restArm(rig, side).palm.applyQuaternion(s.quat[BONE_INDEX['hand' + side]]);
      expect(palm.y).toBeLessThan(-0.7);
      expect(angle(s, 'pronation' + side)).toBeCloseTo(60, 0);
    }
  });

  it('measures the shoulder turning out as positive and in as negative', () => {
    for (const side of ['L', 'R'] as const) {
      const s = newSolved(rig), down = new Vector3(0, -1, 0);
      turn(s, 'upperArm' + side, new Quaternion().setFromUnitVectors(armDir(side), down));
      bendElbow(s, side, 90);
      // forearm swung away from the belly = outward
      turn(s, 'upperArm' + side, about(down, side === 'L' ? -60 : 60));
      expect(s.pos[BONE_INDEX['hand' + side]].x * (side === 'L' ? 1 : -1)).toBeGreaterThan(0.3);
      expect(angle(s, 'shoulderRot' + side)).toBeCloseTo(60, -0.5);
      turn(s, 'upperArm' + side, about(down, side === 'L' ? 180 : -180));
      expect(angle(s, 'shoulderRot' + side)).toBeLessThan(-100);
    }
  });

  it('notices a hand that has come off its forearm', () => {
    const s = newSolved(rig);
    s.pos[BONE_INDEX.handR].x -= 0.05;
    const off = attachment(s).filter((a) => a.gap > 0.01).map((a) => a.bone);
    expect(off).toContain('handR');
    expect(off).not.toContain('handL');
  });
});

describe('limitHand', () => {
  it('takes a hand no arm can make back to the nearest one it can', () => {
    for (const side of ['L', 'R'] as const) {
      const upper = new Quaternion(), fore = armDir(side);
      const n = neutralForearm(rig, side, upper, fore), sg = side === 'L' ? 1 : -1;
      const hand = n.clone().multiply(about(armDir(side), sg * 160));
      const h = limitHand(rig, side, upper, fore, hand);
      expect(h.over).toBeGreaterThan(70);
      expect(h.pronation).toBe(RANGES.pronation.max);
      expect(handAngles(rig, side, n, hand).pronation).toBeCloseTo(RANGES.pronation.max, 3);
      expect(limitHand(rig, side, upper, fore, hand).over).toBeLessThan(1e-3);
    }
  });

  it('stays in range when the wrist is bent both ways at once: the bends must not add a turn of their own', () => {
    for (const side of ['L', 'R'] as const) for (const flex of [-72, 78]) for (const dev of [-38, 24]) {
      const upper = new Quaternion(), fore = armDir(side);
      const n = neutralForearm(rig, side, upper, fore);
      const hand = handFromAngles(rig, side, n, { pronation: RANGES.pronation.max, wristFlex: flex, wristDev: dev });
      const h = handAngles(rig, side, n, hand);
      expect(h.pronation).toBeCloseTo(RANGES.pronation.max, 3);
      expect(h.wristFlex).toBeCloseTo(flex, 3);
      expect(h.wristDev).toBeCloseTo(dev, 3);
    }
  });
});

describe('anatomizeArm over a clip', () => {
  it('does not wind a forearm up: after a hand has been asked through a full turn, a pose in range is left where it is', () => {
    for (const side of ['L', 'R'] as const) {
      // held at rest, then asked right round (as a badly written key pair asks), then held at an ordinary 20 degrees
      const asked = [...Array<number>(30).fill(0), ...Array.from({ length: 13 }, (_, i) => i * 30), ...Array<number>(12).fill(20)];
      const frames = asked.map((pronation) => {
        const s = newSolved(rig);
        turn(s, 'upperArm' + side, new Quaternion().setFromUnitVectors(armDir(side), new Vector3(0, -1, 0)));
        bendElbow(s, side, 90);
        const fore = s.pos[BONE_INDEX['hand' + side]].clone().sub(s.pos[BONE_INDEX['forearm' + side]]).normalize();
        const n = neutralForearm(rig, side, s.quat[BONE_INDEX['upperArm' + side]], fore);
        turn(s, 'hand' + side, handFromAngles(rig, side, n, { pronation, wristFlex: 0, wristDev: 0 }).multiply(s.quat[BONE_INDEX['hand' + side]].clone().invert()));
        return s;
      });
      anatomizeArm(frames, side, 1 / 30);
      expect(angle(frames[frames.length - 1], 'pronation' + side), side).toBeCloseTo(20, 0);
      for (const f of frames) expect(excess(RANGES.pronation, angle(f, 'pronation' + side))).toBeLessThan(0.5);
    }
  });
});
