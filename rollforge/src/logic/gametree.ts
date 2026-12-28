// Game tree logic for "My Game": graph helpers, a deterministic layered layout, collapse/visibility, edge routing,
// validation/import and the starter templates.
//
// Pure module: no storage, no DOM, no clock, no randomness (the generator uses a seeded LCG). Ids and timestamps are
// passed in by the caller so everything here is reproducible and unit-testable.
//
// Coordinates: a node's (x, y) is the CENTRE of its box in canvas units. Every node box is NODE_W x NODE_H.

import { POSITION_LABEL, type Attire, type GameEdge, type GameEdgeKind, type GameNode, type GameNodeKind, type GamePlan, type PlanContext, type PositionId, type Session, type Technique, type TechniqueProgress } from '../data/types';

// ------------------------------------------------------------------------------------------------
// Constants and labels

export const NODE_W = 176;
export const NODE_H = 60;

export type LayoutDirection = 'TB' | 'LR';
export interface Point { x: number; y: number }
export interface Size { w: number; h: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

export const NODE_KINDS: GameNodeKind[] = ['position', 'technique', 'reaction', 'goal', 'note'];
export const EDGE_KINDS: GameEdgeKind[] = ['then', 'if-success', 'if-defended', 'counter'];

export const NODE_KIND_LABEL: Record<GameNodeKind, string> = {
  position: 'Position', technique: 'Technique', reaction: 'Reaction', goal: 'Goal', note: 'Note',
};
export const NODE_KIND_HELP: Record<GameNodeKind, string> = {
  position: 'Where you are',
  technique: 'What you do',
  reaction: 'What they do',
  goal: 'Where you want to end up',
  note: 'A reminder to yourself',
};
export const EDGE_KIND_LABEL: Record<GameEdgeKind, string> = {
  then: 'Then', 'if-success': 'If it works', 'if-defended': 'If they defend', counter: 'They counter',
};
/** short text drawn on the edge itself ('then' edges are unlabelled unless the user writes a label) */
export const EDGE_KIND_SHORT: Record<GameEdgeKind, string> = {
  then: '', 'if-success': 'Works', 'if-defended': 'Defended', counter: 'Counter',
};
/** order in which "What happens next?" lists the branches */
export const PLAY_ORDER: GameEdgeKind[] = ['if-success', 'if-defended', 'then', 'counter'];

// ------------------------------------------------------------------------------------------------
// Graph index and traversal (all cycle-safe)

export interface GraphIndex {
  byId: Map<string, GameNode>;
  /** outgoing edges per node, in edge-list order; dangling edges and self-loops are left out */
  out: Map<string, GameEdge[]>;
  inn: Map<string, GameEdge[]>;
}

export function buildIndex(nodes: GameNode[], edges: GameEdge[]): GraphIndex {
  const byId = new Map<string, GameNode>();
  for (const n of nodes) if (!byId.has(n.id)) byId.set(n.id, n);
  const out = new Map<string, GameEdge[]>();
  const inn = new Map<string, GameEdge[]>();
  for (const id of byId.keys()) { out.set(id, []); inn.set(id, []); }
  for (const e of edges) {
    if (e.from === e.to || !byId.has(e.from) || !byId.has(e.to)) continue;
    out.get(e.from)!.push(e);
    inn.get(e.to)!.push(e);
  }
  return { byId, out, inn };
}

/** Breadth-first walk from `start` following `next`. Each node is visited once, so cycles cannot loop forever. */
export function traverse(start: Iterable<string>, next: (id: string) => Iterable<string>, visit?: (id: string, depth: number) => boolean | void): Set<string> {
  const seen = new Set<string>();
  let frontier: string[] = [];
  for (const s of start) if (!seen.has(s)) { seen.add(s); frontier.push(s); }
  let depth = 0;
  while (frontier.length) {
    const nextFrontier: string[] = [];
    for (const id of frontier) {
      // returning false from visit() stops the walk below this node
      if (visit && visit(id, depth) === false) continue;
      for (const n of next(id)) if (!seen.has(n)) { seen.add(n); nextFrontier.push(n); }
    }
    frontier = nextFrontier;
    depth++;
  }
  return seen;
}

const outIds = (ix: GraphIndex) => (id: string) => (ix.out.get(id) ?? []).map((e) => e.to);
const innIds = (ix: GraphIndex) => (id: string) => (ix.inn.get(id) ?? []).map((e) => e.from);

/** Everything reachable from `id` by following edges forward. Never contains `id` itself. */
export function descendants(id: string, ix: GraphIndex): Set<string> {
  const s = traverse([id], outIds(ix));
  s.delete(id);
  return s;
}
/** Everything that can reach `id`. Never contains `id` itself. */
export function ancestors(id: string, ix: GraphIndex): Set<string> {
  const s = traverse([id], innIds(ix));
  s.delete(id);
  return s;
}
/** ancestors + the node + descendants: what focus mode keeps lit. */
export function lineage(id: string, ix: GraphIndex): Set<string> {
  const s = new Set<string>([id]);
  for (const a of ancestors(id, ix)) s.add(a);
  for (const d of descendants(id, ix)) s.add(d);
  return s;
}

/**
 * Entry points of the plan: every node with no incoming edge, in node order. A component that is one big cycle has no
 * such node, so its first node (in node order) is used as a stand-in root. Every node is reachable from the result.
 */
export function roots(nodes: GameNode[], edges: GameEdge[], index?: GraphIndex): string[] {
  const ix = index ?? buildIndex(nodes, edges);
  const out: string[] = [];
  for (const id of ix.byId.keys()) if (ix.inn.get(id)!.length === 0) out.push(id);
  const reached = traverse(out, outIds(ix));
  for (const id of ix.byId.keys()) {
    if (reached.has(id)) continue;
    out.push(id);
    for (const r of traverse([id], (x) => outIds(ix)(x).filter((y) => !reached.has(y)))) reached.add(r);
  }
  return out;
}

/** Shortest distance (in edges) from any root. */
export function depthMap(nodes: GameNode[], edges: GameEdge[], index?: GraphIndex): Map<string, number> {
  const ix = index ?? buildIndex(nodes, edges);
  const depth = new Map<string, number>();
  traverse(roots(nodes, edges, ix), outIds(ix), (id, d) => { depth.set(id, d); });
  return depth;
}

export interface Branch { edge: GameEdge; node: GameNode }
export interface BranchGroup { kind: GameEdgeKind; title: string; branches: Branch[] }

/** Outgoing branches of a node grouped by edge kind, in the order the walkthrough presents them. Empty groups are dropped. */
export function outgoingByKind(id: string, nodes: GameNode[], edges: GameEdge[], index?: GraphIndex): BranchGroup[] {
  const ix = index ?? buildIndex(nodes, edges);
  const groups: BranchGroup[] = [];
  for (const kind of PLAY_ORDER) {
    const branches: Branch[] = [];
    for (const e of ix.out.get(id) ?? []) if (e.kind === kind) branches.push({ edge: e, node: ix.byId.get(e.to)! });
    if (branches.length) groups.push({ kind, title: EDGE_KIND_LABEL[kind], branches });
  }
  return groups;
}

// ------------------------------------------------------------------------------------------------
// Collapse / visibility

/**
 * Nodes that stay on screen when the branches under `collapsed` are folded away. A node is visible when some root can
 * reach it without passing THROUGH a collapsed node, so a node shared by two branches stays visible while either one is open.
 */
export function visibleNodeIds(nodes: GameNode[], edges: GameEdge[], collapsed: Iterable<string>, index?: GraphIndex): Set<string> {
  const ix = index ?? buildIndex(nodes, edges);
  const closed = collapsed instanceof Set ? (collapsed as Set<string>) : new Set(collapsed);
  if (closed.size === 0) return new Set(ix.byId.keys());
  return traverse(roots(nodes, edges, ix), outIds(ix), (id) => !closed.has(id));
}

/** For each visible collapsed node: how many nodes are hidden underneath it. */
export function hiddenCounts(nodes: GameNode[], edges: GameEdge[], collapsed: Iterable<string>, visible?: Set<string>, index?: GraphIndex): Map<string, number> {
  const ix = index ?? buildIndex(nodes, edges);
  const vis = visible ?? visibleNodeIds(nodes, edges, collapsed, ix);
  const counts = new Map<string, number>();
  for (const c of collapsed) {
    if (!vis.has(c)) continue;
    let n = 0;
    for (const d of descendants(c, ix)) if (!vis.has(d)) n++;
    if (n > 0) counts.set(c, n);
  }
  return counts;
}

/** Ids to collapse so only nodes down to `depth` levels below the roots stay visible ("overview"). */
export function collapseBelow(nodes: GameNode[], edges: GameEdge[], depth = 1): string[] {
  const ix = buildIndex(nodes, edges);
  const d = depthMap(nodes, edges, ix);
  return nodes.filter((n) => (d.get(n.id) ?? 0) >= depth && (ix.out.get(n.id)?.length ?? 0) > 0).map((n) => n.id);
}

/** Collapsed ancestors that must be opened for `id` to become visible. */
export function collapsedAbove(id: string, collapsed: Iterable<string>, ix: GraphIndex): string[] {
  const anc = ancestors(id, ix);
  const out: string[] = [];
  for (const c of collapsed) if (anc.has(c)) out.push(c);
  return out;
}

// ------------------------------------------------------------------------------------------------
// Boxes

export const nodeBox = (p: Point, size: Size = { w: NODE_W, h: NODE_H }): Box => ({ x0: p.x - size.w / 2, y0: p.y - size.h / 2, x1: p.x + size.w / 2, y1: p.y + size.h / 2 });
export const boxesOverlap = (a: Box, b: Box, margin = 0): boolean => a.x0 < b.x1 + margin && b.x0 < a.x1 + margin && a.y0 < b.y1 + margin && b.y0 < a.y1 + margin;

/** Pairs of nodes whose boxes overlap (ids). Used by the tests and by the "tidy on expand" check. */
export function findOverlaps(nodes: Pick<GameNode, 'id' | 'x' | 'y'>[], size: Size = { w: NODE_W, h: NODE_H }, margin = 0): [string, string][] {
  const sorted = [...nodes].sort((a, b) => a.x - b.x);
  const out: [string, string][] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].x - sorted[i].x >= size.w + margin) break;
      if (Math.abs(sorted[j].y - sorted[i].y) < size.h + margin) out.push([sorted[i].id, sorted[j].id]);
    }
  }
  return out;
}

