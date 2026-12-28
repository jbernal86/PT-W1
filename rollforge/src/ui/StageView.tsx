// React bindings for the 3D stage: a bare viewport (StageView) and the full instructional player (DemoPlayer).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stage, detectQuality, type PlaybackState, type Quality } from '../engine/stage';
import type { AthleteLook } from '../engine/athlete';
import type { EnvironmentId } from '../engine/environments';
import { prepareClips } from '../engine/clips';
import { ALL_DEMOS } from '../demos';
import type { CameraPreset, TechniqueDemo } from '../engine/demo';
import type { PairPose } from '../engine/pose';
import { IArrow, ICamera, IClose, IDown, IEye, IFrameB, IFrameF, IFull, IGrip, ILoop, IMirror, IPause, IPlay, IReplay, IStepB, IStepF, ITarget } from './icons';
import { Loader } from './kit';
import { layoutLabels, type Box } from './labelLayout';
import { playerHasKeys, playerKey } from './playerKeys';

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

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
        environment: p.environment, lookA: p.lookA, lookB: p.lookB, interactive: p.interactive, solo: p.solo,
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
      {!ready && !failed && <div style={{ position: 'absolute', inset: 0 }}><Loader label="Forging athletes" /></div>}
      {failed && (p.fallback ?? <div className="vp-failed"><p className="muted small">{failed}</p></div>)}
      {p.children}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------

const SPEEDS = [0.25, 0.5, 0.75, 1];
const CAMS: { id: CameraPreset; label: string }[] = [
  { id: 'iso', label: '3/4' }, { id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }, { id: 'left', label: 'Left' }, { id: 'right', label: 'Right' },
  { id: 'top', label: 'Overhead' }, { id: 'low', label: 'Mat level' }, { id: 'povA', label: 'POV one' }, { id: 'povB', label: 'POV two' },
];
type Pop = 'none' | 'camera' | 'view' | 'steps';
const POP_TITLE: Record<Exclude<Pop, 'none'>, string> = { camera: 'Camera', view: 'Show and fade', steps: 'Steps' };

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
}

/**
 * Instructional player. Top to bottom: 3D viewport (role tags and the draft tag only), step caption, scrubber, one row of
 * transport, one row of tools (speed, mirror, camera, view, fullscreen). Camera, view and step menus open over the bottom
 * of the viewport so the scene stays visible while you change them.
 */
