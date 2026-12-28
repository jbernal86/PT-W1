// SVG canvas for the game tree: pan (drag the background, two fingers), zoom (wheel, pinch, buttons), draggable nodes.
//
// Performance rule: panning, zooming and dragging never re-render React. The viewport transform, the dragged node and
// the edges attached to it are written straight to the DOM inside one animation frame; React state is only updated once,
// when the gesture ends. That keeps a 120+ node plan smooth on a phone.
import { forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import type { GameEdge, GameNode, GameNodeKind } from '../../data/types';
import { CATEGORY_LABEL } from '../../data/types';
import { techniqueById } from '../../data/techniques';
import {
  EDGE_KIND_LABEL, EDGE_KIND_SHORT, NODE_H, NODE_KIND_LABEL, NODE_W, boundsOf, clampZoom, fitViewport, routeEdge,
  type Box, type EdgeRoute, type LayoutDirection, type Point, type Size, type Viewport,
} from '../../logic/gametree';
import { EDGE_FONT, farLines, labelLines, textWidth, useFontEpoch } from './measure';

const HW = NODE_W / 2, HH = NODE_H / 2;

// ------------------------------------------------------------------------------------------------
// Node shapes (also used by the legend and the kind pickers)

export function NodeShape({ kind }: { kind: GameNodeKind }) {
  switch (kind) {
    case 'reaction':
      return <polygon className="gp-shape" points={`${-HW},0 ${-HW + 13},${-HH} ${HW - 13},${-HH} ${HW},0 ${HW - 13},${HH} ${-HW + 13},${HH}`} />;
    case 'goal': {
      const c = 11;
      return <polygon className="gp-shape" points={`${-HW + c},${-HH} ${HW - c},${-HH} ${HW},${-HH + c} ${HW},${HH - c} ${HW - c},${HH} ${-HW + c},${HH} ${-HW},${HH - c} ${-HW},${-HH + c}`} />;
    }
    case 'note':
      return (
        <>
          <path className="gp-shape" d={`M${-HW} ${-HH}H${HW - 14}L${HW} ${-HH + 14}V${HH}H${-HW}Z`} />
          <path className="gp-fold" d={`M${HW - 14} ${-HH}V${-HH + 14}H${HW}`} />
        </>
      );
    case 'technique':
      return (
        <>
          <rect className="gp-shape" x={-HW} y={-HH} width={NODE_W} height={NODE_H} />
          <rect className="gp-bar-l" x={-HW} y={-HH} width={4} height={NODE_H} />
        </>
      );
    default:
      return <rect className="gp-shape" x={-HW} y={-HH} width={NODE_W} height={NODE_H} />;
  }
}

/** Small picture of a node kind (legend, pickers). */
export function KindSwatch({ kind, width = 44 }: { kind: GameNodeKind; width?: number }) {
  return (
    <svg className={`gp-swatch gp-node k-${kind}`} width={width} height={(width * 72) / 188} viewBox={`${-HW - 6} ${-HH - 6} ${NODE_W + 12} ${NODE_H + 12}`} aria-hidden="true">
      <NodeShape kind={kind} />
    </svg>
  );
}
/** Small picture of a connection kind. */
export function EdgeSwatch({ kind, width = 44 }: { kind: GameEdge['kind']; width?: number }) {
  return (
    <svg className={`gp-edge k-${kind}`} width={width} height={14} viewBox="0 0 44 14" aria-hidden="true" style={{ cursor: 'default' }}>
      <path className="gp-line" d="M1 7H35" />
      <polygon className="gp-arrow" points="43,7 34,2.5 34,11.5" />
    </svg>
  );
}

export function nodeSub(n: GameNode): string {
  if (n.kind === 'technique' && n.techniqueId) {
    const t = techniqueById(n.techniqueId);
    if (t) return CATEGORY_LABEL[t.category];
  }
  return NODE_KIND_LABEL[n.kind];
}

// ------------------------------------------------------------------------------------------------
// Node and edge views (memoised: a change to one node re-renders that node and its edges only)

interface NodeViewProps {
  node: GameNode;
  selected: boolean;
  source: boolean;
  dim: boolean;
  hidden: number;
  canFold: boolean;
  direction: LayoutDirection;
  epoch: number;
}
const NodeView = memo(function NodeView({ node, selected, source, dim, hidden, canFold, direction }: NodeViewProps) {
  const lines = labelLines(node.label);
  const far = farLines(node.label);
  const sub = nodeSub(node);
  const tx = -HW + (node.kind === 'reaction' ? 19 : 14);
  const badge = hidden > 0 ? `+${hidden}` : '';
  const bw = Math.max(26, 12 + badge.length * 8);
  // the handle hangs just outside the box, on the side the branch grows from, so it never covers the label
  const hx = direction === 'TB' ? 0 : HW + (hidden > 0 ? bw : 22) / 2 + 3, hy = direction === 'TB' ? HH + 14 : 0;
  const cls = `gp-node k-${node.kind}${selected ? ' is-selected' : ''}${source ? ' is-source' : ''}${dim ? ' is-dim' : ''}`;
  return (
    <g
      className={cls} data-node-id={node.id} transform={`translate(${node.x} ${node.y})`} tabIndex={0} role="button" aria-pressed={selected}
      aria-label={`${sub} ${node.label || 'Untitled'}${hidden > 0 ? ` +${hidden} hidden` : ''}`}
    >
      {hidden > 0 && <rect className="gp-stack" x={-HW + 5} y={-HH + 5} width={NODE_W} height={NODE_H} />}
      <NodeShape kind={node.kind} />
      <text className="gp-sub" x={tx} y={-HH + 18}>{sub}</text>{' '}
      <text className="gp-label" x={tx}>
        {lines.map((l, i) => <tspan key={i} x={tx} y={lines.length > 1 ? 5 + i * 17 : 10}>{l}{' '}</tspan>)}
      </text>{' '}
      <text className="gp-far" x={tx}>
        {far.map((l, i) => <tspan key={i} x={tx} y={far.length > 1 ? -3 + i * 23 : 8}>{l}{' '}</tspan>)}
      </text>{' '}
      {hidden > 0 ? (
        <g className="gp-badge" data-handle-id={node.id} transform={`translate(${hx} ${hy})`}>
          <rect className="gp-touch" x={-22} y={-22} width={44} height={44} />
          <rect x={-bw / 2} y={-11} width={bw} height={22} />
          <text y={5}>{badge}</text>
        </g>
      ) : selected && canFold ? (
        <g className="gp-fold-h" data-handle-id={node.id} transform={`translate(${hx} ${hy})`}>
          <rect className="gp-touch" x={-22} y={-22} width={44} height={44} />
          <rect className="box" x={-11} y={-11} width={22} height={22} />
          <path d="M-5 0H5" />
        </g>
      ) : null}
    </g>
  );
});

interface EdgeViewProps {
  edge: GameEdge;
  ax: number; ay: number; bx: number; by: number;
  direction: LayoutDirection;
  selected: boolean;
  dim: boolean;
  epoch: number;
  /** every node on the canvas: a connection steps around the boxes that sit on its direct path */
  obstacles: readonly Point[];
}
const EdgeView = memo(function EdgeView({ edge, ax, ay, bx, by, direction, selected, dim, obstacles }: EdgeViewProps) {
  const r = routeEdge({ x: ax, y: ay }, { x: bx, y: by }, direction, undefined, obstacles);
  const text = (edge.label?.trim() || EDGE_KIND_SHORT[edge.kind]).slice(0, 28);
  const w = text ? Math.ceil(textWidth(text.toUpperCase(), EDGE_FONT)) + 12 : 0;
  return (
    <g className={`gp-edge k-${edge.kind}${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''}`} data-edge-id={edge.id} data-from={edge.from} data-to={edge.to}>
      <title>{EDGE_KIND_LABEL[edge.kind]}{edge.label ? `: ${edge.label}` : ''}</title>
      <path className="gp-hit" d={r.d} />
      <path className="gp-line" d={r.d} />
      <polygon className="gp-arrow" points={r.arrow} />
      {text && (
        <g className="gp-elabel" transform={`translate(${r.lx} ${r.ly})`}>
          <rect x={-w / 2} y={-8.5} width={w} height={17} />
          <text y={3.8}>{text}</text>
        </g>
      )}
    </g>
  );
});

function paintEdge(g: Element, r: EdgeRoute) {
  // child order is fixed by EdgeView: title, hit, line, arrow, label
  const hit = g.children[1], line = g.children[2], arrow = g.children[3], label = g.children[4];
  hit?.setAttribute('d', r.d);
  line?.setAttribute('d', r.d);
  arrow?.setAttribute('points', r.arrow);
  label?.setAttribute('transform', `translate(${r.lx} ${r.ly})`);
}

// ------------------------------------------------------------------------------------------------
// Minimap

const MINI_W = 240, MINI_H = 176;
type MiniApi = (vp: Viewport, size: { w: number; h: number }) => void;

const MiniMap = memo(function MiniMap({ nodes, selected, lit, apiRef, onJump, getView }: {
  nodes: GameNode[]; selected: string | null; lit: Set<string> | null;
  apiRef: React.RefObject<MiniApi | null>; onJump: (p: Point) => void; getView: () => { vp: Viewport; size: { w: number; h: number } };
}) {
  const rectRef = useRef<SVGRectElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const map = useMemo(() => {
    const b: Box = boundsOf(nodes) ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
    const pad = 80;
    const bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2;
    const s = Math.min(MINI_W / bw, MINI_H / bh);
    return { s, ox: (MINI_W - bw * s) / 2 - (b.x0 - pad) * s, oy: (MINI_H - bh * s) / 2 - (b.y0 - pad) * s };
  }, [nodes]);
  useLayoutEffect(() => {
    const api: MiniApi = (vp, size) => {
      const r = rectRef.current;
      if (!r) return;
      r.setAttribute('x', String((-vp.x / vp.k) * map.s + map.ox));
      r.setAttribute('y', String((-vp.y / vp.k) * map.s + map.oy));
      r.setAttribute('width', String(Math.max(4, (size.w / vp.k) * map.s)));
      r.setAttribute('height', String(Math.max(4, (size.h / vp.k) * map.s)));
    };
    apiRef.current = api;
    const v = getView();
    api(v.vp, v.size);
    return () => { apiRef.current = null; };
  }, [map, apiRef, getView]);
  const jump = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onJump({ x: (p.x - map.ox) / map.s, y: (p.y - map.oy) / map.s });
  };
  const w = Math.max(3, NODE_W * map.s), h = Math.max(2, NODE_H * map.s);
  return (
    <svg
      ref={svgRef} className="gp-mini" viewBox={`0 0 ${MINI_W} ${MINI_H}`} role="img" aria-label="Minimap. Drag to move around the plan."
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); jump(e); }}
      onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') jump(e); }}
    >
      {nodes.map((n) => (
        <rect key={n.id} className={`n${n.id === selected ? ' sel' : lit && !lit.has(n.id) ? ' off' : n.kind === 'position' ? ' pos' : ''}`} x={n.x * map.s + map.ox - w / 2} y={n.y * map.s + map.oy - h / 2} width={w} height={h} />
      ))}
      <rect ref={rectRef} className="vp" />
    </svg>
  );
});

