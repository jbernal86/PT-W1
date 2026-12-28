// Last step of the motion planner: hands meet what they hold.
// The plan keeps limbs apart with bone-sized capsules, but a hand is drawn on cloth. Here every hand is measured
// against the drawn surfaces of both bodies (surface.ts): the palm turns to what it holds and rests on it, a free hand is moved off
// anything it would sink into, and the fingers close until they touch instead of taking one fixed shape.
import { Quaternion, Vector3 } from 'three';
import { ANCHORS, BONES, BONE_INDEX, PARENT, SIDES, palmNormal, thumbDir, type Side } from './skeleton';
import { heldAxis, twoBone, type ArmPose, type AthleteId, type HandShape, type PairPose, type SolvedAthlete, type Target } from './pose';
import { PosedSurface, handPoints, ownArm, type HandPoint, type Surface } from './surface';
import { anatomizeArm, limitHand } from './anatomy';

const DEG = Math.PI / 180;
const _sq = new Quaternion();
/** cloth and skin give this much under a resting palm / fingertip, metres */
const SOFT = 0.005;
/** hands within this reach of the surface they are meant to hold are drawn onto it */
const PULL = 0.05;
/** a hand is settled where it was planned, not somewhere else: most it may move, metres */
const MOVE = 0.065;

/** and how far it is turned toward the thumb or the little finger to close across a limb, per pass */
const ACROSS = 40 * DEG;

/** a hand is never turned further than this about its arm, radians */
const WOUND = 195 * DEG;
/** where one grip cannot serve a whole hold, it is looked at again this often, seconds */
const GRIP_EVERY = 0.6;

type Curl = [a: number, b: number, c: number, thumb: number];
/** most a finger joint closes, per hand shape, when it is holding something */
const CLOSE: Partial<Record<HandShape, [number, number, number]>> = { grip: [85, 95, 65], hook: [50, 90, 60], open: [35, 30, 18], relaxed: [45, 45, 30], flat: [15, 12, 8] };

export interface HandTrack { id: AthleteId; s: SolvedAthlete[]; surface: Surface }

const onBody = (t: Target) => !!t.a && t.a !== 'world';
/** 0..1: how much this hand is holding a body right now (0 while it travels from one hold to the next) */
export function holding(arm: ArmPose): number {
  const t = arm.t as Target & { b?: Target; w?: number };
  if (!t.b) return onBody(t) ? 1 : 0;
  const w = t.w ?? 0, a = onBody(t) ? 1 : 0, b = onBody(t.b) ? 1 : 0;
  if (a && b && t.a === t.b.a) return 1;
  return Math.max(a * (1 - w * 4), b * (1 - (1 - w) * 4), 0);
}
const heldBody = (arm: ArmPose): 'self' | 'opp' | null => {
  const t = arm.t as Target & { b?: Target; w?: number }, a = t.b && ((t.w ?? 0) > 0.5 || !onBody(t)) ? (onBody(t.b) ? t.b.a : t.a) : t.a;
  return a?.startsWith('self') ? 'self' : a?.startsWith('opp') ? 'opp' : null;
};

function gauss(sigma: number, dt: number) {
  const r = Math.max(1, Math.round((sigma * 2.6) / dt)), k: number[] = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 * ((i * dt) / sigma) ** 2); k.push(v); sum += v; }
  return { r, k: k.map((v) => v / sum) };
}
function smooth(rows: number[][], sigma: number, dt: number): number[][] {
  const { r, k } = gauss(sigma, dt), n = rows.length;
  return rows.map((row, i) => row.map((_, c) => { let x = 0; for (let j = -r; j <= r; j++) x += rows[Math.min(Math.max(i + j, 0), n - 1)][c] * k[j + r]; return x; }));
}

const _p = new Vector3(), _g = new Vector3(), _n = new Vector3(), _a = new Vector3(), _e = new Vector3(), _w = new Vector3(), _h = new Vector3(), _d0 = new Vector3(), _d1 = new Vector3();
const _q = new Quaternion(), _q2 = new Quaternion(), _gq = new Quaternion();