export function DemoPlayer({ demo, lookA, lookB, environment, quality, height, autoplay, onStage, compact, mirror = false, fit }: DemoPlayerProps) {
  const [stage, setStage] = useState<Stage | null>(null);
  const [st, setSt] = useState<PlaybackState>({ time: 0, duration: 1, playing: false, speed: 1, step: 0, loopStep: false, mirror: false, planning: false });
  const [cam, setCam] = useState<CameraPreset>(demo.camera ?? 'iso');
  const [pop, setPop] = useState<Pop>('none');
  const [autoCam, setAutoCam] = useState(true);
  const [show, setShow] = useState({ arrows: true, grips: true, highlights: true, fadeA: false, fadeB: false });
  const wrap = useRef<HTMLDivElement>(null);
  const scrub = useRef<HTMLDivElement>(null);
  const lastStep = useRef(-1);

  const handleStage = useCallback((s: Stage | null) => { if (s) { s.checkedOnly = true; s.refreshPose(); } setStage(s); onStage?.(s); }, [onStage]);

  // follow the authored camera per step
  useEffect(() => {
    if (!stage) return;
    if (st.step !== lastStep.current) {
      lastStep.current = st.step;
      const c = demo.steps[st.step]?.camera;
      if (autoCam && c) { stage.setCamera(c, true); setCam(c); }
    }
  }, [st.step, stage, demo, autoCam]);
  useEffect(() => { lastStep.current = -1; }, [demo]);
  useEffect(() => { if (stage && stage.mirror !== mirror) stage.setMirror(mirror); }, [stage, demo.id, mirror]);

  useEffect(() => {
    if (!stage) return;
    stage.showArrows = show.arrows; stage.showGrips = show.grips; stage.showHighlights = show.highlights;
    stage.A.setFaded(show.fadeA); stage.B.setFaded(show.fadeB);
    stage.refreshVisuals();
  }, [show, stage]);

  // once this movement is ready, get the other techniques ready in the background
  useEffect(() => {
    if (!stage || st.planning) return;
    let stop = () => {};
    const t = window.setTimeout(() => { stop = prepareClips(ALL_DEMOS.filter((d) => d !== demo && d.keys.length > 1), { bodyA: stage.A.look.body, bodyB: stage.B.look.body }); }, 2500);
    return () => { window.clearTimeout(t); stop(); };
  }, [stage, st.planning, demo, lookA, lookB]);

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
      else setPop('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage]);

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
  const segs = useMemo(() => demo.steps.map((s) => ({ from: s.from, to: s.to, w: s.to - s.from })), [demo]);
  const toggle = (p: Exclude<Pop, 'none'>) => setPop(pop === p ? 'none' : p);
  const fullscreen = () => {
    const el = wrap.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => {});
  };
  const two = (n: number) => String(n).padStart(2, '0');
  const vpStyle = height ? ({ '--vp-h': height } as React.CSSProperties) : undefined;

  return (
    <div ref={wrap} className={`player${fit ? ' fit' : ''}`} tabIndex={-1}>{/* a click on the scene puts focus here, so its keys work */}
      <StageView demo={demo} lookA={lookA} lookB={lookB} environment={environment} quality={quality} autoplay={autoplay} onStage={handleStage} onState={setSt} className="player-vp" style={vpStyle}>
        <div className="hud player-roles" aria-label="Athletes">
          <span className="tag lead">{demo.roles.A || 'Athlete one'}</span>
          {!demo.solo && <span className="tag">{demo.roles.B || 'Athlete two'}</span>}
        </div>
        {st.planning && <div className="hud player-plan" role="status"><span className="tag lead">Working out the movement</span></div>}
        {demo.review === 'draft' && (
          <div className="hud player-draft"><span className="tag draft" title="Animation made by the ROLLFORGE team. Not yet checked by a qualified instructor.">Draft animation</span></div>
        )}
        {pop !== 'none' && (
          <div className="hud player-pop" role="group" aria-label={POP_TITLE[pop]}>
            <div className="player-pop-h">
              <span className="label">{POP_TITLE[pop]}</span>
              <button className="icon-btn" aria-label={`Close ${POP_TITLE[pop].toLowerCase()}`} onClick={() => setPop('none')}><IClose size={20} /></button>
            </div>
            {pop === 'camera' && (
              <>
                <div className="chips scroll" role="group" aria-label="Camera angle">
                  <button className="chip" aria-pressed={autoCam} onClick={() => setAutoCam(!autoCam)} title="Move the camera to the best angle for each step">Follow steps</button>
                  <i className="sep" aria-hidden="true" />
                  {CAMS.filter((c) => !(demo.solo && c.id === 'povB')).map((c) => (
                    <button key={c.id} className="chip" aria-pressed={cam === c.id} onClick={() => { setCam(c.id); stage?.setCamera(c.id, true); }}>{c.label}</button>
                  ))}
                </div>
                <span className="tiny dim">Drag to rotate · pinch to zoom · two fingers to pan</span>
              </>
            )}
            {pop === 'view' && (
              <>
                <div className="chips scroll" role="group" aria-label="Show">
                  <button className="chip" aria-pressed={show.arrows} onClick={() => setShow({ ...show, arrows: !show.arrows })}><IArrow size={16} />Arrows</button>
                  <button className="chip" aria-pressed={show.grips} onClick={() => setShow({ ...show, grips: !show.grips })}><IGrip size={16} />Grips</button>
                  <button className="chip" aria-pressed={show.highlights} onClick={() => setShow({ ...show, highlights: !show.highlights })}><ITarget size={16} />Limbs</button>
                </div>
                <div className="chips scroll" role="group" aria-label="Fade an athlete to see through">
                  <span className="label" style={{ alignSelf: 'center', marginRight: 4, flex: 'none' }}>Fade</span>
                  <button className="chip" aria-pressed={show.fadeA} onClick={() => setShow({ ...show, fadeA: !show.fadeA })}>{demo.roles.A || 'Athlete one'}</button>
                  {!demo.solo && <button className="chip" aria-pressed={show.fadeB} onClick={() => setShow({ ...show, fadeB: !show.fadeB })}>{demo.roles.B || 'Athlete two'}</button>}
                </div>
              </>
            )}
            {pop === 'steps' && (
              <div className="steps-list">
                {demo.steps.map((s, i) => (
                  <button key={i} aria-current={i === st.step ? 'step' : undefined} onClick={() => { stage?.gotoStep(i, true); setPop('none'); }}>
                    <span className="step-n">{two(i + 1)}</span>
                    <span>{s.title}{i === st.step && s.details?.map((d, k) => <span key={k} className="small muted" style={{ display: 'block', marginTop: 4 }}>{d}</span>)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </StageView>

      {step && (
        <div className="player-cap">
          <button className="cap-step" aria-expanded={pop === 'steps'} title="Show all steps" onClick={() => toggle('steps')} disabled={nSteps < 2}>
            <span className="step-n">{two(st.step + 1)}<span className="dim"> / {two(nSteps)}</span></span>
            <span className="cap-title">{step.title}</span>
            {nSteps > 1 && <IDown size={16} />}
          </button>
          <div className="step-card" aria-live="polite" style={{ border: 0, padding: 0 }}>
            <span className="sr-only">Step {st.step + 1} of {nSteps}: {step.title}. </span>
            <p className="cue">{step.cue}</p>
          </div>
        </div>
      )}

      <div className="player-bar">
        <div className="scrub" ref={scrub} onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); onScrub(e); }} onPointerMove={(e) => e.buttons && onScrub(e)} onKeyDown={onScrubKey}
          role="slider" aria-label="Timeline" aria-valuemin={0} aria-valuemax={Math.round(st.duration * 10) / 10} aria-valuenow={Math.round(st.time * 10) / 10} aria-valuetext={`${st.time.toFixed(1)} of ${st.duration.toFixed(1)} seconds`} tabIndex={0}>
          {segs.map((s, i) => (
            <div key={i} className={`segm${i === st.step ? ' on' : ''}`} style={{ flexGrow: s.w }}>
              <i style={{ width: `${Math.max(0, Math.min(1, (st.time - s.from) / s.w)) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="transport" role="group" aria-label="Playback">
          <button className="icon-btn" aria-label="Previous step" disabled={nSteps < 2} onClick={() => stage?.gotoStep(Math.max(0, st.step - 1))}><IStepB /></button>
          <button className="icon-btn" aria-label="Previous frame" onClick={() => stage?.frame(-1)}><IFrameB /></button>
          <button className="play" aria-label={st.playing ? 'Pause' : 'Play'} onClick={() => stage?.toggle()}>{st.playing ? <IPause /> : <IPlay />}</button>
          <button className="icon-btn" aria-label="Next frame" onClick={() => stage?.frame(1)}><IFrameF /></button>
          <button className="icon-btn" aria-label="Next step" disabled={nSteps < 2} onClick={() => stage?.gotoStep(Math.min(nSteps - 1, st.step + 1))}><IStepF /></button>
          <button className="icon-btn" aria-label="Replay from the start" onClick={() => { stage?.seek(0); stage?.play(); }}><IReplay /></button>
          <button className="icon-btn" aria-label="Loop this step" title="Loop this step (R)" aria-pressed={st.loopStep} onClick={() => stage?.setLoopStep(!st.loopStep)}><ILoop /></button>
        </div>
        <div className="tools">
          <div className="seg sm" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => <button key={s} aria-pressed={st.speed === s} onClick={() => stage?.setSpeed(s)}>{s === 1 ? '1×' : s}</button>)}
          </div>
          <div className="tools-r">
            <button className="tool" aria-label="Mirror left and right" aria-pressed={st.mirror} onClick={() => stage?.setMirror(!st.mirror)}><IMirror size={20} /><span aria-hidden="true">Mirror</span></button>
            <button className="tool" aria-label="Camera angles" aria-expanded={pop === 'camera'} onClick={() => toggle('camera')}><ICamera size={20} /><span aria-hidden="true">Camera</span></button>
            <button className="tool" aria-label="View options" aria-expanded={pop === 'view'} onClick={() => toggle('view')}><IEye size={20} /><span aria-hidden="true">View</span></button>
            <button className="tool" aria-label="Full screen" onClick={fullscreen}><IFull size={20} /><span aria-hidden="true">Full</span></button>
          </div>
        </div>
      </div>

      {!compact && nSteps > 1 && (
        <div className="player-steps">
          <div className="steps-list">
            {demo.steps.map((s, i) => (
              <button key={i} aria-current={i === st.step ? 'step' : undefined} onClick={() => stage?.gotoStep(i, true)}>
                <span className="step-n">{two(i + 1)}</span>
                <span>{s.title}</span>
              </button>
            ))}
          </div>
          {step?.details && step.details.length > 0 && <ul className="prose small muted" style={{ marginTop: 10 }}>{step.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
