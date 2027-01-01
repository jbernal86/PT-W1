// React bindings for the 3D stage: a bare viewport (StageView) and the full instructional player (DemoPlayer).
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stage, detectQuality, type PlaybackState, type Quality, type ViewId } from '../engine/stage';
import { loadViewPrefs, saveViewPrefs, type ViewPrefs } from '../app/viewPrefs';
import { BELT_COLORS, IDENTITY, LOOK_A, LOOK_B, okLab, type VisualMode } from '../engine/looks';
import type { AthleteLook } from '../engine/athlete';
import type { EnvironmentId } from '../engine/environments';
import { prepareClips } from '../engine/clips';
import { Withheld } from './CorrectionNotice';
import { useRoute } from '../app/router';
import type { DemoMoment } from '../data/types';
import { bookmarksFor } from '../logic/studyNotes';
import { useStoredNotes } from './storedNotes';
import { webglAvailable } from './webgl';
import type { CameraPreset, TechniqueDemo } from '../engine/demo';
import type { PairPose } from '../engine/pose';
import { IBookmark, ICamera, IDown, IFrameB, IFrameF, IFull, ILoop, IMore, IPause, IPlay, IStepB, IStepF } from './icons';
import { Loader, useMedia } from './kit';
import { CameraPanel, OptionsSheet, Pop, SpeedPanel, StepsPanel, speedLabel, type Shown } from './PlayerPanels';
import { layoutLabels, type Box } from './labelLayout';
import { playerHasKeys, playerKey } from './playerKeys';
import { isStill } from './still';

export { webglAvailable };

const AddNoteSheet = lazy(() => import('./study').then((m) => ({ default: m.AddNoteSheet })));

/** True when the device asks for less motion, or the user chose "Reduced" in Settings (App puts that on the root element). */
export const reducedMotion = () => typeof matchMedia !== 'undefined' && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));

export interface StageViewProps {
  demo?: TechniqueDemo | null;
  pose?: PairPose | null;
  lookA?: AthleteLook;
  lookB?: AthleteLook;
  environment?: EnvironmentId;
  quality?: Quality | 'auto';
  solo?: boolean;
  /** how the athletes are drawn; performance when not given */
  visual?: VisualMode;
  autoplay?: boolean;
  /** slowly orbit the camera (dashboard hero) */
  orbit?: boolean;
  camera?: CameraPreset;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onStage?: (s: Stage | null) => void;
  onState?: (s: PlaybackState) => void;
  children?: ReactNode;
  labels?: boolean;
  /** what to say, in place of the general message, on a device that cannot draw the scene */
  fallback?: ReactNode;
}