const FOREARM = /^(forearm|hand|finger|thumb)/;
const ARM = (b: string) => FOREARM.test(b);

/** One hand at one frame: its joints in the rest frame, and the surfaces around it. */
class Hand {
  readonly pts: HandPoint[];
  readonly palm: HandPoint[];
  readonly fingers: HandPoint[];
  readonly thumbs: HandPoint[];
  readonly digits: HandPoint[];
  readonly dir: Vector3;
  readonly normal: Vector3;
  private readonly curlAxis: Vector3;
  private readonly thumbAxis: Vector3;
  private readonly sg: number;
  private readonly skip: (b: string) => boolean;
  private readonly pos: Record<string, Vector3> = {};
  private readonly rot: Record<string, Quaternion> = {};
  own!: PosedSurface;
  opp: PosedSurface | null = null;
  /** what it holds is an arm or a hand */
  onArm = false;
  constructor(readonly side: Side, readonly rig: Surface['rig']) {
    this.sg = side === 'L' ? 1 : -1;
    this.pts = handPoints(rig, side);
    this.palm = this.pts.filter((p) => p.part === 'palm');
    this.fingers = this.pts.filter((p) => p.part === 'finger');
    this.thumbs = this.pts.filter((p) => p.part === 'thumb');
    this.digits = [...this.fingers, ...this.thumbs];
    this.dir = new Vector3(...rig.armDir[side]);
    this.normal = new Vector3(...palmNormal(side));
    this.curlAxis = new Vector3(0, 0, -this.sg);
    // the axis the pose solver bends the thumb tip about
    this.thumbAxis = new Vector3(...thumbDir(side)).cross(this.normal).normalize();
    this.skip = ownArm(side);
    for (const b of ['hand', 'fingerA', 'fingerB', 'fingerC', 'thumbA', 'thumbB']) { this.pos[b + side] = new Vector3(); this.rot[b + side] = new Quaternion(); }
  }
  /** Place the hand; finger joints follow from the curls (degrees). */
  place(wrist: Vector3, q: Quaternion, c: Curl) {
    const S = this.side, r = this.rig.rest;
    this.pos['hand' + S].copy(wrist);
    this.rot['hand' + S].copy(q);
    const child = (b: string, by: Quaternion) => {
      const p = PARENT[b]!;
      this.pos[b].set(r[b][0] - r[p][0], r[b][1] - r[p][1], r[b][2] - r[p][2]).applyQuaternion(this.rot[p]).add(this.pos[p]);
      this.rot[b].copy(this.rot[p]).multiply(by);
    };
    child('fingerA' + S, _q2.setFromAxisAngle(this.curlAxis, c[0] * DEG));
    child('fingerB' + S, _q2.setFromAxisAngle(this.curlAxis, c[1] * DEG));
    child('fingerC' + S, _q2.setFromAxisAngle(this.curlAxis, c[2] * DEG));
    child('thumbA' + S, _q2.setFromAxisAngle(this.dir, this.sg * c[3] * DEG));
    child('thumbB' + S, _q2.setFromAxisAngle(this.thumbAxis, -c[3] * 0.6 * DEG));
  }
  write(s: SolvedAthlete) { for (const b in this.pos) { s.pos[BONE_INDEX[b]].copy(this.pos[b]); s.quat[BONE_INDEX[b]].copy(this.rot[b]); } }
  read(s: SolvedAthlete, wrist: Vector3, q: Quaternion): Curl {
    const S = this.side, I = BONE_INDEX;
    wrist.copy(s.pos[I['hand' + S]]);
    q.copy(s.quat[I['hand' + S]]);
    const turn = (b: string, axis: Vector3) => {
      _q.copy(s.quat[I[PARENT[b + S]!]]).invert().multiply(s.quat[I[b + S]]);
      let a = 2 * Math.atan2(_q.x * axis.x + _q.y * axis.y + _q.z * axis.z, _q.w);
      if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI;
      return a / DEG;
    };
    return [turn('fingerA', this.curlAxis), turn('fingerB', this.curlAxis), turn('fingerC', this.curlAxis), this.sg * turn('thumbA', this.dir)];
  }
  at(h: HandPoint, out: Vector3) { return out.copy(h.p).applyQuaternion(this.rot[h.bone]).add(this.pos[h.bone]); }
  /** distance to the nearest surface: the mat, the own body, the partner */
  dist(p: Vector3, far: number, held?: 'self' | 'opp' | null): number {
    let d = held ? far : Math.min(far, p.y);
    if (held !== 'opp') d = Math.min(d, this.own.dist(p, d, this.skip));
    // a hand on the chest does not turn toward the partner's own hand that lies on top of it
    if (this.opp && held !== 'self') d = Math.min(d, this.opp.dist(p, d, held && !this.onArm ? ARM : undefined));
    return d;
  }
  /** direction away from the nearest surface */
  away(p: Vector3, out: Vector3, held?: 'self' | 'opp' | null): Vector3 {
    const e = 0.004, x = _e.copy(p);
    const at = (dx: number, dy: number, dz: number) => { x.set(p.x + dx, p.y + dy, p.z + dz); return this.dist(x, 0.5, held); };
    out.set(at(e, 0, 0) - at(-e, 0, 0), at(0, e, 0) - at(0, -e, 0), at(0, 0, e) - at(0, 0, -e));
    return out.lengthSq() > 1e-12 ? out.normalize() : out.set(0, 1, 0);
  }
  /** deepest of the given points inside anything, metres; negative = clear by that much */
  deepest(pts: HandPoint[], far = 0.06): { depth: number; at: HandPoint | null } {
    let depth = -far, at: HandPoint | null = null;
    for (const h of pts) { const d = h.r - this.dist(this.at(h, _p), far + h.r); if (d > depth) { depth = d; at = h; } }
    return { depth, at };
  }
}

