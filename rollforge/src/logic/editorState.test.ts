// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ALL_DEMOS } from '../demos';
import saved from './fixtures/demos.build2.json';
import { samplePose, type TechniqueDemo } from '../engine/demo';
import { mirrorPair, newSolved, solvePair, targetWorld, type PairPose } from '../engine/pose';
import { BONES, DEFAULT_BODY, buildRig } from '../engine/skeleton';
import { validateDemo, validateStructure } from '../engine/validate';
import {
  COALESCE_MS, HISTORY_LIMIT, MIN_KEY_GAP, NEUTRAL_STANDING,
  addKey, addSavedPose, addStep, bakePose, canRedo, canUndo, commit, copyOfDemo, copyPoseFromKey, deleteKey, deleteStep, duplicateKey, exportDemo,
  frameOf, importDemo, importDemoText, initHistory, isBlended, keyIndexAt, mirrorKey, moveStep, nearestCameraPreset, newBlankDemo, newFromPosition,
  normalizeDemo, partOfWarning, patchArm, patchLeg, patchRoot, patchSpine, quatToYpr, readPoseLibrary, reanchor, redo, retarget, retimeKey, seal,
  setLimbTarget, setMeta, setStepRange, targetPToWorld, undo, updateKey, updateStep, worldToTargetP,
  type AnchorFrame,
} from './editorState';

const json = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
// Editor behaviour is tested on demos frozen as they were saved in build 2, so re-authoring a demo cannot change these tests.
const demoById = (id: string) => (saved as unknown as TechniqueDemo[]).find((d) => d.id === id);
const scissor = () => copyOfDemo('custom-test', demoById('tech-scissor-sweep')!);
const pair = (body = DEFAULT_BODY, bodyB = DEFAULT_BODY) => ({ A: newSolved(buildRig(body)), B: newSolved(buildRig(bodyB)) });
function bonePositions(pose: PairPose) {
  const s = pair();
  solvePair(pose, s.A, s.B);
  return { A: s.A.pos.map((p) => p.clone()), B: s.B.pos.map((p) => p.clone()) };
}
function maxBoneDelta(a: PairPose, b: PairPose): number {
  const pa = bonePositions(a), pb = bonePositions(b);
  let m = 0;
  for (const who of ['A', 'B'] as const) for (let i = 0; i < BONES.length; i++) m = Math.max(m, pa[who][i].distanceTo(pb[who][i]));
  return m;
}

describe('history', () => {
  it('undoes and redoes discrete edits', () => {
    let h = initHistory('a');
    expect(canUndo(h)).toBe(false);
    h = commit(h, 'b');
    h = commit(h, 'c');
    expect(h.present).toBe('c');
    expect(h.past).toEqual(['a', 'b']);
    h = undo(h);
    expect(h.present).toBe('b');
    h = undo(h);
    expect(h.present).toBe('a');
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe('b');
    h = redo(h);
    expect(h.present).toBe('c');
    expect(canRedo(h)).toBe(false);
    expect(redo(h)).toBe(h);
  });

  it('a new edit after undo clears the redo stack', () => {
    let h = commit(commit(initHistory(1), 2), 3);
    h = undo(h);
    h = commit(h, 9);
    expect(h.future).toEqual([]);
    expect(h.past).toEqual([1, 2]);
    expect(h.present).toBe(9);
  });

  it('coalesces a continuous gesture (same tag, inside the window) into one step', () => {
    let h = initHistory(0);
    h = commit(h, 1, { tag: 'drag:A:armL', now: 1000 });
    h = commit(h, 2, { tag: 'drag:A:armL', now: 1016 });
    h = commit(h, 3, { tag: 'drag:A:armL', now: 1032 });
    expect(h.past).toEqual([0]);
    expect(h.present).toBe(3);
    h = undo(h);
    expect(h.present).toBe(0);
    h = redo(h);
    expect(h.present).toBe(3);
  });

  it('does not coalesce across tags, after the window, after seal() or after undo', () => {
    let h = initHistory(0);
    h = commit(h, 1, { tag: 'x', now: 0 });
    h = commit(h, 2, { tag: 'y', now: 10 });
    expect(h.past).toEqual([0, 1]);
    h = commit(h, 3, { tag: 'y', now: 10 + COALESCE_MS + 1 });
    expect(h.past).toEqual([0, 1, 2]);
    h = seal(h);
    h = commit(h, 4, { tag: 'y', now: 10 + COALESCE_MS + 2 });
    expect(h.past).toEqual([0, 1, 2, 3]);
    h = undo(h);
    h = commit(h, 5, { tag: 'y', now: 10 + COALESCE_MS + 3 });
    expect(h.past).toEqual([0, 1, 2, 3]);
    expect(h.present).toBe(5);
  });

  it('untagged edits never coalesce and identical states are ignored', () => {
    let h = initHistory(0);
    h = commit(h, 1, { now: 1 });
    h = commit(h, 2, { now: 2 });
    expect(h.past.length).toBe(2);
    expect(commit(h, 2, { now: 3 })).toBe(h);
  });

  it('keeps at least 100 steps and caps the stack', () => {
    let h = initHistory(0);
    for (let i = 1; i <= 150; i++) h = commit(h, i);
    for (let i = 0; i < 100; i++) h = undo(h);
    expect(h.present).toBe(50);
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(100);
    let g = initHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 40; i++) g = commit(g, i);
    expect(g.past.length).toBe(HISTORY_LIMIT);
    expect(g.present).toBe(HISTORY_LIMIT + 40);
  });

  it('coalesces real pose edits: a dragged slider is one undo step', () => {
    const d0 = scissor();
    let h = initHistory(d0);
    for (let i = 1; i <= 20; i++) h = commit(h, patchSpine(h.present, 0, 'A', [20 + i, 0, 0]), { tag: 'k0:A:spine.0', now: 100 + i * 16 });
    expect(h.past.length).toBe(1);
    expect(h.present.keys[0].pose.A.spine).toEqual([40, 0, 0]);
    expect(undo(h).present).toBe(d0);
  });
});

