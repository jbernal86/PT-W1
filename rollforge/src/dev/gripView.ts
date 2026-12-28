// Where to look from to see a detail: the direction with the least body between the camera and the points that matter.
// Pure geometry on the solved skeletons (no renderer), so it can be tested and used by the harness, the sheet script and the
// stage. It only picks a viewpoint; it never changes or hides a pose.
import { Vector3 } from 'three';
import { newCapsules, updateCapsules, closestSegSeg, type Capsule } from './collide';
import type { SolvedAthlete } from './pose';

export interface Viewpoint {
  pos: Vector3;
  target: Vector3;
  /** 0..1: share of focus points with a clear line to the camera */
  clear: number;
}

const _c1 = new Vector3(), _c2 = new Vector3(), _v = new Vector3();
/** How many of the lines from the camera to the points run through a body, weighted by how deep. Hands themselves never count. */
function blocked(caps: Capsule[], from: Vector3, points: Vector3[]): number {
  let out = 0;
  for (const p of points) {
    // stop short of the point: it lies on or in a body by nature
    _v.subVectors(from, p).normalize();
    const near = p.clone().addScaledVector(_v, 0.09);
    let worst = 0;
    for (const c of caps) {
      if (c.seg === 2 && c.group !== 'torso') continue;
      const d = Math.sqrt(closestSegSeg(near, from, c.a, c.b, _c1, _c2));
      if (d < c.r) worst = Math.max(worst, Math.min(1, (c.r - d) / 0.04));
    }
    out += worst;
  }
  return out;
}

export interface FocusOptions {
  /** metres from the middle of the focus to the camera */
  distance?: number;
  /** direction to prefer when several are equally clear (from the target to the camera) */
  prefer?: Vector3;
}

/** A close view of `points` (usually the hands of a grip) from the clearest side above the mat. */
export function focusView(athletes: SolvedAthlete[], points: Vector3[], o: FocusOptions = {}): Viewpoint {
  const target = points.reduce((a, p) => a.add(p), new Vector3()).divideScalar(points.length || 1);
  const caps: Capsule[] = athletes.flatMap((s) => { const c = newCapsules(); updateCapsules(s, c); return c; });
  const distance = o.distance ?? 0.95;
  const prefer = o.prefer?.clone().normalize();
  let best: Viewpoint | null = null, bestCost = Infinity;
  for (let el = 0; el < 4; el++) for (let az = 0; az < 24; az++) {
    const e = [0.35, 0.65, 0.95, 1.25][el], a = (az / 24) * Math.PI * 2;
    const dir = new Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    const pos = target.clone().addScaledVector(dir, distance);
    if (pos.y < 0.15) continue;
    const b = blocked(caps, pos, points);
    // a level look reads better than straight down, and a preferred side keeps the view from jumping about
    const cost = b * 10 + Math.abs(e - 0.65) + (prefer ? 1 - dir.dot(prefer) : 0) * 1.5;
    if (cost < bestCost) { bestCost = cost; best = { pos, target, clear: Math.max(0, 1 - b / Math.max(points.length, 1)) }; }
  }
  return best!;
}
