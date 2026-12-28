import { describe, expect, it } from 'vitest';
import { anatomyParts, Anatomy } from './anatomyView';
import { BONE_INDEX, buildRig } from './skeleton';
import { newSolved } from './pose';

describe('the anatomy view’s frame', () => {
  const rig = buildRig({ sex: 'f', height: 1.65, build: 0.3 });

  it('hangs every part on a bone the rig has, the same on both sides', () => {
    const { sticks, dots, rings } = anatomyParts(rig);
    const bones = [...sticks.flatMap((s) => [s.a.bone, s.b.bone]), ...dots.map((d) => d.at.bone), ...rings.map((r) => r.at.bone)];
    for (const b of bones) expect(BONE_INDEX[b]).toBeDefined();
    for (const b of bones.filter((b) => b.endsWith('L'))) expect(bones.filter((x) => x === b).length).toBe(bones.filter((x) => x === b.slice(0, -1) + 'R').length);
  });

  it('can be posed without producing a broken matrix', () => {
    const frame = new Anatomy(rig, '#2f7fe0'), s = newSolved(rig);
    s.pos.forEach((p, i) => p.fromArray(rig.rest[Object.keys(BONE_INDEX)[i]]));
    frame.update(s);
    for (const mesh of frame.group.children as unknown as { instanceMatrix: { array: Float32Array } }[]) expect([...mesh.instanceMatrix.array].every(Number.isFinite)).toBe(true);
    frame.dispose();
  });
});
