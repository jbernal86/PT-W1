// Motion quality checks on a finished clip: pass-through, mat, snapping, joint limits, sliding feet, slipping grips.
// These are mechanical checks on simplified bodies. Passing them does not make a technique correct or good looking.
import { Quaternion, Vector3 } from 'three';
import { ANCHORS, BONE_INDEX, DEFAULT_BODY, SIDES, buildRig, palmNormal, type BodyParams } from './skeleton';
import { newSolved, targetWorld, type ArmPose, type AthletePose, type SolvedAthlete } from './pose';
import { samplePose, type TechniqueDemo } from './demo';
import { closestSegSeg, closestSegSegN, overUnder, newCapsules, pairOverlaps, updateCapsules, type Capsule } from './collide';
import { PosedSurface, buildSurface, handPoints, ownArm, pointAt } from './surface';
import { holding } from './hands';
import { HIP_LIMIT, hipRotation, sampleClip, type MotionClip } from './motion';
import { attachment, excess, forearmWring, jointAngles, rangeOf } from './anatomy';

export type MotionIssueKind = 'overlap' | 'ground' | 'snap' | 'spin' | 'joint' | 'slide' | 'grip' | 'through' | 'self' | 'poke' | 'hold' | 'order' | 'sink' | 'empty' | 'back' | 'hover' | 'pierce' | 'anatomy' | 'wring' | 'detach' | 'skate';
export interface MotionIssue {
  kind: MotionIssueKind;
  who: 'A' | 'B';
  part: string;
  t: number;
  /** metres, m/s, m/s² or degrees depending on kind (anatomy: degrees past the joint's comfortable range) */
  amount: number;
  /** overlap only: depth as a share of the two radii */
  ratio?: number;
}
/**
 * Contact a movement depends on, e.g. the choking forearm on the neck. Checked from `from` to `to`:
 * the two surfaces may be at most `gap` metres apart. `on: 'opp:bicepL'` or `on: 'self:wristL'` names a place on a body: the middle of the hand (or the
 * joint) has to be within `gap` of it, so a lock has to close where the words say it does. `on: 'mat'` asks for the part to lie on the mat. Written next to the demos (src/demos/holds.ts).
 */
export interface HoldSpec { who: 'A' | 'B'; part: string; on: string; from: number; to: number; gap?: number; /** the part has to pass below the other one (an arm threaded under an arm), not over it */ under?: boolean; /** with a named place: metres beside it, in the frame of its bone */ at?: [number, number, number] }

export type Sampler = (t: number, A: SolvedAthlete, B: SolvedAthlete) => void;

const JOINTS = ['pelvis', 'spine2', 'head', 'forearmL', 'forearmR', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR'];
/** a palm turned further than this from what it holds is not holding it, degrees */
const MOTION_BACK = 80;
const TURNS = ['pelvis', 'spine2', 'head', 'forearmL', 'forearmR', 'handL', 'handR', 'footL', 'footR'];
/** stretches of a limb whose core must stay outside the partner as drawn: joint, next joint, from, to (share of the length) */
const CORES: [string, string, string][] = SIDES.flatMap((s) => [['forearm' + s, 'forearm' + s, 'hand' + s], ['upperArm' + s, 'upperArm' + s, 'forearm' + s], ['shin' + s, 'shin' + s, 'foot' + s], ['thigh' + s, 'thigh' + s, 'shin' + s]] as [string, string, string][]);
const HEAD = newCapsules().findIndex((c) => c.part === 'head');
const deg = (a: number) => (a * 180) / Math.PI;

interface TunnelPair { x: Capsule; y: Capsule; /** set when both belong to one athlete */ who?: 'A' | 'B'; /** a hand resting on oneself is normal */ hand?: boolean }
function tunnelPairs(ca: Capsule[], cb: Capsule[], solo: boolean): TunnelPair[] {
  const out: TunnelPair[] = [];
  if (!solo) for (const x of ca) for (const y of cb) if (x.group !== 'torso' || y.group !== 'torso') out.push({ x, y });
  for (const [who, cs] of [['A', ca], ['B', cb]] as const) {
    if (solo && who === 'B') continue;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const x = cs[i], y = cs[j];
      // neighbours along a chain always overlap, and the inner thighs touch
      if (x.group === y.group || (x.group === 'torso' && y.seg === 0) || (x.seg === 0 && y.seg === 0)) continue;
      out.push({ x, y, who, hand: (x.group.startsWith('arm') && x.seg === 2) || (y.group.startsWith('arm') && y.seg === 2) });
    }
  }
  return out;
}