describe('keys', () => {
  it('retime keeps keys in order and never passes a neighbor', () => {
    const d = scissor();
    const times = d.keys.map((k) => k.t);
    // try to drag key 2 (2.2 s) far past key 3 (3.4 s)
    const late = retimeKey(d, 2, 99);
    expect(late.keys[2].t).toBeCloseTo(times[3] - MIN_KEY_GAP, 6);
    // and far before key 1 (0.8 s)
    const early = retimeKey(d, 2, -5);
    expect(early.keys[2].t).toBeCloseTo(times[1] + MIN_KEY_GAP, 6);
    for (const x of [late, early]) for (let i = 1; i < x.keys.length; i++) expect(x.keys[i].t).toBeGreaterThan(x.keys[i - 1].t);
    // the first key is pinned at zero, the last key may extend the demo
    expect(retimeKey(d, 0, 1)).toBe(d);
    const longer = retimeKey(d, d.keys.length - 1, 9);
    expect(longer.keys[longer.keys.length - 1].t).toBe(9);
    // the poses did not move with the times
    expect(late.keys.map((k) => k.pose)).toEqual(d.keys.map((k) => k.pose));
    expect(validateStructure(late).filter((w) => w.kind === 'timing' && w.severity === 'error')).toEqual([]);
  });

  it('retime carries step boundaries that sit on the key', () => {
    const d = scissor();
    expect(d.steps[1].to).toBe(2.2);
    expect(d.steps[2].from).toBe(2.2);
    const r = retimeKey(d, 2, 2.6);
    expect(r.keys[2].t).toBe(2.6);
    expect(r.steps[1].to).toBe(2.6);
    expect(r.steps[2].from).toBe(2.6);
    expect(r.steps[0]).toBe(d.steps[0]);
  });

  it('add key captures the interpolated pose (same anchors: exact lerp of samplePose)', () => {
    const d = newBlankDemo('custom-x');
    const moved = patchRoot(d, 1, 'A', { p: [0.4, 0.75, -0.5] });
    const t = 1.3;
    const sampled = samplePose(moved, t);
    const { demo, index, added } = addKey(moved, t);
    expect(added).toBe(true);
    expect(index).toBe(1);
    expect(demo.keys.map((k) => k.t)).toEqual([0, 1.3, 2]);
    const k = demo.keys[1].pose;
    expect(isBlended(k)).toBe(false);
    for (let i = 0; i < 3; i++) expect(k.A.root.p[i]).toBeCloseTo(sampled.A.root.p[i], 4);
    expect(k.A.root.p[0]).toBeGreaterThan(0);
    expect(k.A.root.p[0]).toBeLessThan(0.4);
    // and the timeline still shows the same thing at that moment
    expect(maxBoneDelta(samplePose(demo, t), sampled)).toBeLessThan(1e-3);
  });

  it('add key captures the interpolated pose between differently anchored keys (via samplePose)', () => {
    const d = scissor();
    for (const t of [1.5, 2.8, 3.9, 4.9]) {
      const sampled = samplePose(d, t);
      expect(isBlended(sampled)).toBe(true);
      const { demo, index, added } = addKey(d, t);
      expect(added).toBe(true);
      expect(demo.keys[index].t).toBe(t);
      expect(demo.keys.length).toBe(d.keys.length + 1);
      const pose = demo.keys[index].pose;
      expect(isBlended(pose)).toBe(false);
      expect(JSON.stringify(pose)).not.toMatch(/"(q|blend|b|w)":/);
      // every key still imports cleanly (the captured key is authored data)
      expect(importDemo(json(demo)).ok).toBe(true);
      // the body is where the interpolation had it (1 cm tolerance: grips anchored on moving limbs re-settle)
      expect(maxBoneDelta(pose, sampled)).toBeLessThan(0.01);
      expect(maxBoneDelta(samplePose(demo, t), sampled)).toBeLessThan(0.01);
      for (let i = 1; i < demo.keys.length; i++) expect(demo.keys[i].t).toBeGreaterThan(demo.keys[i - 1].t);
    }
  });

  it('add key on an existing key returns that key', () => {
    const d = scissor();
    const r = addKey(d, 2.2);
    expect(r.added).toBe(false);
    expect(r.index).toBe(2);
    expect(r.demo).toBe(d);
    expect(addKey(d, 2.21).added).toBe(false);
  });

  it('add key past the end extends the demo with the last pose', () => {
    const d = scissor();
    const r = addKey(d, 8);
    expect(r.index).toBe(d.keys.length);
    expect(r.demo.keys[r.index].pose).toEqual(json(d.keys[d.keys.length - 1].pose));
  });

  it('delete, duplicate, ease and copy pose', () => {
    const d = scissor();
    const del = deleteKey(d, 2);
    expect(del.keys.length).toBe(d.keys.length - 1);
    expect(del.keys.map((k) => k.t)).toEqual(d.keys.filter((_, i) => i !== 2).map((k) => k.t));
    const first = deleteKey(d, 0);
    expect(first.keys[0].t).toBe(0);
    const two = newBlankDemo('custom-y');
    expect(deleteKey(two, 0)).toBe(two);
    const shorter = deleteKey(d, d.keys.length - 1);
    const dur = shorter.keys[shorter.keys.length - 1].t;
    for (const s of shorter.steps) expect(s.to).toBeLessThanOrEqual(dur);

    const dup = duplicateKey(d, 2);
    expect(dup.index).toBe(3);
    expect(dup.demo.keys[3].t).toBeCloseTo((2.2 + 3.4) / 2, 6);
    expect(dup.demo.keys[3].pose).toBe(d.keys[2].pose);
    const dupLast = duplicateKey(d, d.keys.length - 1);
    expect(dupLast.demo.keys[dupLast.index].t).toBeCloseTo(6.9, 6);

    expect(updateKey(d, 3, { ease: 'hold' }).keys[3].ease).toBe('hold');
    expect('ease' in updateKey(d, 4, { ease: 'io' }).keys[4]).toBe(false);
    const cp = copyPoseFromKey(d, 5, 0);
    expect(cp.keys[5].pose).toBe(d.keys[0].pose);
    expect(keyIndexAt(d, 2.2)).toBe(2);
    expect(keyIndexAt(d, 2.3)).toBe(-1);
  });

  it('mirror twice returns the original pose', () => {
    for (const src of ALL_DEMOS) {
      const d = copyOfDemo('custom-m', src);
      for (let i = 0; i < d.keys.length; i++) {
        const once = mirrorKey(d, i);
        const twice = mirrorKey(once, i);
        expect(twice.keys[i].pose).toEqual(d.keys[i].pose);
        expect(mirrorPair(mirrorPair(d.keys[i].pose))).toEqual(d.keys[i].pose);
      }
      // and one mirror really is a different pose that still solves to a mirrored body
      const once = mirrorKey(d, 0);
      const a = bonePositions(d.keys[0].pose), b = bonePositions(once.keys[0].pose);
      const iL = BONES.indexOf('handL'), iR = BONES.indexOf('handR');
      expect(b.A[iR].x).toBeCloseTo(-a.A[iL].x, 3);
      expect(b.A[iR].y).toBeCloseTo(a.A[iL].y, 3);
      expect(b.A[iR].z).toBeCloseTo(a.A[iL].z, 3);
    }
  });
});