export function boundsOf(points: Point[], size: Size = { w: NODE_W, h: NODE_H }): Box | null {
  if (!points.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x - size.w / 2); x1 = Math.max(x1, p.x + size.w / 2);
    y0 = Math.min(y0, p.y - size.h / 2); y1 = Math.max(y1, p.y + size.h / 2);
  }
  return { x0, y0, x1, y1 };
}

export interface Viewport { x: number; y: number; k: number }
export const MIN_ZOOM = 0.03;
export const MAX_ZOOM = 2.5;
export const clampZoom = (k: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k));

/** Viewport (screen = world * k + offset) that centres `box` in a view of w x h with `pad` screen pixels around it. */
export function fitViewport(box: Box | null, w: number, h: number, pad = 32, maxK = 1): Viewport {
  if (!box || w <= 0 || h <= 0) return { x: w / 2, y: h / 2, k: 1 };
  const bw = Math.max(1, box.x1 - box.x0), bh = Math.max(1, box.y1 - box.y0);
  const k = clampZoom(Math.min(maxK, (w - pad * 2) / bw, (h - pad * 2) / bh));
  return { k, x: w / 2 - ((box.x0 + box.x1) / 2) * k, y: h / 2 - ((box.y0 + box.y1) / 2) * k };
}

// ------------------------------------------------------------------------------------------------
// Auto layout

export interface LayoutOpts {
  /** TB = ranks run top to bottom, LR = left to right. Default TB. */
  direction?: LayoutDirection;
  nodeW?: number;
  nodeH?: number;
  /** gap between neighbouring boxes in the same rank */
  siblingGap?: number;
  /** gap between ranks (room for the edge and its label) */
  rankGap?: number;
  /** top-left corner of the laid-out drawing */
  origin?: Point;
  /**
   * The view the drawing should suit (CSS px at 1:1). When a plan has several separate trees they are stacked in rows
   * instead of one long line if that lets the whole plan fit this view at a larger zoom. Default 980 x 700.
   * `null` keeps every tree in a single row.
   */
  view?: Size | null;
}

export const layoutDefaults = (direction: LayoutDirection = 'TB') =>
  direction === 'TB' ? { siblingGap: 28, rankGap: 76 } : { siblingGap: 18, rankGap: 104 };

/**
 * Deterministic layered layout for a tree / DAG / arbitrary directed graph.
 *
 * 1. Cycles are broken by a depth-first search from the roots (edges that point back into the current path are ignored).
 * 2. Each node's rank is its longest path from a root, so every remaining edge points to a later rank.
 * 3. Each node hangs under one parent in the previous rank (its first such predecessor); that spanning forest is laid
 *    out as a tidy tree with per-rank contours, which guarantees no two boxes overlap.
 * 4. Separate trees are packed into rows (see `view`) so a plan with several roots is not one long strip.
 * 5. Nodes with no edges at all are parked in a grid under the drawing.
 *
 * Returns a position for every node id. Same input, same output.
 */
