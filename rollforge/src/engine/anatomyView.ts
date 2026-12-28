// The anatomy view's frame inside a see-through athlete: bones, joints, the lines across shoulders and hips, and the angle
// held at each elbow and knee. A teaching diagram in the athlete's own identity colour, not a medical skeleton.
// Everything is defined in the rest pose and carried by the rig's bones; three instanced meshes per athlete.
import {
  Color, Group, InstancedMesh, LatheGeometry, Matrix4, MeshLambertMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3,
  type BufferGeometry,
} from 'three';
import { BONE_INDEX, thumbDir, type Rig, type Side, type V3 } from './skeleton';
import type { SolvedAthlete } from './pose';

/** a point of the rest pose and the bone that carries it */
interface At { bone: string; p: V3 }
interface Stick { a: At; b: At; r: number; tone: Tone }
interface Dot { at: At; r: number; tone: Tone }
interface Ring { at: At; rx: number; rz: number; tilt: number }
type Tone = 'bone' | 'joint' | 'axis';

const ARC_DOTS = 9;

/** The frame for one body, in metres of that body. */
export function anatomyParts(rig: Rig): { sticks: Stick[]; dots: Dot[]; rings: Ring[] } {
  const k = rig.s, rest = rig.rest;
  const at = (bone: string, x = 0, y = 0, z = 0): At => ({ bone, p: [rest[bone][0] + x * k, rest[bone][1] + y * k, rest[bone][2] + z * k] });
  /** a point given in reference coordinates */
  const ref = (bone: string, x: number, y: number, z: number): At => ({ bone, p: [x * k, y * k, z * k] });
  const sticks: Stick[] = [], dots: Dot[] = [], rings: Ring[] = [];
  const stick = (a: At, b: At, r: number, tone: Tone = 'bone') => sticks.push({ a, b, r: r * k, tone });
  const dot = (p: At, r: number, tone: Tone = 'joint') => dots.push({ at: p, r: r * k, tone });

  // spine, with the vertebrae as beads
  const spine: [string, string][] = [['pelvis', 'spine1'], ['spine1', 'spine2'], ['spine2', 'neck'], ['neck', 'head']];
  for (const [a, b] of spine) {
    stick(at(a), at(b), 0.011);
    for (const t of [0.25, 0.5, 0.75]) {
      const p = rest[a].map((v, i) => v + (rest[b][i] - v) * t) as V3;
      dot({ bone: a, p }, a === 'neck' ? 0.012 : 0.017, 'bone');
    }
  }
  // skull and jaw
  dot(at('head', 0, 0.1, -0.008), 0.062, 'bone');
  for (const sg of [1, -1]) stick(at('head', sg * 0.05, 0.045, 0.012), at('head', sg * 0.014, 0.002, 0.074), 0.008);
  // rib cage and pelvis
  for (const [y, rx, rz] of [[1.43, 0.085, 0.064], [1.37, 0.122, 0.082], [1.31, 0.132, 0.09], [1.25, 0.124, 0.086], [1.19, 0.11, 0.076]])
    rings.push({ at: ref('spine2', 0, y, -0.008), rx: rx * k, rz: rz * k, tilt: 0.16 });
  rings.push({ at: ref('pelvis', 0, 0.97, -0.01), rx: 0.118 * k, rz: 0.078 * k, tilt: 0.3 });
  stick(ref('spine2', 0, 1.45, 0.06), ref('spine2', 0, 1.25, 0.08), 0.008); // breastbone

  for (const side of ['L', 'R'] as Side[]) {
    const sg = side === 'L' ? 1 : -1;
    const n = (b: string) => b + side;
    stick(ref('spine2', sg * 0.02, 1.46, 0.055), at(n('upperArm')), 0.008); // collar bone
    stick(at(n('upperArm')), at(n('forearm')), 0.014);
    for (const z of [0.012, -0.012]) stick(at(n('forearm'), 0, 0, z), at(n('hand'), 0, 0, z * 1.3), 0.0085); // radius and ulna
    // hand: the knuckle bones, the three finger joints of the rig as three columns, and the thumb
    for (const z of [-0.026, 0, 0.026]) {
      stick(at(n('hand'), 0, 0, z * 0.45), at(n('fingerA'), 0, 0, z), 0.0052);
      stick(at(n('fingerA'), 0, 0, z), at(n('fingerB'), 0, 0, z), 0.0048);
      stick(at(n('fingerB'), 0, 0, z), at(n('fingerC'), 0, 0, z), 0.0044);
      const a = rig.armDir[side];
      stick(at(n('fingerC'), 0, 0, z), at(n('fingerC'), a[0] * 0.022, a[1] * 0.022, z), 0.004);
      dot(at(n('fingerA'), 0, 0, z), 0.0068);
    }
    const td = thumbDir(side);
    stick(at(n('hand'), 0, 0, 0.012), at(n('thumbA')), 0.0062);
    stick(at(n('thumbA')), at(n('thumbB')), 0.0056);
    stick(at(n('thumbB')), at(n('thumbB'), td[0] * 0.03, td[1] * 0.03, td[2] * 0.03), 0.005);
    // leg
    stick(ref('pelvis', sg * 0.045, 0.975, -0.012), at(n('thigh')), 0.012); // the wing of the pelvis to the hip socket
    stick(at(n('thigh')), at(n('shin')), 0.019);
    stick(at(n('shin')), at(n('foot')), 0.015);
    stick(at(n('shin'), sg * 0.028, -0.03, -0.012), at(n('foot'), sg * 0.028, 0.004, 0), 0.0065); // fibula
    dot(at(n('shin'), 0, 0.004, 0.044), 0.021, 'bone'); // kneecap
    stick(at(n('foot')), at(n('toe'), 0, 0, -0.004), 0.011);
    stick(at(n('foot')), at(n('foot'), 0, -0.05, -0.036), 0.012); // heel
    stick(at(n('foot'), 0, -0.05, -0.036), at(n('toe'), 0, -0.004, -0.02), 0.006);
    stick(at(n('toe'), 0, 0, -0.004), at(n('toe'), 0, -0.002, 0.04), 0.0075);
    for (const [bone, r] of [['upperArm', 0.025], ['forearm', 0.02], ['hand', 0.016], ['thigh', 0.028], ['shin', 0.027], ['foot', 0.021]] as const) dot(at(n(bone)), r);
    dot(at(n('toe')), 0.012);
  }
  // the lines across the shoulders and the hips: their angle to each other is what a turn or a tilt changes
  for (const bone of ['upperArm', 'thigh'] as const) {
    const L = at(bone + 'L'), R = at(bone + 'R');
    const out = (p: At): At => ({ bone: p.bone, p: [p.p[0] * 1.45, p.p[1], p.p[2]] });
    stick(out(L), out(R), 0.0045, 'axis');
  }
  return { sticks, dots, rings };
}

