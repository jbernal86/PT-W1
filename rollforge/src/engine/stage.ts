// The 3D stage: renderer, lights, environment, two athletes, overlays, camera and playback.
// Rendering is on-demand (only while something changes) to stay battery-friendly on phones.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Points, PointsMaterial, QuadraticBezierCurve3, RingGeometry, Scene, Spherical, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Athlete, CUT_AWAY, LIMB_GROUPS, LOOK_A, LOOK_B, SEE_THROUGH, type AthleteLook } from './athlete';
import { ATTENTION_COLORS, attentionColor, IDENTITY, matchBodies, type VisualMode } from './looks';
import { applyEnvAtmosphere, buildEnvironment, ENVIRONMENTS, type EnvironmentId } from './environments';
import { newSolved, solvePair, targetWorld, type AthleteId, type PairPose, type SolveIssue, type SolvedAthlete } from './pose';
import { demoDuration, mirrorParts, mirrorTargetSpec, samplePose, stepAt, type CameraPreset, type DemoStep, type TechniqueDemo } from './demo';
import { BONES, BONE_INDEX, PARENT } from './skeleton';
import { newCapsules, updateCapsules, type Capsule } from './collide';
import { ALL_ROUND, NEAR_AUTHORED, bestDirection, blocker, frameView, turned, type Framing, type Lens } from './viewFraming';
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
  /** how the athletes are drawn; performance when not given */
  visual?: VisualMode;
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
  /** the chosen view, and whether the user has taken the camera away from it */
  view: ViewId;
  free: boolean;
}

/** The authored camera presets, plus the player's own two: the best angle for the step, and close on the grips. */
export type ViewId = CameraPreset | 'best' | 'grip';

