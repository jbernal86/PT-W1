// The 3D stage: renderer, lights, environment, two athletes, overlays, camera and playback.
// Rendering is on-demand (only while something changes) to stay battery-friendly on phones.
import {
  BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, QuadraticBezierCurve3, RingGeometry, Scene, SRGBColorSpace,
  TubeGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Athlete, LOOK_A, LOOK_B, type AthleteLook } from './athlete';
import { matchBodies } from './looks';
import { applyEnvAtmosphere, buildEnvironment, ENVIRONMENTS, type EnvironmentId } from './environments';
import { newSolved, solvePair, targetWorld, type AthleteId, type PairPose, type SolveIssue, type SolvedAthlete } from './pose';
import { demoDuration, mirrorParts, mirrorTargetSpec, samplePose, stepAt, type CameraPreset, type DemoStep, type TechniqueDemo } from './demo';
import { BONE_INDEX } from './skeleton';
import { ContactShadows } from './contactShadow';
import { clipKey, requestClip } from './clips';
import { sampleClip, type BakeOptions, type MotionClip } from './motion';

export type Quality = 'low' | 'medium' | 'high';
const QUALITY: Record<Quality, { voxel: number; dpr: number; shadow: number }> = {
  low: { voxel: 0.0115, dpr: 1.25, shadow: 1024 },
  medium: { voxel: 0.0085, dpr: 1.75, shadow: 2048 },
  high: { voxel: 0.0065, dpr: 2, shadow: 2048 },
};

export function detectQuality(): Quality {
  if (typeof navigator === 'undefined') return 'medium';
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (mem <= 2 || cores <= 4) return mobile ? 'low' : 'medium';
  if (mobile) return 'medium';
  return 'high';
}

export interface StageOptions {
  quality?: Quality;
  environment?: EnvironmentId;
  lookA?: AthleteLook;
  lookB?: AthleteLook;
  interactive?: boolean;
  /** only athlete A (dashboard avatar) */
  solo?: boolean;
}

export interface PlaybackState {
  time: number;
  duration: number;
  playing: boolean;
  speed: number;
  step: number;
  loopStep: boolean;
  mirror: boolean;
  /** the movement is still being worked out; play starts by itself when it is ready */
  planning: boolean;
}