/** For each hand that is closed on a limb: which limb, e.g. L → 'opp:armR'. */
function gripped(p: AthletePose): Record<'L' | 'R', string[]> {
  const of = (arm: ArmPose) => arm.hand !== 'grip' ? [] : [arm.t.a, (arm.t as { b?: { a?: string } }).b?.a].flatMap((a) => {
    const m = /^(opp|self):(wrist|sleeve|elbow|bicep|hand|forearm|upperArm|ankle|foot|shin|knee|thigh)([LR])$/.exec(a ?? '');
    return m ? [`${m[1]}:${/ankle|foot|shin|knee|thigh/.test(m[2]) ? 'leg' : 'arm'}${m[3]}`] : [];
  });
  return { L: of(p.armL), R: of(p.armR) };
}
function holds(p: TunnelPair, [a, b]: Record<'L' | 'R', string[]>[]): boolean {
  const isHand = (c: Capsule) => c.group.startsWith('arm') && c.seg === 2, side = (c: Capsule) => c.group.slice(-1) as 'L' | 'R';
  const pre = p.who ? 'self' : 'opp', gx = p.who === 'B' ? b : a, gy = p.who === 'A' ? a : b;
  return (isHand(p.x) && gx[side(p.x)].includes(`${pre}:${p.y.group}`)) || (isHand(p.y) && gy[side(p.y)].includes(`${pre}:${p.x.group}`));
}

