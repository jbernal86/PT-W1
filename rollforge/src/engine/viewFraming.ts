// Camera framing for the player: how close to stand so that what a step is about fills the picture, from which side it is
// seen best, and which athlete stands in the way. Pure geometry: no renderer, so it is tested on its own.
import { Vector3 } from 'three';
import { closestOnSeg, closestSegSeg, type Capsule } from './collide';

export interface Lens {
  /** vertical field of view in degrees */
  fov: number;
  /** width / height */
  aspect: number;
  /** viewport height in CSS pixels */
  height: number;
  /** pixels of the viewport's top and bottom that labels and buttons sit on: the subject is framed between them */
  insets?: { top: number; bottom: number };
}

export interface Framing {
  pos: Vector3; target: Vector3; distance: number;
  /** the share of `all` that falls outside the open part of the picture, 0 to 1 */
  outside: number;
}

export interface FrameOptions {
  /** flesh around the joints, metres */
  pad?: number;
  /** how close and how far from the middle of the subject the camera may stand, metres */
  near?: number;
  far?: number;
  /** how much further than `required` needs the camera may go to keep the rest in (1 = not at all) */
  slack?: number;
}

const UP = new Vector3(0, 1, 0);

/** The closest view along `back` (target to camera) that keeps all the points inside `fillV` x `fillH` of the picture. */
function fit(back: Vector3, right: Vector3, up: Vector3, points: Vector3[], tanV: number, tanH: number, pad: number) {
  const q = points.map((p) => [p.dot(right), p.dot(up), p.dot(back)] as const);
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const p of q) for (const k of [0, 1] as const) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  let cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, d = 0, depth = 0;
  for (const p of q) depth += p[2] / q.length;
  // nearer parts look bigger, so the middle of the picture is not the middle of the box: settle in a few rounds
  for (let it = 0; it < 4; it++) {
    d = -Infinity;
    for (const p of q) d = Math.max(d, p[2] + (Math.abs(p[0] - cx) + pad) / tanH, p[2] + (Math.abs(p[1] - cy) + pad) / tanV);
    let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
    for (const p of q) { const z = Math.max(0.05, d - p[2]); const x = (p[0] - cx) / z, y = (p[1] - cy) / z; l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y); }
    cx += ((l + r) / 2) * (d - depth);
    cy += ((b + t) / 2) * (d - depth);
  }
  return { cx, cy, d, depth };
}

/**
 * Frame the subject seen along `dir` (from the subject towards the camera). `required` is what the step is about and
 * stays well inside the picture; `all` is every part of both athletes, kept in too unless that would shrink the subject
 * by more than `slack` (a stretched-out leg may reach the edge).
 */
export function frameView(dir: Vector3, required: Vector3[], all: Vector3[], lens: Lens, o: FrameOptions = {}): Framing {
  const back = dir.clone().normalize(), right = new Vector3().crossVectors(UP, back);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new Vector3().crossVectors(back, right);
  const top = lens.insets?.top ?? 0, bottom = lens.insets?.bottom ?? 0, h = Math.max(1, lens.height);
  const open = Math.max(0.5, (h - top - bottom) / h);
  const tan = Math.tan((lens.fov * Math.PI) / 360);
  const tanV = tan * open, tanH = tan * lens.aspect;
  // a tall narrow picture has room above and below: stepping back further costs less there than losing a limb
  const pad = o.pad ?? 0.12, slack = o.slack ?? (lens.aspect < 1 ? 1.24 : 1.14);
  const req = fit(back, right, up, required.length ? required : all, tanV * 0.9, tanH * 0.9, pad);
  const whole = fit(back, right, up, all.length ? all : required, tanV * 0.98, tanH * 0.98, pad * 0.7);
  const d0 = Math.max(req.d, Math.min(whole.d, req.depth + (req.d - req.depth) * slack));
  // between the two distances the middle of the picture moves with them, from the subject to the whole
  const k = whole.d > req.d + 1e-6 ? Math.min(1, Math.max(0, (d0 - req.d) / (whole.d - req.d))) : 1;
  const cx = req.cx + (whole.cx - req.cx) * k, cy = req.cy + (whole.cy - req.cy) * k;
  const depth = req.depth + (whole.depth - req.depth) * k;
  const d = Math.min(depth + (o.far ?? 7.5), Math.max(depth + (o.near ?? 1.3), d0));
  // the subject sits in the middle of the open part of the picture, between what lies over the top and the bottom
  const shift = ((top - bottom) / 2) * ((2 * (d - depth) * tan) / h);
  const at = (z: number) => new Vector3().addScaledVector(right, cx).addScaledVector(up, cy + shift).addScaledVector(back, z);
  const pos = at(d);
  pos.y = Math.max(0.12, pos.y);
  const eye = at(d);
  let outside = 0;
  for (const p of all) {
    const rel = new Vector3().subVectors(p, eye), z = -rel.dot(back);
    if (z <= 0 || Math.abs(rel.dot(right)) > z * tan * lens.aspect || Math.abs(rel.dot(up)) > z * tan) outside++;
  }
  return { pos, target: at(depth), distance: d - depth, outside: all.length ? outside / all.length : 0 };
}

