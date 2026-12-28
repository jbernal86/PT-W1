// What the 3D player discloses on request: the camera views, the speed, the steps with their detail, and the options.
// Presentation only; DemoPlayer (StageView.tsx) holds the state and talks to the stage.
import { useState, type ReactNode } from 'react';
import type { ViewId } from '../engine/stage';
import type { TechniqueDemo } from '../engine/demo';
import { VISUAL_HINTS, VISUAL_LABELS, VISUAL_MODES, type VisualMode } from '../engine/looks';
import { IArrow, ICamera, IChevron, IClose, IFull, IGrip, ILayers, IMirror, IReplay, ITarget, IUser } from './icons';
import { Seg, Sheet } from './kit';

export const SPEEDS = [0.25, 0.5, 0.75, 1];
export const speedLabel = (s: number) => (s === 1 ? '1×' : `${s}×`);

export interface Shown { arrows: boolean; grips: boolean; highlights: boolean; skeleton: boolean; fadeA: boolean; fadeB: boolean }

/**
 * A panel over the bottom of the 3D view, so the scene stays in sight while something is chosen. `docked`: over the
 * caption and timeline instead, without a title row (its own contents carry the close button), so the scene stays whole.
 */
export function Pop({ title, onClose, docked, children }: { title: string; onClose: () => void; docked?: boolean; children: ReactNode }) {
  return (
    <div className={`hud player-pop${docked ? ' docked' : ''}`} role="group" aria-label={title}>
      {!docked && (
        <div className="player-pop-h">
          <span className="label">{title}</span>
          <button type="button" className="icon-btn" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><IClose size={20} /></button>
        </div>
      )}
      {children}
    </div>
  );
}

/** The views, most useful first. Attacker and defender are the athletes' own eyes. */
export function views(demo: TechniqueDemo): { main: { id: ViewId; label: string }[]; more: { id: ViewId; label: string }[] } {
  const tech = demo.kind === 'technique';
  const pov: { id: ViewId; label: string }[] = [{ id: 'povA', label: tech ? 'Attacker' : 'POV one' }, { id: 'povB', label: tech ? 'Defender' : 'POV two' }];
  return {
    main: [
      { id: 'best', label: 'Best angle' }, { id: 'top', label: 'Overhead' }, { id: 'left', label: 'Side' }, { id: 'right', label: 'Opposite side' },
      ...(demo.solo ? pov.slice(0, 1) : pov), { id: 'grip', label: 'Grip close-up' },
    ],
    more: [{ id: 'iso', label: '3/4' }, { id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }, { id: 'low', label: 'Mat level' }],
  };
}

export function CameraPanel({ demo, view, free, follow, onView, onFree, onFollow, onReset, onClose }: {
  demo: TechniqueDemo; view: ViewId; free: boolean; follow: boolean;
  onView: (v: ViewId) => void; onFree: () => void; onFollow: (on: boolean) => void; onReset: () => void;
  /** given when the panel has no title row of its own */
  onClose?: () => void;
}) {
  const v = views(demo);
  const [more, setMore] = useState(() => v.more.some((c) => c.id === view));
  const chip = (c: { id: ViewId; label: string }) => (
    <button key={c.id} type="button" className="chip" aria-pressed={!free && view === c.id} onClick={() => onView(c.id)}>{c.label}</button>
  );
  return (
    <>
      <div className="cam-grid" role="group" aria-label="Camera angle">
        {v.main.map(chip)}
        <button type="button" className="chip" aria-pressed={free} onClick={onFree} title="The camera stays where you put it">Free</button>
        <button type="button" className="chip" aria-pressed={follow} onClick={() => onFollow(!follow)} title="Move the camera with each step">Auto camera</button>
        <button type="button" className="chip" onClick={onReset}>Reset view</button>
        <button type="button" className="chip" aria-expanded={more} onClick={() => setMore(!more)} title="Three-quarter, front, back and mat level">{more ? 'Fewer' : 'More'}</button>
        {onClose && <button type="button" className="chip cam-close" aria-label="Close camera" onClick={onClose}><IClose size={20} /></button>}
      </div>
      {more && <div className="cam-grid" role="group" aria-label="More camera angles">{v.more.map(chip)}</div>}
      {!onClose && <span className="tiny dim">Drag to turn · pinch to zoom · double-tap to reset</span>}
    </>
  );
}