// ------------------------------------------------------------------------------------------------
// Canvas

export interface CanvasHandle {
  /** fit everything that is lit (or everything) */
  fitAll(): void;
  fitPoints(points: Point[], maxK?: number): void;
  zoomBy(factor: number): void;
  centerOn(p: Point, minK?: number): void;
  /** pan just enough to bring the node box at `p` into view */
  ensureVisible(p: Point): void;
  /** shift the view by a world-space offset (keeps a node under the finger when the layout moves it) */
  panWorld(dx: number, dy: number): void;
  /** size of the canvas in CSS px (undefined before it has been measured) */
  viewSize(): Size | undefined;
  /** world coordinates of the middle of the view */
  viewCenter(): Point;
  viewport(): Viewport;
}

export interface CanvasProps {
  nodes: GameNode[];
  edges: GameEdge[];
  direction: LayoutDirection;
  selectedNode: string | null;
  selectedEdge: string | null;
  /** focus mode: the ids that stay lit (null = everything) */
  lit: Set<string> | null;
  connectFrom: string | null;
  hidden: Map<string, number>;
  parents: Set<string>;
  minimap: boolean;
  onNodeTap: (id: string) => void;
  onEdgeTap: (id: string) => void;
  onBackgroundTap: () => void;
  onMove: (id: string, x: number, y: number) => void;
  onToggleFold: (id: string) => void;
  children?: ReactNode;
}