export function autoLayout(nodes: GameNode[], edges: GameEdge[], opts: LayoutOpts = {}): Record<string, Point> {
  const direction = opts.direction ?? 'TB';
  const W = opts.nodeW ?? NODE_W, H = opts.nodeH ?? NODE_H;
  const d = layoutDefaults(direction);
  const siblingGap = opts.siblingGap ?? d.siblingGap, rankGap = opts.rankGap ?? d.rankGap;
  const origin = opts.origin ?? { x: 0, y: 0 };
  /** box size across the rank (breadth) and along the flow (depth) */
  const B = direction === 'TB' ? W : H;
  const D = direction === 'TB' ? H : W;

  const ix = buildIndex(nodes, edges);
  const ids = [...ix.byId.keys()];
  const result: Record<string, Point> = {};
  if (!ids.length) return result;

  const connected = ids.filter((id) => ix.out.get(id)!.length + ix.inn.get(id)!.length > 0);
  const isolated = ids.filter((id) => ix.out.get(id)!.length + ix.inn.get(id)!.length === 0);

  // --- 1. break cycles (iterative DFS; state 1 = on the current path, 2 = finished)
  const rootIds = roots(nodes, edges, ix).filter((id) => ix.out.get(id)!.length + ix.inn.get(id)!.length > 0);
  const state = new Map<string, 0 | 1 | 2>();
  const dagOut = new Map<string, string[]>();
  const dagIn = new Map<string, string[]>();
  for (const id of connected) { dagOut.set(id, []); dagIn.set(id, []); }
  for (const r of rootIds) {
    if (state.get(r)) continue;
    const stack: { id: string; i: number }[] = [{ id: r, i: 0 }];
    state.set(r, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const outs = ix.out.get(top.id)!;
      if (top.i >= outs.length) { state.set(top.id, 2); stack.pop(); continue; }
      const to = outs[top.i++].to;
      const s = state.get(to) ?? 0;
      if (s === 1) continue; // back edge: closes a cycle, ignore it for layout
      if (!dagOut.get(top.id)!.includes(to)) { dagOut.get(top.id)!.push(to); dagIn.get(to)!.push(top.id); }
      if (s === 0) { state.set(to, 1); stack.push({ id: to, i: 0 }); }
    }
  }

  // --- 2. longest-path ranks (Kahn's algorithm on the acyclic graph)
  const rank = new Map<string, number>();
  const pending = new Map<string, number>();
  const queue: string[] = [];
  for (const id of connected) {
    pending.set(id, dagIn.get(id)!.length);
    if (dagIn.get(id)!.length === 0) { queue.push(id); rank.set(id, 0); }
  }
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q];
    for (const to of dagOut.get(id)!) {
      rank.set(to, Math.max(rank.get(to) ?? 0, rank.get(id)! + 1));
      pending.set(to, pending.get(to)! - 1);
      if (pending.get(to) === 0) queue.push(to);
    }
  }

  // --- 3. spanning forest: parent = first predecessor exactly one rank up
  const children = new Map<string, string[]>();
  for (const id of connected) children.set(id, []);
  const forestRoots: string[] = [];
  for (const id of connected) {
    const r = rank.get(id) ?? 0;
    const parent = r === 0 ? undefined : dagIn.get(id)!.find((p) => rank.get(p) === r - 1);
    if (parent === undefined) forestRoots.push(id);
  }
  // keep sibling order = the parent's edge order
  for (const id of connected) {
    const r = rank.get(id) ?? 0;
    for (const to of dagOut.get(id)!) {
      if (rank.get(to) !== r + 1) continue;
      const parent = dagIn.get(to)!.find((p) => rank.get(p) === r);
      if (parent === id) children.get(id)!.push(to);
    }
  }

  // --- tidy tree with contours. Offsets are along the breadth axis, relative to the parent's centre.
  interface Shape { left: number[]; right: number[] }
  const shape = new Map<string, Shape>();
  const rel = new Map<string, number>();
  const place = (kids: string[]): { offsets: number[]; left: number[]; right: number[] } => {
    const offsets: number[] = [];
    const left: number[] = [], right: number[] = [];
    kids.forEach((kid, i) => {
      const s = shape.get(kid)!;
      let off = 0;
      if (i > 0) {
        off = -Infinity;
        for (let lv = 0; lv < s.left.length && lv < right.length; lv++) off = Math.max(off, right[lv] - s.left[lv] + siblingGap);
        if (off === -Infinity) off = 0;
      }
      offsets.push(off);
      for (let lv = 0; lv < s.left.length; lv++) {
        if (lv >= left.length) { left.push(s.left[lv] + off); right.push(s.right[lv] + off); }
        else { left[lv] = Math.min(left[lv], s.left[lv] + off); right[lv] = Math.max(right[lv], s.right[lv] + off); }
      }
    });
    return { offsets, left, right };
  };
  // post-order without recursion (a long chain must not blow the call stack)
  const order: string[] = [];
  {
    const stack = [...forestRoots].reverse();
    while (stack.length) {
      const id = stack.pop()!;
      order.push(id);
      const kids = children.get(id)!;
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    const kids = children.get(id)!;
    if (!kids.length) { shape.set(id, { left: [-B / 2], right: [B / 2] }); continue; }
    const p = place(kids);
    const mid = (p.offsets[0] + p.offsets[p.offsets.length - 1]) / 2;
    kids.forEach((kid, k) => rel.set(kid, p.offsets[k] - mid));
    shape.set(id, { left: [-B / 2, ...p.left.map((v) => v - mid)], right: [B / 2, ...p.right.map((v) => v - mid)] });
  }
  // --- separate trees are packed into shelves along the flow, so a plan with several roots is not one long strip
  const view = opts.view === undefined ? { w: 980, h: 700 } : opts.view;
  const shelfGap = Math.round(rankGap * 1.5);
  const depthLen = (levels: number) => levels * (D + rankGap) - rankGap;
  const span = (arr: number[], pick: (a: number, b: number) => number) => { let v = arr[0]; for (let i = 1; i < arr.length; i++) v = pick(v, arr[i]); return v; };
  const trees = forestRoots.map((id) => { const sh = shape.get(id)!; return { id, width: span(sh.right, Math.max) - span(sh.left, Math.min), levels: sh.left.length }; });
  let shelves: string[][] = [forestRoots];
  if (trees.length > 1 && view && view.w > 0 && view.h > 0) {
    const total = trees.reduce((sum, t) => sum + t.width, 0) + siblingGap * (trees.length - 1);
    const widest = trees.reduce((m, t) => Math.max(m, t.width), 0);
    let bestScore = -1;
    for (let k = 1; k <= Math.min(trees.length, 16); k++) {
      const limit = Math.max(widest, total / k);
      const rows: (typeof trees)[] = [];
      let row: typeof trees = [], rowW = 0;
      for (const t of trees) {
        const w = row.length ? rowW + siblingGap + t.width : t.width;
        if (row.length && w > limit + 0.5) { rows.push(row); row = [t]; rowW = t.width; } else { row.push(t); rowW = w; }
      }
      rows.push(row);
      const breadthLen = rows.reduce((m, r) => Math.max(m, r.reduce((sum, t) => sum + t.width, 0) + siblingGap * (r.length - 1)), 0);
      const flowLen = rows.reduce((sum, r) => sum + depthLen(r.reduce((m, t) => Math.max(m, t.levels), 0)), 0) + shelfGap * (rows.length - 1);
      const w = direction === 'TB' ? breadthLen : flowLen, h = direction === 'TB' ? flowLen : breadthLen;
      // the zoom at which the drawing fits the view (never past 1:1); more rows must be clearly better to win
      const score = Math.min(view.w / w, view.h / h, 1);
      if (score > bestScore * 1.02) { bestScore = score; shelves = rows.map((r) => r.map((t) => t.id)); }
      if (rows.length >= trees.length) break;
    }
  }
  const flowBase = new Map<string, number>();
  let flow = 0;
  for (const shelfRoots of shelves) {
    const packed = place(shelfRoots);
    const min = span(packed.left, Math.min);
    shelfRoots.forEach((id, k) => { rel.set(id, packed.offsets[k] - min); flowBase.set(id, flow); });
    flow += depthLen(packed.left.length) + shelfGap;
  }

  // absolute positions (pre-order: parents come before their children in `order`)
  const breadth = new Map<string, number>();
  const parentOf = new Map<string, string>();
  for (const [p, kids] of children) for (const k of kids) parentOf.set(k, p);
  for (const id of order) {
    const p = parentOf.get(id);
    const b = (p === undefined ? 0 : breadth.get(p)!) + (rel.get(id) ?? 0);
    breadth.set(id, b);
    if (p !== undefined) flowBase.set(id, flowBase.get(p)!);
    const dp = flowBase.get(id)! + (rank.get(id) ?? 0) * (D + rankGap) + D / 2;
    result[id] = direction === 'TB'
      ? { x: Math.round(origin.x + b), y: Math.round(origin.y + dp) }
      : { x: Math.round(origin.x + dp), y: Math.round(origin.y + b) };
  }

  // --- 5. park unconnected nodes in a grid under the drawing
  if (isolated.length) {
    const drawn = boundsOf(Object.values(result), { w: W, h: H });
    const gridGapX = 24, gridGapY = 20;
    const startY = drawn ? drawn.y1 + Math.max(48, rankGap * 0.75) : origin.y;
    const width = drawn ? drawn.x1 - drawn.x0 : 0;
    const cols = Math.max(Math.min(isolated.length, 3), Math.floor((width + gridGapX) / (W + gridGapX)));
    isolated.forEach((id, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      result[id] = { x: Math.round(origin.x + W / 2 + c * (W + gridGapX)), y: Math.round(startY + H / 2 + r * (H + gridGapY)) };
    });
  }
  return result;
}

