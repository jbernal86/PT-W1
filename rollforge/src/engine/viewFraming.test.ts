import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { NEAR_AUTHORED, bestDirection, blocker, frameView, hiddenShare, hides, turned, type Framing, type Lens } from './viewFraming';
import type { Capsule } from './collide';

const capsule = (a: Vector3, b: Vector3, r: number): Capsule => ({ part: 'torso', group: 'torso', a, b, r, seg: 0 });
const PHONE: Lens = { fov: 42, aspect: 390 / 460, height: 460 };
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
// someone lying along z with one hand stretched far out, and the grip the step is about
const BODY = [v(0, 0.2, -0.8), v(0, 0.25, -0.3), v(0, 0.2, 0.2), v(0.2, 0.1, 0.9), v(-0.2, 0.1, 0.9)];
const ALL = [...BODY, v(1.3, 0.05, -0.3)];
const GRIP = [v(0.15, 0.3, -0.45), v(0.25, 0.28, -0.4)];

/** where a point lands on screen: -1..1 across and up */
function seen(f: Framing, lens: Lens, p: Vector3) {
  const cam = new PerspectiveCamera(lens.fov, lens.aspect, 0.05, 50);
  cam.position.copy(f.pos);
  cam.lookAt(f.target);
  cam.updateMatrixWorld();
  return p.clone().project(cam);
}
const inside = (f: Framing, lens: Lens, points: Vector3[]) => points.every((p) => { const s = seen(f, lens, p); return Math.abs(s.x) <= 1 && Math.abs(s.y) <= 1; });

describe('frameView', () => {
  const dir = v(1, 0.7, 1);
  it('keeps what the step is about, and both athletes, inside a narrow phone picture', () => {
    const f = frameView(dir, BODY, ALL, PHONE, { slack: 2.5 });
    expect(inside(f, PHONE, ALL)).toBe(true);
    expect(f.outside).toBe(0);
  });
  it('comes closer for a grip than for two whole bodies, and lets a stretched limb reach past the edge', () => {
    const near = frameView(dir, GRIP, ALL, PHONE);
    const far = frameView(dir, ALL, ALL, PHONE);
    expect(near.distance).toBeLessThan(far.distance);
    expect(inside(near, PHONE, GRIP)).toBe(true);
    expect(near.outside).toBeGreaterThan(0);
  });
  it('never stands closer than asked', () => {
    expect(frameView(dir, GRIP, GRIP, PHONE, { near: 2 }).distance).toBeGreaterThanOrEqual(2 - 1e-6);
  });
  it('keeps the subject out from under the labels at the top and the panel at the bottom', () => {
    const lens = { ...PHONE, insets: { top: 40, bottom: 220 } };
    const f = frameView(dir, BODY, BODY, lens, { slack: 2.5 });
    for (const p of BODY) {
      const y = ((1 - seen(f, lens, p).y) / 2) * lens.height;
      expect(y).toBeGreaterThan(30);
      expect(y).toBeLessThan(lens.height - 200);
    }
  });
});

describe('what stands in the way', () => {
  const wall = [capsule(v(-0.5, 0.3, 0.5), v(0.5, 0.3, 0.5), 0.25)];
  const point = v(0, 0.3, 0);
  it('is found between the camera and the point, and not behind the point or on it', () => {
    expect(hides(v(0, 0.3, 2), point, wall)).toBe(true);
    expect(hides(v(0, 0.3, -2), point, wall)).toBe(false);
    expect(hides(v(0, 2.5, 0), point, wall)).toBe(false);
    expect(hides(v(0, 0.3, 2), v(0, 0.3, 0.5), wall)).toBe(false);
  });
  it('names the athlete who hides more of it', () => {
    expect(blocker(v(0, 0.3, 2), [point], null, wall)).toBe('B');
    expect(blocker(v(0, 0.3, 2), [point], wall, [])).toBe('A');
    expect(blocker(v(0, 0.3, -2), [point], wall, wall)).toBeNull();
    expect(hiddenShare(v(0, 0.3, 2), [], wall)).toBe(0);
  });
  it('is walked round when choosing the best angle', () => {
    const solid = [capsule(v(0, 0, 0.45), v(0, 0.7, 0.45), 0.16)];
    const focus = [v(0, 0.3, 0)];
    const base = v(0, 0.5, 1);
    const straight = frameView(base, focus, focus, PHONE);
    expect(hiddenShare(straight.pos, focus, solid)).toBe(1);
    const chosen = bestDirection(base, focus, focus, focus, solid, PHONE, NEAR_AUTHORED);
    expect(hiddenShare(frameView(chosen, focus, focus, PHONE).pos, focus, solid)).toBe(0);
  });
});

describe('turned', () => {
  it('never looks from under the mat or past its limit', () => {
    expect(turned(v(1, 0.2, 0), 0, -2).y).toBeGreaterThan(0);
    const up = turned(v(1, 0.2, 0), 0, 2, 0.7);
    expect(Math.asin(up.y)).toBeCloseTo(0.7, 5);
  });
  it('does not pull down a view that was authored higher than the limit', () => {
    const high = v(0.1, 1, 0).normalize();
    expect(turned(high, 0, 0, 0.7).y).toBeCloseTo(high.y, 5);
  });
});