describe('pose patches', () => {
  it('patches are immutable and leave other keys untouched', () => {
    const d = scissor();
    const n = patchArm(d, 1, 'A', 'armL', { hand: 'fist', pole: [1, 0, 0], poleWorld: true });
    expect(n).not.toBe(d);
    expect(d.keys[1].pose.A.armL.hand).toBe('grip');
    expect(n.keys[1].pose.A.armL).toMatchObject({ hand: 'fist', pole: [1, 0, 0], poleWorld: true });
    expect(n.keys[0]).toBe(d.keys[0]);
    expect(n.keys[1].pose.B).toBe(d.keys[1].pose.B);
    // optional fields disappear when cleared
    const cleared = patchArm(n, 1, 'A', 'armL', { pole: undefined, poleWorld: false, palm: undefined });
    expect('pole' in cleared.keys[1].pose.A.armL).toBe(false);
    expect('poleWorld' in cleared.keys[1].pose.A.armL).toBe(false);
    const leg = patchLeg(d, 0, 'B', 'legR', { foot: 'ball', footRot: [10, -5] });
    expect(leg.keys[0].pose.B.legR).toMatchObject({ foot: 'ball', footRot: [10, -5] });
    const root = patchRoot(d, 0, 'A', { spin: 0, a: 'world' });
    expect('spin' in root.keys[0].pose.A.root).toBe(false);
    expect('a' in root.keys[0].pose.A.root).toBe(false);
  });
});