/** Close the finger joints one after the other until each meets something. */
function close(h: Hand, wrist: Vector3, q: Quaternion, max: [number, number, number], from: [number, number, number], thumbNow: number, fingers: HandPoint[], sink: number): { curl: Curl; touch: boolean } {
  const c: Curl = [...from, thumbNow], start: Curl = [...c];
  let touch = false;
  for (let j = 0; j < 3; j++) {
    const pts = fingers.filter((p) => 'ABC'.indexOf(p.bone[6]) >= j);
    const bad = (v: number) => { c[j] = v; h.place(wrist, q, c); return h.deepest(pts, 0.02).depth > sink; };
    let lo = start[j], hi = lo, hit = false;
    while (hi < max[j]) { const nx = Math.min(hi + 14, max[j]); if (bad(nx)) { lo = hi; hi = nx; hit = true; break; } hi = nx; lo = nx; }
    if (hit) { touch = true; for (let k = 0; k < 2; k++) { const m = (lo + hi) / 2; if (bad(m)) hi = m; else lo = m; } }
    c[j] = lo;
  }
  return { curl: c, touch };
}

interface Job { t: HandTrack; k: number; side: Side }
export function settleHands(tracks: HandTrack[], poses: PairPose[], dt: number, solo: boolean) {
  const n = poses.length, posed = tracks.map((t) => new PosedSurface(t.surface));
  const jobs: Job[] = tracks.flatMap((t, k) => (solo && k ? [] : SIDES.map((side) => ({ t, k, side }))));
  const load = (hand: Hand, k: number, i: number) => {
    hand.own = posed[k].pose(tracks[k].s[i]);
    hand.opp = solo ? null : posed[1 - k].pose(tracks[1 - k].s[i]);
  };
  const W = new Vector3(), Q = new Quaternion();
  // the curls the pose asks for, before anything is in the way
  const asked = new Map(jobs.map(({ t, side }) => { const h = new Hand(side, t.surface.rig); return [t.id + side, t.s.map((s) => h.read(s, W, Q))]; }));
  const home = new Map(jobs.map(({ t, side }) => [t.id + side, t.s.map((s) => s.pos[BONE_INDEX['hand' + side]].clone())]));
  // one hand at one frame: turn it to what it holds, rest it there, and push it out of everything else. W and Q in and out.
  const settle = ({ t, k, side }: Job, hand: Hand, i: number, W: Vector3, Q: Quaternion, curl: Curl, rest: boolean, steps: number) => {
    const arm = poses[i][t.id][('arm' + side) as 'armL'], hold = holding(arm), held = heldBody(arm);
    const cloth = arm.hand === 'fist' ? 0.02 : 0, at0 = home.get(t.id + side)![i];
    const on = 'b' in arm.t ? '' : (arm.t.a ?? '').split(':')[1] ?? '';
    hand.onArm = ARM(ANCHORS[on]?.bone ?? on);
    for (let it = 0; it < steps; it++) {
      hand.place(W, Q, curl);
      // the middle of the palm looks at what it holds
      if (hold > 0 && held) {
        _w.copy(hand.dir).multiplyScalar(0.06 * hand.rig.s).applyQuaternion(Q).add(W);
        if (hand.dist(_w, 0.09, held) < 0.085) {
          hand.away(_w, _g, held).negate();
          _n.copy(hand.normal).applyQuaternion(Q);
          _q.setFromUnitVectors(_n, _g);
          const a = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
          // turn about the middle of the palm, not about the wrist
          Q.premultiply(_q2.identity().slerp(_q, Math.min(1, (0.6 * hold * Math.min(a, 0.7)) / Math.max(a, 1e-3)))).normalize();
          // fingers close across a limb, not along it
          const axis = arm.hand === 'grip' ? heldAxis(arm.t, t.s[i], solo ? t.s[i] : tracks[1 - k].s[i]) : null;
          if (axis) {
            _n.copy(hand.normal).applyQuaternion(Q);
            _d1.copy(hand.dir).applyQuaternion(Q);
            axis.cross(_n);
            if (axis.lengthSq() > 0.1) {
              axis.normalize();
              if (axis.dot(_d1) < 0) axis.negate();
              const turn = Math.atan2(_a.crossVectors(_d1, axis).dot(_n), _d1.dot(axis));
              Q.premultiply(_q2.setFromAxisAngle(_n, Math.min(Math.max(turn, -ACROSS), ACROSS) * 0.5 * hold));
            }
          }
          limitWrist(t.s[i], side, W, Q);
          _w.sub(_a.copy(hand.dir).multiplyScalar(0.06 * hand.rig.s).applyQuaternion(Q));
          W.copy(_w);
          hand.place(W, Q, curl);
        }
      }
      const { depth, at } = hand.deepest(hand.palm, 0.08);
      const want = SOFT * (hold > 0.5 ? 1 : 0.4) - cloth, gap = depth - want;
      if (at && (gap > 0.0005 || (hold > 0 && gap < -0.001 && gap > -PULL))) {
        hand.at(at, _p);
        hand.away(_p, _g);
        // a hand lying on the mat cannot be pushed into it: it goes sideways
        if (gap > 0 && _g.y < 0 && W.y < 0.06 * hand.rig.s) { _g.y = 0; if (_g.lengthSq() < 1e-4) _g.set(1, 0, 0); _g.normalize(); }
        W.addScaledVector(_g, gap > 0 ? gap : gap * hold);
      }
      // fingers that found no way round whatever is there take the hand with them
      if (rest) {
        hand.place(W, Q, curl);
        const f = hand.deepest(hand.digits, 0.02), much = f.depth - 0.008 - cloth;
        if (f.at && much > 0) { hand.at(f.at, _p); hand.away(_p, _g); W.addScaledVector(_g, much * 0.7); }
      }
      W.sub(at0).clampLength(0, MOVE * hand.rig.s).add(at0);
    }
  };
  /** fingers for a hand that stands where it is; near the shape they had a moment before, where there is a choice */
  const fit = ({ t, side }: Job, hand: Hand, i: number, W: Vector3, Q: Quaternion, prev?: Curl): Curl => {
    const arm = poses[i][t.id][('arm' + side) as 'armL'], shape = arm.hand ?? 'relaxed', now = asked.get(t.id + side)![i], sink = shape === 'fist' ? 0.016 : 0.005;
    // a pinned hand that is told to grip closes on whatever its author put it against, anchored to a body or not
    const hold = arm.pinned && (shape === 'grip' || shape === 'hook') ? 1 : holding(arm);
    const clear = free(hand, W, Q, now, hand.fingers, sink, prev), max = CLOSE[shape];
    let c: Curl = [...clear];
    if (hold > 0 && max) {
      const r = close(hand, W, Q, max, shape === 'grip' ? [-20, 30, 24] : [-20, 8, 6], now[3], hand.fingers, sink);
      if (r.touch) c = clear.map((v, j) => (j < 3 ? v + (r.curl[j] - v) * hold : v)) as Curl;
    }
    c[3] = thumbFit(hand, W, Q, c, hand.thumbs, shape === 'grip' ? hold : 0);
    return c;
  };

  // a grip stays where it is on the body it holds: runs of frames with the same hold
  const runs = new Map(jobs.map(({ t, side }) => {
    const out: { from: number; to: number; who: 'self' | 'opp'; bone: number }[] = [], limb = ('arm' + side) as 'armL';
    const id = (i: number) => { const a = poses[i][t.id][limb], g = a.t as Target & { b?: Target }; return holding(a) >= 1 && !g.b ? `${g.a}|${g.p.map((x) => x.toFixed(3))}|${a.hand}` : ''; };
    for (let i = 0; i < n;) {
      const key = id(i);
      let j = i;
      while (j + 1 < n && id(j + 1) === key) j++;
      if (key) { const [who, name] = key.split('|')[0].split(':'); out.push({ from: i, to: j, who: who as 'self' | 'opp', bone: BONE_INDEX[ANCHORS[name]?.bone ?? name] }); }
      i = j + 1;
    }
    return [t.id + side, out];
  }));

  for (let round = 0; round < 3; round++) for (const job of jobs) {
    const { t, k, side } = job, hand = new Hand(side, t.surface.rig), H = BONE_INDEX['hand' + side], solved: number[][] = [];
    const done = new Map<number, [Vector3, Quaternion]>();
    for (const r of runs.get(t.id + side)!) {
      const base = (i: number) => (r.who === 'self' ? t : tracks[1 - k]).s[i];
      const shape = poses[r.from][t.id][('arm' + side) as 'armL'].hand, closed = shape === 'grip' || shape === 'fist';
      hand.onArm = ARM(BONES[r.bone]);
      type Grip = { at: number; p: Vector3; q: Quaternion; curl: Curl };
      const placed = (i: number, p: Vector3, q: Quaternion, w: Vector3, o: Quaternion) => {
        const x = base(i);
        w.copy(p).applyQuaternion(x.quat[r.bone]).add(x.pos[r.bone]);
        o.copy(x.quat[r.bone]).multiply(q);
      };
      /** how badly the hand sits at one moment: sunk in, away from where the hold is, wrist bent too far */
      const strain = (i: number, w: Vector3, q: Quaternion, curl: Curl) => {
        load(hand, k, i);
        hand.place(w, q, curl);
        const deep = Math.max(0, hand.deepest(hand.pts, 0.01).depth - 0.006), past = limitWrist(t.s[i], side, w, _sq.copy(q)) * DEG;
        return deep * deep * 4000 + w.distanceToSquared(home.get(t.id + side)![i]) * 40 + past * past * 3 + (closed ? Math.max(0, astray(w, q) - 60 * DEG) ** 2 * 0.5 : 0);
      };
      /** how far the palm looks away from what it holds, radians */
      const astray = (w: Vector3, q: Quaternion) => {
        _w.copy(hand.dir).multiplyScalar(0.06 * hand.rig.s).applyQuaternion(q).add(w);
        return Math.PI - hand.away(_w, _g, r.who).angleTo(_n.copy(hand.normal).applyQuaternion(q));
      };
      /** the hold split into equal stretches, each with the grip that does best over its own moments and is near the one before */
      const choose = (count: number) => {
        const step = (r.to - r.from) / count, grips: Grip[] = [];
        for (let g = 0; g < count; g++) {
          const spots = [...new Set([0.5, 0.05, 0.95, 0.28, 0.72].map((x) => Math.round(r.from + step * (g + x))))], last = grips.at(-1);
          let best = Infinity, pick: Grip | null = null;
          for (const c of [...spots, -1]) {
            if (c < 0 && !last) continue;
            const w = new Vector3(), q = new Quaternion(), p = new Vector3(), rq = new Quaternion();
            let curl: Curl;
            if (c < 0) { // keep the grip as it was
              p.copy(last!.p); rq.copy(last!.q);
              placed(spots[0], p, rq, w, q);
              load(hand, k, spots[0]);
              curl = fit(job, hand, spots[0], w, q);
            } else {
              load(hand, k, c);
              const s = t.s[c], x = base(c), inv = x.quat[r.bone].clone().invert();
              w.copy(s.pos[H]);
              q.copy(s.quat[H]);
              const turnTo = () => {
                settle(job, hand, c, w, q, asked.get(t.id + side)![c], false, 5);
                settle(job, hand, c, w, q, fit(job, hand, c, w, q), true, 4);
              };
              turnTo();
              // the back of the hand is against it: start again with the hand turned over
              if (closed && astray(w, q) > 80 * DEG) {
                const w0 = w.clone(), q0 = q.clone(), a0 = astray(w, q);
                w.copy(s.pos[H]);
                q.copy(s.quat[H]).multiply(_q.setFromAxisAngle(hand.dir, Math.PI));
                turnTo();
                if (astray(w, q) > a0) { w.copy(w0); q.copy(q0); }
              }
              curl = fit(job, hand, c, w, q);
              p.copy(w).sub(x.pos[r.bone]).applyQuaternion(inv);
              rq.copy(inv).multiply(q);
            }
            let cost = last ? p.distanceToSquared(last.p) * 60 + (1 - Math.abs(rq.dot(last.q))) * 0.4 : 0;
            for (const o of spots) { placed(o, p, rq, w, q); cost += strain(o, w, q, curl); }
            if (cost < best) { best = cost; pick = { at: r.from + step * (g + 0.5), p, q: rq, curl: [...curl] as Curl }; }
          }
          grips.push(pick!);
        }
        return grips;
      };
      const during = (grips: Grip[], i: number, w: Vector3, q: Quaternion) => {
        let g = grips.findIndex((x) => x.at > i);
        if (g < 0) g = grips.length;
        const lo = grips[Math.max(0, g - 1)], hi = grips[Math.min(grips.length - 1, g)], f = lo === hi ? 0 : (i - lo.at) / (hi.at - lo.at), e = f * f * (3 - 2 * f);
        placed(i, _g.copy(lo.p).lerp(hi.p, e), _gq.copy(lo.q).slerp(hi.q, e), w, q);
        limitWrist(t.s[i], side, w, q);
        return e < 0.5 ? lo.curl : hi.curl;
      };
      const rate = (grips: Grip[]) => {
        const every = Math.max(1, Math.round(0.12 / dt)), w = new Vector3(), q = new Quaternion();
        let sum = 0;
        for (let i = r.from; i <= r.to; i += every) { const curl = during(grips, i, w, q); sum += strain(i, w, q, curl); }
        return sum;
      };
      // one grip for the whole hold, unless the body it is on turns so much that shifting it a little on the way clearly does better
      let grips = choose(1);
      const count = Math.round(((r.to - r.from) * dt) / GRIP_EVERY);
      if (count > 1) {
        const one = rate(grips);
        if (one > 0.1) { const some = choose(count); if (rate(some) < one * 0.7) grips = some; }
      }
      for (let i = r.from; i <= r.to; i++) {
        const w = new Vector3(), q = new Quaternion();
        during(grips, i, w, q);
        done.set(i, [w, q]);
      }
    }
    for (let i = 0; i < n; i++) {
      const s = t.s[i], kept = done.get(i);
      // a pinned arm is an authored hold: its hand stays exactly where the author put it, only the fingers close
      if (poses[i][t.id][('arm' + side) as 'armL'].pinned) { solved.push([0, 0, 0, 0, 0, 0, 1]); continue; }
      if (kept) { W.copy(kept[0]); Q.copy(kept[1]); }
      else { load(hand, k, i); const curl = hand.read(s, W, Q); settle(job, hand, i, W, Q, round ? curl : asked.get(t.id + side)![i], round > 0, 4); }
      _q.copy(Q).multiply(_q2.copy(s.quat[H]).invert());
      // a turn and its negative are the same rotation: take the one next to the moment before, or averaging two of them near a
      // half turn spins the hand
      const p = solved.at(-1);
      if (p ? _q.x * p[3] + _q.y * p[4] + _q.z * p[5] + _q.w * p[6] < 0 : _q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      solved.push([W.x - s.pos[H].x, W.y - s.pos[H].y, W.z - s.pos[H].z, _q.x, _q.y, _q.z, _q.w]);
    }
    let turn = 0;
    const turns: number[][] = [];
    // a hand may shift quickly but not flip over: its turn is spread over more time than its place
    const last = round === 2, place = smooth(solved.map((r) => r.slice(0, 3)), last ? 0.035 : 0.06, dt), turned = smooth(solved.map((r) => r.slice(3)), last ? 0.06 : 0.11, dt);
    const eased = place.map((r, i) => [...r, ...turned[i]]);
    for (let i = 0; i < n; i++) {
      const s = t.s[i], m = eased[i], curl = hand.read(s, W, Q);
      W.add(_p.set(m[0], m[1], m[2]));
      Q.premultiply(_q.set(m[3], m[4], m[5], m[6]).normalize());
      turns.push([(turn = follow(s, side, hand, W, Q, turn)) / 2]);
      hand.place(W, Q, curl);
      hand.write(s);
    }
    // the forearm carries half of the hand's turn, and takes its time where that half changes sides
    smooth(turns, 0.09, dt).forEach(([a], i) => t.s[i].quat[BONE_INDEX['forearm' + side]].multiply(_q.setFromAxisAngle(hand.dir, a)));
    // whatever the fitting asked of the arm, it ends up as one a body has; the fingers are fitted to that
    anatomizeArm(t.s, side, dt);
    const rows: number[][] = [];
    for (let i = 0; i < n; i++) { load(hand, k, i); hand.read(t.s[i], W, Q); rows.push(fit(job, hand, i, W, Q, rows.at(-1) as Curl | undefined)); }
    smooth(rows, 0.045, dt).forEach((c, i) => { hand.read(t.s[i], W, Q); hand.place(W, Q, c as Curl); hand.write(t.s[i]); });
  }
}

/**
 * The authored curl if nothing is in the way, else the nearest one that is clear: straighter first, then more closed.
 * `prev`, the shape a moment before, counts as well: often both a straighter and a closed hand are clear, and fingers that
 * jump between the two pass through the body on the way.
 */
function free(h: Hand, w: Vector3, q: Quaternion, c: Curl, pts: HandPoint[], sink: number, prev?: Curl): Curl {
  const at = (k: number): Curl => k < 0 ? [c[0] + (-28 - c[0]) * -k, c[1] * (1 + k), c[2] * (1 + k), c[3]] : [c[0] + (84 - c[0]) * k, c[1] + (100 - c[1]) * k, c[2] + (70 - c[2]) * k, c[3]];
  let best = c, least = Infinity;
  const ks = [0, -0.2, 0.2, -0.4, 0.4, -0.6, 0.6, -0.8, 0.8, -1, 1];
  if (prev) { const far = new Map(ks.map((k, i) => { const x = at(k); return [k, i * 3 + Math.abs(x[0] - prev[0]) + Math.abs(x[1] - prev[1]) + Math.abs(x[2] - prev[2])]; })); ks.sort((a, b) => far.get(a)! - far.get(b)!); }
  for (const k of ks) {
    const x = at(k);
    h.place(w, q, x);
    const d = h.deepest(pts, 0.02).depth;
    if (d <= sink) return x;
    if (d < least - 0.002) { least = d; best = x; }
  }
  return best;
}
function thumbFit(h: Hand, w: Vector3, q: Quaternion, c: Curl, pts: HandPoint[], grip: number): number {
  const at = (v: number) => { h.place(w, q, [c[0], c[1], c[2], v]); return h.deepest(pts, 0.02).depth; };
  let best = c[3], least = at(best);
  if (least > 0.003) for (const step of [-15, 15, -30, 30, -45, 45, -60, 60]) {
    const v = c[3] + step;
    if (v < -35 || v > 95) continue;
    const d = at(v);
    if (d < least - 0.001) { least = d; best = v; if (d <= 0.003) break; }
  }
  else if (grip > 0.5) for (let v = best + 10; v <= 90; v += 10) { if (at(v) > 0.003) break; best = v; }
  return best;
}

/** Keep the hand one this arm can make: elbow where it is, wrist at w. Returns how many degrees had to be taken off. */
function limitWrist(s: SolvedAthlete, side: Side, w: Vector3, q: Quaternion): number {
  _d0.subVectors(w, s.pos[BONE_INDEX['forearm' + side]]).normalize();
  return limitHand(s.rig, side, s.quat[BONE_INDEX['upperArm' + side]], _d0, q).over;
}

/** Bend the arm so that the wrist arrives at w (as far as it reaches; w is set to where it got). Returns how far the hand turned about the arm. */
function follow(s: SolvedAthlete, side: Side, hand: Hand, w: Vector3, q: Quaternion, was: number): number {
  const iU = BONE_INDEX['upperArm' + side], iF = BONE_INDEX['forearm' + side], iH = BONE_INDEX['hand' + side], len = hand.rig.len;
  const S = s.pos[iU], E = s.pos[iF], H = s.pos[iH];
  const twist = (hq: Quaternion) => { _q.copy(s.quat[iF]).invert().multiply(hq); return 2 * Math.atan2(_q.x * hand.dir.x + _q.y * hand.dir.y + _q.z * hand.dir.z, _q.w); };
  const before = twist(s.quat[iH]);
  if (w.y < 0.028 * hand.rig.s) w.y = 0.028 * hand.rig.s;
  _d0.subVectors(E, S).normalize();
  _g.subVectors(E, S);
  // an elbow folds to about 150 degrees and no further
  const near = Math.sqrt(len.upperArm ** 2 + len.forearm ** 2 - 2 * len.upperArm * len.forearm * Math.cos(30 * DEG)), off = _p.subVectors(w, S), l = off.length();
  if (l < near) w.copy(S).addScaledVector(off, near / Math.max(l, 1e-4));
  const e0 = _w.subVectors(H, E).normalize().clone();
  twoBone(S, w, len.upperArm, len.forearm, _g, _a, _n, _h);
  s.quat[iU].premultiply(_q.setFromUnitVectors(_d0, _d1.subVectors(_a, S).normalize()));
  E.copy(_a);
  w.copy(_n);
  s.quat[iF].premultiply(_q.setFromUnitVectors(e0, _d1.subVectors(w, E).normalize()));
  let more = twist(q) - before;
  // a whole round further is the same hand: stay next to the moment before, but never wind up past what an arm can do
  more -= 2 * Math.PI * Math.round((more - was) / (2 * Math.PI));
  return Math.abs(more) > WOUND ? more - 2 * Math.PI * Math.sign(more) : more;
}