/** Where the camera looks from for each preset, seen from the subject. */
const DIRECTION: Record<Exclude<CameraPreset, 'povA' | 'povB'>, [number, number, number]> = {
  front: [0, 0.2, 1], back: [0, 0.2, -1], left: [1, 0.2, 0], right: [-1, 0.2, 0], top: [0.001, 1, 0.02], low: [0.73, 0.03, 0.68], iso: [0.62, 0.45, 0.68],
};
/** a filled circle, so a joint's point is not a square */
function roundDot() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(16, 16, 15, 0, Math.PI * 2);
  c.fill();
  return new CanvasTexture(cv);
}
/** Free a room's geometry, materials and textures. */
function disposeRoom(room: Group) {
  room.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    const mat = m.material as MeshBasicMaterial | undefined;
    mat?.map?.dispose();
    mat?.dispose();
  });
}
/** what a step is about when it names no part, grip or contact: the two chests and heads */
const CORE = ['head', 'spine2', 'pelvis'];
/** an athlete's own side: little turning, so it stays their side */
const FROM_THEIR_SIDE = { yaws: [0, -20, 20], pitches: [0, 12], top: 55 };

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
  view: ViewId = 'iso';
  /** the view a newly loaded demo opens with; the authored camera of its first step when not set */
  preferred: ViewId | null = null;
  /** the user has moved the camera: it stays where they put it until they ask for a view again */
  free = false;
  /** follow the movement from step to step */
  autoCamera = true;
  /** pixels at the top and bottom of the view that tags and buttons sit on */
  insets = { top: 0, bottom: 0 };
  /** fade whichever athlete stands in front of what the step is about */
  cutaway = false;
  /** athletes the user chose to look through */
  seeThrough = { A: false, B: false };
  showSkeleton = false;
  visual: VisualMode = 'performance';
  /** a double tap or double click on the scene puts the camera back */
  doubleTapReset = false;
  /** the stage of the player, where the athletes are watched. Elsewhere (the editor) they are being worked on. */
  watching = false;
  /** the colour that marks limbs, arrows and contacts: one neither athlete wears */
  attention = attentionColor(LOOK_A, LOOK_B);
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
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.fill, this.fill.target, this.hemi, this.env, this.overlay, this.skeleton, this.contact.mesh);

    this.soloStage = !!opts.solo;
    this.wanted = [opts.lookA ?? LOOK_A, opts.lookB ?? LOOK_B];
    const [lookA, lookB] = this.matched();
    this.A = new Athlete(lookA, q.voxel);
    this.B = new Athlete(lookB, q.voxel);
    this.scene.add(this.A.group);
    this.scene.add(this.B.group);
    this.B.group.visible = !opts.solo;
    this.visual = opts.visual ?? 'performance';
    this.A.setVisual(this.visual, IDENTITY.A);
    this.B.setVisual(this.visual, IDENTITY.B);
    this.scene.add(this.trails);

    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 9;
    this.controls.maxPolarAngle = Math.PI * 0.497;
    this.controls.target.set(0, 0.8, 0);
    this.controls.enabled = opts.interactive !== false;
    this.controls.addEventListener('change', () => { this.invalidate(); this.noteTaken(); });
    this.controls.addEventListener('start', () => {
      this.camAnim = null;
      // Where athletes are being posed, any touch of the scene holds the camera still: an edit must not move it.
      if (!this.watching) this.framed = null;
      this.held = { pos: this.camera.position.clone(), target: this.controls.target.clone() };
    });
    this.controls.addEventListener('end', () => { this.held = null; });
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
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
    this.camera.fov = w / h < 0.8 ? 42 : 36;
    this.camera.updateProjectionMatrix();
    this.mark();
    this.reframe();
    this.invalidate();
  }

  /** hand the marking colour and the size of the drawing to the athletes' outlines */
  private mark() {
    if (!this.A) return; // the first resize can come before the athletes
    // (the technical and anatomy views draw the athletes orange and blue: lime is the one marking colour far from both)
    this.attention = this.visual === 'performance' ? attentionColor(this.wanted[0], this.soloStage ? undefined : this.wanted[1]) : ATTENTION_COLORS[2];
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    for (const a of [this.A, this.B]) a.setMarking(this.attention, size.x, size.y, this.renderer.getPixelRatio());
  }

  setVisualMode(mode: VisualMode) {
    if (mode === this.visual) return;
    this.visual = mode;
    this.A.setVisual(mode, IDENTITY.A);
    this.B.setVisual(mode, IDENTITY.B);
    this.mark();
    this.trailKey = '';
    if (this.demo) { this.refreshVisuals(); this.applyFades(); }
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
    disposeRoom(this.env);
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
    this.mark();
    if (this.demo) { this.seek(this.time); this.refreshVisuals(); void this.plan(); }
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
          if (demo.keys.length > 1) this.reframe();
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
  /** Moments of the current step (the pose on show when nothing is planned), so the camera need not move during it. */
  private stepMoments(): { A: SolvedAthlete; B: SolvedAthlete }[] {
    const step = this.demo?.steps[stepAt(this.demo, this.time)];
    if (!this.demo || !step || !this.hasClip()) return [{ A: this.A.solved, B: this.B.solved }];
    const n = Math.max(2, Math.ceil((step.to - step.from) / 0.3));
    return Array.from({ length: n + 1 }, (_, i) => {
      const A = newSolved(this.A.solved.rig), B = newSolved(this.B.solved.rig);
      sampleClip(this.clip!.clip, step.from + ((step.to - step.from) * i) / n, A, B);
      return { A, B };
    });
  }

  /**
   * What a step is about, at one moment: the grips' hands and the contacts, and the marked parts. `grips` alone is what
   * the close view goes to; `focus` is what every view tries to keep large and unhidden.
   */
  private subjectAt(m: { A: SolvedAthlete; B: SolvedAthlete }, step: DemoStep | undefined) {
    const hands: Vector3[] = [], focus: Vector3[] = [];
    const who = (w: AthleteId) => (w === 'A' ? m.A : m.B), other = (w: AthleteId) => (w === 'A' ? m.B : m.A);
    const hand = (w: AthleteId, h: 'L' | 'R') => who(w).pos[BONE_INDEX['fingerA' + h]].clone().lerp(who(w).pos[BONE_INDEX['hand' + h]], 0.45);
    for (const g of step?.grips ?? []) hands.push(hand(g.who, this.mirror ? (g.hand === 'L' ? 'R' : 'L') : g.hand));
    for (const c of step?.contacts ?? []) hands.push(targetWorld(this.mirror ? mirrorTargetSpec(c.at) : c.at, who(c.who), other(c.who), new Vector3()));
    focus.push(...hands.map((v) => v.clone()));
    for (const w of ['A', 'B'] as const) {
      if (w === 'B' && !this.B.group.visible) continue;
      const parts = step?.highlight?.[w];
      for (const p of (this.mirror ? mirrorParts(parts) : parts) ?? []) for (const b of LIMB_GROUPS[p] ?? [p]) {
        // one point per bone is plenty: the fingers ride on the hand
        if (BONE_INDEX[b] !== undefined && !/finger|thumb/.test(b)) focus.push(who(w).pos[BONE_INDEX[b]].clone());
      }
    }
    return { hands, focus };
  }

  private capsules = { A: newCapsules(), B: newCapsules() };
  private capsulesAt(m: { A: SolvedAthlete; B: SolvedAthlete }): { A: Capsule[]; B: Capsule[] | null } {
    updateCapsules(m.A, this.capsules.A);
    updateCapsules(m.B, this.capsules.B);
    return { A: this.capsules.A, B: this.B.group.visible ? this.capsules.B : null };
  }

  private lens(): Lens {
    // a wide picture has its labels and buttons out in the corners, so much less of its height is taken
    const insets = this.camera.aspect > 1.2 && this.insets.bottom < 60 ? { top: this.insets.top / 2, bottom: this.insets.bottom / 4 } : this.insets;
    return { fov: this.camera.fov, aspect: this.camera.aspect, height: this.container.clientHeight || 1, insets };
  }

  private direction(preset: CameraPreset): Vector3 {
    const [x, y, z] = DIRECTION[preset === 'povA' || preset === 'povB' ? 'iso' : preset];
    // a mirrored exchange is seen from the mirrored side, so the view that shows the point still shows it
    return new Vector3(this.mirror ? -x : x, y, z).normalize();
  }

  cameraFor(view: ViewId): Framing {
    const solo = !this.B.group.visible;
    const moments = this.stepMoments(), step = this.demo?.steps[stepAt(this.demo, this.time)];
    const all: Vector3[] = [], core: Vector3[] = [], focus: Vector3[] = [], hands: Vector3[] = [];
    for (const m of moments) {
      for (const a of solo ? [m.A] : [m.A, m.B]) {
        for (const p of a.pos) all.push(p);
        // the head is drawn well above its joint
        all.push(new Vector3(0, 0.16, 0).applyQuaternion(a.quat[BONE_INDEX.head]).add(a.pos[BONE_INDEX.head]));
        for (const b of CORE) core.push(a.pos[BONE_INDEX[b]]);
      }
      const at = this.subjectAt(m, step);
      focus.push(...at.focus);
      hands.push(...at.hands);
    }
    const lens = this.lens();
    // what is hidden is judged half way through the step
    const mid = moments[Math.floor(moments.length / 2)], caps = this.capsulesAt(mid), now = this.subjectAt(mid, step);
    const solid = [...caps.A, ...(caps.B ?? [])];
    // a step may name its own viewing direction (mirrored with the exchange), which shows it better than any preset
    const v = step?.view;
    const authored = v ? new Vector3(this.mirror ? -v[0] : v[0], v[1], v[2]).normalize() : this.direction(step?.camera ?? this.demo?.camera ?? 'iso');
    if (view === 'grip') {
      const close = hands.length ? hands : focus.length ? focus : [mid.A.pos[BONE_INDEX.handL], mid.A.pos[BONE_INDEX.handR]];
      const o = { pad: 0.2, near: 0.7, slack: 1 };
      const at = now.hands.length ? now.hands : now.focus.length ? now.focus : close;
      return frameView(bestDirection(authored, close, close, at, solid, lens, ALL_ROUND, o), close, close, lens, o);
    }
    // when the point of the step is small (a grip, a lock), only the marked parts have to be in the picture
    const required = step?.close && focus.length ? [...focus] : [...core, ...focus];
    if (view === 'best') {
      // a tall view has height to spare, and looking down a little more fills it with the positions on the mat
      const from = lens.aspect < 1 ? turned(authored, 0, 0.22) : authored;
      // a step that marks nothing is about the position: keep both bodies' middles in sight
      const seen = now.focus.length ? now.focus : CORE.flatMap((b) => [mid.A.pos[BONE_INDEX[b]], mid.B.pos[BONE_INDEX[b]]]);
      // and both athletes whole, since no part is singled out
      const o = step?.close && focus.length ? { pad: 0.16, near: 0.9, slack: 1.15 } : now.focus.length ? {} : { slack: 2.2 };
      return frameView(bestDirection(from, required, all, seen, solid, lens, NEAR_AUTHORED, o), required, all, lens, o);
    }
    if (view === 'povA' || view === 'povB') {
      // From that athlete's side: behind their back and above (behind their head when they are on their back), framed
      // like any view. Through their own eyes the picture would be one face at arm's length.
      const me = view === 'povA' || solo ? mid.A : mid.B;
      const behind = new Vector3(0, 0, 1).applyQuaternion(me.quat[BONE_INDEX.spine2]);
      if (behind.y > 0.6) behind.subVectors(me.pos[BONE_INDEX.head], me.pos[BONE_INDEX.pelvis]); else behind.negate();
      behind.y = 0;
      if (behind.lengthSq() < 1e-4) behind.set(0, 0, 1);
      behind.normalize().y = 0.8;
      return frameView(bestDirection(behind, required, all, now.focus, solid, lens, FROM_THEIR_SIDE), required, all, lens);
    }
    // a named side shows both athletes whole; where they are being posed, with room around them to drag into
    return this.watching ? frameView(this.direction(view), required, all, lens, { slack: 2.5 }) : frameView(this.direction(view), all, all, lens, { pad: 0.15 });
  }

  /** the view on show, until the user takes the camera */
  private framed: ViewId | null = null;
  private held: { pos: Vector3; target: Vector3 } | null = null;

  /** While a finger or the mouse is on the scene: once the camera has really moved, it is the user's. */
  private noteTaken() {
    if (!this.held || this.free) return;
    if (this.camera.position.distanceTo(this.held.pos) < 0.02 && this.controls.target.distanceTo(this.held.target) < 0.01) return;
    this.free = true;
    this.framed = null;
    this.emit(true);
  }

  private go({ pos, target }: { pos: Vector3; target: Vector3 }, animate: boolean) {
    if (!animate) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.camAnim = null;
    } else this.camAnim = { from: this.camera.position.clone(), to: pos, tFrom: this.controls.target.clone(), tTo: target, t: 0 };
    this.invalidate();
  }

  setView(view: ViewId, animate = true) {
    this.view = view;
    this.free = false;
    this.framed = view;
    this.go(this.cameraFor(view), animate);
    this.emit(true);
  }
  setCamera(preset: ViewId, animate = true) { this.setView(preset, animate); }
  /** back to the chosen view, however far the user has wandered */
  resetView(animate = true) { this.setView(this.view, animate); }
  /** The step changed: move on with it, unless the user holds the camera or has turned that off. */
  followStep(animate = true) {
    if (this.autoCamera && !this.free && this.framed) this.setView(this.framed, animate);
  }
  /** the same view again, without a glide: the room changed (size, bodies, planned movement) */
  private reframe(animate = false) {
    if (this.framed) this.go(this.cameraFor(this.framed), animate);
  }

  /** Frame again with other margins (the player's tags, buttons and panels). */
  setInsets(top: number, bottom: number, animate = false) {
    if (top === this.insets.top && bottom === this.insets.bottom) return;
    this.insets = { top, bottom };
    this.reframe(animate);
  }

  /** keep the camera exactly where it is until a view is asked for again */
  letGo() {
    this.camAnim = null;
    this.framed = null;
    this.free = true;
    this.emit(true);
  }

  private tap: { x: number; y: number; t: number; id: number } | null = null;
  private lastTap: { x: number; y: number; t: number } | null = null;
  private onPointerDown = (e: PointerEvent) => {
    // a second finger makes it a pinch, not a tap
    this.tap = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
    if (!e.isPrimary) this.lastTap = null;
  };
  private onPointerUp = (e: PointerEvent) => {
    const d = this.tap;
    this.tap = null;
    if (!this.doubleTapReset || !d || d.id !== e.pointerId || e.timeStamp - d.t > 300 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
    const last = this.lastTap;
    if (last && e.timeStamp - last.t < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 32) {
      this.lastTap = null;
      this.resetView(!this.calm);
    } else this.lastTap = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  };
  /** no gliding between views, for people who ask for less motion */
  calm = false;

  setCameraPose(pos: [number, number, number], target: [number, number, number]) {
    this.framed = null;
    this.free = false;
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
    if (opts.camera !== false) this.setView(this.preferred ?? demo.steps[0]?.camera ?? demo.camera ?? 'iso', false);
    this.emit(true);
  }

  get state(): PlaybackState {
    return { time: this.time, duration: this.demo ? demoDuration(this.demo) : 0, playing: this.playing, speed: this.speed, step: this.demo ? stepAt(this.demo, this.time) : 0, loopStep: this.loopStep, mirror: this.mirror, planning: this.planning && !this.hasClip(), view: this.view, free: this.free };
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
    if (this.demo) this.reframe();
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
    const arrowMat = new MeshBasicMaterial({ color: this.attention, transparent: true, opacity: 0.94, toneMapped: false, fog: false });
    if (this.showArrows) for (const spec of s.arrows ?? []) {
      const tube = new Mesh(new BufferGeometry(), arrowMat);
      const head = new Mesh(new ConeGeometry(0.035, 0.09, 14), arrowMat);
      tube.renderOrder = head.renderOrder = 20;
      this.overlay.add(tube, head);
      this.arrowMeshes.push({ spec, tube, head });
    }
    const ring = (color: string) => {
      const m = new Mesh(new RingGeometry(0.042, 0.056, 28), new MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false, fog: false }));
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
        const mesh = ring(this.attention);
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
    this.updateSkeleton();
    this.updateTrails();
  }

  // ---- the ways travelled, in the anatomy view -------------------------------------------------------
  private trails = new Group();
  private trailKey = '';
  private trailClip: MotionClip | null = null;
  /** For the step on show: where each hand, foot and hip goes, in its athlete's colour. Only what really travels. */
  private updateTrails() {
    const step = this.demo?.steps[stepAt(this.demo, this.time)];
    const on = this.visual === 'anatomy' && this.showArrows && !!step && this.hasClip();
    this.trails.visible = on;
    if (!on) return;
    const clip = this.clip!.clip, key = `${stepAt(this.demo!, this.time)}|${this.B.group.visible}`;
    if (key === this.trailKey && clip === this.trailClip) return;
    this.trailKey = key;
    this.trailClip = clip;
    this.clearTrails();
    const A = newSolved(this.A.solved.rig), B = newSolved(this.B.solved.rig);
    const n = Math.max(2, Math.ceil((step.to - step.from) * 20));
    const bones = ['handL', 'handR', 'footL', 'footR', 'pelvis'];
    const paths = { A: bones.map(() => [] as Vector3[]), B: bones.map(() => [] as Vector3[]) };
    for (let i = 0; i <= n; i++) {
      sampleClip(clip, step.from + ((step.to - step.from) * i) / n, A, B);
      bones.forEach((b, k) => { paths.A[k].push(A.pos[BONE_INDEX[b]].clone()); paths.B[k].push(B.pos[BONE_INDEX[b]].clone()); });
    }
    for (const who of ['A', 'B'] as const) {
      if (who === 'B' && !this.B.group.visible) continue;
      const material = new MeshBasicMaterial({ color: new Color(IDENTITY[who]).lerp(new Color('#ffffff'), 0.35), transparent: true, opacity: 0.52, depthTest: false, toneMapped: false, fog: false });
      for (const path of paths[who]) {
        // leave out what stays about where it was, and the jitter of a point at rest
        if (Math.max(...path.map((p) => p.distanceTo(path[0]))) < 0.18) continue;
        const even = path.filter((p, i) => i === 0 || p.distanceTo(path[i - 1]) > 0.006);
        if (even.length < 3) continue;
        const curve = new CatmullRomCurve3(even, false, 'centripetal');
        const tube = new Mesh(new TubeGeometry(curve, 40, 0.003, 5, false), material);
        const head = new Mesh(new ConeGeometry(0.016, 0.042, 10), material);
        head.position.copy(curve.getPointAt(1));
        head.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), curve.getTangentAt(1));
        tube.renderOrder = head.renderOrder = 16;
        this.trails.add(tube, head);
      }
    }
  }
  private clearTrails() {
    for (const c of [...this.trails.children]) {
      this.trails.remove(c);
      (c as Mesh).geometry.dispose();
      ((c as Mesh).material as MeshBasicMaterial).dispose();
    }
  }

  // ---- the joints drawn through the bodies ---------------------------------------------------------
  private skeleton = new Group();
  private sticks: LineSegments[] = [];
  private joints: Points[] = [];
  private updateSkeleton() {
    this.skeleton.visible = this.showSkeleton;
    if (!this.showSkeleton) return;
    // the fingers would be a tangle of lines: hands end at the wrist and knuckles
    const bones = BONES.filter((b) => PARENT[b] && !/finger|thumb/.test(b));
    const marked = bones.filter((b) => !/toe/.test(b));
    [this.A, this.B].forEach((a, i) => {
      let line = this.sticks[i], dots = this.joints[i];
      if (!line) {
        const make = (n: number) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3)); return g; };
        const over = { depthTest: false, transparent: true, toneMapped: false, fog: false };
        line = new LineSegments(make(bones.length * 2), new LineBasicMaterial(over));
        dots = new Points(make(marked.length), new PointsMaterial({ ...over, size: 6, sizeAttenuation: false, map: roundDot(), alphaTest: 0.5 }));
        line.renderOrder = dots.renderOrder = 15;
        line.frustumCulled = dots.frustumCulled = false;
        this.sticks[i] = line;
        this.joints[i] = dots;
        this.skeleton.add(line, dots);
      }
      // each athlete's lines keep a pale shade of what they wear
      const shade = new Color(this.visual === 'performance' ? a.look.top : IDENTITY[i ? 'B' : 'A']).lerp(new Color('#ffffff'), 0.6);
      (line.material as LineBasicMaterial).color.copy(shade);
      (dots.material as PointsMaterial).color.copy(shade);
      (dots.material as PointsMaterial).size = 6 * this.renderer.getPixelRatio();
      line.visible = dots.visible = a.group.visible;
      const at = line.geometry.getAttribute('position') as BufferAttribute;
      bones.forEach((b, k) => {
        const p = a.solved.pos[BONE_INDEX[PARENT[b]!]], q = a.solved.pos[BONE_INDEX[b]];
        at.setXYZ(k * 2, p.x, p.y, p.z);
        at.setXYZ(k * 2 + 1, q.x, q.y, q.z);
      });
      at.needsUpdate = true;
      const dot = dots.geometry.getAttribute('position') as BufferAttribute;
      marked.forEach((b, k) => { const q = a.solved.pos[BONE_INDEX[b]]; dot.setXYZ(k, q.x, q.y, q.z); });
      dot.needsUpdate = true;
    });
  }

  // ---- what is looked through ------------------------------------------------------------------------
  private cut: { who: 'A' | 'B' | null; since: number } = { who: null, since: 0 };
  /** Set each athlete's opacity from the choices: looked through by hand, cut away, or under the drawn joints. */
  applyFades(now = performance.now()) {
    let cut: 'A' | 'B' | null = null;
    if (this.cutaway && this.B.group.visible && this.demo) {
      const m = { A: this.A.solved, B: this.B.solved }, caps = this.capsulesAt(m);
      const focus = this.subjectAt(m, this.demo.steps[stepAt(this.demo, this.time)]).focus;
      const who = blocker(this.camera.position, focus, caps.A, caps.B);
      // no flicker: the choice holds for a moment before it changes
      if (who !== this.cut.who && now - this.cut.since > 350) this.cut = { who, since: now };
      cut = this.cut.who;
    } else this.cut = { who: null, since: 0 };
    for (const id of ['A', 'B'] as const) {
      const a = id === 'A' ? this.A : this.B;
      a.fadeTo(this.seeThrough[id] ? SEE_THROUGH : cut === id ? CUT_AWAY : this.showSkeleton ? 0.34 : 1);
    }
    this.invalidate();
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
      // round the subject, not through it: angle and distance move, so a change of side is an arc
      const s0 = this.s0.setFromVector3(this.v0.subVectors(a.from, a.tFrom)), s1 = this.s1.setFromVector3(this.v0.subVectors(a.to, a.tTo));
      const turn = Math.atan2(Math.sin(s1.theta - s0.theta), Math.cos(s1.theta - s0.theta));
      s0.set(s0.radius + (s1.radius - s0.radius) * e, s0.phi + (s1.phi - s0.phi) * e, s0.theta + turn * e);
      this.controls.target.lerpVectors(a.tFrom, a.tTo, e);
      this.camera.position.setFromSpherical(s0).add(this.controls.target);
      if (a.t >= 1) this.camAnim = null;
      this.dirty = true;
    }
    // what stands in the way changes with the movement and with the camera; looked at again while either moves
    if (this.cutaway && this.dirty) { const was = this.dirty; this.applyFades(now); this.dirty = was; }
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
  private s0 = new Spherical();
  private s1 = new Spherical();
  private v0 = new Vector3();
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
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    for (const l of [...this.sticks, ...this.joints]) { l.geometry.dispose(); (l.material as PointsMaterial).map?.dispose(); (l.material as LineBasicMaterial).dispose(); }
    this.clearOverlay();
    this.clearTrails();
    this.A.dispose();
    this.B.dispose();
    this.contact.dispose();
    this.renderer.dispose();
    // release the GPU context right away: screens mount and unmount stages as the user navigates
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