describe('anchor re-expression', () => {
  const frame: AnchorFrame = { pos: [0.3, 1.1, -0.2], quat: [0, Math.SQRT1_2, 0, Math.SQRT1_2], scale: 0.9, offset: [0.05, -0.02, 0.1] };

  it('worldToTargetP inverts targetPToWorld', () => {
    const p: [number, number, number] = [0.12, -0.07, 0.31];
    const w = targetPToWorld(p, frame, 1.05);
    const back = worldToTargetP(w, frame, 1.05);
    for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(p[i], 10);
    const ww = targetPToWorld(p, null, 1.05);
    expect(ww).toEqual([p[0] * 1.05, p[1] * 1.05, p[2] * 1.05]);
    const wb = worldToTargetP(ww, null, 1.05);
    for (let i = 0; i < 3; i++) expect(wb[i]).toBeCloseTo(p[i], 10);
  });

  it('matches the engine (targetWorld) for every anchor, on differently sized athletes', () => {
    const s = pair({ sex: 'f', height: 1.62, build: -0.3 }, { sex: 'm', height: 1.93, build: 0.6 });
    const pose = demoById('tech-scissor-sweep')!.keys[3].pose;
    solvePair(pose, s.A, s.B);
    for (const anchor of [undefined, 'world', 'opp:sleeveR', 'opp:lapelL', 'self:pelvis', 'opp:pelvis', 'self:kneeR', 'opp:nape', 'opp:forearmL', 'self:spine2']) {
      const t = { a: anchor, p: [0.07, -0.03, 0.11] as [number, number, number] };
      const engine = targetWorld(t, s.A, s.B, new Vector3());
      const mine = targetPToWorld(t.p, frameOf(anchor, s.A, s.B), s.A.rig.s);
      expect(mine[0]).toBeCloseTo(engine.x, 9);
      expect(mine[1]).toBeCloseTo(engine.y, 9);
      expect(mine[2]).toBeCloseTo(engine.z, 9);
    }
  });

  it('changing the anchor keeps the hand where it is in world space', () => {
    const s = pair({ sex: 'f', height: 1.62, build: 0 }, { sex: 'm', height: 1.93, build: 0 });
    const d = scissor();
    const pose = d.keys[0].pose;
    solvePair(pose, s.A, s.B);
    const before = targetWorld(pose.A.armL.t, s.A, s.B, new Vector3());
    for (const anchor of ['world', 'self:spine2', 'opp:wristL', 'opp:hipR']) {
      const t = reanchor([before.x, before.y, before.z], anchor, frameOf(anchor, s.A, s.B), s.A.rig.s);
      expect(t.a).toBe(anchor === 'world' ? undefined : anchor);
      const after = targetWorld(t, s.A, s.B, new Vector3());
      expect(after.distanceTo(before)).toBeLessThan(2e-4);
      const next = setLimbTarget(d, 0, 'A', 'armL', t);
      expect(next.keys[0].pose.A.armL.t).toEqual(t);
      expect(next.keys[0].pose.A.armL.hand).toBe(pose.A.armL.hand);
    }
  });

  it('retarget writes a dragged world position back in the target’s own anchor space', () => {
    const s = pair();
    const pose = scissor().keys[0].pose;
    solvePair(pose, s.A, s.B);
    const t0 = pose.A.armL.t; // opp:sleeveR
    expect(t0.a).toBe('opp:sleeveR');
    const w0 = targetWorld(t0, s.A, s.B, new Vector3());
    const dragged: [number, number, number] = [w0.x + 0.1, w0.y + 0.05, w0.z - 0.08];
    const t1 = retarget(t0, dragged, frameOf(t0.a, s.A, s.B), s.A.rig.s);
    expect(t1.a).toBe('opp:sleeveR');
    expect(t1.p).not.toEqual(t0.p);
    const w1 = targetWorld(t1, s.A, s.B, new Vector3());
    expect(w1.distanceTo(new Vector3(...dragged))).toBeLessThan(2e-4);
  });

  it('quatToYpr inverts the root euler convention', () => {
    const d = newBlankDemo('custom-q');
    const withRot = patchRoot(d, 1, 'A', { r: [40, -25, 10] });
    const mid = samplePose(withRot, 2); // exactly the key
    const baked = bakePose(mid);
    expect(baked.A.root.r[0]).toBeCloseTo(40, 1);
    expect(baked.A.root.r[1]).toBeCloseTo(-25, 1);
    expect(baked.A.root.r[2]).toBeCloseTo(10, 1);
    expect(quatToYpr([0, 0, 0, 1])).toEqual([0, 0, 0]);
  });
});