/** New node array with the layout positions applied (nodes whose position did not change keep their identity). */
export function applyPositions(nodes: GameNode[], pos: Record<string, Point>): GameNode[] {
  return nodes.map((n) => {
    const p = pos[n.id];
    return !p || (p.x === n.x && p.y === n.y) ? n : { ...n, x: p.x, y: p.y };
  });
}

/**
 * Lay out only what is visible (collapsed branches folded away). Hidden nodes travel with the collapsed node they sit
 * under, so a branch keeps its internal arrangement while it is closed.
 */
export function layoutVisible(nodes: GameNode[], edges: GameEdge[], collapsed: Iterable<string>, opts: LayoutOpts = {}): Record<string, Point> {
  const ix = buildIndex(nodes, edges);
  const closed = new Set(collapsed);
  const vis = visibleNodeIds(nodes, edges, closed, ix);
  const visNodes = nodes.filter((n) => vis.has(n.id));
  const visEdges = edges.filter((e) => vis.has(e.from) && vis.has(e.to));
  const pos = autoLayout(visNodes, visEdges, opts);
  if (vis.size === ix.byId.size) return pos;
  for (const c of nodes) {
    if (!closed.has(c.id) || !vis.has(c.id)) continue;
    const dx = pos[c.id].x - c.x, dy = pos[c.id].y - c.y;
    for (const dId of descendants(c.id, ix)) {
      if (vis.has(dId) || pos[dId]) continue;
      const n = ix.byId.get(dId)!;
      pos[dId] = { x: n.x + dx, y: n.y + dy };
    }
  }
  for (const n of nodes) if (!pos[n.id]) pos[n.id] = { x: n.x, y: n.y };
  return pos;
}

/** Nearest free spot to `want`, stepping along the rank until the box is clear of every other node. */
export function freeSpot(want: Point, occupied: Point[], direction: LayoutDirection = 'TB', size: Size = { w: NODE_W, h: NODE_H }): Point {
  const gap = layoutDefaults(direction).siblingGap;
  const step = direction === 'TB' ? size.w + gap : size.h + gap;
  const clear = (p: Point) => !occupied.some((o) => Math.abs(o.x - p.x) < size.w + 8 && Math.abs(o.y - p.y) < size.h + 8);
  for (let i = 0; i < 400; i++) {
    // try want, then +1, -1, +2, -2 … steps along the rank
    const k = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
    const p = direction === 'TB' ? { x: want.x + k * step, y: want.y } : { x: want.x, y: want.y + k * step };
    if (clear(p)) return p;
  }
  return want;
}

/** Where a new child of `parentId` should appear: one rank on from the parent, beside its existing children. */
export function placeChild(parentId: string, nodes: GameNode[], edges: GameEdge[], direction: LayoutDirection = 'TB', size: Size = { w: NODE_W, h: NODE_H }): Point {
  const ix = buildIndex(nodes, edges);
  const parent = ix.byId.get(parentId);
  if (!parent) return freeSpot({ x: 0, y: 0 }, nodes, direction, size);
  const { siblingGap, rankGap } = layoutDefaults(direction);
  const kids = (ix.out.get(parentId) ?? []).map((e) => ix.byId.get(e.to)!).filter((k) => (direction === 'TB' ? k.y > parent.y : k.x > parent.x));
  let want: Point;
  if (direction === 'TB') {
    const y = kids.length ? Math.min(...kids.map((k) => k.y)) : parent.y + size.h + rankGap;
    want = { x: kids.length ? Math.max(...kids.map((k) => k.x)) + size.w + siblingGap : parent.x, y };
  } else {
    const x = kids.length ? Math.min(...kids.map((k) => k.x)) : parent.x + size.w + rankGap;
    want = { x, y: kids.length ? Math.max(...kids.map((k) => k.y)) + size.h + siblingGap : parent.y };
  }
  return freeSpot(want, nodes, direction, size);
}

// ------------------------------------------------------------------------------------------------
// Edge routing (smooth cubic between box sides; the caller draws the arrowhead polygon)

export interface EdgeRoute {
  /** SVG path data, ending at the base of the arrowhead */
  d: string;
  /** arrowhead triangle "x,y x,y x,y" (tip first) */
  arrow: string;
  /** anchor for the label (on the curve, towards the target) */
  lx: number;
  ly: number;
}

const ARROW_LEN = 9;
const ARROW_HALF = 4.5;
/** parallel edges in opposite directions are nudged apart by this much */
const LANE = 9;
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Path for a connection between two boxes: a cubic from the side of `a` that faces `b`, with an arrowhead on `b`.
 *
 * `obstacles` are the centres of the other boxes on the canvas. When the direct curve would run through one of them
 * (a connection that skips a rank, with a node sitting in between), the path steps sideways into the gap beside
 * those boxes, runs straight past them and steps back, so it never looks as if it stops at the node in the middle.
 */
