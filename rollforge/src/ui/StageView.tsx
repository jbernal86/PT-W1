// React bindings for the 3D stage: a bare viewport (StageView) and the full instructional player (DemoPlayer).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stage, detectQuality, type PlaybackState, type Quality } from '../engine/stage';
import type { AthleteLook } from '../engine/athlete';
import type { EnvironmentId } from '../engine/environments';
import type { CameraPreset, TechniqueDemo } from '../engine/demo';
import type { PairPose } from '../engine/pose';
import { IArrow, ICamera, IEye, IFull, IGrip, ILoop, IMirror, IPause, IPlay, IReplay, ISpeed, IStepB, IStepF, ITarget } from './icons';
import { Loader } from './kit';

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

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
    if (!webglAvailable()) { setFailed('This device or browser cannot start WebGL, so the 3D view is unavailable. The written steps below still work.'); return; }
    let stage: Stage;
    try {
      stage = new Stage(host.current, {
        quality: !p.quality || p.quality === 'auto' ? detectQuality() : p.quality,
        environment: p.environment, lookA: p.lookA, lookB: p.lookB, interactive: p.interactive, solo: p.solo,
      });
    } catch (e) {
      setFailed('The 3D view could not start on this device.');
      console.error(e);
      return;
    }
    stageRef.current = stage;
    (window as unknown as { __stage?: Stage }).__stage = stage;
    stage.onChange = (s) => cb.current.onState?.(s);
    stage.onFrame = () => {
      const el = labelHost.current;
      if (!el) return;
      const ls = cb.current.labels === false ? [] : stage.labels;
      while (el.children.length < ls.length) el.appendChild(document.createElement('div'));
      while (el.children.length > ls.length) el.lastChild!.remove();
      ls.forEach((l, i) => {
        const d = el.children[i] as HTMLDivElement;
        const pr = stage.project(l.pos);
        d.className = `vp-label ${l.kind}`;
        if (d.textContent !== l.text) d.textContent = l.text;
        d.style.left = pr.x + 'px';
        d.style.top = pr.y + 'px';
        d.style.display = pr.visible ? '' : 'none';
      });
    };
    let alive = true;
    stage.ready.then(() => { if (alive) { setReady(true); stage.invalidate(); } });
    cb.current.onStage?.(stage);
    const onVis = () => { if (document.hidden) stage.pause(); };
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
    if (p.demo) s.loadDemo(p.demo, { autoplay: p.autoplay });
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
      {failed && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24 }}><p className="muted small" style={{ maxWidth: 320, textAlign: 'center' }}>{failed}</p></div>}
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

export interface DemoPlayerProps {
  demo: TechniqueDemo;
  lookA?: AthleteLook;
  lookB?: AthleteLook;
  environment?: EnvironmentId;
  quality?: Quality | 'auto';
  /** viewport height CSS value */
  height?: string;
  autoplay?: boolean;
  onStage?: (s: Stage | null) => void;
  /** hide the step list (compact embed) */
  compact?: boolean;
  /** start mirrored (demos are authored right-sided; left-dominant athletes see the other side by default) */
  mirror?: boolean;
}