describe('steps and properties', () => {
  it('adds by splitting at a key, edits, reorders and deletes', () => {
    const d = scissor();
    // 5.3 s snaps to the 5.4 s key, which is strictly inside the last step (4.3 – 6.4)
    const { demo, index } = addStep(d, 5.3);
    expect(index).toBe(5);
    expect(demo.steps.length).toBe(6);
    expect(demo.steps[4].to).toBe(5.4);
    expect(demo.steps[5]).toMatchObject({ from: 5.4, to: 6.4 });
    expect(validateStructure(demo).filter((w) => /Gap or overlap/.test(w.message))).toEqual([]);

    const cue = updateStep(demo, 5, { cue: 'Settle your weight.', details: ['Knees wide', 'Head up'] });
    expect(cue.steps[5].cue).toBe('Settle your weight.');
    expect(cue.steps[5].details).toEqual(['Knees wide', 'Head up']);
    expect('details' in updateStep(cue, 5, { details: [] }).steps[5]).toBe(false);

    const moved = moveStep(d, 1, 1);
    expect(moved.steps[1].title).toBe(d.steps[2].title);
    expect(moved.steps[2].title).toBe(d.steps[1].title);
    expect(moved.steps.map((s) => [s.from, s.to])).toEqual(d.steps.map((s) => [s.from, s.to]));
    expect(moveStep(d, 0, -1)).toBe(d);

    const del = deleteStep(d, 2);
    expect(del.steps.length).toBe(d.steps.length - 1);
    expect(del.steps[1].to).toBe(d.steps[2].to);
    expect(validateStructure(del).filter((w) => /Gap or overlap/.test(w.message))).toEqual([]);

    const ranged = setStepRange(d, 1, { to: 3.3 });
    expect(ranged.steps[1].to).toBe(3.4);
    const collapsed = setStepRange(d, 1, { from: 2.2 });
    expect(collapsed.steps[1]).toMatchObject({ from: 2.2, to: 3.4 });
    const pulledBack = setStepRange(d, 2, { to: 2.2 });
    expect(pulledBack.steps[2]).toMatchObject({ from: 0.8, to: 2.2 });

    // a shared boundary moves with the step, so neighbours stay contiguous
    const later = setStepRange(d, 3, { to: 5.4 });
    expect(later.steps[3]).toMatchObject({ from: 3.4, to: 5.4 });
    expect(later.steps[4]).toMatchObject({ from: 5.4, to: 6.4 });
    expect(later.steps[2]).toBe(d.steps[2]);
    const earlier = setStepRange(later, 4, { from: 4.3 });
    expect(earlier.steps[3]).toMatchObject({ from: 3.4, to: 4.3 });
    expect(earlier.steps[4]).toMatchObject({ from: 4.3, to: 6.4 });
    expect(validateStructure(later).filter((w) => /Gap or overlap/.test(w.message))).toEqual([]);
    // ...but a neighbour is never squeezed to nothing
    const swallow = setStepRange(d, 0, { to: 2.2 });
    expect(swallow.steps[0].to).toBe(2.2);
    expect(swallow.steps[1]).toBe(d.steps[1]);
  });

  it('meta edits keep the demo a draft', () => {
    const d = scissor();
    const m = setMeta({ ...d, review: 'instructor-reviewed' }, { name: 'My sweep', solo: false, techniqueId: '', notes: 'check grips' });
    expect(m.review).toBe('draft');
    expect(m.name).toBe('My sweep');
    expect('solo' in m).toBe(false);
    expect('techniqueId' in m).toBe(false);
    expect(m.notes).toBe('check grips');
  });

  it('maps warnings to editor parts and cameras to presets', () => {
    expect(partOfWarning('armL')).toBe('armL');
    expect(partOfWarning('forearmR')).toBe('armR');
    expect(partOfWarning('toeL')).toBe('legL');
    expect(partOfWarning('pelvis')).toBe('root');
    expect(partOfWarning('neck')).toBe('head');
    expect(partOfWarning(undefined)).toBe(null);
    const presets = { iso: [2.2, 1.5, 2.4], front: [0, 0.6, 3.6], top: [0, 3.8, 0.02], left: [3.6, 0.6, 0] } as const;
    expect(nearestCameraPreset([0.1, 0.5, 3], presets as never)).toBe('front');
    expect(nearestCameraPreset([0, 5, 0.3], presets as never)).toBe('top');
    expect(nearestCameraPreset([2, 1.4, 2.2], presets as never)).toBe('iso');
  });
});