/** Worst value of each (kind, who, part) over the clip. */
export function checkMotion(d: TechniqueDemo, duration: number, sample: Sampler, o: { bodyA?: BodyParams; bodyB?: BodyParams; dt?: number; mirror?: boolean; holds?: HoldSpec[] } = {}): MotionIssue[] {
  const dt = o.dt ?? 1 / 30, n = Math.round(duration / dt) + 1;
  const rigA = buildRig(o.bodyA ?? DEFAULT_BODY), rigB = buildRig(o.bodyB ?? DEFAULT_BODY);
  const A = newSolved(rigA), B = newSolved(rigB), ca = newCapsules(), cb = newCapsules();
  const worst = new Map<string, MotionIssue>();
  const note = (i: MotionIssue) => {
    const k = `${i.kind}:${i.who}:${i.part}`, p = worst.get(k);
    if (!p || i.amount > p.amount) worst.set(k, i);
  };
  const hist: Vector3[][][] = [[], []], turned = [new Map<string, Quaternion>(), new Map<string, Quaternion>()];
  const c1 = new Vector3(), c2 = new Vector3(), sideNow = new Vector3();
  const pairs = tunnelPairs(ca, cb, !!d.solo), seen = pairs.map(() => ({ dist: 9, v: new Vector3() }));
  const v = new Vector3(), w = new Vector3(), h = new Vector3(), q = new Quaternion();
  // the bodies as drawn, cloth included: hands and fingers are small enough to vanish in it without two capsules ever meeting
  const skins = { A: new PosedSurface(buildSurface(o.bodyA ?? DEFAULT_BODY)), B: new PosedSurface(buildSurface(o.bodyB ?? DEFAULT_BODY)) };
  const hands = (['A', 'B'] as const).flatMap((who) => d.solo && who === 'B' ? [] : SIDES.map((side) => ({ who, side, pts: handPoints(skins[who].surface.rig, side), skip: ownArm(side), idle: 0, gap: 9, turned: 0, key: '', local: new Vector3() })));
  for (let f = 0; f < n; f++) {
    const t = Math.min(f * dt, duration);
    sample(t, A, B);
    if (!d.solo) {
      updateCapsules(A, ca);
      updateCapsules(B, cb);
      for (const x of pairOverlaps(ca, cb, 0.02)) note({ kind: 'overlap', who: 'A', part: `${x.a}/${x.b}`, t, amount: x.depth, ratio: x.ratio });
    }
    // limbs that end up on the other side of a limb they were touching went through it
    if (d.solo) updateCapsules(A, ca);
    const pose = samplePose(d, t, o.mirror), grips = [gripped(pose.A), gripped(pose.B)];
    pairs.forEach((p, i) => {
      const closed = holds(p, grips); // a hand closed around a limb may turn around it
      const dist = Math.sqrt(closestSegSegN(p.x, p.y, c1, c2)), rr = p.x.r + p.y.r, was = seen[i];
      if (p.who && rr - dist > 0.03 && !p.hand) note({ kind: 'self', who: p.who, part: `${p.x.part}/${p.y.part}`, t, amount: rr - dist });
      if (dist > rr * 1.4) { was.dist = 9; return; }
      sideNow.subVectors(c2, c1).normalize();
      if (!closed && was.dist < rr && dist < rr && was.v.dot(sideNow) < -0.3) note({ kind: 'through', who: p.who ?? 'A', part: `${p.x.part}/${p.y.part}`, t, amount: 1, ratio: p.who ? 0 : 1 });
      was.dist = dist;
      was.v.copy(sideNow);
    });
    // a hand may rest on a head, its fingers may not go into one: the capsules end at the knuckles, so the finger bones are checked too
    for (const [who, me, heads] of [['A', A, [['own', ca], ['other', cb]]], ['B', B, [['own', cb], ['other', ca]]]] as const) for (const side of SIDES) for (const [whose, caps] of heads) {
      if (d.solo && (who === 'B' || whose === 'other')) continue;
      const end = me.pos[BONE_INDEX['fingerC' + side]], skull = caps[HEAD];
      h.fromArray(me.rig.armDir[side]).multiplyScalar(0.024 * me.rig.s).applyQuaternion(me.quat[BONE_INDEX['fingerC' + side]]).add(end);
      const deep = skull.r - Math.sqrt(closestSegSeg(me.pos[BONE_INDEX['fingerA' + side]], h, skull.a, skull.b, c1, c2));
      if (deep > 0.02) note({ kind: 'poke', who, part: `hand${side}/${whose === 'own' ? 'ownHead' : 'head'}`, t, amount: deep });
    }
    skins.A.pose(A);
    if (!d.solo) skins.B.pose(B);
    // the middle of a limb inside the partner's drawn body: it goes in on one side and comes out on the other
    if (!d.solo) for (const [who, me, other] of [['A', A, skins.B], ['B', B, skins.A]] as const) for (const [part, from, to] of CORES) for (const u of [0.3, 0.5, 0.7, 0.85, 1]) {
      v.lerpVectors(me.pos[BONE_INDEX[from]], me.pos[BONE_INDEX[to]], u);
      const deep = -other.dist(v, 0.05);
      if (deep > 0) note({ kind: 'pierce', who, part: `${part}/${other.last}`, t, amount: deep });
    }
    for (const k of hands) {
      const me = k.who === 'A' ? A : B, other = k.who === 'A' ? 'B' : 'A', arm = pose[k.who][k.side === 'L' ? 'armL' : 'armR'];
      let near = 9;
      for (const p of k.pts) {
        pointAt(p, me, v);
        for (const whose of d.solo ? [k.who] : [k.who, other] as const) {
          const deep = p.r - skins[whose].dist(v, 0.12, whose === k.who ? k.skip : undefined);
          near = Math.min(near, -deep);
          if (deep > 0.015) note({ kind: 'sink', who: k.who, part: `hand${k.side}/${skins[whose].last}`, t, amount: deep, ratio: whose === k.who ? 0 : 1 });
        }
      }
      // a closed hand that has held nothing for a third of a second
      if ((arm.hand === 'grip' || arm.hand === 'fist') && holding(arm) >= 1 && near > 0) { k.idle += dt; k.gap = Math.min(k.gap, near); if (k.idle > 0.3) note({ kind: 'empty', who: k.who, part: 'hand' + k.side, t, amount: k.gap }); }
      else { k.idle = 0; k.gap = 9; }
      // ... or that touches it with its back: the middle of the palm has to look at what is held
      const held = 'b' in arm.t ? '' : (arm.t.a ?? '').split(':')[0];
      if ((arm.hand === 'grip' || arm.hand === 'fist') && holding(arm) >= 1 && (held === 'self' || held === 'opp')) {
        const I = BONE_INDEX['hand' + k.side], mine = held === 'self', skin = skins[mine ? k.who : other], e = 0.004;
        // a hand on the chest is not turned toward the partner's own hand that lies on top of it
        const name = arm.t.a!.split(':')[1], limb = /^(forearm|hand|finger|thumb)/, onArm = limb.test(ANCHORS[name]?.bone ?? name);
        const skip = mine ? k.skip : onArm ? undefined : (b: string) => limb.test(b);
        v.fromArray(me.rig.armDir[k.side]).multiplyScalar(0.06 * me.rig.s).applyQuaternion(me.quat[I]).add(me.pos[I]);
        const at = (x: number, y: number, z: number) => skin.dist(h.set(v.x + x, v.y + y, v.z + z), 0.5, skip);
        const away = new Vector3(at(e, 0, 0) - at(-e, 0, 0), at(0, e, 0) - at(0, -e, 0), at(0, 0, e) - at(0, 0, -e)).normalize();
        const off = 180 - (away.angleTo(h.set(...palmNormal(k.side)).applyQuaternion(me.quat[I])) * 180) / Math.PI;
        k.turned = off > MOTION_BACK ? k.turned + dt : 0;
        if (k.turned > 0.3) note({ kind: 'back', who: k.who, part: 'hand' + k.side, t, amount: off });
      } else k.turned = 0;
    }
    // a closed hand stays where it took hold: seen from the bone it holds, it must not travel
    for (const k of hands) {
      const me = k.who === 'A' ? A : B, other = k.who === 'A' ? B : A, arm = pose[k.who][k.side === 'L' ? 'armL' : 'armR'];
      const [whose, name] = (arm.t.a ?? '').split(':');
      const bone = name && (ANCHORS[name]?.bone ?? name);
      const key = (arm.hand === 'grip' || arm.hand === 'fist') && holding(arm) >= 1 && !('b' in arm.t) && bone && BONE_INDEX[bone] !== undefined ? `${arm.t.a}|${arm.t.p.map((x) => x.toFixed(3))}` : '';
      if (key) {
        const held = whose === 'self' ? me : other, I = BONE_INDEX[bone!];
        v.lerpVectors(me.pos[BONE_INDEX['hand' + k.side]], me.pos[BONE_INDEX['fingerA' + k.side]], 0.8).sub(held.pos[I]).applyQuaternion(q.copy(held.quat[I]).invert());
        if (k.key === key) note({ kind: 'skate', who: k.who, part: 'hand' + k.side, t, amount: v.distanceTo(k.local) / dt });
        k.local.copy(v);
      }
      k.key = key;
    }
    for (const h of o.holds ?? []) if (t >= h.from - 1e-6 && t <= h.to + 1e-6) {
      const mine = (h.who === 'A' ? ca : cb).find((c) => c.part === h.part)!;
      if (h.on.includes(':')) {
        const [me, other] = h.who === 'A' ? [A, B] : [B, A], i = BONE_INDEX[h.part];
        v.copy(me.pos[i]);
        if (h.part.startsWith('hand')) v.lerp(me.pos[BONE_INDEX['fingerA' + h.part.slice(-1)]], 0.7);
        note({ kind: 'hold', who: h.who, part: `${h.part}/${h.on}`, t, amount: v.distanceTo(targetWorld({ a: h.on, p: h.at ?? [0, 0, 0] }, me, other, w)) - (h.gap ?? 0) });
        continue;
      }
      if (h.on === 'mat') { note({ kind: 'hold', who: h.who, part: `${h.part}/mat`, t, amount: Math.max(mine.a.y, mine.b.y) - mine.r - (h.gap ?? 0) }); continue; }
      const theirs = (h.who === 'A' ? cb : ca).find((c) => c.part === h.on)!;
      const apart = Math.sqrt(closestSegSegN(mine, theirs, c1, c2)) - mine.r - theirs.r;
      if (h.under) { note({ kind: 'order', who: h.who, part: `${h.part}/${h.on}`, t, amount: overUnder(mine.a.x, mine.a.y, mine.a.z, mine.b.x, mine.b.y, mine.b.z, theirs) }); continue; }
      note({ kind: 'hold', who: h.who, part: `${h.part}/${h.on}`, t, amount: apart - (h.gap ?? 0) });
    }
    for (const [k, s, other] of [[0, A, B], [1, B, A]] as const) {
      const who = k ? 'B' : 'A';
      if (k && d.solo) continue;
      // what a person would call broken: a joint past what a body can do, a wrung forearm, a part that came off
      for (const j of jointAngles(s)) {
        const over = excess(rangeOf(j.joint), j.angle);
        if (over > 0.5) note({ kind: 'anatomy', who, part: j.joint, t, amount: over });
      }
      for (const side of SIDES) note({ kind: 'wring', who, part: 'forearm' + side, t, amount: forearmWring(s, side) });
      for (const a of attachment(s)) if (a.gap > 0.002 || a.stretch > 0.002) note({ kind: 'detach', who, part: a.bone, t, amount: Math.max(a.gap, a.stretch) });
      const row = JOINTS.map((j) => s.pos[BONE_INDEX[j]].clone());
      hist[k].push(row);
      const H = hist[k];
      for (const p of ['pelvis', 'spine2', 'head', 'forearmL', 'forearmR', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR']) {
        const y = s.pos[BONE_INDEX[p]].y;
        if (y < -0.005) note({ kind: 'ground', who, part: p, t, amount: -y });
      }
      for (const p of TURNS) {
        const q = s.quat[BONE_INDEX[p]], was = turned[k].get(p);
        if (was) note({ kind: 'spin', who, part: p, t, amount: (was.angleTo(q) * 180) / Math.PI / dt });
        turned[k].set(p, (was ?? q.clone()).copy(q));
      }
      if (H.length >= 3) for (let j = 0; j < JOINTS.length; j++) {
        const a = v.copy(H[f][j]).addScaledVector(H[f - 1][j], -2).add(H[f - 2][j]).length() / (dt * dt);
        note({ kind: 'snap', who, part: JOINTS[j], t, amount: a });
      }
      for (const side of SIDES) {
        const I = BONE_INDEX, hip = s.pos[I['thigh' + side]], knee = s.pos[I['shin' + side]], ankle = s.pos[I['foot' + side]];
        v.subVectors(knee, hip).normalize();
        w.subVectors(ankle, knee).normalize();
        const bend = Math.acos(Math.min(1, Math.max(-1, v.dot(w))));
        if (bend > 2.72) note({ kind: 'joint', who, part: 'knee' + side, t, amount: deg(bend) });
        if (bend > 0.25) {
          const hinge = new Vector3().crossVectors(v, w).normalize();
          const tw = hipRotation(s.quat[I.pelvis], v, hinge, side);
          const lim = tw > 0 ? HIP_LIMIT.external : HIP_LIMIT.internal;
          if (Math.abs(tw) > lim + 0.17) note({ kind: 'joint', who, part: (tw > 0 ? 'hipOut' : 'hipIn') + side, t, amount: deg(Math.abs(tw)) });
        }
        v.applyQuaternion(q.copy(s.quat[I.pelvis]).invert());
        const ext = Math.atan2(-v.z, Math.hypot(v.x, v.y));
        if (ext > 0.62) note({ kind: 'joint', who, part: 'hipBack' + side, t, amount: deg(ext) });
        const sh = s.pos[I['upperArm' + side]], el = s.pos[I['forearm' + side]], wr = s.pos[I['hand' + side]];
        v.subVectors(el, sh).normalize();
        w.subVectors(wr, el).normalize();
        const eb = Math.acos(Math.min(1, Math.max(-1, v.dot(w))));
        if (eb > 2.72) note({ kind: 'joint', who, part: 'elbow' + side, t, amount: deg(eb) });
        // a hand authored onto the other athlete has to arrive there
        const arm = side === 'L' ? pose[who].armL : pose[who].armR;
        const bl = arm.t as { b?: unknown };
        if (!bl.b && arm.t.a?.startsWith('opp') && (arm.hand === 'grip' || arm.hand === 'fist')) {
          const want = targetWorld(arm.t, s, other, h);
          const palm = new Vector3().lerpVectors(s.pos[I['hand' + side]], s.pos[I['fingerA' + side]], 0.8);
          note({ kind: 'grip', who, part: 'hand' + side, t, amount: palm.distanceTo(want) });
        }
        const leg = side === 'L' ? pose[who].legL : pose[who].legR;
        // a foot (or a posting hand) put on the mat is on the mat, not a hand's breadth above it
        for (const [part, lt, on] of [['foot' + side, leg.t, true], ['hand' + side, arm.t, arm.hand === 'flat']] as const) {
          if (on && !(lt as { b?: unknown }).b && (!lt.a || lt.a === 'world') && lt.p[1] < 0.1) note({ kind: 'hover', who, part, t, amount: s.pos[BONE_INDEX[part]].y - Math.max(lt.p[1], part[0] === 'h' ? 0.06 : 0) * s.rig.s });
        }
        if (H.length > 1 && !(leg.t as { b?: unknown }).b && (!leg.t.a || leg.t.a === 'world') && leg.t.p[1] < 0.1) {
          const j = JOINTS.indexOf('foot' + side), pr = H[f - 1][j], nw = H[f][j];
          if (nw.y < 0.1 * s.rig.s && pr.y < 0.1 * s.rig.s) {
            const sp = Math.hypot(nw.x - pr.x, nw.z - pr.z) / dt;
            if (sp > 0.12) note({ kind: 'slide', who, part: 'foot' + side, t, amount: sp });
          }
        }
      }
    }
  }
  return [...worst.values()];
}

export const clipSampler = (c: MotionClip): Sampler => (t, A, B) => sampleClip(c, t, A, B);
