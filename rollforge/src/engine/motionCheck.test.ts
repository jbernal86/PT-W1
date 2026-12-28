import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { ALL_DEMOS } from '../demos';
import { arm, change, on, pose } from '../demos/author';
import { CLOSED_GUARD, MOUNT, supine } from '../demos/positions';
import { HOLDS } from '../demos/holds';
import saved from '../logic/fixtures/demos.build2.json';
import { demoDuration, samplePose, type TechniqueDemo } from './demo';
import { checkMotion, type Sampler } from './motionCheck';
import { newCapsules, updateCapsules } from './collide';
import { newSolved, solvePair } from './pose';
import { BONE_INDEX, buildRig, DEFAULT_BODY } from './skeleton';
import { validateDemo } from './validate';

// each case plans whole clips, which takes seconds on a busy machine; the default limit of 5 s is for quick unit tests
vi.setConfig({ testTimeout: 60_000 });

const old = (id: string) => (saved as unknown as TechniqueDemo[]).find((d) => d.id === id)!;
const now = (id: string) => ALL_DEMOS.find((d) => d.id === id)!;
const errors = (d: TechniqueDemo, kind: string, holds = HOLDS[d.id]) => validateDemo(d, { holds }).filter((w) => w.severity === 'error' && w.kind === kind).map((w) => w.message);

// what an independent reviewer saw in build 2 and the first version of the check did not
describe('faults the first check missed', () => {
  it('sees an arm that goes straight through an arm', () => {
    // played the way build 2 played it: straight from key to key
    const d = old('tech-americana-mount'), asShipped: Sampler = (t, A, B) => solvePair(samplePose(d, t), A, B);
    expect(checkMotion(d, demoDuration(d), asShipped).some((i) => i.kind === 'through' && /arm/i.test(i.part))).toBe(true);
    expect(errors(now('tech-americana-mount'), 'through')).toEqual([]);
  });

  it('sees an arm inside the athlete\u2019s own leg', () => {
    const d = now('pos-stance'), at = new Vector3();
    // the right forearm is laid along the right thigh, all the way in
    const inside: Sampler = (t, A, B) => {
      solvePair(samplePose(d, t), A, B);
      at.copy(A.pos[BONE_INDEX.thighR]);
      const knee = A.pos[BONE_INDEX.shinR];
      A.pos[BONE_INDEX.forearmR].lerpVectors(at, knee, 0.2);
      A.pos[BONE_INDEX.handR].lerpVectors(at, knee, 0.8);
    };
    const found = checkMotion(d, 0.2, inside).filter((i) => i.kind === 'self' && i.who === 'A');
    expect(found.some((i) => /forearmR/.test(i.part) && /thighR/.test(i.part))).toBe(true);
    expect(checkMotion(d, 0.2, (t, A, B) => solvePair(samplePose(d, t), A, B)).filter((i) => i.kind === 'self')).toEqual([]);
  });

  it('sees a contact the movement depends on being lost', () => {
    const d = now('tech-rnc'), end = demoDuration(d);
    expect(errors(d, 'hold')).toEqual([]);
    // the same choke, asked to be on the neck from the start: it is not there yet
    expect(errors(d, 'hold', [{ who: 'A', part: 'forearmR', on: 'neck', from: 0, to: end, gap: 0.03 }]).length).toBe(1);
  });
});

// what the third independent review saw in close-ups
describe('faults seen in close-ups', () => {
  it('sees fingers inside a face', () => {
    const d = now('pos-stance');
    const inFace: Sampler = (t, A, B) => {
      solvePair(samplePose(d, t), A, B);
      for (const b of ['handR', 'fingerAR', 'fingerBR', 'fingerCR']) A.pos[BONE_INDEX[b]].copy(A.pos[BONE_INDEX.head]).setY(A.pos[BONE_INDEX.head].y + 0.08);
    };
    expect(checkMotion(d, 0.2, inFace).some((i) => i.kind === 'poke' && i.who === 'A' && i.part === 'handR/ownHead')).toBe(true);
    expect(errors(now('tech-rnc'), 'poke')).toEqual([]);
  });

  it('sees an arm on the wrong side of the arm it has to go under, and a part that left the mat', () => {
    const d = now('tech-americana-mount');
    expect(errors(d, 'order')).toEqual([]);
    // the pinning arm lies over the trapped forearm: asked to be under it, it fails
    expect(errors(d, 'order', [{ who: 'A', part: 'upperArmL', on: 'forearmR', from: 4, to: 5, under: true }]).length).toBe(1);
    expect(errors(d, 'hold', [{ who: 'B', part: 'hips', on: 'mat', from: 0, to: 0.6, gap: 0.08 }])).toEqual([]);
    expect(errors(d, 'hold', [{ who: 'A', part: 'chest', on: 'mat', from: 0, to: 0.6 }]).length).toBe(1);
  });

  it('turns a gripping palm to the limb it holds', () => {
    const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY));
    const palmGap = (hand: 'grip' | 'open') => {
      solvePair(pose(change(MOUNT, { armL: arm(on('opp:wristR', 0, 0, 0.05), undefined, hand) })), A, B);
      // fingers curl round the wrist: with the palm on it, the fingertips end up closer to its axis than a hand turned away
      const tip = A.pos[BONE_INDEX.fingerCL], a = B.pos[BONE_INDEX.forearmR], b = B.pos[BONE_INDEX.handR];
      const ab = b.clone().sub(a);
      return tip.clone().sub(a).cross(ab).length() / ab.length();
    };
    expect(palmGap('grip')).toBeLessThan(0.07);
  });

  it('rests a person lying on their back on the mat', () => {
    const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY)), c = newCapsules();
    solvePair(pose({ A: supine(), B: CLOSED_GUARD.B }), A, B);
    updateCapsules(A, c);
    const above = (part: string) => { const x = c.find((q) => q.part === part)!; return Math.min(x.a.y, x.b.y) - x.r; };
    expect(above('chest')).toBeLessThan(0.03);
    expect(above('head')).toBeLessThan(0.05);
  });
});
