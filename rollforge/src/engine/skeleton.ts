// ROLLFORGE athlete rig.
// Conventions: metres, Y up, the athlete faces +Z, the athlete's LEFT is +X.
// Every bone has an identity rest orientation, so a bone's posed world
// quaternion is simply the rotation delta from the rest pose. That keeps the
// solver, mirroring and the skinning matrices trivial:  M = T(pos) R(q) T(-rest).

export type V3 = [number, number, number];

export const SIDES = ['L', 'R'] as const;
export type Side = (typeof SIDES)[number];

const ARM = ['clav', 'upperArm', 'forearm', 'hand', 'fingerA', 'fingerB', 'fingerC', 'thumbA', 'thumbB'] as const;
const LEG = ['thigh', 'shin', 'foot', 'toe'] as const;

export const BONES: string[] = [
  'pelvis', 'spine1', 'spine2', 'neck', 'head',
  ...ARM.map((b) => b + 'L'), ...ARM.map((b) => b + 'R'),
  ...LEG.map((b) => b + 'L'), ...LEG.map((b) => b + 'R'),
];
export const BONE_INDEX: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b, i]));

export const PARENT: Record<string, string | null> = { pelvis: null, spine1: 'pelvis', spine2: 'spine1', neck: 'spine2', head: 'neck' };
for (const s of SIDES) {
  PARENT['clav' + s] = 'spine2';
  PARENT['upperArm' + s] = 'clav' + s;
  PARENT['forearm' + s] = 'upperArm' + s;
  PARENT['hand' + s] = 'forearm' + s;
  PARENT['fingerA' + s] = 'hand' + s;
  PARENT['fingerB' + s] = 'fingerA' + s;
  PARENT['fingerC' + s] = 'fingerB' + s;
  PARENT['thumbA' + s] = 'hand' + s;
  PARENT['thumbB' + s] = 'thumbA' + s;
  PARENT['thigh' + s] = 'pelvis';
  PARENT['shin' + s] = 'thigh' + s;
  PARENT['foot' + s] = 'shin' + s;
  PARENT['toe' + s] = 'foot' + s;
}

/** Bones allowed to share skin weights with each other (symmetric). */
export const SKIN_NEIGHBOURS: Record<string, string[]> = (() => {
  const n: Record<string, Set<string>> = {};
  const link = (a: string, b: string) => {
    (n[a] ??= new Set()).add(b);
    (n[b] ??= new Set()).add(a);
  };
  for (const b of BONES) {
    const p = PARENT[b];
    if (p) link(b, p);
  }
  for (const s of SIDES) {
    link('upperArm' + s, 'spine2'); // shoulder / armpit region
    link('thumbA' + s, 'fingerA' + s);
  }
  link('thighL', 'thighR'); // crotch seam (weights stay tiny, avoids tearing)
  link('spine2', 'pelvis');
  link('neck', 'clavL');
  link('neck', 'clavR');
  link('head', 'spine2');
  return Object.fromEntries(BONES.map((b) => [b, [...(n[b] ?? [])]]));
})();

/**
 * Bones that only carry skin: they sit in a joint and turn half as far as the limb below it. Skin blended straight from one
 * bone to the next caves in when the joint bends to 90 degrees and more. They follow BONES in the mesh's bone indices and
 * are not posed. The two hips come first.
 */
export const SKIN_HELPERS: { name: string; at: string; between: [string, string] }[] = [
  { name: 'hipL', at: 'thighL', between: ['pelvis', 'thighL'] },
  { name: 'hipR', at: 'thighR', between: ['pelvis', 'thighR'] },
  { name: 'elbowL', at: 'forearmL', between: ['upperArmL', 'forearmL'] },
  { name: 'elbowR', at: 'forearmR', between: ['upperArmR', 'forearmR'] },
  { name: 'kneeL', at: 'shinL', between: ['thighL', 'shinL'] },
  { name: 'kneeR', at: 'shinR', between: ['thighR', 'shinR'] },
];
export const SKIN_BONES = [...BONES, ...SKIN_HELPERS.map((h) => h.name)];

export interface BodyParams {
  sex: 'm' | 'f';
  /** metres */
  height: number;
  /** -1 lean … 0 athletic … +1 heavy */
  build: number;
}

