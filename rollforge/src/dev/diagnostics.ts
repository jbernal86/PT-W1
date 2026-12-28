// Developer diagnostics for the engine harness (/lab.html). Never imported by the app.
// Draws, over the athletes: skeletons, joint axes, joint angles, grip anchors, contact markers, collision shapes and warnings,
// the ground plane and limb names, and marks in red every joint that is outside what a body can do.
import { AxesHelper, BufferAttribute, BufferGeometry, CapsuleGeometry, GridHelper, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { BONES, BONE_INDEX, PARENT } from '../engine/skeleton';
import { jointAngles, attachment, excess, RANGES, type JointAngle } from '../engine/anatomy';
import { newCapsules, updateCapsules, pairOverlaps } from '../engine/collide';
import { targetWorld, type ArmPose, type SolvedAthlete } from '../engine/pose';
import { demoDuration, samplePose } from '../engine/demo';
import { checkMotion, clipSampler, type MotionIssue } from '../engine/motionCheck';
import { MOTION_LIMITS } from '../engine/validate';
import { requestClip } from '../engine/clips';
import { HOLDS } from '../demos/holds';
import type { Stage } from '../engine/stage';

export const LAYERS = ['skeleton', 'axes', 'angles', 'grips', 'contacts', 'collisions', 'ground', 'names', 'invalid', 'ghost'] as const;
export type Layer = (typeof LAYERS)[number];

/** one colour per athlete and side, so that an arm can never be read as the other person's */
const COLOR = { AL: '#ff5ad1', AR: '#ffd21f', BL: '#2fe6ff', BR: '#7dff5a', A: '#ffffff', B: '#9fb4ff' };
const limbOf = (bone: string) => (/[LR]$/.test(bone) ? bone.slice(-1) : '');
const colorOf = (who: 'A' | 'B', bone: string) => COLOR[(who + limbOf(bone)) as keyof typeof COLOR];

const line = () => {
  const g = new BufferGeometry();
  const m = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  m.renderOrder = 40;
  m.frustumCulled = false;
  return m;
};
const dot = (color: string, r = 0.014) => {
  const m = new Mesh(new SphereGeometry(r, 10, 8), new MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
  m.renderOrder = 41;
  return m;
};

export class Diagnostics {
  readonly on = new Set<Layer>();
  private group = new Group();
  private labelsBox: HTMLDivElement;
  private labels: { el: HTMLDivElement; at: Vector3 }[] = [];
  /** issues of the whole clip, from the same checks `npm run check:demos` runs */
  issues: MotionIssue[] = [];
  private checked = '';
  onIssues: (() => void) | null = null;

  constructor(private stage: Stage, host: HTMLElement) {
    stage.scene.add(this.group);
    this.labelsBox = document.createElement('div');
    this.labelsBox.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    host.appendChild(this.labelsBox);
    stage.onFrame = () => this.place();
  }

  set(layer: Layer, v: boolean) {
    if (v) this.on.add(layer); else this.on.delete(layer);
    for (const a of [this.stage.A, this.stage.B]) a.setFaded(this.on.has('ghost'));
    this.update();
  }

  private athletes(): ['A' | 'B', SolvedAthlete][] {
    return this.stage.demo?.solo ? [['A', this.stage.A.solved]] : [['A', this.stage.A.solved], ['B', this.stage.B.solved]];
  }

  /** run the clip checks once per demo and body pair */
  async check() {
    const d = this.stage.demo;
    if (!d) return;
    const bodies = { bodyA: this.stage.A.look.body, bodyB: this.stage.B.look.body };
    const key = d.id + this.stage.mirror + JSON.stringify(bodies);
    if (key === this.checked) return;
    this.checked = key;
    const clip = await requestClip(d, bodies, this.stage.mirror);
    this.issues = checkMotion(d, demoDuration(d), clipSampler(clip), { ...bodies, holds: HOLDS[d.id], mirror: this.stage.mirror })
      .filter((i) => i.amount >= MOTION_LIMITS[i.kind][0]).sort((a, b) => a.t - b.t);
    this.onIssues?.();
    this.update();
  }

  update() {
    this.group.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
    this.group.clear();
    this.labelsBox.replaceChildren();
    this.labels = [];
    if (!this.stage.demo) return;
    const label = (at: Vector3, text: string, color: string, bad = false) => {
      const el = document.createElement('div');
      el.textContent = text;
      el.style.cssText = `position:absolute;transform:translate(-50%,-50%);font:10px/1.2 monospace;white-space:pre;padding:1px 3px;color:${color};background:${bad ? 'rgba(160,0,0,.85)' : 'rgba(0,0,0,.65)'}`;
      this.labelsBox.appendChild(el);
      this.labels.push({ el, at: at.clone() });
    };
    const athletes = this.athletes();
    const segs: { pos: number[]; col: number[] } = { pos: [], col: [] };
    const seg = (a: Vector3, b: Vector3, color: string) => {
      segs.pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      const r = parseInt(color.slice(1, 3), 16) / 255, g = parseInt(color.slice(3, 5), 16) / 255, bl = parseInt(color.slice(5, 7), 16) / 255;
      segs.col.push(r, g, bl, r, g, bl);
    };
    for (const [who, s] of athletes) {
      const angles = jointAngles(s);
      const bad = angles.filter((j) => excess(RANGES[j.name], j.angle) > 0);
      if (this.on.has('skeleton')) for (const b of BONES) {
        const p = PARENT[b];
        if (p) seg(s.pos[BONE_INDEX[p]], s.pos[BONE_INDEX[b]], colorOf(who, b));
        const m = dot(colorOf(who, b), /finger|thumb/.test(b) ? 0.005 : 0.012);
        m.position.copy(s.pos[BONE_INDEX[b]]);
        this.group.add(m);
      }
      if (this.on.has('axes')) for (const b of ['upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot'].flatMap((x) => [x + 'L', x + 'R']).concat('pelvis', 'spine2', 'head')) {
        const ax = new AxesHelper(0.07);
        (ax.material as LineBasicMaterial).depthTest = false;
        ax.renderOrder = 42;
        ax.position.copy(s.pos[BONE_INDEX[b]]);
        ax.quaternion.copy(s.quat[BONE_INDEX[b]]);
        this.group.add(ax);
      }
      if (this.on.has('angles')) {
        const by = new Map<string, JointAngle[]>();
        for (const j of angles) if (/elbow|shoulderRot|pronation|wrist|knee|hipFlex|spine|neck/.test(j.joint)) by.set(j.bone, [...(by.get(j.bone) ?? []), j]);
        for (const [bone, list] of by) label(s.pos[BONE_INDEX[bone]], list.map((j) => `${j.joint.replace(/[LR]$/, '')} ${j.angle.toFixed(0)}°`).join('\n'), colorOf(who, bone), list.some((j) => excess(RANGES[j.name], j.angle) > 0));
      }
      if (this.on.has('invalid')) {
        for (const j of bad) {
          const m = dot('#ff0000', 0.035);
          (m.material as MeshBasicMaterial).opacity = 0.75;
          m.position.copy(s.pos[BONE_INDEX[j.bone]]);
          this.group.add(m);
          if (!this.on.has('angles')) label(m.position, `${who} ${j.joint} ${j.angle.toFixed(0)}°`, '#fff', true);
        }
        for (const a of attachment(s)) if (a.gap > 0.008 || a.stretch > 0.004) label(s.pos[BONE_INDEX[a.bone]], `${who} ${a.bone} detached ${(a.gap * 100).toFixed(1)} cm`, '#fff', true);
      }
      if (this.on.has('names')) for (const b of ['handL', 'handR', 'footL', 'footR', 'forearmL', 'forearmR', 'shinL', 'shinR']) label(s.pos[BONE_INDEX[b]], `${who} ${limbOf(b) === 'L' ? 'left' : 'right'} ${b.slice(0, -1).replace('forearm', 'elbow').replace('shin', 'knee')}`, colorOf(who, b));
    }
    const t = this.stage.time;
    if (this.on.has('grips') && athletes.length === 2) {
      const pose = samplePose(this.stage.demo, t, this.stage.mirror);
      for (const [who, s] of athletes) for (const side of ['L', 'R'] as const) {
        const arm: ArmPose = pose[who][side === 'L' ? 'armL' : 'armR'];
        if (!arm.t.a || arm.t.a === 'world' || (arm.hand !== 'grip' && arm.hand !== 'fist' && arm.hand !== 'hook')) continue;
        const other = who === 'A' ? this.stage.B.solved : this.stage.A.solved;
        const want = targetWorld(arm.t, s, other);
        const palm = new Vector3().lerpVectors(s.pos[BONE_INDEX['hand' + side]], s.pos[BONE_INDEX['fingerA' + side]], 0.8);
        const m = dot('#ffffff', 0.018);
        m.position.copy(want);
        this.group.add(m);
        seg(palm, want, '#ffffff');
        label(want, `${who}${side} grip ${arm.t.a} (${(palm.distanceTo(want) * 100).toFixed(1)} cm)`, '#fff');
      }
    }
    if (this.on.has('contacts') && athletes.length === 2) for (const h of HOLDS[this.stage.demo.id] ?? []) {
      if (t < h.from - 1e-6 || t > h.to + 1e-6) continue;
      const me = h.who === 'A' ? this.stage.A.solved : this.stage.B.solved, other = h.who === 'A' ? this.stage.B.solved : this.stage.A.solved;
      const mine = newCapsules(); updateCapsules(me, mine);
      const theirs = newCapsules(); updateCapsules(other, theirs);
      const c = mine.find((x) => x.part === h.part);
      const from = h.on.includes(':') ? me.pos[BONE_INDEX[h.part]].clone() : c!.a.clone().lerp(c!.b, 0.5);
      let to: Vector3;
      if (h.on === 'mat') to = new Vector3(from.x, 0, from.z);
      else if (h.on.includes(':')) to = targetWorld({ a: h.on, p: h.at ?? [0, 0, 0] }, me, other);
      else { const o = theirs.find((x) => x.part === h.on)!; to = o.a.clone().lerp(o.b, 0.5); }
      const bad = this.issues.some((i) => (i.kind === 'hold' || i.kind === 'order') && i.who === h.who && i.part.startsWith(h.part + '/'));
      seg(from, to, bad ? '#ff3030' : '#35ff9a');
      const m = dot(bad ? '#ff3030' : '#35ff9a', 0.012);
      m.position.copy(to);
      this.group.add(m);
      label(from.clone().lerp(to, 0.5), `${h.who} ${h.part} → ${h.on}${h.under ? ' (under)' : ''}`, bad ? '#ff8080' : '#35ff9a', bad);
    }
    if (this.on.has('collisions')) {
      const caps = athletes.map(([, s]) => { const c = newCapsules(); updateCapsules(s, c); return c; });
      const hit = new Set<string>();
      if (caps.length === 2) for (const o of pairOverlaps(caps[0], caps[1], 0.02)) { hit.add('A' + o.a); hit.add('B' + o.b); }
      athletes.forEach(([who], k) => {
        for (const c of caps[k]) {
          const bad = hit.has(who + c.part);
          const m = new Mesh(new CapsuleGeometry(c.r, c.a.distanceTo(c.b), 3, 8), new MeshBasicMaterial({ color: bad ? '#ff2020' : who === 'A' ? '#bbbbbb' : '#5577ff', wireframe: true, transparent: true, opacity: bad ? 0.8 : 0.18, depthTest: !bad }));
          m.position.copy(c.a).lerp(c.b, 0.5);
          m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), c.b.clone().sub(c.a).normalize()));
          this.group.add(m);
        }
      });
    }
    if (this.on.has('ground')) {
      const grid = new GridHelper(4, 40, '#444a55', '#2a2e36');
      grid.position.y = 0.001;
      this.group.add(grid);
      for (const [, s] of athletes) for (const b of BONES) if (s.pos[BONE_INDEX[b]].y < 0.02) {
        const p = s.pos[BONE_INDEX[b]];
        const m = dot(p.y < -0.005 ? '#ff2020' : '#ffb020', 0.01);
        m.position.set(p.x, 0.002, p.z);
        this.group.add(m);
      }
    }
    if (segs.pos.length) {
      const l = line();
      l.geometry.setAttribute('position', new BufferAttribute(new Float32Array(segs.pos), 3));
      l.geometry.setAttribute('color', new BufferAttribute(new Float32Array(segs.col), 3));
      this.group.add(l);
    }
    this.stage.invalidate();
    this.place();
  }

  private place() {
    for (const l of this.labels) {
      const p = this.stage.project(l.at);
      l.el.style.display = p.visible ? '' : 'none';
      l.el.style.left = `${p.x}px`;
      l.el.style.top = `${p.y}px`;
    }
  }
}