export function DemoPlayer({ demo, lookA, lookB, environment, quality, height = 'min(54dvh, 560px)', autoplay, onStage, compact, mirror = false }: DemoPlayerProps) {
  const [stage, setStage] = useState<Stage | null>(null);
  const [st, setSt] = useState<PlaybackState>({ time: 0, duration: 1, playing: false, speed: 1, step: 0, loopStep: false, mirror: false });
  const [cam, setCam] = useState<CameraPreset>(demo.camera ?? 'iso');
  const [panel, setPanel] = useState<'none' | 'camera' | 'view'>('none');
  const [autoCam, setAutoCam] = useState(true);
  const [show, setShow] = useState({ arrows: true, grips: true, highlights: true, fadeA: false, fadeB: false });
  const wrap = useRef<HTMLDivElement>(null);
  const scrub = useRef<HTMLDivElement>(null);
  const lastStep = useRef(-1);

  const handleStage = useCallback((s: Stage | null) => { setStage(s); onStage?.(s); }, [onStage]);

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

  // keyboard: space, arrows, [ ], m, l
  useEffect(() => {
    if (!stage) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === ' ') { e.preventDefault(); stage.toggle(); }
      else if (e.key === 'ArrowRight') stage.frame(1);
      else if (e.key === 'ArrowLeft') stage.frame(-1);
      else if (e.key === ']') stage.gotoStep(stage.state.step + 1);
      else if (e.key === '[') stage.gotoStep(stage.state.step - 1);
      else if (e.key === 'm') stage.setMirror(!stage.mirror);
      else if (e.key === 'l') stage.setLoopStep(!stage.loopStep);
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

  const step = demo.steps[st.step];
  const segs = useMemo(() => demo.steps.map((s) => ({ from: s.from, to: s.to, w: s.to - s.from })), [demo]);
  const fullscreen = () => {
    const el = wrap.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => {});
  };

  return (
    <div ref={wrap} className="player" style={{ background: 'var(--ob-0)', display: 'flex', flexDirection: 'column' }}>
      <StageView demo={demo} lookA={lookA} lookB={lookB} environment={environment} quality={quality} autoplay={autoplay} onStage={handleStage} onState={setSt} style={{ height, flex: '1 1 auto', minHeight: 260 }}>
        <div className="hud" style={{ left: 10, top: 10, display: 'flex', gap: 6, flexWrap: 'wrap', maxWidth: '70%' }}>
          <span className="tag solid">{demo.roles.A || 'Athlete one'}</span>
          {!demo.solo && <span className="tag" style={{ background: 'rgba(7,8,10,.7)' }}>{demo.roles.B}</span>}
          {demo.review === 'draft' && <span className="tag draft" style={{ background: 'rgba(7,8,10,.7)' }} title="Animation authored by the development team. Not yet checked by a qualified instructor.">Draft animation</span>}
        </div>
        <div className="hud" style={{ right: 6, top: 6, display: 'flex', flexDirection: 'column', gap: 2, background: 'rgba(7,8,10,.55)' }}>
          <button className="icon-btn" aria-label="Camera angles" aria-pressed={panel === 'camera'} onClick={() => setPanel(panel === 'camera' ? 'none' : 'camera')}><ICamera /></button>
          <button className="icon-btn" aria-label="View options" aria-pressed={panel === 'view'} onClick={() => setPanel(panel === 'view' ? 'none' : 'view')}><IEye /></button>
          <button className="icon-btn" aria-label="Mirror left and right" aria-pressed={st.mirror} onClick={() => stage?.setMirror(!st.mirror)}><IMirror /></button>
          <button className="icon-btn" aria-label="Fullscreen" onClick={fullscreen}><IFull /></button>
        </div>
        {panel !== 'none' && (
          <div className="hud panel raised" style={{ right: 56, top: 6, width: 208, padding: 10, maxHeight: 'calc(100% - 12px)', overflowY: 'auto' }}>
            {panel === 'camera' ? (
              <div className="stack tight">
                <span className="label">Camera</span>
                <div className="chips">
                  {CAMS.filter((c) => !(demo.solo && c.id === 'povB')).map((c) => (
                    <button key={c.id} className="chip" style={{ minHeight: 32 }} aria-pressed={cam === c.id} onClick={() => { setCam(c.id); stage?.setCamera(c.id, true); }}>{c.label}</button>
                  ))}
                </div>
                <button className="chip" style={{ minHeight: 32 }} aria-pressed={autoCam} onClick={() => setAutoCam(!autoCam)}>Follow steps</button>
                <span className="tiny dim">Drag to rotate · pinch or scroll to zoom · two fingers or right-drag to pan</span>
              </div>
            ) : (
              <div className="stack tight">
                <span className="label">Show</span>
                <div className="chips">
                  <button className="chip" style={{ minHeight: 32 }} aria-pressed={show.arrows} onClick={() => setShow({ ...show, arrows: !show.arrows })}><IArrow size={16} />Arrows</button>
                  <button className="chip" style={{ minHeight: 32 }} aria-pressed={show.grips} onClick={() => setShow({ ...show, grips: !show.grips })}><IGrip size={16} />Grips</button>
                  <button className="chip" style={{ minHeight: 32 }} aria-pressed={show.highlights} onClick={() => setShow({ ...show, highlights: !show.highlights })}><ITarget size={16} />Limbs</button>
                </div>
                <span className="label">Fade</span>
                <div className="chips">
                  <button className="chip" style={{ minHeight: 32 }} aria-pressed={show.fadeA} onClick={() => setShow({ ...show, fadeA: !show.fadeA })}>Athlete one</button>
                  {!demo.solo && <button className="chip" style={{ minHeight: 32 }} aria-pressed={show.fadeB} onClick={() => setShow({ ...show, fadeB: !show.fadeB })}>Athlete two</button>}
                </div>
              </div>
            )}
          </div>
        )}
      </StageView>

      <div style={{ padding: '6px 14px 10px', borderTop: '1px solid var(--line)', background: 'var(--ob-1)' }}>
        <div className="scrub" ref={scrub} onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); onScrub(e); }} onPointerMove={(e) => e.buttons && onScrub(e)}
          role="slider" aria-label="Timeline" aria-valuemin={0} aria-valuemax={Math.round(st.duration * 10) / 10} aria-valuenow={Math.round(st.time * 10) / 10} tabIndex={0}>
          {segs.map((s, i) => (
            <div key={i} className={`segm${i === st.step ? ' on' : ''}`} style={{ flexGrow: s.w }}>
              <i style={{ width: `${Math.max(0, Math.min(1, (st.time - s.from) / s.w)) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="row between wrap" style={{ gap: 6, rowGap: 8 }}>
          <div className="transport">
            <button className="icon-btn" aria-label="Previous frame" onClick={() => stage?.frame(-1)}><IStepB /></button>
            <button className="play" aria-label={st.playing ? 'Pause' : 'Play'} onClick={() => stage?.toggle()}>{st.playing ? <IPause /> : <IPlay />}</button>
            <button className="icon-btn" aria-label="Next frame" onClick={() => stage?.frame(1)}><IStepF /></button>
            <button className="icon-btn" aria-label="Replay from the start" onClick={() => { stage?.seek(0); stage?.play(); }}><IReplay /></button>
            <button className="icon-btn" aria-label="Loop this step" aria-pressed={st.loopStep} onClick={() => stage?.setLoopStep(!st.loopStep)}><ILoop /></button>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <ISpeed size={18} style={{ color: 'var(--text-3)' }} />
            <div className="seg sm" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => <button key={s} aria-pressed={st.speed === s} onClick={() => stage?.setSpeed(s)} style={{ minWidth: 40, padding: '0 6px' }}>{s === 1 ? '1×' : s}</button>)}
            </div>
          </div>
        </div>
      </div>

      {step && (
        <div style={{ padding: '14px 16px', background: 'var(--ob-1)' }}>
          <div className="step-card" aria-live="polite">
            <div className="row" style={{ gap: 8, marginBottom: 4 }}>
              <span className="step-n">{String(st.step + 1).padStart(2, '0')}<span className="dim"> / {String(demo.steps.length).padStart(2, '0')}</span></span>
              <span className="cond" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>{step.title}</span>
            </div>
            <p className="cue">{step.cue}</p>
            {step.details && step.details.length > 0 && (
              <ul className="prose small muted" style={{ marginTop: 8 }}>{step.details.map((d, i) => <li key={i}>{d}</li>)}</ul>
            )}
          </div>
          {!compact && demo.steps.length > 1 && (
            <div className="steps-list" style={{ marginTop: 12 }}>
              {demo.steps.map((s, i) => (
                <button key={i} aria-current={i === st.step ? 'step' : undefined} onClick={() => stage?.gotoStep(i, true)}>
                  <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
                  <span>{s.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