export function routeEdge(a: Point, b: Point, direction: LayoutDirection = 'TB', size: Size = { w: NODE_W, h: NODE_H }, obstacles?: readonly Point[]): EdgeRoute {
  const dx = b.x - a.x, dy = b.y - a.y;
  const vSep = Math.abs(dy) - size.h, hSep = Math.abs(dx) - size.w;
  const MIN = 14;
  const vertical = direction === 'TB'
    ? (vSep >= MIN ? true : hSep >= MIN ? false : vSep >= hSep)
    : (hSep >= MIN ? false : vSep >= MIN ? true : vSep > hSep);
  let p0: Point, p1: Point, p2: Point, p3: Point, tip: Point, wing1: Point, wing2: Point;
  if (vertical) {
    const s = dy >= 0 ? 1 : -1;
    const lane = s * LANE * (Math.abs(dx) < size.w ? 1 : 0.5);
    p0 = { x: a.x + lane, y: a.y + s * size.h / 2 };
    tip = { x: b.x + lane, y: b.y - s * size.h / 2 };
    p3 = { x: tip.x, y: tip.y - s * ARROW_LEN };
    const c = Math.max(22, Math.abs(p3.y - p0.y) * 0.5);
    p1 = { x: p0.x, y: p0.y + s * c };
    p2 = { x: p3.x, y: p3.y - s * c };
    wing1 = { x: p3.x - ARROW_HALF, y: p3.y };
    wing2 = { x: p3.x + ARROW_HALF, y: p3.y };
  } else {
    const s = dx >= 0 ? 1 : -1;
    const lane = s * LANE * (Math.abs(dy) < size.h ? 1 : 0.5);
    p0 = { x: a.x + s * size.w / 2, y: a.y + lane };
    tip = { x: b.x - s * size.w / 2, y: b.y + lane };
    p3 = { x: tip.x - s * ARROW_LEN, y: tip.y };
    const c = Math.max(22, Math.abs(p3.x - p0.x) * 0.5);
    p1 = { x: p0.x + s * c, y: p0.y };
    p2 = { x: p3.x - s * c, y: p3.y };
    wing1 = { x: p3.x, y: p3.y - ARROW_HALF };
    wing2 = { x: p3.x, y: p3.y + ARROW_HALF };
  }
  const arrow = `${r1(tip.x)},${r1(tip.y)} ${r1(wing1.x)},${r1(wing1.y)} ${r1(wing2.x)},${r1(wing2.y)}`;
  const cubic = (q0: Point, q1: Point, q2: Point, q3: Point, t: number): Point => {
    const u = 1 - t;
    return {
      x: u * u * u * q0.x + 3 * u * u * t * q1.x + 3 * u * t * t * q2.x + t * t * t * q3.x,
      y: u * u * u * q0.y + 3 * u * u * t * q1.y + 3 * u * t * t * q2.y + t * t * t * q3.y,
    };
  };

  // --- step around boxes that sit on the direct path
  // m = the axis the connection travels along, c = the axis across it
  const m: 'x' | 'y' = vertical ? 'y' : 'x', c: 'x' | 'y' = vertical ? 'x' : 'y';
  const M = vertical ? size.h : size.w, C = vertical ? size.w : size.h;
  if (obstacles && obstacles.length && Math.abs(p3[m] - p0[m]) > M) {
    const lo = Math.min(p0[m], p3[m]), hi = Math.max(p0[m], p3[m]);
    const near = obstacles.filter((o) => !(o.x === a.x && o.y === a.y) && !(o.x === b.x && o.y === b.y) && o[m] + M / 2 > lo && o[m] - M / 2 < hi);
    const inside = (pt: Point, pad: number) => near.filter((o) => Math.abs(pt.x - o.x) < size.w / 2 + pad && Math.abs(pt.y - o.y) < size.h / 2 + pad);
    const hit = new Set<Point>();
    if (near.length) for (let i = 1; i < 20; i++) for (const o of inside(cubic(p0, p1, p2, p3, i / 20), 2)) hit.add(o);
    if (hit.size) {
      const s = p3[m] >= p0[m] ? 1 : -1;
      const gap = vertical ? 14 : 9; // half the space auto layout leaves between neighbouring boxes
      let first = Infinity, last = -Infinity, cMin = Infinity, cMax = -Infinity;
      for (const o of hit) {
        first = Math.min(first, s * o[m] - M / 2); last = Math.max(last, s * o[m] + M / 2);
        cMin = Math.min(cMin, o[c] - C / 2); cMax = Math.max(cMax, o[c] + C / 2);
      }
      // where the path enters and leaves the side lane (kept between the two end points)
      const enter = s * Math.max(s * p0[m] + 12, first - 12), leave = s * Math.min(s * p3[m] - 12, last + 12);
      const build = (laneC: number) => {
        const at = (mv: number, cv: number): Point => (vertical ? { x: cv, y: mv } : { x: mv, y: cv });
        const e = at(enter, laneC), l = at(leave, laneC);
        const k1 = (enter - p0[m]) * 0.6, k2 = (p3[m] - leave) * 0.6;
        const c1 = at(p0[m] + k1, p0[c]), c2 = at(enter - k1, laneC), c3 = at(leave + k2, laneC), c4 = at(p3[m] - k2, p3[c]);
        let hits = 0;
        for (let i = 1; i < 10; i++) {
          hits += inside(cubic(p0, c1, c2, e, i / 10), 1).length + inside(cubic(l, c3, c4, p3, i / 10), 1).length;
          hits += inside(at(enter + ((leave - enter) * i) / 10, laneC), 1).length;
        }
        const pt = (q: Point) => `${r1(q.x)} ${r1(q.y)}`;
        const label = at(enter + (leave - enter) * 0.7, laneC);
        return { hits, detour: Math.abs(laneC - p0[c]) + Math.abs(laneC - p3[c]), d: `M${pt(p0)}C${pt(c1)} ${pt(c2)} ${pt(e)}L${pt(l)}C${pt(c3)} ${pt(c4)} ${pt(p3)}`, label };
      };
      if (s * (leave - enter) > 0) {
        const options = [build(cMax + gap), build(cMin - gap)].sort((x, y) => x.hits - y.hits || x.detour - y.detour);
        const best = options[0];
        if (best.hits < hit.size * 3) return { d: best.d, arrow, lx: r1(best.label.x), ly: r1(best.label.y) };
      }
    }
  }

  // label sits 70% of the way along, where sibling edges have fanned out
  const lab = cubic(p0, p1, p2, p3, 0.7);
  return {
    d: `M${r1(p0.x)} ${r1(p0.y)}C${r1(p1.x)} ${r1(p1.y)} ${r1(p2.x)} ${r1(p2.y)} ${r1(p3.x)} ${r1(p3.y)}`,
    arrow,
    lx: r1(lab.x),
    ly: r1(lab.y),
  };
}

// ------------------------------------------------------------------------------------------------
// Text wrapping for node labels (the measurer is injected so this stays DOM-free)

export function wrapText(text: string, maxWidth: number, maxLines: number, measure: (s: string) => number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const pushWord = (word: string) => {
    // a single word wider than the box is broken by characters
    let rest = word;
    while (measure(rest) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  };
  for (const word of words) {
    if (!line) { pushWord(word); continue; }
    if (measure(line + ' ' + word) <= maxWidth) line += ' ' + word;
    else { lines.push(line); line = ''; pushWord(word); }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && measure(last + '…') > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = last.replace(/[\s.,;:-]+$/, '') + '…';
  return kept;
}

// ------------------------------------------------------------------------------------------------
// Validation, repair, import/export

export type PlanIssueCode = 'duplicate-node-id' | 'duplicate-edge-id' | 'dangling-edge' | 'self-loop' | 'duplicate-edge' | 'bad-node' | 'bad-edge';
export interface PlanIssue { code: PlanIssueCode; id: string; message: string }

export function validatePlan(plan: Pick<GamePlan, 'nodes' | 'edges'>): PlanIssue[] {
  const issues: PlanIssue[] = [];
  const nodeIds = new Set<string>();
  for (const n of plan.nodes) {
    if (!n || typeof n.id !== 'string' || !n.id) { issues.push({ code: 'bad-node', id: String(n?.id ?? ''), message: 'A node has no id.' }); continue; }
    if (nodeIds.has(n.id)) issues.push({ code: 'duplicate-node-id', id: n.id, message: `Two nodes share the id "${n.id}".` });
    nodeIds.add(n.id);
    if (!NODE_KINDS.includes(n.kind)) issues.push({ code: 'bad-node', id: n.id, message: `Node "${n.label}" has an unknown kind.` });
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) issues.push({ code: 'bad-node', id: n.id, message: `Node "${n.label}" has no position.` });
    if (typeof n.label !== 'string') issues.push({ code: 'bad-node', id: n.id, message: 'A node has no label.' });
  }
  const edgeIds = new Set<string>();
  const pairs = new Set<string>();
  for (const e of plan.edges) {
    if (!e || typeof e.id !== 'string' || !e.id) { issues.push({ code: 'bad-edge', id: String(e?.id ?? ''), message: 'A connection has no id.' }); continue; }
    if (edgeIds.has(e.id)) issues.push({ code: 'duplicate-edge-id', id: e.id, message: `Two connections share the id "${e.id}".` });
    edgeIds.add(e.id);
    if (!EDGE_KINDS.includes(e.kind)) issues.push({ code: 'bad-edge', id: e.id, message: 'A connection has an unknown kind.' });
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) { issues.push({ code: 'dangling-edge', id: e.id, message: 'A connection points at a node that does not exist.' }); continue; }
    if (e.from === e.to) issues.push({ code: 'self-loop', id: e.id, message: 'A connection starts and ends on the same node.' });
    const key = `${e.from}>${e.to}`;
    if (pairs.has(key)) issues.push({ code: 'duplicate-edge', id: e.id, message: 'Two connections join the same pair of nodes in the same direction.' });
    pairs.add(key);
  }
  return issues;
}