describe('new demos', () => {
  it('blank demo is two athletes standing with no mechanical warnings', () => {
    const d = newBlankDemo('custom-b');
    expect(d.review).toBe('draft');
    expect(d.keys.length).toBe(2);
    expect(d.keys[0].pose).toEqual(json(NEUTRAL_STANDING));
    const w = validateDemo(d).filter((x) => x.kind === 'reach' || x.kind === 'ground');
    expect(w).toEqual([]);
    const s = pair();
    solvePair(d.keys[0].pose, s.A, s.B);
    const head = BONES.indexOf('head');
    expect(s.A.pos[head].y).toBeGreaterThan(1.4);
    expect(s.B.pos[head].y).toBeGreaterThan(1.4);
    expect(importDemo(json(d)).ok).toBe(true);
  });

  it('new from position starts from that position’s pose', () => {
    for (const pos of ALL_DEMOS.filter((x) => x.kind === 'position')) {
      const d = newFromPosition('custom-p', pos);
      expect(d.keys[0].pose).toEqual(json(pos.keys[0].pose));
      expect(d.kind).toBe('technique');
      expect(importDemo(json(d)).ok).toBe(true);
    }
  });

  it('copies never share state with (or modify) the built-in', () => {
    const src = demoById('tech-scissor-sweep')!;
    const snapshot = JSON.stringify(src);
    let d = copyOfDemo('custom-c', src);
    expect(d.id).toBe('custom-c');
    d = patchRoot(d, 0, 'A', { p: [9, 9, 9] });
    d = retimeKey(d, 2, 3);
    d = updateStep(d, 0, { cue: 'changed' });
    d = mirrorKey(d, 1);
    expect(JSON.stringify(src)).toBe(snapshot);
  });
});