export const DEFAULT_BODY: BodyParams = { sex: 'm', height: 1.8, build: 0 };

export interface Rig {
  params: BodyParams;
  /** uniform scale relative to the 1.80 m reference figure */
  s: number;
  /** rest joint position of every bone (already scaled) */
  rest: Record<string, V3>;
  /** unit rest direction of the arms (A-pose) per side */
  armDir: Record<Side, V3>;
  len: { upperArm: number; forearm: number; palm: number; thigh: number; shin: number; ankleH: number; footLen: number };
  /** shoulder half width etc. used by the body sculpt */
  dims: { shoulderHalf: number; hipHalf: number; female: number };
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** Build the rest skeleton for a body. All numbers are for a 1.80 m figure, then scaled. */
export function buildRig(params: BodyParams): Rig {
  const f = params.sex === 'f' ? 1 : 0;
  const s = params.height / 1.8;
  const shoulderHalf = 0.198 - 0.022 * f + 0.006 * params.build;
  const hipHalf = 0.094 + 0.006 * f;
  const rest: Record<string, V3> = {
    pelvis: [0, 0.985, 0],
    spine1: [0, 1.09, -0.012],
    spine2: [0, 1.25, -0.022],
    neck: [0, 1.49, -0.014],
    head: [0, 1.595, 0.004],
  };
  const upperArm = 0.3;
  const forearm = 0.262;
  const c = Math.SQRT1_2;
  const armDir: Record<Side, V3> = { L: [c, -c, 0], R: [-c, -c, 0] };
  for (const side of SIDES) {
    const sg = side === 'L' ? 1 : -1;
    const a = armDir[side];
    const S: V3 = [sg * shoulderHalf, 1.452, -0.014];
    const E = add(S, a, upperArm);
    const W = add(E, a, forearm);
    const knuckle = add(W, a, 0.094);
    rest['clav' + side] = [sg * 0.03, 1.468, 0.012];
    rest['upperArm' + side] = S;
    rest['forearm' + side] = E;
    rest['hand' + side] = W;
    rest['fingerA' + side] = knuckle;
    rest['fingerB' + side] = add(knuckle, a, 0.036);
    rest['fingerC' + side] = add(knuckle, a, 0.06);
    const thA = add(add(W, a, 0.028), [0, 0, 1], 0.03);
    rest['thumbA' + side] = thA;
    rest['thumbB' + side] = add(thA, thumbDir(side), 0.04);
    rest['thigh' + side] = [sg * hipHalf, 0.945, 0];
    rest['shin' + side] = [sg * (hipHalf + 0.008), 0.505, 0.004];
    rest['foot' + side] = [sg * (hipHalf + 0.01), 0.085, -0.012];
    rest['toe' + side] = [sg * (hipHalf + 0.01), 0.022, 0.112];
  }
  for (const k of Object.keys(rest)) rest[k] = [rest[k][0] * s, rest[k][1] * s, rest[k][2] * s];
  return {
    params,
    s,
    rest,
    armDir,
    len: {
      upperArm: upperArm * s,
      forearm: forearm * s,
      palm: 0.075 * s,
      thigh: dist(rest.thighL, rest.shinL),
      shin: dist(rest.shinL, rest.footL),
      ankleH: 0.085 * s,
      footLen: 0.125 * s,
    },
    dims: { shoulderHalf, hipHalf, female: f },
  };
}

/** Rest palm normal (points toward the body) for a side. */
export function palmNormal(side: Side): V3 {
  const c = Math.SQRT1_2;
  return side === 'L' ? [-c, -c, 0] : [c, -c, 0];
}

export function thumbDir(side: Side): V3 {
  const c = Math.SQRT1_2;
  const a: V3 = side === 'L' ? [c, -c, 0] : [-c, -c, 0];
  const n = palmNormal(side);
  const v: V3 = [a[0] * 0.55 + n[0] * 0.25, a[1] * 0.55 + n[1] * 0.25, 0.8];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function dist(a: V3, b: V3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Named grip / contact anchors: a bone plus an offset in that bone's rest-aligned frame (1.80 m figure). */
export const ANCHORS: Record<string, { bone: string; p: V3 }> = (() => {
  const a: Record<string, { bone: string; p: V3 }> = {
    crown: { bone: 'head', p: [0, 0.2, 0] },
    face: { bone: 'head', p: [0, 0.08, 0.1] },
    nape: { bone: 'neck', p: [0, 0.05, -0.07] },
    throat: { bone: 'neck', p: [0, 0.03, 0.06] },
    chin: { bone: 'head', p: [0, 0.01, 0.085] },
    sternum: { bone: 'spine2', p: [0, 0.1, 0.11] },
    upperBack: { bone: 'spine2', p: [0, 0.14, -0.12] },
    midBack: { bone: 'spine1', p: [0, 0.1, -0.11] },
    belly: { bone: 'spine1', p: [0, 0.03, 0.11] },
    beltFront: { bone: 'pelvis', p: [0, 0.06, 0.12] },
    beltBack: { bone: 'pelvis', p: [0, 0.06, -0.12] },
    tailbone: { bone: 'pelvis', p: [0, -0.06, -0.11] },
  };
  for (const side of SIDES) {
    const sg = side === 'L' ? 1 : -1;
    const c = Math.SQRT1_2;
    const ad: V3 = [sg * c, -c, 0];
    a['collar' + side] = { bone: 'spine2', p: [sg * 0.075, 0.2, 0.095] };
    a['lapel' + side] = { bone: 'spine2', p: [sg * 0.05, 0.06, 0.125] };
    a['shoulder' + side] = { bone: 'clav' + side, p: [sg * 0.17, 0.045, 0] };
    a['armpit' + side] = { bone: 'spine2', p: [sg * 0.165, 0.11, -0.01] };
    a['ribs' + side] = { bone: 'spine2', p: [sg * 0.165, -0.02, 0] };
    a['lat' + side] = { bone: 'spine2', p: [sg * 0.13, 0.03, -0.1] };
    a['hip' + side] = { bone: 'pelvis', p: [sg * 0.17, 0.02, 0] };
    a['waist' + side] = { bone: 'spine1', p: [sg * 0.15, 0.0, 0] };
    a['bicep' + side] = { bone: 'upperArm' + side, p: [ad[0] * 0.14, ad[1] * 0.14, 0.045] };
    a['tricep' + side] = { bone: 'upperArm' + side, p: [ad[0] * 0.16, ad[1] * 0.16, -0.05] };
    a['elbow' + side] = { bone: 'forearm' + side, p: [0, 0, 0] };
    a['wrist' + side] = { bone: 'forearm' + side, p: [ad[0] * 0.22, ad[1] * 0.22, 0] };
    a['sleeve' + side] = { bone: 'forearm' + side, p: [ad[0] * 0.2, ad[1] * 0.2, -0.03] };
    a['palm' + side] = { bone: 'hand' + side, p: [ad[0] * 0.07, ad[1] * 0.07, 0] };
    a['thigh' + side] = { bone: 'thigh' + side, p: [0, -0.22, 0.07] };
    a['hamstring' + side] = { bone: 'thigh' + side, p: [0, -0.22, -0.07] };
    a['knee' + side] = { bone: 'shin' + side, p: [0, 0, 0.05] };
    a['kneePit' + side] = { bone: 'shin' + side, p: [0, 0, -0.05] };
    a['shin' + side] = { bone: 'shin' + side, p: [0, -0.2, 0.04] };
    a['calf' + side] = { bone: 'shin' + side, p: [0, -0.16, -0.05] };
    a['ankle' + side] = { bone: 'foot' + side, p: [0, 0.01, 0] };
    a['heel' + side] = { bone: 'foot' + side, p: [0, -0.04, -0.05] };
    a['instep' + side] = { bone: 'foot' + side, p: [0, -0.02, 0.07] };
    a['pantKnee' + side] = { bone: 'shin' + side, p: [sg * 0.05, 0.02, 0.02] };
  }
  return a;
})();

export const ANCHOR_NAMES = Object.keys(ANCHORS);

/** Swap L/R suffix on a bone or anchor name. */
export function mirrorName(name: string): string {
  if (/L$/.test(name) && (BONE_INDEX[name] !== undefined || ANCHORS[name])) return name.slice(0, -1) + 'R';
  if (/R$/.test(name) && (BONE_INDEX[name] !== undefined || ANCHORS[name])) return name.slice(0, -1) + 'L';
  return name;
}