export function StageView(p: StageViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const labelHost = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const cb = useRef(p);
  cb.current = p;

  useEffect(() => {
    if (!host.current) return;
    if (!webglAvailable()) { setFailed('This device or browser cannot show 3D. Everything else works without it.'); return; }
    let stage: Stage;
    try {
      stage = new Stage(host.current, {
        quality: !p.quality || p.quality === 'auto' ? detectQuality() : p.quality,
        environment: p.environment, lookA: p.lookA, lookB: p.lookB, interactive: p.interactive, solo: p.solo, visual: p.visual,
      });
    } catch (e) {
      setFailed('The 3D view could not start on this device. Everything else works without it.');
      console.error(e);
      return;
    }
    stageRef.current = stage;
    (window as unknown as { __stage?: Stage }).__stage = stage;
    stage.onChange = (s) => cb.current.onState?.(s);
    // one element per label; its size is read once, when its text changes, and the tags it must avoid twice a second
    const sizes: { text: string; w: number; h: number; place?: number }[] = [];
    let taken: Box[] = [], frame = 0;
    stage.onFrame = () => {
      const el = labelHost.current;
      if (!el) return;
      const ls = cb.current.labels === false ? [] : stage.labels;
      while (el.children.length < ls.length) el.appendChild(document.createElement('div'));
      while (el.children.length > ls.length) el.lastChild!.remove();
      if (!ls.length) return;
      if (frame++ % 30 === 0) {
        const o = el.getBoundingClientRect();
        taken = [...(el.parentElement?.querySelectorAll('.hud .tag') ?? [])].map((t) => { const r = t.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; });
      }
      const placed = layoutLabels(ls.map((l, i) => {
        const d = el.children[i] as HTMLDivElement;
        if (d.textContent !== l.text || !sizes[i]) {
          d.className = `vp-label ${l.kind}`;
          d.textContent = l.text;
          d.style.display = '';
          sizes[i] = { text: l.text, w: d.offsetWidth, h: d.offsetHeight };
        }
        const pr = stage.project(l.pos);
        return { x: pr.x, y: pr.y, visible: pr.visible, w: sizes[i].w, h: sizes[i].h, last: sizes[i].place };
      }), { w: el.clientWidth, h: el.clientHeight }, taken);
      placed.forEach((o, i) => {
        const d = el.children[i] as HTMLDivElement;
        sizes[i].place = o.show ? o.place : undefined;
        d.style.display = o.show ? '' : 'none';
        if (o.show) d.style.transform = `translate(${Math.round(o.x)}px, ${Math.round(o.y)}px)`;
      });
    };
    let alive = true;
    // asked twice: the first wait covers the bodies, the second the movement plan of a demo loaded meanwhile
    stage.ready.then(() => stage.ready).then(() => { if (alive) { setReady(true); stage.invalidate(); } });
    cb.current.onStage?.(stage);
    let resume = false;
    const onVis = () => {
      if (document.hidden) { resume = stage.playing && !!cb.current.autoplay; stage.pause(); }
      else if (resume) { resume = false; stage.play(); }
      stage.invalidate();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      cb.current.onStage?.(null);
      stage.dispose();
      stageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { stageRef.current?.setVisualMode(p.visual ?? 'performance'); }, [p.visual]);

  useEffect(() => {
    const s = stageRef.current;
    if (!s) return;
    if (p.demo) s.loadDemo(p.demo, { autoplay: p.autoplay && !reducedMotion() });
    else if (p.pose) s.applyPose(p.pose);
    if (p.camera) s.setCamera(p.camera, false);
  }, [p.demo, p.pose, p.autoplay, p.camera]);
  useEffect(() => { if (stageRef.current && p.environment) stageRef.current.setEnvironment(p.environment); }, [p.environment]);
  useEffect(() => { stageRef.current?.setLooks(p.lookA, p.lookB); }, [p.lookA, p.lookB]);
  useEffect(() => { if (stageRef.current && p.quality && p.quality !== 'auto' && p.quality !== stageRef.current.quality) stageRef.current.setQuality(p.quality); }, [p.quality]);
  useEffect(() => {
    const s = stageRef.current;
    if (!s) return;
    s.controls.autoRotate = !!p.orbit;
    s.controls.autoRotateSpeed = 0.7;
    if (!p.orbit) return;
    let raf = 0;
    const tick = () => { s.invalidate(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p.orbit, ready]);

  return (
    <div className={`viewport ${p.className ?? ''}`} style={p.style}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div ref={labelHost} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} />
      {/* a stage that only decorates (Home) loads without words over the screen behind it */}
      {!ready && !failed && <div style={{ position: 'absolute', inset: 0 }}>{p.interactive === false
        ? <div className="loader" role="status"><i /><span className="sr-only">Loading</span></div>
        : <Loader label="Forging athletes" />}</div>}
      {failed && (p.fallback ?? <div className="vp-failed"><p className="muted small">{failed}</p></div>)}
      {p.children}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------

type Panel = 'none' | 'camera' | 'speed' | 'steps';
const PANEL_TITLE: Record<Exclude<Panel, 'none'>, string> = { camera: 'Camera', speed: 'Speed', steps: 'Steps' };
/** a phone on its side: the header and controls stand beside the scene (the same query as in app.css) */
const SIDEWAYS = '(orientation: landscape) and (max-height: 520px)';
/** pixels of the scene that the role and draft tags (top) and the round buttons (bottom) sit on; framing keeps clear */
const TAG_BAND = 32, BUTTON_BAND = 36;

/** True when two athletes are dressed so alike that their clothes cannot tell them apart. */
function dressedAlike(a: AthleteLook, b: AthleteLook) {
  const near = (x: string, y: string) => { const p = okLab(x), q = okLab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.13; };
  const gi = a.outfit.attire === 'gi';
  return a.outfit.attire === b.outfit.attire && near(a.top, b.top) && near(a.bottom, b.bottom) && (!gi || a.belt === b.belt);
}

/** The colour key beside an athlete's name: jacket or top, belt (in a gi), trousers or shorts, exactly as worn. */
function KitKey({ look, skin }: { look: AthleteLook; skin: boolean }) {
  return (
    <span className="kit-key" aria-hidden="true">
      {skin && <i className="kit-skin" style={{ background: look.skin }} />}
      <i style={{ background: look.top }} />
      {look.outfit.attire === 'gi' && <i className="kit-belt" style={{ background: BELT_COLORS[look.belt] }} />}
      <i style={{ background: look.bottom }} />
    </span>
  );
}

export interface DemoPlayerProps {
  demo: TechniqueDemo;
  lookA?: AthleteLook;
  lookB?: AthleteLook;
  environment?: EnvironmentId;
  quality?: Quality | 'auto';
  /** viewport height CSS value (ignored on phones when `fit` is set) */
  height?: string;
  autoplay?: boolean;
  onStage?: (s: Stage | null) => void;
  /** hide the inline step list shown under the player on wide screens (the step menu in the caption always works) */
  compact?: boolean;
  /** start mirrored (demos are authored right-sided; left-dominant athletes see the other side by default) */
  mirror?: boolean;
  /** on phones, fill the parent's height so viewport, caption, scrubber and controls share one screen */
  fit?: boolean;
  /** the study screen's own header (back, title, favourite); the player hands it the options button to put there */
  header?: (options: ReactNode) => ReactNode;
  /** what the screen adds to the options: the room, the graphics, the athletes. `close` shuts the options. */
  scene?: (close: () => void) => ReactNode;
  /** the technique's common mistakes, offered with the step detail */
  mistakes?: string[];
  /** laptop: the screen's title, drawn above the scene; title, scene and controls then fit the window together */
  above?: ReactNode;
  /** study layout: a way to the written text under the player, which a swipe on the scene cannot reach */
  more?: { label: string; onClick: () => void };
}

/**
 * Instructional player. The 3D scene comes first and largest; over it only the role tags, the draft tag, camera and full
 * screen. Below: the current step and its cue, the timeline, and previous / play / next / speed / loop. Camera, speed
 * and step panels open over the bottom of the scene; everything else is in the options.
 */
export function DemoPlayer({ demo, lookA, lookB, environment, quality, height, autoplay, onStage, compact, mirror = false, fit, header, scene, mistakes, above, more: written }: DemoPlayerProps) {
  const [stage, setStage] = useState<Stage | null>(null);
  const [st, setSt] = useState<PlaybackState>({ time: 0, duration: 1, playing: false, speed: 1, step: 0, loopStep: false, mirror: false, planning: false, view: 'best', free: false });
  const [panel, setPanel] = useState<Panel>('none');
  const [options, setOptions] = useState(false);
  const [prefs, setPrefs] = useState<ViewPrefs>(loadViewPrefs);
  const [show, setShow] = useState<Shown>({ arrows: true, grips: true, highlights: true, skeleton: false, fadeA: false, fadeB: false });
  const [full, setFull] = useState(false);
  const sideways = useMedia(SIDEWAYS);
  const wrap = useRef<HTMLDivElement>(null);
  const scrub = useRef<HTMLDivElement>(null);
  /** the panel whose button gets focus back once it is shut */
  const returnTo = useRef<Panel>('none');
  const lastStep = useRef(-1);
  const startPrefs = useRef(prefs);
  // notes can be tied to an exact moment of a library movement, and a link can open the player on that moment
  const [moment, setMoment] = useState<DemoMoment | null>(null);
  // the demo library is fetched only when a player needs it, never by the resting athlete of the first screen
  const [library, setLibrary] = useState<typeof import('../demos') | null>(null);
  useEffect(() => {
    if (demo.solo) return;
    let live = true;
    void import('../demos').then((m) => { if (live) setLibrary(m); });
    return () => { live = false; };
  }, [demo.solo]);
  const known = !!library?.demoById(demo.id);
  const notes = useStoredNotes();
  const marks = useMemo(() => bookmarksFor(notes ?? [], demo.id), [notes, demo.id]);
  const { query } = useRoute();
  const atStep = query.get('step'), atTime = query.get('at');
  const opened = useRef('');

  const handleStage = useCallback((s: Stage | null) => {
    if (s) {
      s.checkedOnly = true;
      s.doubleTapReset = true;
      s.watching = true;
      s.calm = reducedMotion();
      s.autoCamera = startPrefs.current.follow;
      s.preferred = 'best';
      s.setInsets(TAG_BAND, BUTTON_BAND);
      s.refreshPose();
    }
    setStage(s);
    onStage?.(s);
  }, [onStage]);

  // move the camera on with the steps (unless that is turned off, or the user holds the camera)
  useEffect(() => {
    if (!stage || st.step === lastStep.current) return;
    const first = lastStep.current === -1;
    lastStep.current = st.step;
    if (!first) stage.followStep(!stage.calm);
  }, [st.step, stage]);
  useEffect(() => { lastStep.current = -1; }, [demo]);
  useEffect(() => {
    const key = `${demo.id}|${atStep}|${atTime}`;
    if (!stage || st.planning || (atStep === null && atTime === null) || opened.current === key) return;
    let alive = true;
    // asked twice, as above: the bodies first, then the planned movement
    void stage.ready.then(() => stage.ready).then(() => {
      if (!alive) return;
      opened.current = key;
      stage.pause();
      const time = Number(atTime), step = Math.min(demo.steps.length - 1, Math.max(0, Number(atStep) - 1 || 0));
      if (atTime !== null && Number.isFinite(time)) stage.seek(time); else stage.gotoStep(step, true);
    });
    return () => { alive = false; };
  }, [stage, st.planning, demo, atStep, atTime]);
  useEffect(() => { if (stage && stage.mirror !== mirror) stage.setMirror(mirror); }, [stage, demo.id, mirror]);

  useEffect(() => {
    if (!stage) return;
    stage.showArrows = show.arrows; stage.showGrips = show.grips; stage.showHighlights = show.highlights; stage.showSkeleton = show.skeleton;
    stage.seeThrough = { A: show.fadeA, B: show.fadeB };
    stage.cutaway = prefs.cutaway;
    stage.refreshVisuals();
    stage.applyFades();
  }, [show, prefs.cutaway, stage]);

  const keep = (next: Partial<ViewPrefs>) => { const p = { ...prefs, ...next }; setPrefs(p); saveViewPrefs(p); };

  // the camera panel stays open while angles are tried, so the athletes move up out of its way
  useEffect(() => {
    if (!stage) return;
    const pop = panel === 'camera' ? wrap.current?.querySelector<HTMLElement>('.player-pop') : undefined;
    const vp = wrap.current?.querySelector<HTMLElement>('.player-vp');
    const over = pop && vp ? vp.getBoundingClientRect().bottom - pop.getBoundingClientRect().top : 0;
    stage.setInsets(TAG_BAND, Math.max(BUTTON_BAND, over), !stage.calm);
  }, [panel, stage, sideways]);

  // once this movement is ready, get the other techniques ready in the background
  useEffect(() => {
    if (!stage || st.planning) return;
    let stop = () => {}, live = true;
    const t = window.setTimeout(() => {
      void import('../demos').then(({ ALL_DEMOS }) => { if (live) stop = prepareClips(ALL_DEMOS.filter((d) => d !== demo && d.keys.length > 1), { bodyA: stage.A.look.body, bodyB: stage.B.look.body }); });
    }, 2500);
    return () => { live = false; window.clearTimeout(t); stop(); };
  }, [stage, st.planning, demo, lookA, lookB]);

  useEffect(() => {
    const on = () => setFull(!!wrap.current && document.fullscreenElement === wrap.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  // held upright, a phone's player already has the screen's width and all but the header, so full screen is not offered
  const upright = useMedia('(orientation: portrait) and (max-width: 959px)');
  const canFull = typeof document !== 'undefined' && !!document.fullscreenEnabled && (!upright || full);

  const toggle = (p: Panel) => setPanel(panel === p ? 'none' : p);
  const closePanel = useCallback(() => setPanel((p) => { if (p !== 'none') returnTo.current = p; return 'none'; }), []);
  // a panel that opens takes focus, so a keyboard or screen reader is in it at once; shut, its button has it again
  useEffect(() => {
    if (panel === 'none') {
      if (returnTo.current !== 'none') wrap.current?.querySelector<HTMLElement>(`[data-opens="${returnTo.current}"]`)?.focus({ preventScroll: true });
      returnTo.current = 'none';
      return;
    }
    const pop = wrap.current?.querySelector<HTMLElement>('.player-pop');
    (pop?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="step"]') ?? pop?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }, [panel]);

  // keyboard: see playerKeys.ts for which presses are the player's
  useEffect(() => {
    if (!stage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return; // a row of tabs or choices has used this arrow key
      const t = e.target as HTMLElement | null;
      const key = playerKey(e);
      if (!key || !wrap.current || !playerHasKeys(t, wrap.current)) return;
      if (document.querySelector('.sheet')) return; // a dialog is open over the player
      if (key === 'toggle') { if (t?.tagName === 'BUTTON' && !t.classList.contains('play')) return; e.preventDefault(); stage.toggle(); }
      else if (key === 'next-frame') stage.frame(1);
      else if (key === 'previous-frame') stage.frame(-1);
      else if (key === 'next-step') stage.gotoStep(stage.state.step + 1);
      else if (key === 'previous-step') stage.gotoStep(stage.state.step - 1);
      else if (key === 'mirror') stage.setMirror(!stage.mirror);
      else if (key === 'loop') stage.setLoopStep(!stage.loopStep);
      else closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, closePanel]);

  const onScrub = (e: React.PointerEvent) => {
    if (!stage || !scrub.current) return;
    const r = scrub.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    stage.pause();
    stage.seek(x * st.duration);
  };
  const onScrubKey = (e: React.KeyboardEvent) => {
    if (!stage) return;
    if (e.key === 'Home') { e.preventDefault(); stage.pause(); stage.seek(0); }
    else if (e.key === 'End') { e.preventDefault(); stage.pause(); stage.seek(st.duration); }
  };

  const step = demo.steps[st.step];
  const nSteps = demo.steps.length;
  // one pose is a picture to look round, not a movement: nothing to play, scrub or count
  const still = useMemo(() => isStill(demo), [demo]);
  const segs = useMemo(() => demo.steps.map((s) => ({ from: s.from, to: s.to, w: s.to - s.from })), [demo]);
  const more = nSteps > 1 || !!step?.details?.length || !!mistakes?.length;
  const fullscreen = () => {
    const el = wrap.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => {});
  };
  const calm = () => !!stage?.calm;
  const two = (n: number) => String(n).padStart(2, '0');
  const vpStyle = height ? ({ '--vp-h': height } as React.CSSProperties) : undefined;
  const optionsButton = (className: string) => (
    <button type="button" className={className} aria-label="Player options" aria-haspopup="dialog" onClick={() => { setPanel('none'); setOptions(true); }}><IMore /></button>
  );
  const head = header?.(optionsButton('icon-btn'));
  // The camera choices lie over the caption and timeline, so the athletes stay in full view and Play stays in reach.
  // A phone on its side has those beside the scene, so there they lie over the scene as the other panels do.
  const docked = panel === 'camera' && !sideways;
  const panels = panel !== 'none' && (
    <Pop title={PANEL_TITLE[panel]} onClose={closePanel} docked={docked}>
      {panel === 'camera' && (
        <CameraPanel demo={demo} view={st.view} free={st.free} follow={prefs.follow}
          onView={(v: ViewId) => stage?.setView(v, !calm())} onFree={() => stage?.letGo()} onReset={() => stage?.resetView(!calm())}
          onClose={docked ? closePanel : undefined}
          onFollow={(follow) => { keep({ follow }); if (stage) { stage.autoCamera = follow; if (follow) stage.followStep(!stage.calm); } }} />
      )}
      {panel === 'speed' && <SpeedPanel speed={st.speed} onSpeed={(v) => { stage?.setSpeed(v); closePanel(); }} />}
      {panel === 'steps' && <StepsPanel demo={demo} step={st.step} mistakes={mistakes} onStep={(i) => { stage?.gotoStep(i, true); closePanel(); }} />}
    </Pop>
  );
  // who is who: in the technical and anatomy views the athlete's own colour, otherwise what they are wearing
  const wornA = lookA ?? LOOK_A, wornB = lookB ?? LOOK_B;
  const alike = !demo.solo && dressedAlike(wornA, wornB);
  const key = (who: 'A' | 'B') => (prefs.visual === 'performance'
    ? <KitKey look={who === 'A' ? wornA : wornB} skin={alike} />
    : <i className="id-dot" style={{ background: IDENTITY[who] }} aria-hidden="true" />);

  return (
    <>
    {!sideways && head}
    <div ref={wrap} className={`player${fit ? ' fit' : ''}${head ? ' study' : ''}${above ? ' framed' : ''}`} tabIndex={-1}>{/* a click on the scene puts focus here, so its keys work */}
      {sideways && head}
      {/* title, scene and controls: one window's height on a laptop, part of the player's own layout elsewhere */}
      <div className="player-screen">
      {above && <div className="player-above">{above}</div>}
      <StageView demo={demo} lookA={lookA} lookB={lookB} environment={environment} quality={quality} visual={prefs.visual} autoplay={autoplay} onStage={handleStage} onState={setSt} className="player-vp" style={vpStyle}>
        <div className="hud player-roles" aria-label="Athletes">
          {/* each name carries its athlete's colour */}
          <span className="tag lead">{key('A')}{demo.roles.A || 'Athlete one'}</span>
          {!demo.solo && <span className="tag">{key('B')}{demo.roles.B || 'Athlete two'}</span>}
        </div>
        <Withheld demo={demo} />
        <div className="hud player-low">
          {st.planning && <div className="player-plan" role="status"><span className="tag lead">Loading</span></div>}
          {st.free && <button type="button" className="chip player-reset" onClick={() => stage?.resetView(!calm())}>Reset view</button>}
          {written && panel === 'none' && !full && <button type="button" className="player-fab player-more" onClick={written.onClick}>{written.label}<IDown size={16} /></button>}
        </div>
        {panel === 'none' && webglAvailable() && (
          <div className="hud player-fabs">
            {full && !(head && sideways) && optionsButton('player-fab')}
            <button type="button" className="player-fab" aria-label="Camera angles" aria-expanded={false} data-opens="camera" onClick={() => toggle('camera')}><ICamera size={22} /></button>
            {canFull && <button type="button" className="player-fab" aria-label={full ? 'Leave full screen' : 'Full screen'} aria-pressed={full} onClick={fullscreen}><IFull size={22} /></button>}
          </div>
        )}
        {!docked && panels}
      </StageView>

      {step && (
        <div className="player-cap">
          <button type="button" className="cap-step" aria-expanded={panel === 'steps'} title="Show all steps" data-opens="steps" onClick={() => toggle('steps')} disabled={!more}>
            {nSteps > 1 && <span className="step-n">{two(st.step + 1)}<span className="dim"> / {two(nSteps)}</span></span>}
            <span className="cap-title">{step.title}</span>
            {more && <IDown size={16} />}
          </button>
          <div className="step-card" aria-live="polite" style={{ border: 0, padding: 0 }}>
            {nSteps > 1 && <span className="sr-only">Step {st.step + 1} of {nSteps}: {step.title}. </span>}
            <p className="cue">{step.cue}</p>
          </div>
        </div>
      )}

      <div className="player-bar">
        {still ? (
          <div className="transport" role="group" aria-label="View">
            <button type="button" className="btn sm" aria-pressed={st.mirror} onClick={() => stage?.setMirror(!st.mirror)}>Switch side</button>
            {!head && optionsButton('icon-btn')}
          </div>
        ) : <>
        <div className="player-scrubrow">
          <button type="button" className="icon-btn worded" aria-label="Previous frame" title="Back one frame (left arrow)" onClick={() => stage?.frame(-1)}><IFrameB size={20} /><span aria-hidden="true">Frame</span></button>
          <div className="scrub" ref={scrub} onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); onScrub(e); }} onPointerMove={(e) => e.buttons && onScrub(e)} onKeyDown={onScrubKey}
            role="slider" aria-label="Timeline" aria-valuemin={0} aria-valuemax={Math.round(st.duration * 10) / 10} aria-valuenow={Math.round(st.time * 10) / 10} aria-valuetext={`${st.time.toFixed(1)} of ${st.duration.toFixed(1)} seconds`} tabIndex={0}>
            {segs.map((s, i) => (
              <div key={i} className={`segm${i === st.step ? ' on' : ''}`} style={{ flexGrow: s.w }}>
                <i style={{ width: `${Math.max(0, Math.min(1, (st.time - s.from) / s.w)) * 100}%` }} />
              </div>
            ))}
          </div>
          <button type="button" className="icon-btn worded" aria-label="Next frame" title="Forward one frame (right arrow)" onClick={() => stage?.frame(1)}><IFrameF size={20} /><span aria-hidden="true">Frame</span></button>
        </div>
        <div className="transport" role="group" aria-label="Playback">
          <button type="button" className="icon-btn worded" aria-label="Previous step" title="Previous step ([)" disabled={nSteps < 2} onClick={() => stage?.gotoStep(Math.max(0, st.step - 1))}><IStepB size={20} /><span aria-hidden="true">Step</span></button>
          <button type="button" className="play" aria-label={st.playing ? 'Pause' : 'Play'} onClick={() => stage?.toggle()}>{st.playing ? <IPause /> : <IPlay />}</button>
          <button type="button" className="icon-btn worded" aria-label="Next step" title="Next step (])" disabled={nSteps < 2} onClick={() => stage?.gotoStep(Math.min(nSteps - 1, st.step + 1))}><IStepF size={20} /><span aria-hidden="true">Step</span></button>
          <button type="button" className="speed" aria-label={`Playback speed: ${speedLabel(st.speed)}`} aria-expanded={panel === 'speed'} data-opens="speed" onClick={() => toggle('speed')}>{speedLabel(st.speed)}</button>
          <button type="button" className="icon-btn worded" aria-label="Loop this step" title="Loop this step (R)" aria-pressed={st.loopStep} onClick={() => stage?.setLoopStep(!st.loopStep)}><ILoop size={20} /><span aria-hidden="true">Loop</span></button>
          {!head && optionsButton('icon-btn')}
        </div>
        </>}
        {docked && panels}
      </div>
      </div>

      {!compact && nSteps > 1 && (
        <div className="player-steps">
          <div className="steps-list">
            {demo.steps.map((s, i) => (
              <button type="button" key={i} aria-current={i === st.step ? 'step' : undefined} onClick={() => stage?.gotoStep(i, true)}>
                <span className="step-n">{two(i + 1)}</span>
                <span>{s.title}</span>
              </button>
            ))}
          </div>
          {step?.details && step.details.length > 0 && <ul className="prose small muted" style={{ marginTop: 10 }}>{step.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}

      {options && (
        <OptionsSheet demo={demo} study={known && (
            <div className="stack tight">
              <span className="label">Study</span>
              <div className="row wrap">
                <button type="button" className="btn sm" onClick={() => { stage?.pause(); setOptions(false); setMoment({ demoId: demo.id, step: st.step, time: Math.round(st.time * 10) / 10 }); }}>
                  <IBookmark size={18} />Bookmark or ask about this moment
                </button>
              </div>
              {marks.length > 0 && (
                <div className="list" role="group" aria-label="Your moments in this movement">
                  {marks.map((n) => (
                    <button key={n.id} type="button" className="item" onClick={() => { setOptions(false); stage?.pause(); if (n.moment!.time !== undefined) stage?.seek(n.moment!.time); else stage?.gotoStep(n.moment!.step, true); }}>
                      <span className="grow"><span className="item-t" style={{ display: 'block' }}>{n.text || demo.steps[n.moment!.step]?.title || 'Bookmark'}</span><span className="item-s">Step {n.moment!.step + 1}{n.status === 'done' ? ' · done' : ''}</span></span>
                      <IPlay size={18} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )} show={show} cutaway={prefs.cutaway} visual={prefs.visual} onVisual={(visual) => keep({ visual })} mirror={st.mirror} canFullScreen={canFull}
          onClose={() => setOptions(false)} onShow={setShow} onCutaway={(cutaway) => keep({ cutaway })} onMirror={(m) => stage?.setMirror(m)}
          onReplay={() => { setOptions(false); stage?.seek(0); stage?.play(); }}
          onViews={() => { setOptions(false); setPanel('camera'); }}
          onFullScreen={() => { setOptions(false); fullscreen(); }}
          scene={scene?.(() => setOptions(false))} />
      )}
      {moment && <Suspense fallback={null}><AddNoteSheet kind="bookmark" context={{ moment }} onClose={() => setMoment(null)} /></Suspense>}
    </div>
    </>
  );
}