/** joints whose angle is drawn: [the joint before, the joint, the joint after] */
const ANGLES: [string, string, string][] = [['upperArmL', 'forearmL', 'handL'], ['upperArmR', 'forearmR', 'handR'], ['thighL', 'shinL', 'footL'], ['thighR', 'shinR', 'footR']];

/** a long bone along +Y from 0 to 1, knobbed at both ends, radius 1 at the shaft */
function boneShape(): BufferGeometry {
  const profile: [number, number][] = [[0, -0.02], [1.15, 0.0], [1.55, 0.05], [1.2, 0.11], [0.9, 0.26], [0.82, 0.5], [0.9, 0.74], [1.2, 0.89], [1.55, 0.95], [1.15, 1.0], [0, 1.02]];
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 10);
}

export class Anatomy {
  readonly group = new Group();
  private parts: ReturnType<typeof anatomyParts>;
  private sticks: InstancedMesh;
  private dots: InstancedMesh;
  private rings: InstancedMesh;
  private material = new MeshLambertMaterial({ color: 0xffffff, fog: false });
  /** the ribs and pelvis are many lines: thin and faint, so they do not bury a hand or a grip behind them */
  private faint = new MeshLambertMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.55, depthWrite: false });

  constructor(private rig: Rig, color: string) {
    this.parts = anatomyParts(rig);
    const make = (geo: BufferGeometry, count: number, material = this.material) => {
      const m = new InstancedMesh(geo, material, count);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.sticks = make(boneShape(), this.parts.sticks.length);
    this.dots = make(new SphereGeometry(1, 14, 10), this.parts.dots.length + ANGLES.length * ARC_DOTS);
    this.rings = make(new TorusGeometry(1, 0.033, 5, 36).rotateX(Math.PI / 2), this.parts.rings.length, this.faint);
    this.paint(color);
  }

  /** bones in the athlete's colour, joints paler, the axis lines and angle arcs nearly white */
  private paint(color: string) {
    const base = new Color(color), white = new Color('#ffffff');
    const tone: Record<Tone, Color> = { bone: base.clone().lerp(white, 0.18), joint: base.clone().lerp(white, 0.55), axis: base.clone().lerp(white, 0.8) };
    // (the glow of its own colour keeps a bone readable on its shadow side)
    this.material.emissive.copy(base).multiplyScalar(0.22);
    this.faint.emissive.copy(this.material.emissive);
    this.parts.sticks.forEach((s, i) => this.sticks.setColorAt(i, tone[s.tone]));
    this.parts.dots.forEach((d, i) => this.dots.setColorAt(i, tone[d.tone]));
    for (let i = this.parts.dots.length; i < this.dots.count; i++) this.dots.setColorAt(i, tone.axis);
    this.parts.rings.forEach((_, i) => this.rings.setColorAt(i, tone.bone));
  }

  update(s: SolvedAthlete) {
    const where = (at: At, out: Vector3) => {
      const b = BONE_INDEX[at.bone], rest = this.rig.rest[at.bone];
      return out.set(at.p[0] - rest[0], at.p[1] - rest[1], at.p[2] - rest[2]).applyQuaternion(s.quat[b]).add(s.pos[b]);
    };
    this.parts.sticks.forEach((st, i) => {
      where(st.a, _a);
      where(st.b, _b).sub(_a);
      const len = _b.length() || 1e-6;
      _q.setFromUnitVectors(Y, _b.divideScalar(len));
      this.sticks.setMatrixAt(i, _m.compose(_a, _q, _s.set(st.r, len, st.r)));
    });
    this.parts.dots.forEach((d, i) => {
      this.dots.setMatrixAt(i, _m.compose(where(d.at, _a), _q.identity(), _s.setScalar(d.r)));
    });
    // the inside angle of each elbow and knee, as a dotted arc between the two bones
    let n = this.parts.dots.length;
    for (const [from, joint, to] of ANGLES) {
      const j = s.pos[BONE_INDEX[joint]];
      _u.copy(s.pos[BONE_INDEX[from]]).sub(j).normalize();
      _v.copy(s.pos[BONE_INDEX[to]]).sub(j).normalize();
      _turn.setFromUnitVectors(_u, _v);
      // a straight limb has no angle worth drawing, and no plane to draw it in
      const bent = _u.dot(_v) > -0.96;
      for (let i = 0; i < ARC_DOTS; i++) {
        _q.identity().slerp(_turn, i / (ARC_DOTS - 1));
        _a.copy(_u).applyQuaternion(_q).multiplyScalar(0.085 * this.rig.s).add(j);
        this.dots.setMatrixAt(n++, _m.compose(_a, _q.identity(), _s.setScalar(bent ? 0.0052 * this.rig.s : 0)));
      }
    }
    this.parts.rings.forEach((r, i) => {
      where(r.at, _a);
      _q.copy(s.quat[BONE_INDEX[r.at.bone]]).multiply(_turn.setFromAxisAngle(X, r.tilt));
      this.rings.setMatrixAt(i, _m.compose(_a, _q, _s.set(r.rx, Math.min(r.rx, r.rz), r.rz)));
    });
    for (const m of [this.sticks, this.dots, this.rings]) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.sticks, this.dots, this.rings]) { m.geometry.dispose(); m.dispose(); }
    this.material.dispose();
    this.faint.dispose();
  }
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const _a = new Vector3(), _b = new Vector3(), _s = new Vector3(), _u = new Vector3(), _v = new Vector3();
const _q = new Quaternion(), _turn = new Quaternion(), _m = new Matrix4();