const _p = new Vector3(), _a = new Vector3(), _b = new Vector3();

/** True when one of these capsules lies between the camera and the point (the capsules the point is on do not count). */
export function hides(camera: Vector3, point: Vector3, capsules: Capsule[]): boolean {
  const reach = point.distanceTo(camera);
  for (const c of capsules) {
    closestOnSeg(point, c.a, c.b, _p);
    if (_p.distanceTo(point) < c.r + 0.05) continue; // the part itself, or a hand holding it
    const d2 = closestSegSeg(camera, point, c.a, c.b, _a, _b);
    if (d2 < (c.r * 0.9) ** 2 && _a.distanceTo(camera) < reach - c.r) return true;
  }
  return false;
}

/** The share of the focus points that something stands in front of, 0 to 1. */
export function hiddenShare(camera: Vector3, focus: Vector3[], capsules: Capsule[]): number {
  if (!focus.length) return 0;
  let n = 0;
  for (const p of focus) if (hides(camera, p, capsules)) n++;
  return n / focus.length;
}

/** Turn a direction by `yaw` radians about the vertical and raise it by `pitch`, kept between 4 degrees and `top`. */
export function turned(dir: Vector3, yaw: number, pitch: number, top = 1.4): Vector3 {
  const d = dir.clone().normalize();
  const flat = Math.hypot(d.x, d.z);
  const elev = Math.min(Math.max(top, Math.atan2(d.y, flat)), Math.max(0.07, Math.atan2(d.y, flat) + pitch));
  const azim = Math.atan2(d.x, d.z) + yaw;
  return new Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev));
}

const DEG = Math.PI / 180;
export interface Candidates {
  yaws: number[]; pitches: number[];
  /** no candidate is raised above this many degrees: looking straight down hides what is underneath */
  top?: number;
}
/** near the authored camera: the point of the step must stay the point of the step */
export const NEAR_AUTHORED: Candidates = { yaws: [0, -18, 18, -36, 36, -54, 54], pitches: [0, 12, 24, -8], top: 42 };
/** all the way round, for a close look at a grip that may only be visible from one side */
export const ALL_ROUND: Candidates = { yaws: [0, -35, 35, -70, 70, -110, 110, -150, 150, 180], pitches: [0, 22, 45, -10] };

/**
 * The best direction near `base`: little of the focus hidden, the subject large, little of either athlete cut off, and as
 * close to `base` as that allows.
 */
export function bestDirection(base: Vector3, required: Vector3[], all: Vector3[], focus: Vector3[], capsules: Capsule[], lens: Lens, set = NEAR_AUTHORED, o: FrameOptions = {}): Vector3 {
  const scored = set.yaws.flatMap((yaw) => set.pitches.map((pitch) => {
    const dir = turned(base, yaw * DEG, pitch * DEG, set.top === undefined ? undefined : set.top * DEG);
    const f = frameView(dir, required, all, lens, o);
    return { dir, distance: f.distance, outside: f.outside, hidden: hiddenShare(f.pos, focus, capsules), turn: Math.abs(yaw) / 36 + Math.abs(pitch) / 28 };
  }));
  const nearest = Math.min(...scored.map((s) => s.distance));
  const score = (s: (typeof scored)[number]) => s.hidden * 1.2 + s.outside * 2 + (s.distance / nearest - 1) * 0.6 + s.turn * 0.1;
  return scored.reduce((best, s) => (score(s) < score(best) - 1e-9 ? s : best)).dir;
}

/** Which athlete stands between the camera and more of the focus, if either does. */
export function blocker(camera: Vector3, focus: Vector3[], A: Capsule[] | null, B: Capsule[] | null): 'A' | 'B' | null {
  const a = A ? hiddenShare(camera, focus, A) : 0, b = B ? hiddenShare(camera, focus, B) : 0;
  if (a === 0 && b === 0) return null;
  return a >= b ? 'A' : 'B';
}
