// Authoring helpers for demos. Poses are written the way a coach describes them: where the hips are,
// where each hand and foot goes, and where each knee and elbow points *to* (a place, not a direction).
import { solvePair, newSolved, targetWorld, type ArmPose, type AthletePose, type HandShape, type FootMode, type LegPose, type PairPose, type Target } from '../engine/pose';
import { BONE_INDEX, DEFAULT_BODY, buildRig, type V3 } from '../engine/skeleton';

export const w = (x: number, y: number, z: number): Target => ({ p: [x, y, z] });
export const on = (a: string, x = 0, y = 0, z = 0): Target => ({ a, p: [x, y, z] });

/** joint = where the elbow / knee should be (any target); it is turned into the solver's pole direction. */
interface Joint { joint?: Target }
export type Arm = ArmPose & Joint;
export type Leg = LegPose & Joint;
export type Body = Omit<AthletePose, 'armL' | 'armR' | 'legL' | 'legR'> & { armL: Arm; armR: Arm; legL: Leg; legR: Leg };
export type Change = Partial<Omit<Body, 'root'>> & { root?: Partial<Body['root']> };
export interface Pair { A: Body; B: Body }

export const arm = (t: Target, elbow?: Target, hand: HandShape = 'relaxed', extra: Partial<ArmPose> = {}): Arm => ({ t, joint: elbow, hand, ...extra });
export const leg = (t: Target, knee?: Target, foot?: FootMode, extra: Partial<LegPose> = {}): Leg => ({ t, joint: knee, foot, ...extra });

/** Supine athlete, head toward -Z, feet toward +Z, knees up, feet planted. */
export const supine = (over: Partial<Body> = {}): Body => ({
  root: { p: [0, 0.165, 0], r: [0, -90, 0] },
  // back and head rest on the mat: a flexed spine leaves both hovering
  spine: [-4, 0, 0],
  head: [-6, 0, 0],
  armL: arm(on('self:pelvis', 0.3, 0.2, 0.12)),
  armR: arm(on('self:pelvis', -0.3, 0.2, 0.12)),
  legL: leg(w(0.2, 0.085, 0.66)),
  legR: leg(w(-0.2, 0.085, 0.66)),
  ...over,
});

export const change = (base: Pair, A: Change = {}, B: Change = {}): Pair => ({
  A: { ...base.A, ...A, root: { ...base.A.root, ...A.root } },
  B: { ...base.B, ...B, root: { ...base.B.root, ...B.root } },
});

const LIMBS = [['armL', 'upperArmL'], ['armR', 'upperArmR'], ['legL', 'thighL'], ['legR', 'thighR']] as const;

/** Resolve elbow / knee places into pole directions on the reference bodies. */
export function pose(p: Pair): PairPose {
  const plain = (b: Body): AthletePose => {
    const o = { ...b } as Body;
    for (const [l] of LIMBS) { const { joint, ...rest } = o[l] as Leg; void joint; (o as unknown as Record<string, unknown>)[l] = rest; }
    // a key without turn or offset is written without them, exactly as the editor saves it
    if (!o.root.spin) { o.root = { ...o.root }; delete o.root.spin; }
    return o as AthletePose;
  };
  const out: PairPose = { A: plain(p.A), B: plain(p.B) };
  const A = newSolved(buildRig(DEFAULT_BODY)), B = newSolved(buildRig(DEFAULT_BODY));
  // elbows may be placed relative to limbs that are themselves being resolved: settle in two passes
  for (let pass = 0; pass < 2; pass++) {
    solvePair(out, A, B);
    for (const [who, s, other] of [['A', A, B], ['B', B, A]] as const) for (const [l, root] of LIMBS) {
      const j = p[who][l].joint;
      if (!j) continue;
      const v = targetWorld(j, s, other).sub(s.pos[BONE_INDEX[root]]).normalize();
      const limb = out[who][l];
      limb.pole = [v.x, v.y, v.z].map((x) => Math.round(x * 1000) / 1000 || 0) as V3; // || 0: no -0, which JSON cannot keep
      limb.poleWorld = true;
      // a place on a body stays a place, so it fits partners of any size
      if (j.a && j.a !== 'world') limb.bend = j;
    }
  }
  return out;
}

/** The same body turned about the vertical axis at the origin, then moved: reuses a position facing another way. */
export function turn(b: Body, yaw: number, dx = 0, dz = 0): Body {
  const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
  const dir = (v: V3): V3 => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
  const pt = (v: V3): V3 => { const r = dir(v); return [r[0] + dx, r[1], r[2] + dz]; };
  const tg = (t: Target): Target => (!t.a || t.a === 'world' ? { ...t, p: pt(t.p) } : t);
  const a = (x: Arm): Arm => ({ ...x, t: tg(x.t), joint: x.joint && tg(x.joint), pole: x.pole && x.poleWorld ? dir(x.pole) : x.pole, palm: x.palm && dir(x.palm), dir: x.dir && dir(x.dir) });
  const l = (x: Leg): Leg => ({ ...x, t: tg(x.t), joint: x.joint && tg(x.joint), pole: x.pole && x.poleWorld ? dir(x.pole) : x.pole });
  const world = !b.root.a || b.root.a === 'world';
  return { ...b, root: { ...b.root, p: world ? pt(b.root.p) : b.root.p, r: [b.root.r[0] + yaw, b.root.r[1], b.root.r[2]] }, armL: a(b.armL), armR: a(b.armR), legL: l(b.legL), legR: l(b.legR) };
}
