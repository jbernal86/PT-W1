// Regression tests for the Americana from mount: what docs/research/americana-from-mount.md asks of the picture, measured on
// the planned movement of the reference pair. They say nothing about the look of it; open the contact sheets for that.
import { beforeAll, describe, expect, it } from 'vitest';
import { AMERICANA } from './americana';
import { bakeDemo, sampleClip, type MotionClip } from '../engine/motion';
import { newSolved } from '../engine/pose';
import { BONE_INDEX, DEFAULT_BODY, buildRig, palmNormal } from '../engine/skeleton';
import { Vector3 } from 'three';

const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY));
let clip: MotionClip;
beforeAll(() => { clip = bakeDemo(AMERICANA, { bodyA: DEFAULT_BODY, bodyB: DEFAULT_BODY }); }, 120_000);

const at = (t: number) => sampleClip(clip, t, A, B);
const bone = (s: typeof A, name: string) => s.pos[BONE_INDEX[name]].clone();
const palmOf = (s: typeof A, side: 'L' | 'R') => new Vector3().lerpVectors(bone(s, 'hand' + side), bone(s, 'fingerA' + side), 0.75);
/** angle of the bend at B's right elbow: 0 is straight */
const flexion = () => (bone(B, 'forearmR').sub(bone(B, 'upperArmR')).angleTo(bone(B, 'handR').sub(bone(B, 'forearmR'))) * 180) / Math.PI;
/** how far a point is from the line of a forearm */
const offForearm = (p: Vector3, s: typeof A, side: 'L' | 'R') => {
  const a = bone(s, 'forearm' + side), ab = bone(s, 'hand' + side).sub(a);
  const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
  return p.distanceTo(a.addScaledVector(ab, u));
};

/** from the wrist pin to the tap */
const HELD = [2.6, 3.2, 3.8, 4.46, 4.9, 5.4, 5.9, 6.4, 6.9, 7.2];
/** from the closed figure-four to the tap */
const LOCKED = [4.6, 4.9, 5.4, 5.9, 6.4, 6.9, 7.2];

describe('Americana from mount', () => {
  it('keeps the trapped arm palm up with the elbow near a right angle', () => {
    for (const t of HELD) {
      at(t);
      const palm = new Vector3(...palmNormal('R')).applyQuaternion(B.quat[BONE_INDEX.handR]);
      expect(palm.y, `palm up at ${t}`).toBeGreaterThan(0.9);
      expect(flexion(), `elbow at ${t}`).toBeGreaterThan(70);
      expect(flexion(), `elbow at ${t}`).toBeLessThan(110);
      expect(bone(B, 'handR').y, `wrist on the mat at ${t}`).toBeLessThan(0.1);
    }
  });

  it('makes a figure-four: left hand on the far wrist, right hand on the own left wrist', () => {
    for (const t of LOCKED) {
      at(t);
      expect(offForearm(palmOf(A, 'L'), B, 'R'), `left palm on B's forearm at ${t}`).toBeLessThan(0.08);
      expect(palmOf(A, 'L').distanceTo(bone(B, 'handR')), `near B's wrist at ${t}`).toBeLessThan(0.11);
      expect(offForearm(palmOf(A, 'R'), A, 'L'), `right palm on own forearm at ${t}`).toBeLessThan(0.08);
      expect(palmOf(A, 'R').distanceTo(bone(A, 'handL')), `near own wrist at ${t}`).toBeLessThan(0.13);
    }
  });

  it('slides the hand toward the hip before lifting the elbow a few centimeters', () => {
    at(4.9);
    const hand = bone(B, 'handR'), elbow = bone(B, 'forearmR'), shoulder = bone(B, 'upperArmR'), hips = bone(B, 'pelvis');
    const toHips = hips.clone().sub(shoulder).setY(0).normalize();
    at(5.9);
    expect(bone(B, 'handR').sub(hand).dot(toHips), 'slide').toBeGreaterThan(0.07);
    expect(Math.abs(bone(B, 'forearmR').y - elbow.y), 'no lift yet').toBeLessThan(0.025);
    const slid = bone(B, 'forearmR').y;
    at(6.9);
    const lift = bone(B, 'forearmR').y - slid;
    expect(lift, 'lift').toBeGreaterThan(0.015);
    expect(lift, 'lift is small').toBeLessThan(0.08);
    expect(Math.abs(bone(B, 'upperArmR').y - shoulder.y), 'shoulder stays down').toBeLessThan(0.02);
  });

  it('never bends either of the trapped athlete’s elbows backward', () => {
    for (let t = 0; t <= 12.2; t += 0.1) {
      at(t);
      for (const side of ['L', 'R'] as const) {
        const bend = (bone(B, 'forearm' + side).sub(bone(B, 'upperArm' + side)).angleTo(bone(B, 'hand' + side).sub(bone(B, 'forearm' + side))) * 180) / Math.PI;
        expect(bend, `${side} elbow at ${t.toFixed(1)}`).toBeLessThan(155);
      }
    }
  });
});