describe('import validation', () => {
  it('accepts every built-in demo and round-trips it exactly (export JSON → import → deep-equal)', () => {
    expect(ALL_DEMOS.length).toBeGreaterThan(5);
    for (const d of ALL_DEMOS) {
      const text = JSON.stringify(exportDemo(d), null, 2);
      const r = importDemoText(text);
      if (!r.ok) throw new Error(`${d.id}: ${r.errors.join('; ')}`);
      expect(r.demo).toEqual(JSON.parse(text));
      expect(r.demo).toEqual(json({ ...d, review: 'draft' }));
      expect(JSON.parse(JSON.stringify(r.demo))).toStrictEqual(JSON.parse(text));
      // normalising a built-in changes nothing either
      expect(normalizeDemo(d)).toEqual(json({ ...d, review: 'draft' }));
      // and an edited copy round-trips too
      const edited = mirrorKey(addKey(copyOfDemo('custom-r', d), 1.1).demo, 1);
      const again = importDemoText(JSON.stringify(exportDemo(edited)));
      if (!again.ok) throw new Error(`${d.id} (edited): ${again.errors.join('; ')}`);
      expect(again.demo).toEqual(json(edited));
    }
  });

  it('accepts a stored custom-demo wrapper', () => {
    const d = scissor();
    const r = importDemo(json({ id: d.id, demo: d, updatedAt: '2026-01-01T00:00:00' }));
    expect(r.ok).toBe(true);
  });

  it('always imports as a draft', () => {
    const r = importDemo(json({ ...scissor(), review: 'instructor-reviewed' }));
    expect(r.ok && r.demo.review).toBe('draft');
    expect(r.ok && r.notes.length).toBe(1);
  });

  it('rejects malformed demos with a readable reason', () => {
    const good = () => json(scissor()) as unknown as Record<string, any>;
    const cases: [string, (d: Record<string, any>) => unknown, RegExp][] = [
      ['not an object', () => 42, /not a technique demo/i],
      ['null', () => null, /not a technique demo/i],
      ['an array', () => [], /not a technique demo/i],
      ['missing keys', (d) => { delete d.keys; return d; }, /keys/],
      ['one key', (d) => { d.keys.length = 1; return d; }, /at least two/],
      ['unsorted keys', (d) => { d.keys[2].t = 0.1; return d; }, /sorted/],
      ['duplicate key time', (d) => { d.keys[2].t = d.keys[1].t; return d; }, /sorted/],
      ['NaN-ish time', (d) => { d.keys[1].t = 'soon'; return d; }, /keys\[1\]\.t/],
      ['negative time', (d) => { d.keys[0].t = -1; return d; }, /keys\[0\]\.t/],
      ['missing pose', (d) => { delete d.keys[1].pose; return d; }, /keys\[1\]\.pose/],
      ['missing athlete B', (d) => { delete d.keys[0].pose.B; return d; }, /pose\.B/],
      ['missing limb', (d) => { delete d.keys[0].pose.A.legR; return d; }, /legR/],
      ['missing root', (d) => { delete d.keys[0].pose.A.root; return d; }, /root/],
      ['bad root rotation', (d) => { d.keys[0].pose.A.root.r = [0, 1]; return d; }, /root\.r/],
      ['limb target without p', (d) => { d.keys[0].pose.A.armL.t = { a: 'opp:sleeveR' }; return d; }, /armL\.t\.p/],
      ['limb target p with a string', (d) => { d.keys[0].pose.A.armL.t.p = [0, 'x', 0]; return d; }, /armL\.t\.p/],
      ['limb target p too short', (d) => { d.keys[0].pose.B.legL.t.p = [0, 0]; return d; }, /legL\.t\.p/],
      ['unknown anchor', (d) => { d.keys[0].pose.A.armL.t.a = 'opp:elbowZ'; return d; }, /unknown anchor/],
      ['malformed anchor', (d) => { d.keys[0].pose.A.armL.t.a = 'sleeveR'; return d; }, /unknown anchor/],
      ['root anchored to self', (d) => { d.keys[0].pose.A.root.a = 'self:pelvis'; return d; }, /own body/],
      ['blended target', (d) => { d.keys[0].pose.A.armL.t.b = { p: [0, 0, 0] }; d.keys[0].pose.A.armL.t.w = 0.5; return d; }, /blended/],
      ['bad hand shape', (d) => { d.keys[0].pose.A.armL.hand = 'claw'; return d; }, /hand/],
      ['bad foot mode', (d) => { d.keys[0].pose.A.legL.foot = 'tiptoe'; return d; }, /foot/],
      ['bad ease', (d) => { d.keys[1].ease = 'bounce'; return d; }, /ease/],
      ['bad kind', (d) => { d.kind = 'drill'; return d; }, /kind/],
      ['missing roles', (d) => { d.roles = { A: 'x' }; return d; }, /roles/],
      ['steps not a list', (d) => { d.steps = {}; return d; }, /steps/],
      ['step without cue', (d) => { delete d.steps[0].cue; return d; }, /steps\[0\]\.cue/],
      ['step ends before it starts', (d) => { d.steps[1].to = 0.1; return d; }, /ends before/],
      ['bad camera', (d) => { d.steps[0].camera = 'drone'; return d; }, /camera/],
      ['bad arrow target', (d) => { d.steps[2].arrows[0].to = { p: [1, 2] }; return d; }, /arrows\[0\]\.to/],
      ['bad grip hand', (d) => { d.steps[0].grips[0].hand = 'X'; return d; }, /hand/],
      ['bad highlight', (d) => { d.steps[1].highlight = { A: ['tail'] }; return d; }, /body part/],
      ['bad review', (d) => { d.review = 'approved'; return d; }, /review/],
    ];
    for (const [name, make, re] of cases) {
      const r = importDemo(make(good()));
      if (r.ok) throw new Error(`accepted a malformed demo: ${name}`);
      expect(r.errors.join('\n'), name).toMatch(re);
    }
    const txt = importDemoText('{ "id": "x", ');
    expect(txt.ok).toBe(false);
    expect(!txt.ok && txt.errors[0]).toMatch(/not valid JSON/);
  });

  it('does not copy unknown fields', () => {
    const d = json(scissor()) as unknown as Record<string, any>;
    d.evil = '<script>';
    d.keys[0].pose.A.extra = 1;
    d.steps[0].onclick = 'x';
    const r = importDemo(d);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(r.ok && r.demo)).not.toMatch(/evil|extra|onclick/);
  });

  it('moves a timeline that does not start at zero', () => {
    const d = json(scissor()) as TechniqueDemo;
    for (const k of d.keys) k.t += 1;
    for (const s of d.steps) { s.from += 1; s.to += 1; }
    const r = importDemo(d);
    expect(r.ok && r.demo.keys[0].t).toBe(0);
    expect(r.ok && r.demo.steps[0].from).toBe(0);
    expect(r.ok && r.notes.length).toBe(1);
  });
});

