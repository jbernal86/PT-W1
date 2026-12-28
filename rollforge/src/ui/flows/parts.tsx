// Pieces shared by the setup, settings, training and progress flows that the kit does not have: the step indicator, an
// expandable notice and the framed athlete preview. Page header, action bar and collapsible sections come from ui/kit.
// Styling: src/styles/flows.css (fl- classes).
import { lazy, Suspense, useCallback, useEffect, useRef, type ReactNode } from 'react';
import type { Stage } from '../../engine/stage';
import type { AthleteLook } from '../../engine/athlete';
import type { EnvironmentId } from '../../engine/environments';
import type { TechniqueDemo } from '../../engine/demo';
import { AVATAR_IDLE } from '../../demos/idle';
import { webglAvailable } from '../webgl';
import { Loader } from '../kit';
import type { VisualMode } from '../../engine/looks';
import { IDown } from '../icons';
import '../../styles/flows.css';

// the 3D engine is the largest thing the app downloads: the words around the athlete must not wait for it
const StageView = lazy(() => import('../StageView').then((m) => ({ default: m.StageView })));

export function StepDots({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className="fl-steps" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < step ? 'on' : undefined} />)}
    </div>
  );
}

/** A notice that shows its headline and keeps the full text one tap away. */
export function Notice({ icon, summary, children, tone, defaultOpen }: { icon?: ReactNode; summary: ReactNode; children: ReactNode; tone?: 'warn'; defaultOpen?: boolean }) {
  return (
    <details className={`fl-notice${tone ? ' ' + tone : ''}`} open={defaultOpen}>
      <summary>{icon}<span className="grow">{summary}</span><IDown className="fl-chev" size={16} /></summary>
      <div className="fl-notice-b">{children}</div>
    </details>
  );
}

/**
 * The athlete preview used wherever the look is edited. A short, wide strip frames head to knee so the face, top and belt
 * stay readable; a taller box shows the whole athlete. The user can still drag to rotate and pinch to zoom.
 */
export function AthletePreview({ look, lookB, pair, environment, quality, visual, interactive, orbit, aside = 0, children }: {
  look: AthleteLook; lookB?: AthleteLook; pair?: TechniqueDemo | null; environment?: EnvironmentId; quality?: 'auto' | 'low' | 'medium' | 'high'; visual?: VisualMode; interactive?: boolean;
  /** slow automatic rotation. Off by default: while someone is choosing a face, hair or skin tone the athlete should hold still. */
  orbit?: boolean;
  /** moves the athlete to the right by this share of the width, to leave the left for something laid over the picture */
  aside?: number; children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const height = look.body.height;
  const solo = !pair;

  const frame = useCallback(() => {
    const s = stage.current, el = host.current;
    if (!s || !el) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 10 || h < 10) return;
    if (aside) s.camera.setViewOffset(w, h, -aside * w, 0, w, h); else if (s.camera.view) s.camera.clearViewOffset();
    const aspect = w / h;
    if (!solo) {
      // two athletes: a three-quarter view close enough that both fill the frame
      const tan = Math.tan((s.camera.fov * Math.PI) / 360);
      const dist = Math.max(1.0 / tan, 1.05 / (tan * aspect)) * 1.12;
      s.setCameraPose([dist * 0.5, 0.92 + dist * 0.16, dist * 0.85], [0, 0.92, 0]);
      s.invalidate();
      return;
    }
    const lo = aspect > 1.15 ? height * 0.3 : -0.1;
    const hi = height * 1.07;
    const mid = (lo + hi) / 2, half = (hi - lo) / 2;
    const tanV = Math.tan((s.camera.fov * Math.PI) / 360);
    const d = Math.max(half / tanV, 0.52 / (tanV * aspect)) * 1.04;
    s.setCameraPose([0, mid + d * 0.05, d], [0, mid, 0]);
    s.invalidate();
  }, [height, solo, aside]);

  // StageView reads onStage once, at mount: go through a ref so the framing always uses the current height
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const onStage = useCallback((s: Stage | null) => {
    stage.current = s;
    if (s) s.ready.then(() => requestAnimationFrame(() => frameRef.current()));
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(frame);
    const el = host.current;
    if (!el || typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(id);
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); });
    ro.observe(el);
    return () => { cancelAnimationFrame(id); cancelAnimationFrame(raf); ro.disconnect(); };
  }, [frame]);

  // words about the picture ("Drag to rotate") have no place where there is no picture
  const hint = webglAvailable() ? children : null;
  return (
    <div ref={host} style={{ position: 'absolute', inset: 0 }}>
      <Suspense fallback={<div className="viewport"><Loader /></div>}>
      {pair
        ? <StageView key="pair" demo={pair} lookA={look} lookB={lookB} environment={environment} quality={quality} visual={visual} labels={false} orbit={orbit} interactive={interactive} onStage={onStage}>{hint}</StageView>
        : <StageView key="solo" demo={AVATAR_IDLE} solo orbit={orbit} lookA={look} environment={environment} quality={quality} visual={visual} labels={false} interactive={interactive} onStage={onStage}>{hint}</StageView>}
      </Suspense>
    </div>
  );
}