/** Drop what cannot be drawn (broken nodes, dangling / self / duplicate connections). Returns the cleaned arrays and how many things were removed or fixed. */
export function repairPlan<T extends Pick<GamePlan, 'nodes' | 'edges'>>(plan: T): { plan: T; fixes: number } {
  let fixes = 0;
  const nodeIds = new Set<string>();
  const nodes: GameNode[] = [];
  for (const n of plan.nodes ?? []) {
    if (!n || typeof n.id !== 'string' || !n.id || nodeIds.has(n.id) || !NODE_KINDS.includes(n.kind)) { fixes++; continue; }
    nodeIds.add(n.id);
    const fixed: GameNode = {
      id: n.id, kind: n.kind, label: typeof n.label === 'string' ? n.label : '',
      x: Number.isFinite(n.x) ? n.x : 0, y: Number.isFinite(n.y) ? n.y : 0,
      ...(typeof n.techniqueId === 'string' && n.techniqueId ? { techniqueId: n.techniqueId } : {}),
    };
    if (fixed.label !== n.label || fixed.x !== n.x || fixed.y !== n.y) fixes++;
    nodes.push(fixed);
  }
  const edgeIds = new Set<string>();
  const pairs = new Set<string>();
  const edges: GameEdge[] = [];
  for (const e of plan.edges ?? []) {
    const key = e ? `${e.from}>${e.to}` : '';
    if (!e || typeof e.id !== 'string' || !e.id || edgeIds.has(e.id) || !EDGE_KINDS.includes(e.kind) || !nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to || pairs.has(key)) { fixes++; continue; }
    edgeIds.add(e.id);
    pairs.add(key);
    edges.push({ id: e.id, from: e.from, to: e.to, kind: e.kind, ...(typeof e.label === 'string' && e.label ? { label: e.label } : {}) });
  }
  return { plan: { ...plan, nodes, edges }, fixes };
}

export const PLAN_FILE_KIND = 'game-plan';
export interface PlanFile { app: 'rollforge'; kind: typeof PLAN_FILE_KIND; schema: 1; exportedAt: string; plan: GamePlan }
export const planToFile = (plan: GamePlan, exportedAt: string): PlanFile => ({ app: 'rollforge', kind: PLAN_FILE_KIND, schema: 1, exportedAt, plan });

const ATTIRES: Attire[] = ['gi', 'nogi', 'both'];
export const PLAN_CONTEXTS: PlanContext[] = ['general', 'competition', 'open-mat', 'objective'];

/** Read an exported plan file (or a bare plan object). The plan always gets a fresh id so an import never overwrites anything. */
export function parsePlanFile(x: unknown, ctx: { uid: () => string; now: string }): { ok: true; plan: GamePlan; fixes: number } | { ok: false; error: string } {
  if (!x || typeof x !== 'object') return { ok: false, error: 'That file is not a ROLLFORGE game plan.' };
  const f = x as Record<string, unknown>;
  if (f.app === 'rollforge' && f.data) return { ok: false, error: 'That is a full ROLLFORGE backup. Restore it from Settings instead.' };
  if (typeof f.schema === 'number' && f.schema > 1) return { ok: false, error: 'This plan was exported by a newer version of ROLLFORGE.' };
  const raw = (f.kind === PLAN_FILE_KIND && f.plan && typeof f.plan === 'object' ? f.plan : f) as Partial<GamePlan>;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return { ok: false, error: 'That file is not a ROLLFORGE game plan.' };
  const { plan, fixes } = repairPlan({ nodes: raw.nodes, edges: raw.edges });
  return {
    ok: true,
    fixes,
    plan: {
      id: ctx.uid(),
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Imported plan',
      ...(typeof raw.description === 'string' && raw.description ? { description: raw.description.slice(0, 600) } : {}),
      attire: ATTIRES.includes(raw.attire as Attire) ? (raw.attire as Attire) : 'both',
      ...(PLAN_CONTEXTS.includes(raw.context as PlanContext) ? { context: raw.context as PlanContext } : {}),
      ...(typeof raw.objective === 'string' && raw.objective.trim() ? { objective: raw.objective.trim().slice(0, 200) } : {}),
      nodes: plan.nodes,
      edges: plan.edges,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    },
  };
}

