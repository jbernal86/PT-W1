import { describe, expect, it, vi } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { ALL_DEMOS, AUTHORED_DEMOS } from '../demos';
import { arm, change, on, pose, w } from '../demos/author';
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
// the movement as it is authored today, whether or not the app shows it: these cases are about the check, not about the app
const now = (id: string) => AUTHORED_DEMOS.find((d) => d.id === id)!;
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

  it('sees a hand that spins round between two frames, though it hardly moves', () => {
    const d = now('pos-stance'), half = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
    const spun = (from: number): Sampler => (t, A, B) => { solvePair(samplePose(d, t), A, B); if (t > from) A.quat[BONE_INDEX.handR].premultiply(half); };
    expect(checkMotion(d, 0.3, spun(0.15)).filter((i) => i.kind === 'spin' && i.amount > 1500).map((i) => i.part)).toEqual(['handR']);
    expect(checkMotion(d, 0.3, spun(9)).filter((i) => i.kind === 'spin' && i.amount > 900)).toEqual([]);
  });

  it('sees a contact the movement depends on being lost', () => {
    // Until 1 January 2027 this used the rear naked choke, which was then taken out of the app for faults of its own, so
    // it could no longer be the sound case. Side control to mount keeps chest on chest only until the top player sits up.
    const d = now('tech-side-to-mount'), end = demoDuration(d);
    expect(errors(d, 'hold')).toEqual([]);
    // the same movement, asked to keep the chest there to the very end: by then the top player is sitting up in mount
    expect(errors(d, 'hold', [{ who: 'A', part: 'chest', on: 'chest', from: 0, to: end, gap: 0.08 }]).length).toBe(1);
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

// what the fourth independent review saw: hands drawn inside sleeves and chests, grips on nothing, posts above the mat
describe('hands on what is drawn, not on bones', () => {
  it('sees a hand sunk into a chest', () => {
    const d = now('pos-mount');
    const sunk: Sampler = (t, A, B) => {
      solvePair(samplePose(d, t), A, B);
      for (const b of ['handL', 'fingerAL', 'fingerBL', 'fingerCL']) A.pos[BONE_INDEX[b]].copy(B.pos[BONE_INDEX.spine2]).setY(B.pos[BONE_INDEX.spine2].y + 0.03);
    };
    const deep = checkMotion(d, 0.2, sunk).filter((i) => i.kind === 'sink' && i.who === 'A' && i.part.startsWith('handL/')).map((i) => i.amount);
    expect(Math.max(0, ...deep)).toBeGreaterThan(0.04);
    expect(errors(d, 'sink')).toEqual([]);
  });

  it('sees a grip that holds air and a posting hand above the mat', () => {
    const grip = (height: number) => {
      const d = { ...now('pos-mount'), keys: [{ t: 0, pose: pose(change(MOUNT, { armL: arm(on('opp:wristR', 0, height, 0), undefined, 'grip') })) }] } as TechniqueDemo;
      return checkMotion(d, 0.5, (t, A, B) => solvePair(samplePose(d, t), A, B)).filter((i) => i.kind === 'empty' && i.who === 'A' && i.part === 'handL');
    };
    expect(grip(0.3).length).toBe(1);
    expect(grip(0)).toEqual([]);
    const d = now('pos-mount');
    const lifted: Sampler = (t, A, B) => { solvePair(samplePose(d, t), A, B); B.pos[BONE_INDEX.footL].y += 0.2; };
    expect(checkMotion(d, 0.2, lifted).some((i) => i.kind === 'hover' && i.who === 'B' && i.part === 'footL')).toBe(true);
    expect(errors(d, 'hover')).toEqual([]);
  });

  it('keeps every hand of every demo out of both bodies, closed on something, and on the mat where it posts', () => {
    for (const d of ALL_DEMOS) for (const kind of ['sink', 'empty', 'hover']) expect([d.id, kind, errors(d, kind)]).toEqual([d.id, kind, []]);
  });
});

// a leg went through the partner "like a ghost": the middle of a limb inside the drawn body is what that looks like
describe('a limb through the drawn body', () => {
  it('sees an arm that goes in on one side of a chest and comes out on the other', () => {
    const d = now('pos-mount');
    const speared: Sampler = (t, A, B) => {
      solvePair(samplePose(d, t), A, B);
      const chest = B.pos[BONE_INDEX.spine2];
      A.pos[BONE_INDEX.forearmR].copy(chest).x -= 0.16;
      A.pos[BONE_INDEX.handR].copy(chest).x += 0.16;
    };
    const found = checkMotion(d, 0.2, speared).filter((i) => i.kind === 'pierce' && i.who === 'A' && i.part.startsWith('forearmR/'));
    expect(Math.max(0, ...found.map((i) => i.amount))).toBeGreaterThan(0.025);
    expect(errors(d, 'pierce')).toEqual([]);
  });
});

// a lock has to close where the words say it does
describe('holds on a named place', () => {
  const d = { ...now('pos-mount'), keys: [{ t: 0, pose: pose(change(MOUNT, { armL: arm(on('opp:wristR', 0, 0, 0.05), undefined, 'grip') })) }] } as TechniqueDemo;
  const lost = (on_: string, gap: number) => {
    const played: Sampler = (t, A, B) => solvePair(samplePose(d, t), A, B);
    return checkMotion(d, 0.2, played, { holds: [{ who: 'A', part: 'handL', on: on_, from: 0, to: 0.2, gap }] }).filter((i) => i.kind === 'hold');
  };

  it('passes where the hand is, and measures how far off it is elsewhere', () => {
    expect(Math.max(...lost('opp:wristR', 0.12).map((i) => i.amount))).toBeLessThan(0.02);
    expect(Math.max(...lost('opp:ankleL', 0.12).map((i) => i.amount))).toBeGreaterThan(0.4);
  });

  it('says whose body it means', () => {
    // a second of the same pose: a demo of one key has no length to check
    const still = { ...d, keys: [d.keys[0], { ...d.keys[0], t: 1 }] } as TechniqueDemo;
    const w = validateDemo(still, { holds: [{ who: 'A', part: 'handL', on: 'opp:ankleL', from: 0, to: 1, gap: 0.1 }] }).find((x) => x.kind === 'hold');
    expect(w?.message).toContain('from B’s ankle (left)');
  });
});

// the threading arm of a figure-four goes under the trapped arm: drawn over it, nothing collides and the lock is wrong
describe('which side of an arm the threading arm goes', () => {
  const d = now('pos-mount');
  const order = (height: number) => {
    const crossing: Sampler = (t, A, B) => {
      solvePair(samplePose(d, t), A, B);
      const from = B.pos[BONE_INDEX.upperArmR], to = B.pos[BONE_INDEX.forearmR];
      from.set(0, 0.3, -0.15);
      to.set(0, 0.3, 0.15);
      A.pos[BONE_INDEX.forearmR].set(-0.15, 0.3 + height, 0);
      A.pos[BONE_INDEX.handR].set(0.15, 0.3 + height, 0);
    };
    return checkMotion(d, 0.2, crossing, { holds: [{ who: 'A', part: 'forearmR', on: 'upperArmR', from: 0, to: 0.2, under: true }] }).filter((i) => i.kind === 'order');
  };

  it('passes under it and fails over it', () => {
    expect(Math.max(0, ...order(-0.12).map((i) => i.amount))).toBe(0);
    expect(Math.max(0, ...order(0.12).map((i) => i.amount))).toBeCloseTo(0.12);
  });
});

// ... and the planner has to be told: left to avoid collisions its own way, it takes the arm over the top
describe('the planner and the threading arm', () => {
  it('keeps the arm under with `under`, and not without it', () => {
    // This was the Americana with `under` struck out. Its keys have since been fitted so that the arm stays under either
    // way, so that no longer went wrong and proved nothing. A still pose that does: from a rolled mount, A reaches for a
    // place on the far side of B's raised forearm, and the shortest way there for the elbow is over the top of it.
    const held = (under: boolean) => {
      const k = pose(change(MOUNT, {
        root: { r: [180, 60, 0] },
        armR: arm(w(-0.4, 0.28, -0.58), w(-0.2, 0.34, -0.11), 'open', under ? { under: 'armR' } : {}),
      }, { armR: arm(w(-0.67, 0.44, -0.43), w(-0.44, 0.43, -0.39), 'relaxed', { pinned: true }) }));
      return { ...now('pos-mount'), keys: [{ t: 0, pose: k }, { t: 0.4, pose: k }] } as TechniqueDemo;
    };
    const order = (d: TechniqueDemo) => validateDemo(d, { holds: [{ who: 'A', part: 'forearmR', on: 'upperArmR', from: 0, to: 0.4, under: true }] }).filter((i) => i.kind === 'order');
    expect(order(held(true))).toEqual([]);
    expect(order(held(false)).map((i) => i.severity)).toEqual(['error']);
  });
});