export function SpeedPanel({ speed, onSpeed }: { speed: number; onSpeed: (s: number) => void }) {
  return (
    <div className="seg player-speed" role="group" aria-label="Playback speed">
      {SPEEDS.map((s) => <button key={s} type="button" aria-pressed={speed === s} onClick={() => onSpeed(s)}>{speedLabel(s)}</button>)}
    </div>
  );
}

export function StepsPanel({ demo, step, mistakes, onStep }: { demo: TechniqueDemo; step: number; mistakes?: string[]; onStep: (i: number) => void }) {
  return (
    <>
      <div className="steps-list">
        {demo.steps.map((s, i) => (
          <button key={i} type="button" aria-current={i === step ? 'step' : undefined} onClick={() => onStep(i)}>
            <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
            <span>{s.title}{i === step && [s.cue, ...(s.details ?? [])].map((d, k) => <span key={k} className="small muted" style={{ display: 'block', marginTop: 4 }}>{d}</span>)}</span>
          </button>
        ))}
      </div>
      {mistakes && mistakes.length > 0 && (
        <div className="stack tight">
          <span className="label">Common mistakes</span>
          <ul className="prose bad small">{mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
      )}
    </>
  );
}

export function OptionsSheet({ demo, study, show, cutaway, visual, onVisual, mirror, canFullScreen, onClose, onShow, onCutaway, onMirror, onReplay, onViews, onFullScreen, scene }: {
  demo: TechniqueDemo;
  /** notes on the moment being watched (nothing for a movement that is not in the library) */
  study?: ReactNode;
  show: Shown; cutaway: boolean; visual: VisualMode; onVisual: (v: VisualMode) => void; mirror: boolean; canFullScreen: boolean;
  onClose: () => void; onShow: (s: Shown) => void; onCutaway: (on: boolean) => void; onMirror: (on: boolean) => void;
  onReplay: () => void; onViews: () => void; onFullScreen: () => void;
  /** what the screen adds about the scene (Lab: room, graphics, athletes) */
  scene?: ReactNode;
}) {
  const toggle = (key: keyof Shown, label: string, icon?: ReactNode) => (
    <button type="button" className="chip" aria-pressed={show[key]} onClick={() => onShow({ ...show, [key]: !show[key] })}>{icon}{label}</button>
  );
  return (
    <Sheet title="Player options" onClose={onClose}>
      <div className="player-opts">
        {study}
        <div className="stack tight">
          <span className="label">View</span>
          <div className="row wrap">
            <button type="button" className="btn sm" onClick={onViews}><ICamera size={18} />Camera views<IChevron size={16} /></button>
            <button type="button" className="chip" aria-pressed={mirror} aria-label="Mirror left and right" onClick={() => onMirror(!mirror)}><IMirror size={18} />Mirror</button>
            {canFullScreen && <button type="button" className="chip" onClick={onFullScreen}><IFull size={18} />Full screen</button>}
          </div>
        </div>
        <div className="stack tight">
          <span className="label">Athletes drawn as</span>
          <Seg label="Athletes drawn as" value={visual} onChange={onVisual} options={VISUAL_MODES.map((m) => ({ value: m, label: VISUAL_LABELS[m] }))} />
          <span className="tiny muted">{VISUAL_HINTS[visual]}</span>
        </div>
        <div className="stack tight">
          <span className="label">On the athletes</span>
          <div className="chips" role="group" aria-label="Show">
            {toggle('highlights', 'Highlights', <ITarget size={16} />)}
            {toggle('grips', 'Grips', <IGrip size={16} />)}
            {toggle('arrows', 'Arrows', <IArrow size={16} />)}
            {toggle('skeleton', 'Skeleton', <IUser size={16} />)}
          </div>
        </div>
        <div className="stack tight">
          <span className="label">See through</span>
          <div className="chips" role="group" aria-label="See through an athlete">
            {toggle('fadeA', demo.roles.A || 'Athlete one')}
            {!demo.solo && toggle('fadeB', demo.roles.B || 'Athlete two')}
            {!demo.solo && <button type="button" className="chip" aria-pressed={cutaway} onClick={() => onCutaway(!cutaway)}><ILayers size={16} />Whoever blocks the view</button>}
          </div>
        </div>
        <div className="stack tight">
          <span className="label">Playback</span>
          <div className="row wrap"><button type="button" className="btn sm" onClick={onReplay}><IReplay size={18} />Replay from the start</button></div>
        </div>
        {scene}
      </div>
    </Sheet>
  );
}
