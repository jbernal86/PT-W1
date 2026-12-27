import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ALL_DEMOS } from '../demos';
import { HOLDS } from '../demos/holds';
import saved from '../logic/fixtures/demos.build2.json';
import { demoDuration, samplePose, type TechniqueDemo } from './demo';
import { checkMotion, type Sampler } from './motionCheck';
import { solvePair } from './pose';
import { BONE_INDEX } from './skeleton';
import { validateDemo } from './validate';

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