export function duplicatePlan(plan: GamePlan, ctx: { uid: () => string; now: string; name?: string }): GamePlan {
  return {
    ...plan,
    id: ctx.uid(),
    name: ctx.name ?? `${plan.name} (copy)`,
    nodes: plan.nodes.map((n) => ({ ...n })),
    edges: plan.edges.map((e) => ({ ...e })),
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
}

// ------------------------------------------------------------------------------------------------
// Starter templates (technique ids are real encyclopedia ids; the tests check them against the library)

interface TemplateNode { key: string; kind: GameNodeKind; label: string; techniqueId?: string }
interface TemplateEdge { from: string; to: string; kind: GameEdgeKind; label?: string }
export interface PlanTemplate {
  id: string;
  name: string;
  description: string;
  attire: Attire;
  nodes: TemplateNode[];
  edges: TemplateEdge[];
}

export const TEMPLATES: PlanTemplate[] = [
  {
    id: 'closed-guard-attack-chain',
    name: 'Closed guard attack chain',
    description: 'Three first attacks from closed guard and what each one turns into when your partner defends.',
    attire: 'both',
    nodes: [
      { key: 'cg', kind: 'position', label: 'Closed guard', techniqueId: 'closed-guard-position' },
      { key: 'hip', kind: 'technique', label: 'Hip bump sweep', techniqueId: 'hip-bump-sweep' },
      { key: 'post', kind: 'reaction', label: 'They post a hand on the mat' },
      { key: 'kimura', kind: 'technique', label: 'Kimura from closed guard', techniqueId: 'kimura-from-closed-guard' },
      { key: 'drive', kind: 'reaction', label: 'They drive back into you' },
      { key: 'guillotine', kind: 'technique', label: 'Guillotine choke', techniqueId: 'guillotine-choke' },
      { key: 'armbar', kind: 'technique', label: 'Armbar from closed guard', techniqueId: 'armbar-from-closed-guard' },
      { key: 'pull', kind: 'reaction', label: 'They pull the elbow out' },
      { key: 'triangle', kind: 'technique', label: 'Triangle choke', techniqueId: 'triangle-choke' },
      { key: 'posture', kind: 'reaction', label: 'They posture and hide the arm' },
      { key: 'omoplata', kind: 'technique', label: 'Omoplata', techniqueId: 'omoplata' },
      { key: 'scissor', kind: 'technique', label: 'Scissor sweep', techniqueId: 'scissor-sweep' },
      { key: 'mount', kind: 'position', label: 'Mount', techniqueId: 'mount-position' },
      { key: 'americana', kind: 'technique', label: 'Americana from mount', techniqueId: 'americana-from-mount' },
      { key: 'tap', kind: 'goal', label: 'Finish from mount' },
      { key: 'note', kind: 'note', label: 'Break their posture before every attack' },
    ],
    edges: [
      { from: 'cg', to: 'hip', kind: 'then' },
      { from: 'cg', to: 'scissor', kind: 'then' },
      { from: 'cg', to: 'armbar', kind: 'then' },
      { from: 'hip', to: 'post', kind: 'if-defended' },
      { from: 'hip', to: 'drive', kind: 'if-defended' },
      { from: 'hip', to: 'mount', kind: 'if-success' },
      { from: 'post', to: 'kimura', kind: 'then' },
      { from: 'drive', to: 'guillotine', kind: 'then' },
      { from: 'scissor', to: 'mount', kind: 'if-success' },
      { from: 'mount', to: 'americana', kind: 'then' },
      { from: 'americana', to: 'tap', kind: 'if-success' },
      { from: 'armbar', to: 'pull', kind: 'if-defended' },
      { from: 'pull', to: 'triangle', kind: 'then' },
      { from: 'triangle', to: 'posture', kind: 'if-defended' },
      { from: 'posture', to: 'omoplata', kind: 'then' },
    ],
  },
  {
    id: 'escape-first',
    name: 'Escape first',
    description: 'From the worst spots back to guard: two mount escapes that feed each other, and the way out of side control.',
    attire: 'both',
    nodes: [
      { key: 'mount', kind: 'position', label: 'Mount (bottom)', techniqueId: 'mount-position' },
      { key: 'upa', kind: 'technique', label: 'Trap and roll', techniqueId: 'trap-and-roll-mount-escape' },
      { key: 'base', kind: 'reaction', label: 'They post and base out wide' },
      { key: 'elbow', kind: 'technique', label: 'Elbow-knee escape', techniqueId: 'elbow-knee-mount-escape' },
      { key: 'heavy', kind: 'reaction', label: 'They sit heavy and squeeze the knees' },
      { key: 'topguard', kind: 'position', label: 'On top, inside their closed guard', techniqueId: 'closed-guard-position' },
      { key: 'posture', kind: 'technique', label: 'Posture in closed guard', techniqueId: 'posture-in-closed-guard' },
      { key: 'guard', kind: 'position', label: 'Closed guard (bottom)', techniqueId: 'closed-guard-position' },
      { key: 'side', kind: 'position', label: 'Side control (bottom)', techniqueId: 'side-control-position' },
      { key: 'recover', kind: 'technique', label: 'Side control guard recovery', techniqueId: 'side-control-guard-recovery' },
      { key: 'underhook', kind: 'technique', label: 'Underhook escape', techniqueId: 'side-control-underhook-escape' },
      { key: 'crossface', kind: 'reaction', label: 'They crossface and kill the frames' },
      { key: 'safe', kind: 'goal', label: 'Safe, with a guard to work from' },
      { key: 'note', kind: 'note', label: 'Elbows tight, never flat on your back' },
    ],
    edges: [
      { from: 'mount', to: 'upa', kind: 'then' },
      { from: 'mount', to: 'elbow', kind: 'then' },
      { from: 'upa', to: 'topguard', kind: 'if-success' },
      { from: 'upa', to: 'base', kind: 'if-defended' },
      { from: 'base', to: 'elbow', kind: 'then', label: 'Space opens' },
      { from: 'elbow', to: 'guard', kind: 'if-success' },
      { from: 'elbow', to: 'heavy', kind: 'if-defended' },
      { from: 'heavy', to: 'upa', kind: 'then', label: 'Weight is high' },
      { from: 'topguard', to: 'posture', kind: 'then' },
      { from: 'side', to: 'recover', kind: 'then' },
      { from: 'side', to: 'underhook', kind: 'then' },
      { from: 'recover', to: 'guard', kind: 'if-success' },
      { from: 'recover', to: 'crossface', kind: 'if-defended' },
      { from: 'crossface', to: 'underhook', kind: 'then' },
      { from: 'guard', to: 'safe', kind: 'then' },
      { from: 'posture', to: 'safe', kind: 'then' },
    ],
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const templateTechniqueIds = (t: PlanTemplate): string[] => [...new Set(t.nodes.map((n) => n.techniqueId).filter((x): x is string => !!x))];

/**
 * Build a plan from a template. `hasTechnique` lets the caller drop links to records that are not in the installed
 * library (the node is kept as plain text), so a template can never create a dead link.
 */
export function buildTemplate(t: PlanTemplate, ctx: { uid: () => string; now: string; name?: string; hasTechnique?: (id: string) => boolean; direction?: LayoutDirection }): GamePlan {
  const idOf = new Map<string, string>();
  const nodes: GameNode[] = t.nodes.map((n) => {
    const id = ctx.uid();
    idOf.set(n.key, id);
    const linked = n.techniqueId && (!ctx.hasTechnique || ctx.hasTechnique(n.techniqueId));
    return { id, kind: n.kind, label: n.label, x: 0, y: 0, ...(linked ? { techniqueId: n.techniqueId } : {}) };
  });
  const edges: GameEdge[] = t.edges.map((e) => ({ id: ctx.uid(), from: idOf.get(e.from)!, to: idOf.get(e.to)!, kind: e.kind, ...(e.label ? { label: e.label } : {}) }));
  const laid = applyPositions(nodes, autoLayout(nodes, edges, { direction: ctx.direction ?? 'TB' }));
  return { id: ctx.uid(), name: ctx.name ?? t.name, description: t.description, attire: t.attire, nodes: laid, edges, createdAt: ctx.now, updatedAt: ctx.now };
}

export function blankPlan(ctx: { uid: () => string; now: string; name?: string; attire?: Attire }): GamePlan {
  return { id: ctx.uid(), name: ctx.name?.trim() || 'Untitled plan', attire: ctx.attire ?? 'both', nodes: [], edges: [], createdAt: ctx.now, updatedAt: ctx.now };
}

// ------------------------------------------------------------------------------------------------
// My game: a plan from what the user marked "in my game", starred, or hit in training

export interface GameSource { technique: Technique; inGame: boolean; favourite: boolean; /** times logged as hit */ hits: number }

/** The user's own techniques, marked ones first, then by how often they were hit. Nothing here is guessed. */
export function myGameSources(progress: TechniqueProgress[], sessions: Session[], techniques: Technique[]): GameSource[] {
  const hits = new Map<string, number>();
  for (const s of sessions) for (const t of s.techniques) if (t.outcome === 'hit') hits.set(t.techniqueId, (hits.get(t.techniqueId) ?? 0) + (t.count && t.count > 1 ? Math.floor(t.count) : 1));
  const own = new Map(progress.map((p) => [p.techniqueId, p]));
  return techniques
    .map((technique) => ({ technique, inGame: !!own.get(technique.id)?.inGame, favourite: !!own.get(technique.id)?.favourite, hits: hits.get(technique.id) ?? 0 }))
    .filter((x) => x.inGame || x.favourite || x.hits > 0)
    .sort((a, b) => Number(b.inGame) - Number(a.inGame) || b.hits - a.hits || Number(b.favourite) - Number(a.favourite) || a.technique.name.localeCompare(b.technique.name));
}

/** Techniques of `list` that this plan does not have yet. */
export const missingFromPlan = (plan: Pick<GamePlan, 'nodes'>, list: Technique[]): Technique[] => {
  const have = new Set(plan.nodes.map((n) => n.techniqueId));
  // a record that describes a position is there once that position is a linked node
  const linked = new Set(plan.nodes.filter((n) => n.kind === 'position' && n.techniqueId).map((n) => n.label.trim().toLowerCase()));
  return list.filter((t) => !have.has(t.id) && !(t.category === 'position' && linked.has(POSITION_LABEL[t.position].toLowerCase())));
};

/**
 * Hang techniques under the position each one starts from. Where a technique ends in a position that is also in the plan, it
 * leads there, unless that would close a loop. Nodes that are already in the plan stay where the user put them.
 */
export function addToPlan(plan: GamePlan, list: Technique[], ctx: { uid: () => string; now: string; direction?: LayoutDirection }): GamePlan {
  const fresh = plan.nodes.length === 0;
  const direction = ctx.direction ?? 'TB';
  let nodes = [...plan.nodes];
  const edges = [...plan.edges];
  const positionNode = (p: PositionId) => nodes.find((n) => n.kind === 'position' && n.label.trim().toLowerCase() === POSITION_LABEL[p].toLowerCase());
  const add = (n: Omit<GameNode, 'id' | 'x' | 'y'>, at: Point): GameNode => { const node = { id: ctx.uid(), ...n, ...at }; nodes = [...nodes, node]; return node; };
  const added: { t: Technique; node: GameNode }[] = [];
  for (const t of missingFromPlan(plan, list)) {
    const below = boundsOf(nodes);
    const home = positionNode(t.position) ?? add({ kind: 'position', label: POSITION_LABEL[t.position] }, fresh || !below ? { x: 0, y: 0 } : freeSpot({ x: below.x1 + NODE_W, y: below.y0 + NODE_H / 2 }, nodes, direction));
    if (t.category === 'position') { // the position itself: link the record to its node
      if (!home.techniqueId) nodes = nodes.map((n) => (n.id === home.id ? { ...n, techniqueId: t.id } : n));
      continue;
    }
    const at = fresh ? { x: 0, y: 0 } : placeChild(home.id, nodes, edges, direction);
    const node = add({ kind: 'technique', label: t.name, techniqueId: t.id }, at);
    edges.push({ id: ctx.uid(), from: home.id, to: node.id, kind: 'then' });
    added.push({ t, node });
  }
  for (const { t, node } of added) {
    const to = t.endPosition && t.endPosition !== t.position ? positionNode(t.endPosition) : undefined;
    if (to && !descendants(to.id, buildIndex(nodes, edges)).has(node.id)) edges.push({ id: ctx.uid(), from: node.id, to: to.id, kind: 'if-success' });
  }
  if (fresh) nodes = applyPositions(nodes, autoLayout(nodes, edges, { direction }));
  return { ...plan, nodes, edges, updatedAt: ctx.now };
}

export function buildMyGame(list: Technique[], ctx: { uid: () => string; now: string; name?: string }): GamePlan {
  const only = new Set(list.map((t) => t.attire).filter((a) => a !== 'both'));
  const attire: Attire = only.size === 1 ? [...only][0] : 'both';
  const base = { ...blankPlan({ ...ctx, name: ctx.name?.trim() || 'My game', attire }), description: 'Started from techniques you marked, starred or hit in training. Change anything.' };
  return addToPlan(base, list, ctx);
}

/** Starter plans the app may offer: every technique in them has to pass the gate for this rank. */
export const templatesFor = (allowed: (techniqueId: string) => boolean): PlanTemplate[] => TEMPLATES.filter((t) => templateTechniqueIds(t).every(allowed));

// ------------------------------------------------------------------------------------------------
// Generator (tests and the dev harness use it to build big plans)

export interface GenerateOpts {
  seed?: number;
  /** extra forward connections between branches, as a share of the node count (default 0.05) */
  crossEdges?: number;
  /** how many connections that close a loop to add (default 0) */
  cycles?: number;
  maxChildren?: number;
  maxDepth?: number;
  /** label and optional encyclopedia link for node i */
  describe?: (i: number, kind: GameNodeKind) => { label: string; techniqueId?: string };
  direction?: LayoutDirection;
}

/** Deterministic pseudo-random plan with `n` nodes: one tree plus a few cross connections. */
export function generatePlan(n: number, opts: GenerateOpts = {}): Pick<GamePlan, 'nodes' | 'edges'> {
  let s = (opts.seed ?? 1) >>> 0 || 1;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const maxChildren = opts.maxChildren ?? 3, maxDepth = opts.maxDepth ?? 7;
  const nodes: GameNode[] = [];
  const edges: GameEdge[] = [];
  const depth: number[] = [];
  const kids: number[] = [];
  const pickKind = (i: number): GameNodeKind => {
    if (i === 0) return 'position';
    const r = rand();
    return r < 0.55 ? 'technique' : r < 0.7 ? 'position' : r < 0.86 ? 'reaction' : r < 0.95 ? 'goal' : 'note';
  };
  const pickEdge = (): GameEdgeKind => {
    const r = rand();
    return r < 0.4 ? 'then' : r < 0.65 ? 'if-defended' : r < 0.9 ? 'if-success' : 'counter';
  };
  for (let i = 0; i < n; i++) {
    const kind = pickKind(i);
    const d = opts.describe?.(i, kind) ?? { label: `${NODE_KIND_LABEL[kind]} ${i + 1}` };
    nodes.push({ id: `n${i}`, kind, label: d.label, x: 0, y: 0, ...(d.techniqueId ? { techniqueId: d.techniqueId } : {}) });
    kids.push(0);
    if (i === 0) { depth.push(0); continue; }
    let parent = Math.floor(rand() * i);
    for (let tries = 0; tries < i && (kids[parent] >= maxChildren || depth[parent] >= maxDepth); tries++) parent = (parent + 1) % i;
    kids[parent]++;
    depth.push(depth[parent] + 1);
    edges.push({ id: `e${edges.length}`, from: `n${parent}`, to: `n${i}`, kind: pickEdge() });
  }
  const has = (from: number, to: number) => edges.some((e) => e.from === `n${from}` && e.to === `n${to}`);
  const cross = Math.floor(n * (opts.crossEdges ?? 0.05));
  for (let c = 0, guard = 0; c < cross && guard < cross * 20 && n > 2; guard++) {
    const a = Math.floor(rand() * n), b = Math.floor(rand() * n);
    // forward only (shallower to deeper), so cross connections never close a loop
    if (a === b || depth[a] >= depth[b] || has(a, b)) continue;
    edges.push({ id: `e${edges.length}`, from: `n${a}`, to: `n${b}`, kind: pickEdge() });
    c++;
  }
  for (let c = 0, guard = 0; c < (opts.cycles ?? 0) && guard < 200 && n > 2; guard++) {
    const a = Math.floor(rand() * n), b = Math.floor(rand() * n);
    if (a === b || depth[a] <= depth[b] || has(a, b)) continue;
    edges.push({ id: `e${edges.length}`, from: `n${a}`, to: `n${b}`, kind: 'then' });
    c++;
  }
  return { nodes: applyPositions(nodes, autoLayout(nodes, edges, { direction: opts.direction ?? 'TB' })), edges };
}