type Target = { kind: 'node' | 'edge' | 'handle'; id: string } | { kind: 'bg' };
type Gesture =
  | { type: 'none' }
  | { type: 'pending'; pointerId: number; sx: number; sy: number; target: Target; slop: number }
  | { type: 'pan'; pointerId: number; lx: number; ly: number }
  | { type: 'drag'; pointerId: number; id: string; ox: number; oy: number; x: number; y: number; x0: number; y0: number; el: Element | null; edges: { el: Element; from: string; to: string }[]; others: Point[] }
  | { type: 'pinch'; d0: number; k0: number; wx: number; wy: number };

export const Canvas = memo(forwardRef<CanvasHandle, CanvasProps>(function Canvas(props, ref) {
  const { nodes, edges, direction, selectedNode, selectedEdge, lit, connectFrom, hidden, parents, minimap, children } = props;
  const epoch = useFontEpoch();
  const gridId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const gridRef = useRef<SVGPatternElement>(null);
  const gridRectRef = useRef<SVGRectElement>(null);
  const vp = useRef<Viewport>({ x: 0, y: 0, k: 1 });
  const size = useRef({ w: 0, h: 0 });
  const fitted = useRef(false);
  const gesture = useRef<Gesture>({ type: 'none' });
  const pointers = useRef(new Map<number, Point>());
  const frame = useRef(0);
  const dirty = useRef({ vp: false, drag: false });
  const miniApi = useRef<MiniApi | null>(null);
  const live = useRef(props);
  live.current = props;

  const pos = useMemo(() => new Map(nodes.map((n) => [n.id, n] as const)), [nodes]);
  const posRef = useRef(pos);
  posRef.current = pos;

  const applyVp = useCallback(() => {
    const { x, y, k } = vp.current;
    worldRef.current?.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
    gridRef.current?.setAttribute('patternTransform', `translate(${x} ${y}) scale(${k})`);
    if (gridRectRef.current) gridRectRef.current.style.opacity = k < 0.4 ? '0' : '1';
    if (svgRef.current) svgRef.current.dataset.lod = k < 0.5 ? 'far' : k < 0.75 ? 'wide' : k < 0.95 ? 'mid' : 'near';
    miniApi.current?.(vp.current, size.current);
  }, []);
  const paintDrag = useCallback(() => {
    const g = gesture.current;
    if (g.type !== 'drag') return;
    g.el?.setAttribute('transform', `translate(${g.x} ${g.y})`);
    const dir = live.current.direction;
    for (const e of g.edges) {
      const a = e.from === g.id ? g : posRef.current.get(e.from), b = e.to === g.id ? g : posRef.current.get(e.to);
      if (a && b) paintEdge(e.el, routeEdge(a, b, dir, undefined, g.others));
    }
  }, []);
  const schedule = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (dirty.current.vp) applyVp();
      if (dirty.current.drag) paintDrag();
      dirty.current = { vp: false, drag: false };
    });
  }, [applyVp, paintDrag]);
  const setVp = useCallback((next: Viewport) => { vp.current = next; dirty.current.vp = true; schedule(); }, [schedule]);

  const zoomAt = useCallback((sx: number, sy: number, k: number) => {
    const v = vp.current;
    const nk = clampZoom(k);
    const wx = (sx - v.x) / v.k, wy = (sy - v.y) / v.k;
    setVp({ k: nk, x: sx - wx * nk, y: sy - wy * nk });
  }, [setVp]);

  /** fit into the part of the view that the minimap does not cover */
  const fitInto = useCallback((points: Point[], maxK = 1): Viewport => {
    const el = wrapRef.current;
    if (el) { const r = el.getBoundingClientRect(); size.current = { w: r.width, h: r.height }; }
    const { w, h } = size.current;
    const mini = el?.querySelector('.gp-mini')?.getBoundingClientRect().height ?? 0;
    const reserve = mini && h > mini * 3 ? mini + 14 : 0;
    return fitViewport(boundsOf(points), w, h - reserve, Math.min(48, Math.max(18, w * 0.05)), maxK);
  }, []);
  const fitPoints = useCallback((points: Point[], maxK = 1) => {
    if (!size.current.w || !size.current.h) return;
    setVp(fitInto(points, maxK));
  }, [setVp, fitInto]);

  useImperativeHandle(ref, () => ({
    fitAll() {
      const p = live.current;
      const pts = p.lit ? p.nodes.filter((n) => p.lit!.has(n.id)) : p.nodes;
      fitPoints(pts.length ? pts : p.nodes);
    },
    fitPoints,
    zoomBy(f) { zoomAt(size.current.w / 2, size.current.h / 2, vp.current.k * f); },
    centerOn(p, minK = 0.8) {
      const k = Math.max(vp.current.k, minK);
      setVp({ k, x: size.current.w / 2 - p.x * k, y: size.current.h / 2 - p.y * k });
    },
    ensureVisible(p) {
      const el = wrapRef.current;
      if (el) { const r = el.getBoundingClientRect(); size.current = { w: r.width, h: r.height }; }
      const v = vp.current, { w, h } = size.current;
      if (!w || !h) return;
      const m = 14;
      const x0 = (p.x - HW) * v.k + v.x, x1 = (p.x + HW) * v.k + v.x, y0 = (p.y - HH) * v.k + v.y, y1 = (p.y + HH) * v.k + v.y;
      let dx = 0, dy = 0;
      if (x1 - x0 > w - m * 2) dx = w / 2 - (x0 + x1) / 2; else if (x0 < m) dx = m - x0; else if (x1 > w - m) dx = w - m - x1;
      if (y1 - y0 > h - m * 2) dy = h / 2 - (y0 + y1) / 2; else if (y0 < m) dy = m - y0; else if (y1 > h - m) dy = h - m - y1;
      if (dx || dy) setVp({ k: v.k, x: v.x + dx, y: v.y + dy });
    },
    panWorld(dx, dy) { const v = vp.current; if (dx || dy) setVp({ k: v.k, x: v.x - dx * v.k, y: v.y - dy * v.k }); },
    viewSize() {
      const el = wrapRef.current;
      if (el) { const r = el.getBoundingClientRect(); if (r.width && r.height) size.current = { w: r.width, h: r.height }; }
      return size.current.w && size.current.h ? { ...size.current } : undefined;
    },
    viewCenter() { const v = vp.current; return { x: (size.current.w / 2 - v.x) / v.k, y: (size.current.h / 2 - v.y) / v.k }; },
    viewport() { return vp.current; },
  }), [fitPoints, setVp, zoomAt]);

  // size tracking + first fit
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      size.current = { w: r.width, h: r.height };
      if (!fitted.current && r.width > 0 && r.height > 0) {
        fitted.current = true;
        const p = live.current;
        vp.current = p.nodes.length ? fitInto(p.nodes) : { x: r.width / 2, y: r.height / 2, k: 1 };
      }
      applyVp();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [applyVp, fitInto]);

  // wheel zoom (needs a non-passive listener to stop the page from scrolling)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const f = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(e.clientX - r.left, e.clientY - r.top, vp.current.k * f);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // ---------------------------------------------------------------- pointer gestures
  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const cancelDrag = () => {
    const g = gesture.current;
    if (g.type !== 'drag') return;
    g.x = g.x0; g.y = g.y0;
    paintDrag();
    g.el?.classList.remove('is-dragging');
  };
  const startPinch = () => {
    const [a, b] = [...pointers.current.values()];
    const v = vp.current;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    gesture.current = { type: 'pinch', d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), k0: v.k, wx: (mx - v.x) / v.k, wy: (my - v.y) / v.k };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (pointers.current.size === 2) { cancelDrag(); startPinch(); return; }
    if (pointers.current.size > 2) return;
    const t = e.target as Element;
    const handle = t.closest('[data-handle-id]'), node = t.closest('[data-node-id]'), edge = t.closest('[data-edge-id]');
    const target: Target = e.button === 1 ? { kind: 'bg' }
      : handle ? { kind: 'handle', id: handle.getAttribute('data-handle-id')! }
      : node ? { kind: 'node', id: node.getAttribute('data-node-id')! }
      : edge ? { kind: 'edge', id: edge.getAttribute('data-edge-id')! }
      : { kind: 'bg' };
    gesture.current = { type: 'pending', pointerId: e.pointerId, sx: p.x, sy: p.y, target, slop: e.pointerType === 'mouse' ? 4 : 9 };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    let g = gesture.current;
    if (g.type === 'pinch') {
      if (pointers.current.size < 2) return;
      const [a, b] = [...pointers.current.values()];
      const k = clampZoom(g.k0 * (Math.hypot(a.x - b.x, a.y - b.y) / g.d0));
      setVp({ k, x: (a.x + b.x) / 2 - g.wx * k, y: (a.y + b.y) / 2 - g.wy * k });
      return;
    }
    if (g.type === 'pending') {
      if (e.pointerId !== g.pointerId || Math.hypot(p.x - g.sx, p.y - g.sy) < g.slop) return;
      const n = g.target.kind === 'node' ? posRef.current.get(g.target.id) : undefined;
      if (n && g.target.kind === 'node') {
        const v = vp.current;
        const world = worldRef.current;
        const id = n.id;
        const el = world?.querySelector(`[data-node-id="${CSS.escape(id)}"]`) ?? null;
        const attached: { el: Element; from: string; to: string }[] = [];
        world?.querySelectorAll('[data-edge-id]').forEach((eg) => {
          const from = eg.getAttribute('data-from')!, to = eg.getAttribute('data-to')!;
          if (from === id || to === id) attached.push({ el: eg, from, to });
        });
        el?.classList.add('is-dragging');
        g = gesture.current = { type: 'drag', pointerId: g.pointerId, id, ox: (g.sx - v.x) / v.k - n.x, oy: (g.sy - v.y) / v.k - n.y, x: n.x, y: n.y, x0: n.x, y0: n.y, el, edges: attached, others: live.current.nodes.filter((o) => o.id !== id) };
      } else {
        svgRef.current?.classList.add('is-panning');
        g = gesture.current = { type: 'pan', pointerId: g.pointerId, lx: g.sx, ly: g.sy };
      }
    }
    if (g.type === 'drag' && e.pointerId === g.pointerId) {
      const v = vp.current;
      g.x = Math.round((p.x - v.x) / v.k - g.ox);
      g.y = Math.round((p.y - v.y) / v.k - g.oy);
      dirty.current.drag = true;
      schedule();
    } else if (g.type === 'pan' && e.pointerId === g.pointerId) {
      const v = vp.current;
      setVp({ k: v.k, x: v.x + p.x - g.lx, y: v.y + p.y - g.ly });
      g.lx = p.x; g.ly = p.y;
    }
  };

  const endPointer = (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    const p = live.current;
    if (g.type === 'pinch') {
      // one finger left: carry on as a pan so the view does not jump
      const rest = [...pointers.current.entries()][0];
      gesture.current = rest ? { type: 'pan', pointerId: rest[0], lx: rest[1].x, ly: rest[1].y } : { type: 'none' };
      return;
    }
    if (g.type === 'none' || ('pointerId' in g && g.pointerId !== e.pointerId)) return;
    gesture.current = { type: 'none' };
    svgRef.current?.classList.remove('is-panning');
    if (g.type === 'pending' && !cancelled) {
      if (g.target.kind === 'handle') p.onToggleFold(g.target.id);
      else if (g.target.kind === 'node') p.onNodeTap(g.target.id);
      else if (g.target.kind === 'edge') p.onEdgeTap(g.target.id);
      else p.onBackgroundTap();
    } else if (g.type === 'drag') {
      g.el?.classList.remove('is-dragging');
      dirty.current.drag = false;
      gesture.current = g;
      // paint the final (or, if cancelled, the original) position before React takes over
      if (cancelled) cancelDrag(); else paintDrag();
      gesture.current = { type: 'none' };
      if (!cancelled && (g.x !== g.x0 || g.y !== g.y0)) p.onMove(g.id, g.x, g.y);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const node = (e.target as Element).closest?.('[data-node-id]');
    if (node && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); live.current.onNodeTap(node.getAttribute('data-node-id')!); return; }
    const step = 60;
    const v = vp.current;
    if (e.key === 'ArrowLeft') setVp({ ...v, x: v.x + step });
    else if (e.key === 'ArrowRight') setVp({ ...v, x: v.x - step });
    else if (e.key === 'ArrowUp') setVp({ ...v, y: v.y + step });
    else if (e.key === 'ArrowDown') setVp({ ...v, y: v.y - step });
    else if (e.key === '+' || e.key === '=') zoomAt(size.current.w / 2, size.current.h / 2, v.k * 1.25);
    else if (e.key === '-') zoomAt(size.current.w / 2, size.current.h / 2, v.k / 1.25);
    else return;
    e.preventDefault();
  };

  const getView = useCallback(() => ({ vp: vp.current, size: size.current }), []);
  const jump = useCallback((p: Point) => {
    const v = vp.current;
    setVp({ k: v.k, x: size.current.w / 2 - p.x * v.k, y: size.current.h / 2 - p.y * v.k });
  }, [setVp]);

  return (
    <div className="gp-canvas" ref={wrapRef}>
      <svg
        ref={svgRef} className={`gp-svg${connectFrom ? ' is-connecting' : ''}`} data-lod="near" role="application" aria-label="Game tree canvas. Drag to pan, pinch or scroll to zoom."
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(e) => endPointer(e, false)} onPointerCancel={(e) => endPointer(e, true)}
        onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern id={gridId} ref={gridRef} width={34} height={34} patternUnits="userSpaceOnUse">
            <rect className="gp-grid-dot" x={0} y={0} width={1.6} height={1.6} />
          </pattern>
        </defs>
        <rect ref={gridRectRef} width="100%" height="100%" fill={`url(#${gridId})`} />
        <g ref={worldRef}>
          <g>
            {edges.map((e) => {
              const a = pos.get(e.from), b = pos.get(e.to);
              if (!a || !b) return null;
              return (
                <EdgeView
                  key={e.id} edge={e} ax={a.x} ay={a.y} bx={b.x} by={b.y} direction={direction} selected={e.id === selectedEdge} epoch={epoch} obstacles={nodes}
                  dim={!!lit && !(lit.has(e.from) && lit.has(e.to))}
                />
              );
            })}
          </g>
          <g>
            {nodes.map((n) => (
              <NodeView
                key={n.id} node={n} selected={n.id === selectedNode} source={n.id === connectFrom} dim={!!lit && !lit.has(n.id)} hidden={hidden.get(n.id) ?? 0}
                canFold={parents.has(n.id)} direction={direction} epoch={epoch}
              />
            ))}
          </g>
        </g>
      </svg>
      {minimap && nodes.length > 0 && <MiniMap nodes={nodes} selected={selectedNode} lit={lit} apiRef={miniApi} onJump={jump} getView={getView} />}
      {children}
    </div>
  );
}));