describe('pose library', () => {
  it('saves baked poses and reads storage defensively', () => {
    const d = scissor();
    const lib = addSavedPose([], { id: 'p1', name: 'Mid sweep', pose: samplePose(d, 3), savedAt: '2026-01-01T00:00:00' });
    expect(lib.length).toBe(1);
    expect(isBlended(lib[0].pose)).toBe(false);
    expect(readPoseLibrary(json(lib))).toEqual(json(lib));
    expect(readPoseLibrary('nope')).toEqual([]);
    expect(readPoseLibrary([{ id: 'x', name: 'broken', pose: { A: {}, B: {} } }, ...json(lib)]).length).toBe(1);
  });
});

describe('an arm threaded under the partner’s arm', () => {
  const threaded = () => {
    const d = json(ALL_DEMOS.find((x) => x.id === 'tech-americana-mount')!);
    const i = d.keys.findIndex((k) => k.pose.A.armR.under);
    return { d, i };
  };

  it('survives export and import, and only the two arm names are accepted', () => {
    const { d, i } = threaded();
    expect(i).toBeGreaterThan(0);
    const back = importDemo(json(d));
    expect(back.ok && back.demo.keys[i].pose.A.armR.under).toBe('armR');
    (d.keys[i].pose.A.armR as { under?: string }).under = 'legL';
    const bad = importDemo(d);
    expect(!bad.ok && bad.errors.join(' ')).toMatch(/armR\.under/);
  });

  it('changes sides when the exchange is mirrored', () => {
    const { d, i } = threaded(), m = mirrorPair(d.keys[i].pose);
    expect(m.A.armL.under).toBe('armL');
  });
});