const ACCENT = '#ff2a3c';

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 0.1, 80);
  readonly controls: OrbitControls;
  readonly A: Athlete;
  readonly B: Athlete;
  private env = new Group();
  private key = new DirectionalLight('#fff', 2.5);
  private rim = new DirectionalLight('#fff', 2);
  private hemi = new HemisphereLight('#fff', '#000', 0.6);
  /** cool fill from the camera's side, so the shadow side of a figure never goes to black */
  private fill = new DirectionalLight('#fff', 0.4);
  private contact = new ContactShadows(2);
  private keyOffset = new Vector3(3.3, 5.6, 3.1);
  private overlay = new Group();
  private raf = 0;
  private dirty = true;
  private last = 0;
  private disposed = false;
  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;
  private onScreen = true;
  quality: Quality;
  envId: EnvironmentId;
  private soloStage = false;

  // playback
  demo: TechniqueDemo | null = null;
  time = 0;
  playing = false;
  speed = 1;
  loopStep = false;
  mirror = false;
  showArrows = true;
  showGrips = true;
  showHighlights = true;
  private pose: PairPose | null = null;
  private camAnim: { from: Vector3; to: Vector3; tFrom: Vector3; tTo: Vector3; t: number } | null = null;
  private lastStep = -1;
  issues: SolveIssue[] = [];
  onChange: ((s: PlaybackState) => void) | null = null;
  onFrame: (() => void) | null = null;
  private lastEmit = 0;

  constructor(private container: HTMLElement, opts: StageOptions = {}) {
    this.quality = opts.quality ?? detectQuality();
    this.envId = opts.environment ?? 'forge';
    const q = QUALITY[this.quality];
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    // neutral tone mapping keeps skin, gi and belt colours true to the swatches the user picked (filmic curves wash them out)
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    const el = this.renderer.domElement;
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.display = 'block';
    el.style.touchAction = 'none';
    container.appendChild(el);

    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(q.shadow, q.shadow);
    const sc = this.key.shadow.camera;
    sc.left = -2.6; sc.right = 2.6; sc.top = 2.6; sc.bottom = -2.6; sc.near = 0.5; sc.far = 16;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 6;
    this.key.position.copy(this.keyOffset);
    this.rim.position.set(-3.5, 3.2, -4.5);
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.fill, this.fill.target, this.hemi, this.env, this.overlay, this.contact.mesh);

    this.soloStage = !!opts.solo;
    this.wanted = [opts.lookA ?? LOOK_A, opts.lookB ?? LOOK_B];
    const [lookA, lookB] = this.matched();
    this.A = new Athlete(lookA, q.voxel);
    this.B = new Athlete(lookB, q.voxel);
    this.scene.add(this.A.group);
    this.scene.add(this.B.group);
    this.B.group.visible = !opts.solo;

    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 9;
    this.controls.maxPolarAngle = Math.PI * 0.497;
    this.controls.target.set(0, 0.8, 0);
    this.controls.enabled = opts.interactive !== false;
    this.controls.addEventListener('change', () => this.invalidate());
    this.controls.addEventListener('start', () => { this.camAnim = null; this.framed = null; });
    this.camera.position.set(3.2, 1.9, 3.6);

    this.setEnvironment(this.envId);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((e) => {
        this.onScreen = e[e.length - 1].isIntersecting;
        if (this.onScreen) this.invalidate();
      });
      this.io.observe(container);
    }
    this.resize();
    Promise.all([this.A.ready, this.B.ready]).then(() => this.invalidate());
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  /** Athletes built and, when a demo is loaded, its movement planned. */
  get ready(): Promise<void> {
    return Promise.all([this.A.ready, this.B.ready, this.planned]).then(() => undefined);
  }

  invalidate() {
    this.dirty = true;
  }

  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the pair framed on tall phone viewports
    this.camera.fov = w / h < 0.8 ? 46 : 36;
    this.camera.updateProjectionMatrix();
    if (this.framed) this.setCamera(this.framed, false);
    this.invalidate();
  }

  setQuality(q: Quality) {
    this.quality = q;
    const s = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, s.dpr));
    this.key.shadow.mapSize.set(s.shadow, s.shadow);
    this.key.shadow.map?.dispose();
    this.key.shadow.map = null;
    this.A.setVoxel(s.voxel);
    this.B.setVoxel(s.voxel);
    Promise.all([this.A.ready, this.B.ready]).then(() => this.invalidate());
    this.resize();
  }

  setEnvironment(id: EnvironmentId) {
    this.envId = id;
    const spec = ENVIRONMENTS.find((e) => e.id === id) ?? ENVIRONMENTS[0];
    this.scene.remove(this.env);
    this.env.traverse((o) => {
      const m = o as Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.env = buildEnvironment(spec.id);
    this.scene.add(this.env);
    applyEnvAtmosphere(this.scene, spec);
    this.key.color.set(spec.key[0]);
    this.key.intensity = spec.key[1];
    this.hemi.color.set(spec.hemi[0]);
    this.hemi.groundColor.set(spec.hemi[1]);
    this.hemi.intensity = spec.hemi[2];
    this.rim.color.set(spec.rim[0]);
    this.rim.intensity = spec.rim[1];
    this.fill.color.set(spec.fill[0]);
    this.fill.intensity = spec.fill[1];
    this.contact.setDarkness(spec.contact);
    this.renderer.toneMappingExposure = spec.exposure;
    for (const a of [this.A, this.B]) {
      const u = a.uniforms;
      u.uRimPower.value = spec.fresnel;
      u.uRim.value.set(spec.rim[0]).lerp(new Color('#ffffff'), 0.5);
      u.uWrap.value = spec.wrap;
    }
    this.invalidate();
  }

  /** the looks as chosen; on the mat the two heights are kept close enough for the movements to work */
  private wanted: [AthleteLook, AthleteLook];
  private matched(): [AthleteLook, AthleteLook] {
    const [a, b] = this.wanted;
    if (this.soloStage) return [a, b];
    const [ba, bb] = matchBodies(a.body, b.body);
    return [ba === a.body ? a : { ...a, body: ba }, bb === b.body ? b : { ...b, body: bb }];
  }

  /** A missing look means the default one, as it does when the stage is made: it must not leave the last kit on. */
  async setLooks(a?: AthleteLook, b?: AthleteLook) {
    this.wanted = [a ?? LOOK_A, b ?? LOOK_B];
    const [la, lb] = this.matched();
    await Promise.all([this.A.setLook(la), this.B.setLook(lb)]);
    if (this.demo) { this.seek(this.time); void this.plan(); }
    else if (this.pose) this.applyPose(this.pose);
    this.invalidate();
  }

  // ---- planned movement ------------------------------------------------------------------------
  private clip: { demo: TechniqueDemo; key: string; clip: MotionClip } | null = null;
  private planned: Promise<void> = Promise.resolve();
  private planToken = 0;
  private planTimer = 0;
  private wantPlay = false;
  private planDone: (() => void) | null = null;
  /** true while the movement of the current demo is being worked out */
  planning = false;

  private bakeOptions(): BakeOptions {
    return { bodyA: this.A.look.body, bodyB: this.B.look.body };
  }
  private clipId() {
    return clipKey(this.bakeOptions()) + (this.mirror ? '|mirror' : '');
  }
  private hasClip() {
    return !!this.clip && this.clip.demo === this.demo && this.clip.key === this.clipId();
  }

  /** Make sure the clip for the current demo, bodies and side exists. `delay` groups rapid edits (pose editor). */
  plan(delay = 0): Promise<void> {
    const demo = this.demo;
    if (!demo || this.hasClip()) { this.planning = false; return this.planned; }
    const token = ++this.planToken;
    this.planning = true;
    window.clearTimeout(this.planTimer);
    this.planDone?.(); // whoever waited for the superseded plan carries on
    this.planned = new Promise<void>((done) => {
      this.planDone = done;
      const run = () => {
        const key = this.clipId();
        requestClip(demo, this.bakeOptions(), this.mirror).then((clip) => {
          done();
          if (token !== this.planToken || this.disposed) return;
          this.clip = { demo, key, clip };
          this.planning = false;
          this.seek(this.time);
          this.emit(true);
          // the planned movement may take more room than the first pose did
          if (this.framed && demo.keys.length > 1) this.setCamera(this.framed, false);
          if (this.wantPlay) { this.wantPlay = false; this.play(); }
          this.emit(true);
        });
      };
      if (delay) this.planTimer = window.setTimeout(() => { if (token === this.planToken) run(); else done(); }, delay);
      else run();
    });
    return this.planned;
  }

  // ---- posing ---------------------------------------------------------------------------------
  applyPose(pose: PairPose) {
    this.pose = pose;
    this.issues = [];
    solvePair(pose, this.A.solved, this.B.solved, this.issues);
    this.A.sync();
    this.B.sync();
    this.invalidate();
  }

  center(out = new Vector3()): Vector3 {
    const a = this.A.solved.pos, i = BONE_INDEX;
    out.copy(a[i.pelvis]).add(a[i.spine2]);
    if (this.B.group.visible) {
      const b = this.B.solved.pos;
      out.add(b[i.pelvis]).add(b[i.spine2]).multiplyScalar(0.25);
    } else out.multiplyScalar(0.5);
    return out;
  }

  // ---- camera ---------------------------------------------------------------------------------
  /** Every joint of the visible athletes over the current step, so the camera does not have to move during it. */
  private stepPoints(): Vector3[] {
    const out: Vector3[] = [];
    const take = (a: SolvedAthlete, b: SolvedAthlete) => { for (const s of this.B.group.visible ? [a, b] : [a]) for (const p of s.pos) out.push(p.clone()); };
    const step = this.demo?.steps[stepAt(this.demo, this.time)];
    if (this.demo && step && this.hasClip()) {
      const a = newSolved(this.A.solved.rig), b = newSolved(this.B.solved.rig), n = Math.max(2, Math.ceil((step.to - step.from) / 0.3));
      for (let i = 0; i <= n; i++) { sampleClip(this.clip!.clip, step.from + ((step.to - step.from) * i) / n, a, b); take(a, b); }
    } else take(this.A.solved, this.B.solved);
    return out;
  }

  /** The closest view along `dir` (from the target to the camera) that keeps all the points in the frame. */
  private frameAlong(dir: Vector3, points: Vector3[]): { pos: Vector3; target: Vector3 } {
    const back = dir.clone().normalize(), right = new Vector3().crossVectors(new Vector3(0, 1, 0), back);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const up = new Vector3().crossVectors(back, right);
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360), tanH = tanV * this.camera.aspect;
    // flesh around the joints, plus room for the tags along the top edge
    const pad = 0.15, fillV = 0.86, fillH = 0.92;
    const q = points.map((p) => [p.dot(right), p.dot(up), p.dot(back)] as const);
    let cx = 0, cy = 0, d = 0;
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const p of q) for (const k of [0, 1] as const) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    cx = (lo[0] + hi[0]) / 2; cy = (lo[1] + hi[1]) / 2;
    let depth = 0;
    for (const p of q) depth += p[2] / q.length;
    // nearer parts look bigger, so the middle of the picture is not the middle of the box: settle in a few rounds
    for (let it = 0; it < 4; it++) {
      d = 0;
      for (const p of q) d = Math.max(d, p[2] + (Math.abs(p[0] - cx) + pad) / (tanH * fillH), p[2] + (Math.abs(p[1] - cy) + pad) / (tanV * fillV));
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
      for (const p of q) { const z = d - p[2]; const x = (p[0] - cx) / z, y = (p[1] - cy) / z; l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y); }
      cx += ((l + r) / 2) * (d - depth);
      cy += ((b + t) / 2) * (d - depth);
    }
    d = Math.min(depth + 7.5, Math.max(depth + 1.5, d));
    const at = (z: number) => new Vector3().addScaledVector(right, cx).addScaledVector(up, cy).addScaledVector(back, z);
    const pos = at(d);
    pos.y = Math.max(0.12, pos.y);
    return { pos, target: at(depth) };
  }

  cameraFor(preset: CameraPreset): { pos: Vector3; target: Vector3 } {
    if (preset === 'povA' || preset === 'povB') {
      const who = preset === 'povA' ? this.A : this.B;
      const other = preset === 'povA' ? this.B : this.A;
      const head = who.bonePos('head');
      const look = other.bonePos('spine2');
      const dir = look.clone().sub(head).normalize();
      const pos = head.clone().addScaledVector(dir, -0.55).add(new Vector3(0, 0.28, 0));
      return { pos, target: look };
    }
    const DIR: Record<Exclude<CameraPreset, 'povA' | 'povB'>, [number, number, number]> = {
      front: [0, 0.2, 1], back: [0, 0.2, -1], left: [1, 0.2, 0], right: [-1, 0.2, 0], top: [0.001, 1, 0.02], low: [0.73, 0.03, 0.68], iso: [0.62, 0.45, 0.68],
    };
    const [x, y, z] = DIR[preset];
    // a mirrored exchange is seen from the mirrored side, so the view that shows the point still shows it
    return this.frameAlong(new Vector3(this.mirror ? -x : x, y, z), this.stepPoints());
  }

  /** the preset on show, until the user takes the camera */
  private framed: CameraPreset | null = null;
  setCamera(preset: CameraPreset, animate = true) {
    this.framed = preset;
    const { pos, target } = this.cameraFor(preset);
    if (!animate) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.camAnim = null;
    } else this.camAnim = { from: this.camera.position.clone(), to: pos, tFrom: this.controls.target.clone(), tTo: target, t: 0 };
    this.invalidate();
  }

  setCameraPose(pos: [number, number, number], target: [number, number, number]) {
    this.framed = null;
    this.camera.position.set(...pos);
    this.controls.target.set(...target);
    this.controls.update();
    this.camAnim = null;
    this.invalidate();
  }

  // ---- playback --------------------------------------------------------------------------------
  loadDemo(demo: TechniqueDemo, opts: { autoplay?: boolean; camera?: boolean } = {}) {
    this.demo = demo;
    this.B.group.visible = !demo.solo && !this.soloStage;
    this.time = 0;
    this.lastStep = -1;
    this.playing = false;
    this.wantPlay = !!opts.autoplay;
    this.seek(0);
    void this.plan();
    if (this.hasClip() && this.wantPlay) { this.wantPlay = false; this.playing = true; }
    if (opts.camera !== false) this.setCamera(demo.steps[0]?.camera ?? demo.camera ?? 'iso', false);
    this.emit(true);
  }

  get state(): PlaybackState {
    return { time: this.time, duration: this.demo ? demoDuration(this.demo) : 0, playing: this.playing, speed: this.speed, step: this.demo ? stepAt(this.demo, this.time) : 0, loopStep: this.loopStep, mirror: this.mirror, planning: this.planning && !this.hasClip() };
  }

  private emit(force = false) {
    const now = performance.now();
    if (!force && now - this.lastEmit < 66) return;
    this.lastEmit = now;
    this.onChange?.(this.state);
  }

  play() {
    if (!this.demo) return;
    if (this.time >= demoDuration(this.demo) - 1e-3) this.time = 0;
    if (!this.hasClip()) { this.wantPlay = true; void this.plan(); return; }
    this.playing = true;
    this.emit(true);
    this.invalidate();
  }
  pause() {
    this.wantPlay = false;
    this.playing = false;
    this.emit(true);
  }
  toggle() {
    this.playing ? this.pause() : this.play();
  }
  setSpeed(s: number) {
    this.speed = s;
    this.emit(true);
  }
  setMirror(m: boolean) {
    if (m !== this.mirror) {
      for (const v of [this.camera.position, this.controls.target, ...(this.camAnim ? [this.camAnim.from, this.camAnim.to, this.camAnim.tFrom, this.camAnim.tTo] : [])]) v.x = -v.x;
      this.controls.update();
    }
    this.mirror = m;
    this.wantPlay = this.playing;
    if (this.playing) this.playing = false;
    this.seek(this.time);
    void this.plan();
    if (this.hasClip() && this.wantPlay) { this.wantPlay = false; this.playing = true; }
    this.lastStep = -1;
    this.refreshStep();
    this.emit(true);
  }
  setLoopStep(l: boolean) {
    this.loopStep = l;
    this.emit(true);
  }
  /** advance by one authored frame (1/30 s) */
  frame(dir: 1 | -1) {
    this.pause();
    this.seek(this.time + dir / 30);
  }
  gotoStep(i: number, play = false) {
    if (!this.demo) return;
    const s = this.demo.steps[Math.max(0, Math.min(this.demo.steps.length - 1, i))];
    this.seek(s.from);
    if (play) this.play();
  }

  seek(t: number) {
    if (!this.demo) return;
    this.time = Math.max(0, Math.min(demoDuration(this.demo), t));
    if (this.hasClip()) {
      sampleClip(this.clip!.clip, this.time, this.A.solved, this.B.solved);
      this.issues = this.clip!.clip.issues.filter((x) => Math.abs(x.t - this.time) < 0.02).map((x) => x.issue);
      this.A.sync();
      this.B.sync();
      this.invalidate();
    } else this.applyPose(samplePose(this.demo, this.checkedOnly ? this.keyBefore(this.time) : this.time, this.mirror));
    this.refreshStep();
    this.emit();
  }

  /**
   * Players set this: until the movement is planned, hold the last authored pose instead of blending between keys.
   * A blend is what once sent a leg through the partner. The editor leaves it off to show the pose being edited.
   */
  checkedOnly = false;
  private keyBefore(t: number) {
    let k = this.demo!.keys[0].t;
    for (const x of this.demo!.keys) if (x.t <= t + 1e-6) k = x.t;
    return k;
  }

  private refreshStep(force = false) {
    if (!this.demo) return;
    const i = stepAt(this.demo, this.time);
    if (i !== this.lastStep || force) {
      this.lastStep = i;
      const s = this.demo.steps[i];
      this.applyStepVisuals(s);
      this.emit(true);
    }
    this.updateOverlay();
  }

  /** show the current moment again (after a setting changed what may be shown) */
  refreshPose() { this.seek(this.time); }

  refreshVisuals() {
    this.lastStep = -1;
    this.refreshStep(true);
    this.invalidate();
  }

  private applyStepVisuals(s: DemoStep | undefined) {
    const hiA = this.showHighlights ? s?.highlight?.A : undefined;
    const hiB = this.showHighlights ? s?.highlight?.B : undefined;
    this.A.setHighlight(this.mirror ? mirrorParts(hiA) : hiA);
    this.B.setHighlight(this.mirror ? mirrorParts(hiB) : hiB);
    this.buildOverlay(s);
  }

  // ---- overlays: arrows, grip rings, contact markers ----------------------------------------------
  private arrowMeshes: { spec: NonNullable<DemoStep['arrows']>[number]; tube: Mesh; head: Mesh; path?: { t: number; p: Vector3 }[]; clip?: MotionClip }[] = [];
  private markers: { get: () => Vector3; mesh: Mesh }[] = [];
  /** projected overlay labels for the UI layer */
  labels: { text: string; kind: 'grip' | 'contact'; pos: Vector3 }[] = [];

  private clearOverlay() {
    for (const c of [...this.overlay.children]) {
      this.overlay.remove(c);
      (c as Mesh).geometry?.dispose();
    }
    this.arrowMeshes = [];
    this.markers = [];
    this.labels = [];
  }

  private buildOverlay(s: DemoStep | undefined) {
    this.clearOverlay();
    if (!s) return;
    // hidden where a body covers it: drawn over everything it looked like a line painted on somebody's back
    const arrowMat = new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.94 });
    if (this.showArrows) for (const spec of s.arrows ?? []) {
      const tube = new Mesh(new BufferGeometry(), arrowMat);
      const head = new Mesh(new ConeGeometry(0.035, 0.09, 14), arrowMat);
      tube.renderOrder = head.renderOrder = 20;
      this.overlay.add(tube, head);
      this.arrowMeshes.push({ spec, tube, head });
    }
    const ring = (color: string) => {
      const m = new Mesh(new RingGeometry(0.042, 0.056, 28), new MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }));
      m.renderOrder = 21;
      this.overlay.add(m);
      return m;
    };
    if (this.showGrips) {
      for (const g of s.grips ?? []) {
        const who = g.who === 'A' ? this.A : this.B;
        const hand = this.mirror ? (g.hand === 'L' ? 'R' : 'L') : g.hand;
        const get = () => who.bonePos('fingerA' + hand).lerp(who.bonePos('hand' + hand), 0.45);
        const mesh = ring('#ffffff');
        this.markers.push({ get, mesh });
        this.labels.push({ text: g.label, kind: 'grip', pos: get() });
      }
      for (const c of s.contacts ?? []) {
        const self = c.who === 'A' ? this.A : this.B, opp = c.who === 'A' ? this.B : this.A;
        const at = this.mirror ? mirrorTargetSpec(c.at) : c.at;
        const get = () => targetWorld(at, self.solved, opp.solved, new Vector3());
        const mesh = ring('#ffb020');
        this.markers.push({ get, mesh });
        this.labels.push({ text: c.label, kind: 'contact', pos: get() });
      }
    }
  }

  /** Where an arrow without an end goes from here: the planned way of its point to the end of the step. Empty when it has (almost) arrived. */
  private pathAhead(a: (typeof this.arrowMeshes)[number]): Vector3[] {
    const step = this.demo?.steps[stepAt(this.demo, this.time)];
    if (!step || !this.hasClip()) return [];
    const clip = this.clip!.clip;
    if (!a.path || a.clip !== clip) {
      const A = newSolved(this.A.solved.rig), B = newSolved(this.B.solved.rig), at = this.mirror ? mirrorTargetSpec(a.spec.from) : a.spec.from;
      const n = Math.max(2, Math.ceil((step.to - step.from) * 20));
      a.clip = clip;
      a.path = Array.from({ length: n + 1 }, (_, i) => {
        const t = step.from + ((step.to - step.from) * i) / n;
        sampleClip(clip, t, A, B);
        return { t, p: targetWorld(at, a.spec.who === 'A' ? A : B, a.spec.who === 'A' ? B : A, new Vector3()) };
      });
      // only the way out: what comes back later in the step (a release, a reset) is not what the arrow is about
      const far = a.path.reduce((m, x, i) => (x.p.distanceTo(a.path![0].p) > a.path![m].p.distanceTo(a.path![0].p) ? i : m), 0);
      a.path.length = far + 1;
    }
    const ahead = a.path.filter((x) => x.t >= this.time - 0.025).map((x) => x.p);
    if (ahead.length < 3 || ahead[0].distanceTo(ahead[ahead.length - 1]) < 0.12) return [];
    // even spacing, and no knot where the point rests
    const even = ahead.filter((p, i) => i === 0 || i === ahead.length - 1 || p.distanceTo(ahead[i - 1]) > 0.004);
    return new CatmullRomCurve3(even, false, 'centripetal').getSpacedPoints(18);
  }

  private updateOverlay() {
    for (const a of this.arrowMeshes) {
      const self = a.spec.who === 'A' ? this.A : this.B, opp = a.spec.who === 'A' ? this.B : this.A;
      let pts: Vector3[];
      if (a.spec.to) {
        const from = targetWorld(this.mirror ? mirrorTargetSpec(a.spec.from) : a.spec.from, self.solved, opp.solved, new Vector3());
        const to = targetWorld(this.mirror ? mirrorTargetSpec(a.spec.to) : a.spec.to, self.solved, opp.solved, new Vector3());
        const midp = from.clone().lerp(to, 0.5);
        midp.y += a.spec.lift ?? 0.18;
        pts = new QuadraticBezierCurve3(from, midp, to).getPoints(18);
      } else pts = this.pathAhead(a);
      a.tube.visible = a.head.visible = pts.length > 0;
      if (!pts.length) continue;
      const to = pts[18];
      const endDir = pts[18].clone().sub(pts[17]).normalize();
      const body = new CatmullRomCurve3(pts.slice(0, 18));
      a.tube.geometry.dispose();
      a.tube.geometry = new TubeGeometry(body, 18, 0.011, 8, false);
      a.head.position.copy(to).addScaledVector(endDir, -0.045);
      a.head.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), endDir);
    }
    for (let i = 0; i < this.markers.length; i++) {
      const m = this.markers[i];
      const p = m.get();
      m.mesh.position.copy(p);
      m.mesh.quaternion.copy(this.camera.quaternion);
      this.labels[i].pos.copy(p);
    }
  }

  /** project a world point to container pixels (for HTML labels) */
  project(p: Vector3): { x: number; y: number; visible: boolean } {
    const v = p.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.container.clientWidth, y: (-v.y * 0.5 + 0.5) * this.container.clientHeight, visible: v.z < 1 };
  }

  // ---- loop -------------------------------------------------------------------------------------
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    // scrolled out of view or in a hidden tab: nothing moves and nothing is drawn, and it carries on from here later
    if (!this.onScreen) return;
    if (this.playing && this.demo) {
      const dur = demoDuration(this.demo);
      let t = this.time + dt * this.speed;
      const step = this.demo.steps[stepAt(this.demo, this.time)];
      if (this.loopStep && step && t >= step.to) t = step.from;
      else if (t >= dur) {
        t = dur;
        this.playing = false;
      }
      this.seek(t);
      if (!this.playing) this.emit(true);
    }
    if (this.camAnim) {
      const a = this.camAnim;
      a.t = Math.min(1, a.t + dt * 1.6);
      const e = a.t * a.t * (3 - 2 * a.t);
      this.camera.position.lerpVectors(a.from, a.to, e);
      this.controls.target.lerpVectors(a.tFrom, a.tTo, e);
      if (a.t >= 1) this.camAnim = null;
      this.dirty = true;
    }
    // both, always: `||` would freeze B's fade for as long as A is still fading
    const a = this.A.tick(dt), b = this.B.tick(dt);
    if (a || b) this.dirty = true;
    if (this.controls.enabled) this.controls.update();
    if (!this.dirty) return;
    this.dirty = false;
    this.updateLights();
    for (const m of this.markers) m.mesh.quaternion.copy(this.camera.quaternion);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  };

  /**
   * Lighting rig. The key is fixed in the room (its shadow must not swim as the camera orbits) and follows the action.
   * The rim and the fill follow the camera: the rim always comes from behind the figures and to one side, so a dark gi
   * separates from a dark room from any angle; the fill comes from the other side of the camera.
   */
  private updateLights() {
    const c = this.center(this.tmpC);
    this.key.target.position.set(c.x, 0, c.z);
    this.key.position.set(c.x + this.keyOffset.x, this.keyOffset.y, c.z + this.keyOffset.z);
    const d = this.tmpD.subVectors(this.controls.target, this.camera.position);
    d.y = 0;
    if (d.lengthSq() < 1e-4) d.set(0, 0, -1); else d.normalize();
    // side = camera right; put the rim on the side away from the key so the two edges of a figure differ
    const sx = -d.z, sz = d.x;
    const away = sx * this.keyOffset.x + sz * this.keyOffset.z > 0 ? -1 : 1;
    this.rim.target.position.set(c.x, 0.8, c.z);
    this.rim.position.set(c.x + d.x * 4.2 + sx * away * 2.6, 3.4, c.z + d.z * 4.2 + sz * away * 2.6);
    this.fill.target.position.set(c.x, 0.7, c.z);
    this.fill.position.set(c.x - d.x * 3.2 + sx * away * 3.4, 1.5, c.z - d.z * 3.2 + sz * away * 3.4);
    // the athletes' skin shading needs the key direction in view space
    this.camera.updateMatrixWorld();
    const kd = this.tmpK.copy(this.keyOffset).normalize().transformDirection(this.camera.matrixWorldInverse);
    this.A.uniforms.uKeyDir.value.copy(kd);
    this.B.uniforms.uKeyDir.value.copy(kd);
    this.contact.update(
      [this.A.group.visible ? this.A.solved.pos : null, this.B.group.visible ? this.B.solved.pos : null],
      [this.A.solved.rig.s, this.B.solved.rig.s],
    );
  }
  private tmpC = new Vector3();
  private tmpD = new Vector3();
  private tmpK = new Vector3();

  /** Synchronous render (used by tests / thumbnails). */
  renderNow() {
    this.controls.update();
    this.A.tick(1);
    this.B.tick(1);
    this.updateLights();
    this.key.target.updateMatrixWorld();
    this.rim.target.updateMatrixWorld();
    this.fill.target.updateMatrixWorld();
    this.updateOverlay();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.io?.disconnect();
    this.controls.dispose();
    this.clearOverlay();
    this.A.dispose();
    this.B.dispose();
    this.contact.dispose();
    this.renderer.dispose();
    // release the GPU context right away: screens mount and unmount stages as the user navigates
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
