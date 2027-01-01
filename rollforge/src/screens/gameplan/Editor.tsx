// Game plan editor: toolbar, canvas, selection dock (mobile) / side panel (desktop), sheets, undo history, autosave.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { href, nav } from '../../app/router';
import { db, localIso, StaleWriteError, uid } from '../../data/db';
import type { Attire, GameEdge, GameEdgeKind, GameNode, GameNodeKind, GamePlan, Technique } from '../../data/types';
import { techniqueById } from '../../data/techniques';
import {
  EDGE_KINDS, EDGE_KIND_LABEL, NODE_KINDS, NODE_KIND_HELP, NODE_KIND_LABEL, applyPositions, autoLayout, boundsOf, buildIndex, collapseBelow, collapsedAbove, descendants, findOverlaps,
  fitViewport, freeSpot, hiddenCounts, layoutVisible, lineage, placeChild, repairPlan, visibleNodeIds, type LayoutDirection, type LayoutOpts, type Point,
} from '../../logic/gametree';
import { Confirm, Empty, ErrorNote, Loader, Seg, Sheet, useMedia, useSave, useToast, PageHeader } from '../../ui/kit';
import { IBack, ICheck, IClose, ICopy, IDownload, IEdit, IMore, IPlay, IPlus, IRedo, ISearch, ITarget, ITrash, ITree, IUndo } from '../../ui/icons';
import { AddNodeSheet, EdgeKindPicker, NodeKindPicker, TechniquePicker, defaultEdgeKind, techniqueMeta, type Attach, type NewNodeSpec } from './AddNodeSheet';
import { Canvas, EdgeSwatch, KindSwatch, nodeSub, type CanvasHandle } from './Canvas';
import { IConnect, IFit, IFold, IList, IMap, IMinus, ISwap, IUnfold } from './icons';
import { Outline } from './Outline';
import { copyPlan, docOf, exportPlan, loadView, removePlan, saveEditedPlan, useHistory, type Doc, type PlanView } from './store';

/** above this many nodes on screen the editor offers the folded overview */
const BIG_PLAN = 48;

/** how a narrow screen shows a plan: the outline unless the map was chosen */
const VIEW_KEY = 'rollforge:gameplan-mode';
const chosenMap = () => { try { return localStorage.getItem(VIEW_KEY) === 'map'; } catch { return false; } };

type Selection = { type: 'node' | 'edge'; id: string } | null;
type SheetName = null | 'add' | 'find' | 'plan' | 'node' | 'edge' | 'link' | 'delete';
type LoadState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ready'; plan: GamePlan; stored: GamePlan; view: PlanView };

export function Editor({ planId }: { planId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // bumped to read the plan again after another tab changed it
  const [read, setRead] = useState(0);
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([db.gamePlans.get(planId), loadView(planId)])
      .then(([plan, view]) => {
        if (!alive) return;
        if (!plan) { setState({ status: 'missing' }); return; }
        // a stored plan is repaired on the way in so the canvas never has to deal with a dangling connection
        setState({ status: 'ready', plan: { ...plan, ...repairPlan({ nodes: plan.nodes ?? [], edges: plan.edges ?? [] }).plan }, stored: plan, view });
      })
      .catch((e: unknown) => { if (alive) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) }); });
    return () => { alive = false; };
  }, [planId, read]);

  if (state.status === 'loading') return <Loader label="Opening plan" />;
  if (state.status === 'ready') return <EditorReady plan={state.plan} stored={state.stored} view0={state.view} onReload={() => setRead((n) => n + 1)} />;
  return (
    <div className="page">
      <PageHeader title="Game plan" back={{ label: 'Game plans', to: href('/game') }} />
      {state.status === 'missing'
        ? <Empty title="Plan not found" action={<a className="btn" href={href('/game')} data-back>All game plans</a>}>This plan is not on this device. It may have been deleted.</Empty>
        : <ErrorNote>Could not open the plan. {state.message}</ErrorNote>}
    </div>
  );
}

/** Open collapsed branches; if what comes out would sit on top of something, tidy the visible layout in the same step. */
function expandBranches(d: Doc, open: string[], opts: LayoutOpts): { doc: Doc; tidied: boolean } {
  const collapsed = d.collapsed.filter((c) => !open.includes(c));
  if (collapsed.length === d.collapsed.length) return { doc: d, tidied: false };
  const before = visibleNodeIds(d.nodes, d.edges, d.collapsed);
  const after = visibleNodeIds(d.nodes, d.edges, collapsed);
  const clash = findOverlaps(d.nodes.filter((n) => after.has(n.id)), undefined, 6).some(([a, b]) => !before.has(a) || !before.has(b));
  const nodes = clash ? applyPositions(d.nodes, layoutVisible(d.nodes, d.edges, collapsed, opts)) : d.nodes;
  return { doc: { ...d, nodes, collapsed }, tidied: clash };
}

/** In auto layout mode, arrange what is visible; otherwise leave positions alone. */
function tidy(d: Doc, opts: LayoutOpts): Doc {
  if (!d.auto || !d.nodes.length) return d;
  const nodes = applyPositions(d.nodes, layoutVisible(d.nodes, d.edges, d.collapsed, opts));
  return nodes.some((n, i) => n !== d.nodes[i]) ? { ...d, nodes } : d;
}

function EditorReady({ plan, stored, view0, onReload }: { plan: GamePlan; stored: GamePlan; view0: PlanView; onReload: () => void }) {
  const toast = useToast();
  const write = useSave();
  const hist = useHistory<Doc>(docOf(plan, view0));
  const { doc } = hist;
  const [direction, setDirection] = useState<LayoutDirection>(view0.direction);
  const [minimap, setMinimap] = useState(view0.minimap);
  const [sel, setSel] = useState<Selection>(null);
  const [focus, setFocus] = useState(false);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const canvas = useRef<CanvasHandle>(null);
  const narrow = useMedia('(max-width: 959px)');
  const [wantsMap, setWantsMap] = useState(chosenMap);
  const outline = narrow && !wantsMap;
  const showAs = (map: boolean) => {
    setWantsMap(map); setFocus(false);
    try { localStorage.setItem(VIEW_KEY, map ? 'map' : 'list'); } catch { /* storage unavailable */ }
  };

  // ---------------------------------------------------------------- derived graph state
  const ix = useMemo(() => buildIndex(doc.nodes, doc.edges), [doc.nodes, doc.edges]);
  const collapsed = useMemo(() => new Set(doc.collapsed), [doc.collapsed]);
  const visible = useMemo(() => visibleNodeIds(doc.nodes, doc.edges, collapsed, ix), [doc.nodes, doc.edges, collapsed, ix]);
  const visNodes = useMemo(() => (visible.size === doc.nodes.length ? doc.nodes : doc.nodes.filter((n) => visible.has(n.id))), [doc.nodes, visible]);
  const visEdges = useMemo(() => doc.edges.filter((e) => visible.has(e.from) && visible.has(e.to)), [doc.edges, visible]);
  const hidden = useMemo(() => hiddenCounts(doc.nodes, doc.edges, collapsed, visible, ix), [doc.nodes, doc.edges, collapsed, visible, ix]);
  const parents = useMemo(() => new Set([...ix.out].filter(([, out]) => out.length > 0).map(([id]) => id)), [ix]);
  const selNode = sel?.type === 'node' && visible.has(sel.id) ? ix.byId.get(sel.id) : undefined;
  const selEdge = sel?.type === 'edge' ? visEdges.find((e) => e.id === sel.id) : undefined;
  const selNodeId = selNode?.id ?? null;
  const lit = useMemo(() => (focus && selNodeId ? lineage(selNodeId, ix) : null), [focus, selNodeId, ix]);
  const sourceNode = connectFrom && visible.has(connectFrom) ? ix.byId.get(connectFrom) : undefined;

  // latest values for the stable callbacks handed to the (memoised) canvas
  const cur = useRef({ doc, direction, minimap, connectFrom, visible, parents, collapsed, ix, sheet, sel });
  cur.current = { doc, direction, minimap, connectFrom, visible, parents, collapsed, ix, sheet, sel };

  // ---------------------------------------------------------------- autosave (debounced) + "Saved" indicator
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const lastSaved = useRef({ doc, direction, minimap });
  const timer = useRef(0);
  const gone = useRef(false);
  const writing = useRef(0);
  /** the stored row this editor loaded or last wrote: anything else there is another tab's work and is left alone */
  const onDisk = useRef(stored);
  const queue = useRef(Promise.resolve());
  const [stale, setStale] = useState<StaleWriteError['reason'] | null>(null);
  const same = (a: { doc: Doc; direction: LayoutDirection; minimap: boolean }, b: { doc: Doc; direction: LayoutDirection; minimap: boolean }) =>
    a.doc === b.doc && a.direction === b.direction && a.minimap === b.minimap;
  const flush = useCallback(function run(): Promise<void> {
    window.clearTimeout(timer.current);
    timer.current = 0;
    const writeNow = async () => {
      const c = cur.current;
      if (gone.current) return;
      if (same(lastSaved.current, c)) { if (!writing.current) setSaveState((s) => (s === 'saving' ? 'saved' : s)); return; }
      const snapshot = { doc: c.doc, direction: c.direction, minimap: c.minimap };
      const prev = lastSaved.current;
      lastSaved.current = snapshot;
      writing.current++;
      try {
        const next = prev.doc !== snapshot.doc ? planOf(plan, snapshot.doc) : null;
        await saveEditedPlan(onDisk.current, next, { collapsed: snapshot.doc.collapsed, direction: snapshot.direction, minimap: snapshot.minimap, auto: snapshot.doc.auto });
        if (next) onDisk.current = next;
        writing.current--;
        if (!writing.current && !timer.current && same(lastSaved.current, cur.current)) setSaveState('saved');
      } catch (e) {
        writing.current--;
        if (lastSaved.current === snapshot) lastSaved.current = prev;
        setSaveState('error');
        // another tab got there first: stop writing and say so
        if (e instanceof StaleWriteError) { gone.current = true; setStale(e.reason); return; }
        console.error('[gameplan] save failed', e);
        // try again shortly; the edit is still in memory
        if (!gone.current && !timer.current) timer.current = window.setTimeout(() => { void run(); }, 3000);
      }
    };
    // one write at a time, so each one knows what the one before it stored
    queue.current = queue.current.then(writeNow);
    return queue.current;
  }, [plan]);
  useEffect(() => {
    if (gone.current) return;
    if (same(lastSaved.current, { doc, direction, minimap })) {
      // back at what is on disk (an undo followed by a redo): nothing left to write
      window.clearTimeout(timer.current);
      timer.current = 0;
      if (!writing.current) setSaveState((s) => (s === 'saving' ? 'saved' : s));
      return;
    }
    setSaveState('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void flush(); }, 450);
  }, [doc, direction, minimap, flush]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    const onLeave = () => { void flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', onLeave); void flush(); };
  }, [flush]);

  // keep the selected node on screen (the dock takes space on a phone) and drop a selection that no longer exists
  useEffect(() => {
    if (!selNodeId) return;
    const n = cur.current.ix.byId.get(selNodeId);
    if (n) canvas.current?.ensureVisible(n);
  }, [selNodeId]);
  useEffect(() => {
    if (sel && !selNode && !selEdge) setSel(null);
    if (connectFrom && !sourceNode) setConnectFrom(null);
  }, [sel, selNode, selEdge, connectFrom, sourceNode]);

  // ---------------------------------------------------------------- actions
  const { set } = hist;
  /** layout options: the flow direction and the size of the canvas, so separate trees wrap to suit this screen */
  const lopts = useCallback((dir?: LayoutDirection): LayoutOpts => ({ direction: dir ?? cur.current.direction, view: canvas.current?.viewSize() ?? { w: window.innerWidth, h: Math.max(200, window.innerHeight - 110) } }), []);
  const shownOf = (d: Doc) => { const vis = visibleNodeIds(d.nodes, d.edges, d.collapsed); return d.nodes.filter((n) => vis.has(n.id)); };

  /**
   * Commit a structural change. In auto layout mode the visible tree is re-tidied in the same undo step, and the view
   * is shifted so `anchorId` stays where it was on screen.
   */
  const commit = useCallback((next: Doc, anchorId?: string | null): Doc => {
    const before = anchorId ? cur.current.ix.byId.get(anchorId) : undefined;
    const d = tidy(next, lopts());
    set(d);
    if (before && d.auto) {
      const after = d.nodes.find((n) => n.id === anchorId);
      if (after) canvas.current?.panWorld(after.x - before.x, after.y - before.y);
    }
    return d;
  }, [set, lopts]);

  const connect = useCallback((from: string, to: string) => {
    const d = cur.current.doc;
    setConnectFrom(null);
    const existing = d.edges.find((e) => e.from === from && e.to === to);
    if (existing) { setSel({ type: 'edge', id: existing.id }); toast('Already connected'); return; }
    const id = uid();
    const kind = defaultEdgeKind(cur.current.ix.byId.get(from) ?? null);
    commit({ ...d, edges: [...d.edges, { id, from, to, kind }] }, from);
    setSel({ type: 'edge', id });
  }, [commit, toast]);

  const onNodeTap = useCallback((id: string) => {
    const from = cur.current.connectFrom;
    if (from) {
      if (from === id) { toast('Pick a different node'); return; }
      connect(from, id);
      return;
    }
    setSel({ type: 'node', id });
  }, [connect, toast]);
  const onEdgeTap = useCallback((id: string) => { if (!cur.current.connectFrom) setSel({ type: 'edge', id }); }, []);
  const onBackgroundTap = useCallback(() => { if (cur.current.connectFrom) setConnectFrom(null); else setSel(null); }, []);

  const onMove = useCallback((id: string, x: number, y: number) => {
    if (cur.current.doc.auto) toast('Auto layout off. Positions are yours now');
    set((d) => {
      const n = d.nodes.find((m) => m.id === id);
      if (!n) return d;
      const dx = x - n.x, dy = y - n.y;
      const movers = new Set([id]);
      // a collapsed node carries its hidden branch with it
      if (d.collapsed.includes(id)) {
        const vis = visibleNodeIds(d.nodes, d.edges, d.collapsed);
        for (const h of descendants(id, buildIndex(d.nodes, d.edges))) if (!vis.has(h)) movers.add(h);
      }
      // moving a node by hand hands the layout over to the user
      return { ...d, auto: false, nodes: d.nodes.map((m) => (movers.has(m.id) ? { ...m, x: m.x + dx, y: m.y + dy } : m)) };
    });
  }, [set, toast]);

  /** open collapsed branches; returns the new doc */
  const openBranches = useCallback((ids: string[], anchorId?: string | null): Doc => {
    const c = cur.current;
    if (c.doc.auto) return commit({ ...c.doc, collapsed: c.doc.collapsed.filter((x) => !ids.includes(x)) }, anchorId);
    const r = expandBranches(c.doc, ids, lopts());
    set(r.doc);
    if (r.tidied) { canvas.current?.fitPoints(shownOf(r.doc)); toast('Layout tidied to make room'); }
    return r.doc;
  }, [commit, set, toast, lopts]);

  const toggleFold = useCallback((id: string) => {
    const c = cur.current;
    if (c.collapsed.has(id)) openBranches([id], id);
    else if (c.parents.has(id)) {
      commit({ ...c.doc, collapsed: [...c.doc.collapsed, id] }, id);
      setSel({ type: 'node', id });
    }
  }, [commit, openBranches]);

  const addNode = (spec: NewNodeSpec, attach: Attach | null) => {
    const c = cur.current;
    let d = c.doc;
    if (attach && c.collapsed.has(attach.parentId)) d = d.auto ? { ...d, collapsed: d.collapsed.filter((x) => x !== attach.parentId) } : expandBranches(d, [attach.parentId], lopts()).doc;
    const shown = shownOf(d);
    const centre = canvas.current?.viewCenter() ?? { x: 0, y: 0 };
    const p: Point = attach ? placeChild(attach.parentId, shown, d.edges, c.direction) : freeSpot({ x: Math.round(centre.x), y: Math.round(centre.y) }, shown, c.direction);
    const id = uid();
    const node: GameNode = { id, kind: spec.kind, label: spec.label, x: p.x, y: p.y, ...(spec.techniqueId ? { techniqueId: spec.techniqueId } : {}) };
    const edges = attach ? [...d.edges, { id: uid(), from: attach.parentId, to: id, kind: attach.edgeKind }] : d.edges;
    commit({ ...d, nodes: [...d.nodes, node], edges }, attach?.parentId);
    setSheet(null);
    setSel({ type: 'node', id });
  };

  const updateNode = (id: string, patch: Partial<Pick<GameNode, 'label' | 'kind' | 'techniqueId'>>, key?: string) => {
    set((d) => ({
      ...d,
      nodes: d.nodes.map((n) => {
        if (n.id !== id) return n;
        const next: GameNode = { ...n, ...patch };
        // only techniques and positions can point at an encyclopedia record
        if (next.techniqueId === undefined || (next.kind !== 'technique' && next.kind !== 'position')) delete next.techniqueId;
        return next;
      }),
    }), key);
  };
  const linkNode = (id: string, t: Technique) => {
    const n = cur.current.ix.byId.get(id);
    if (!n) return;
    updateNode(id, { techniqueId: t.id, kind: t.category === 'position' ? 'position' : 'technique', label: n.label.trim() && n.techniqueId === undefined ? n.label : t.name });
    setSheet(null);
  };
  const deleteNode = (id: string) => {
    const d = cur.current.doc;
    commit({ ...d, nodes: d.nodes.filter((n) => n.id !== id), edges: d.edges.filter((e) => e.from !== id && e.to !== id), collapsed: d.collapsed.filter((c) => c !== id) });
    setSel(null);
    setSheet(null);
  };
  const updateEdge = (id: string, patch: Partial<Pick<GameEdge, 'kind' | 'label'>>, key?: string) => {
    set((d) => ({
      ...d,
      edges: d.edges.map((e) => {
        if (e.id !== id) return e;
        const next: GameEdge = { ...e, ...patch };
        if (!next.label) delete next.label;
        return next;
      }),
    }), key);
  };
  const reverseEdge = (id: string) => {
    const d = cur.current.doc;
    const e = d.edges.find((x) => x.id === id);
    if (!e) return;
    if (d.edges.some((x) => x.from === e.to && x.to === e.from)) { toast('Already connected the other way'); return; }
    commit({ ...d, edges: d.edges.map((x) => (x.id === id ? { ...x, from: e.to, to: e.from } : x)) }, e.from);
  };
  const deleteEdge = (id: string) => {
    const d = cur.current.doc;
    const e = d.edges.find((x) => x.id === id);
    commit({ ...d, edges: d.edges.filter((x) => x.id !== id) }, e?.from);
    setSel(null);
    setSheet(null);
  };
  const deleteSelection = () => {
    const s = cur.current.sel;
    if (s?.type === 'node') deleteNode(s.id);
    else if (s?.type === 'edge') deleteEdge(s.id);
  };

  const fitShown = (d: Doc) => {
    const litNow = focus && selNodeId ? lineage(selNodeId, buildIndex(d.nodes, d.edges)) : null;
    const shown = shownOf(d);
    const pts = litNow ? shown.filter((n) => litNow.has(n.id)) : shown;
    canvas.current?.fitPoints(pts.length ? pts : shown);
  };
  /** The Layout button: arrange the tree now and keep it tidy from here on; press again to hand positions back. */
  const toggleAuto = () => {
    const d = cur.current.doc;
    if (!d.nodes.length) { toast('Add a node first'); return; }
    if (d.auto) { set({ ...d, auto: false }); toast('Auto layout off. Nodes stay where you put them'); return; }
    const next = tidy({ ...d, auto: true }, lopts());
    set(next);
    fitShown(next);
    toast('Auto layout on. The tree stays tidy as you edit');
  };
  const changeDirection = (dir: LayoutDirection) => {
    setDirection(dir);
    const d = cur.current.doc;
    if (!d.nodes.length) return;
    const next = tidy({ ...d, auto: true }, lopts(dir));
    set(next);
    fitShown(next);
  };
  const collapseAll = (forceAuto = false) => {
    const d = cur.current.doc;
    const ids = collapseBelow(d.nodes, d.edges, 1);
    if (!ids.length) { toast('Nothing to collapse'); return; }
    const next = commit({ ...d, collapsed: ids, auto: d.auto || forceAuto });
    setSheet(null);
    canvas.current?.fitPoints(shownOf(next));
  };
  const expandAll = () => {
    const c = cur.current;
    if (!c.doc.collapsed.length) { toast('Everything is already open'); return; }
    const next = openBranches(c.doc.collapsed);
    setSheet(null);
    canvas.current?.fitPoints(next.nodes);
  };
  const reveal = (id: string) => {
    const c = cur.current;
    const open = collapsedAbove(id, c.doc.collapsed, c.ix);
    const d = open.length ? openBranches(open) : c.doc;
    const n = d.nodes.find((x) => x.id === id);
    setSheet(null);
    setSel({ type: 'node', id });
    if (n) canvas.current?.centerOn(n, 0.85);
  };
  const toggleFocus = () => {
    const next = !focus;
    setFocus(next);
    if (next && selNodeId) {
      const keep = lineage(selNodeId, ix);
      canvas.current?.fitPoints(visNodes.filter((n) => keep.has(n.id)));
    } else if (next) toast('Select a node to focus on its branch');
  };
  const startConnect = (id: string) => { setSheet(null); setConnectFrom(id); };

  const duplicate = async () => {
    await flush();
    const copy = await copyPlan(plan.id);
    if (!copy) return;
    toast('Plan duplicated');
    nav(`/game/${copy.id}`);
  };
  const destroy = async () => {
    await flush(); // the last edits come back too if the delete is undone
    gone.current = true;
    window.clearTimeout(timer.current);
    if (await write(() => removePlan(plan.id, doc.name || 'Untitled plan'), 'Plan deleted')) nav('/game', true);
    else gone.current = false;
  };

  // On a big plan, work out whether the other flow direction would fit this screen noticeably better.
  const bigHint = visNodes.length > BIG_PLAN && !hintDismissed && !connectFrom && !focus;
  const roomier = useMemo(() => {
    if (!bigHint) return null;
    const view = canvas.current?.viewSize() ?? { w: window.innerWidth, h: Math.max(200, window.innerHeight - 110) };
    const other: LayoutDirection = direction === 'TB' ? 'LR' : 'TB';
    const shown = new Set(visNodes.map((n) => n.id));
    const zoomOf = (pts: Point[]) => fitViewport(boundsOf(pts), view.w, view.h, 24, 1).k;
    const now = zoomOf(visNodes);
    const alt = zoomOf(Object.values(autoLayout(visNodes, doc.edges.filter((e) => shown.has(e.from) && shown.has(e.to)), { direction: other, view })));
    return alt > now * 1.3 ? { dir: other, gain: alt / now } : null;
  }, [bigHint, visNodes, doc.edges, direction]);

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = cur.current;
      const t = e.target as HTMLElement | null;
      if (c.sheet || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) hist.redo(); else hist.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); hist.redo(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && c.sel) { e.preventDefault(); deleteSelection(); }
      else if (e.key === 'Escape') { if (c.connectFrom) setConnectFrom(null); else setSel(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hist.undo, hist.redo]);

  // ---------------------------------------------------------------- pieces
  const selTechnique = selNode?.techniqueId ? techniqueById(selNode.techniqueId) : undefined;
  const selHidden = selNode ? hidden.get(selNode.id) ?? 0 : 0;
  const selCanFold = !!selNode && parents.has(selNode.id);
  const edgeFrom = selEdge ? ix.byId.get(selEdge.from) : undefined;
  const edgeTo = selEdge ? ix.byId.get(selEdge.to) : undefined;
  const existingChildTechniqueIds = useMemo(
    () => new Set(selNode ? (ix.out.get(selNode.id) ?? []).map((e) => ix.byId.get(e.to)?.techniqueId).filter((x): x is string => !!x) : []),
    [selNode, ix],
  );

  const nodeForm = selNode && (
    <NodeForm
      node={selNode} technique={selTechnique} outgoing={ix.out.get(selNode.id) ?? []} incoming={ix.inn.get(selNode.id) ?? []} labelOf={(id) => ix.byId.get(id)?.label || 'Untitled'}
      onLabel={(label) => updateNode(selNode.id, { label }, `label:${selNode.id}`)}
      onKind={(kind) => updateNode(selNode.id, { kind })}
      onUnlink={() => updateNode(selNode.id, { techniqueId: undefined })}
      onLink={() => setSheet('link')}
      onJump={(id) => reveal(id)}
    />
  );
  const edgeForm = selEdge && edgeFrom && edgeTo && (
    <EdgeForm
      edge={selEdge} from={edgeFrom} to={edgeTo}
      onKind={(kind) => updateEdge(selEdge.id, { kind })}
      onLabel={(label) => updateEdge(selEdge.id, { label }, `elabel:${selEdge.id}`)}
      onJump={(id) => reveal(id)}
    />
  );

  return (
    <div className="gp-editor" data-save={saveState} data-nodes={doc.nodes.length} data-edges={doc.edges.length} data-undo={hist.undoDepth}>
      <h1 className="sr-only">{doc.name || 'Untitled plan'}</h1>
      <div className="gp-head">
        <div className="gp-bar">
          <a className="icon-btn" href={href('/game')} data-back aria-label="All game plans"><IBack /></a>
          <button type="button" className="gp-name" onClick={() => setSheet('plan')} title="Plan options">{doc.name || 'Untitled plan'}</button>
          <span className={`gp-saved${saveState === 'error' ? ' err' : ''}`} role="status" aria-live="polite">
            {saveState === 'saved' ? <><ICheck size={14} />Saved</> : saveState === 'saving' ? 'Saving' : 'Not saved'}
          </span>
          <button type="button" className="icon-btn" aria-label="Undo" title="Undo" disabled={!hist.canUndo} onClick={hist.undo}><IUndo /></button>
          <button type="button" className="icon-btn" aria-label="Redo" title="Redo" disabled={!hist.canRedo} onClick={hist.redo}><IRedo /></button>
          <button type="button" className="icon-btn" aria-label="Plan options" title="Plan options" onClick={() => setSheet('plan')}><IMore /></button>
        </div>
        <div className="gp-tools" role="toolbar" aria-label="Plan tools">
          <button type="button" className="gp-tool add" onClick={() => setSheet('add')} aria-label="Add node"><IPlus size={20} />Add</button>
          {narrow && (outline
            ? <button type="button" className="gp-tool" onClick={() => showAs(true)} aria-label="Map: show the plan as a diagram" title="Map: the plan as a diagram you can drag and zoom"><IMap size={20} />Map</button>
            : <button type="button" className="gp-tool" onClick={() => showAs(false)} aria-label="List: show the plan as an outline" title="List: the plan as an outline you can read"><IList size={20} />List</button>)}
          {!outline && <button type="button" className="gp-tool" aria-pressed={doc.auto} onClick={toggleAuto} aria-label="Layout: arrange automatically" title="Auto layout: arrange the tree and keep it tidy as you edit"><ITree size={20} />Layout</button>}
          {!outline && <button type="button" className="gp-tool" aria-pressed={focus} onClick={toggleFocus} aria-label="Focus mode" title="Focus: show only the selected node's branch"><ITarget size={20} />Focus</button>}
          <button type="button" className="gp-tool" onClick={() => setSheet('find')} aria-label="Find a node"><ISearch size={20} />Find</button>
          <a className="gp-tool" href={href(`/game/${plan.id}/play`)} aria-disabled={doc.nodes.length === 0} aria-label="Play: what happens next?" onClick={() => { void flush(); }}><IPlay size={20} />Play</a>
        </div>
      </div>

      <div className="gp-body">
        <div className="gp-main">
          <div className="gp-stage">
            {outline ? (
              <Outline nodes={doc.nodes} edges={doc.edges} ix={ix} collapsed={collapsed} hidden={hidden} selNode={selNodeId} selEdge={selEdge?.id ?? null} onNode={onNodeTap} onEdge={onEdgeTap} />
            ) : (
              <Canvas
                ref={canvas} nodes={visNodes} edges={visEdges} direction={direction} selectedNode={selNodeId} selectedEdge={selEdge?.id ?? null} lit={lit} connectFrom={sourceNode?.id ?? null}
                hidden={hidden} parents={parents} minimap={minimap} onNodeTap={onNodeTap} onEdgeTap={onEdgeTap} onBackgroundTap={onBackgroundTap} onMove={onMove} onToggleFold={toggleFold}
              />
            )}
            {sourceNode ? (
              <div className="gp-banner" role="status">
                <div className="grow">Tap the node that follows <b>{sourceNode.label || 'Untitled'}</b></div>
                <button type="button" className="gp-act" onClick={() => setConnectFrom(null)}>Cancel</button>
              </div>
            ) : focus ? (
              <div className="gp-focus-tag"><i />{selNode ? 'Focus: this branch only' : 'Focus: select a node'}</div>
            ) : !outline && visNodes.length > BIG_PLAN && !hintDismissed ? (
              <div className="gp-banner quiet" role="status">
                <div className="grow">
                  <b>{visNodes.length} nodes on screen.</b> Overview folds every branch so you can open one line at a time.
                  {roomier && <> {roomier.dir === 'LR' ? 'Left to right' : 'Top down'} fits this plan {roomier.gain.toFixed(1)}× larger on this screen.</>}
                </div>
                <div className="gp-banner-acts">
                  <button type="button" className="gp-act" onClick={() => { collapseAll(true); setHintDismissed(true); }}>Overview</button>
                  {roomier && <button type="button" className="gp-act" onClick={() => changeDirection(roomier.dir)}>{roomier.dir === 'LR' ? 'Left to right' : 'Top down'}</button>}
                </div>
                <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setHintDismissed(true)}><IClose size={20} /></button>
              </div>
            ) : null}
            {doc.nodes.length === 0 && (
              <div className="gp-start">
                <div className="panel stack">
                  <div className="ticks" style={{ width: 64 }} />
                  <h2 className="display d-sm">Build your game</h2>
                  <p className="muted small">A game plan is a map of what you do and what happens next. Three moves get you there.</p>
                  <ol className="gp-steps">
                    <li><span className="n">01</span><div><b>Add</b><span>Start with a position you reach often, then add what you do from it.</span></div></li>
                    <li><span className="n">02</span><div><b>Connect</b><span>Select a node, press Connect and tap what follows: if it works, if they defend, their counter.</span></div></li>
                    {outline
                      ? <li><span className="n">03</span><div><b>Read</b><span>The plan is written here as a list. Map shows the same plan as a diagram you can drag and zoom.</span></div></li>
                      : <li><span className="n">03</span><div><b>Auto layout</b><span>Layout keeps the tree tidy while you build. Drag a node to take over and place things by hand.</span></div></li>}
                  </ol>
                  <button type="button" className="btn primary block" onClick={() => setSheet('add')}><IPlus size={18} />Add first node</button>
                </div>
              </div>
            )}
            {!outline && (
              <div className="gp-zoom" role="group" aria-label="Zoom">
                <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => canvas.current?.zoomBy(1.3)}><IPlus size={20} /></button>
                <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => canvas.current?.zoomBy(1 / 1.3)}><IMinus size={20} /></button>
                <button type="button" aria-label="Fit to screen" title="Fit to screen" onClick={() => canvas.current?.fitAll()}><IFit size={20} /></button>
              </div>
            )}
          </div>

          {selNode && !sourceNode && (
            <div className="gp-dock" role="region" aria-label="Selected node">
              <div className="gp-dock-h">
                <KindSwatch kind={selNode.kind} width={40} />
                <div className="grow">
                  <div className="gp-dock-t">{selNode.label || 'Untitled'}</div>
                  <div className="gp-dock-s">{nodeSub(selNode)}{selHidden ? ` · ${selHidden} hidden` : ''}</div>
                </div>
                <button type="button" className="icon-btn" aria-label="Deselect" onClick={() => setSel(null)}><IClose /></button>
              </div>
              <div className="gp-acts">
                <button type="button" className="gp-act red" onClick={() => setSheet('add')}><IPlus size={16} />Next step</button>
                <button type="button" className="gp-act" onClick={() => startConnect(selNode.id)}><IConnect size={16} />Connect</button>
                <button type="button" className="gp-act" onClick={() => setSheet('node')}><IEdit size={16} />Edit</button>
                {selCanFold && (
                  <button type="button" className="gp-act" onClick={() => toggleFold(selNode.id)}>
                    {collapsed.has(selNode.id) ? <><IUnfold size={16} />Expand</> : <><IFold size={16} />Collapse</>}
                  </button>
                )}
                {selTechnique && <a className="gp-act" href={href(`/learn/t/${selTechnique.id}`)}>Open technique</a>}
                <button type="button" className="gp-act danger" onClick={() => deleteNode(selNode.id)}><ITrash size={16} />Delete</button>
              </div>
            </div>
          )}
          {selEdge && edgeFrom && edgeTo && !sourceNode && (
            <div className="gp-dock" role="region" aria-label="Selected connection">
              <div className="gp-dock-h">
                <EdgeSwatch kind={selEdge.kind} width={40} />
                <div className="grow">
                  <div className="gp-dock-t">{edgeFrom.label || 'Untitled'} → {edgeTo.label || 'Untitled'}</div>
                  <div className="gp-dock-s">Connection · {EDGE_KIND_LABEL[selEdge.kind]}{selEdge.label ? ` · ${selEdge.label}` : ''}</div>
                </div>
                <button type="button" className="icon-btn" aria-label="Deselect" onClick={() => setSel(null)}><IClose /></button>
              </div>
              <div className="gp-acts" role="group" aria-label="Connection kind">
                {EDGE_KINDS.map((k) => <button key={k} type="button" className="gp-act" aria-pressed={selEdge.kind === k} onClick={() => updateEdge(selEdge.id, { kind: k })}>{EDGE_KIND_LABEL[k]}</button>)}
                <button type="button" className="gp-act" onClick={() => setSheet('edge')}><IEdit size={16} />Label</button>
                <button type="button" className="gp-act danger" onClick={() => deleteEdge(selEdge.id)}><ITrash size={16} />Delete</button>
              </div>
            </div>
          )}
        </div>

        <aside className="gp-side" aria-label="Details">
          {selNode ? (
            <>
              <div className="row between"><h2 className="label">Selected node</h2><button type="button" className="linkish" onClick={() => setSel(null)}>Deselect</button></div>
              {nodeForm}
              <div className="gp-actgrid">
                <button type="button" className="gp-act red span" onClick={() => setSheet('add')}><IPlus size={16} />Add next step</button>
                <button type="button" className="gp-act" onClick={() => startConnect(selNode.id)}><IConnect size={16} />Connect</button>
                <button type="button" className="gp-act" disabled={!selCanFold} style={selCanFold ? undefined : { opacity: 0.4, pointerEvents: 'none' }} onClick={() => toggleFold(selNode.id)}>
                  {collapsed.has(selNode.id) ? <><IUnfold size={16} />Expand</> : <><IFold size={16} />Collapse</>}
                </button>
                <button type="button" className="gp-act danger span" onClick={() => deleteNode(selNode.id)}><ITrash size={16} />Delete node</button>
              </div>
            </>
          ) : selEdge && edgeForm ? (
            <>
              <div className="row between"><h2 className="label">Selected connection</h2><button type="button" className="linkish" onClick={() => setSel(null)}>Deselect</button></div>
              {edgeForm}
              <div className="gp-actgrid">
                <button type="button" className="gp-act" onClick={() => reverseEdge(selEdge.id)}><ISwap size={16} />Reverse</button>
                <button type="button" className="gp-act danger" onClick={() => deleteEdge(selEdge.id)}><ITrash size={16} />Delete</button>
              </div>
            </>
          ) : (
            <>
              <div className="stack tight">
                <span className="label">Game plan</span>
                <h2 className="display d-sm" style={{ overflowWrap: 'anywhere' }}>{doc.name || 'Untitled plan'}</h2>
                {doc.description && <p className="muted small">{doc.description}</p>}
              </div>
              <div className="grid-3" style={{ gridTemplateColumns: '1fr 1.4fr 1fr' }}>
                <div className="stat"><span className="num" style={{ fontSize: '1.625rem' }}>{doc.nodes.length}</span><span className="stat-n">nodes</span></div>
                <div className="stat"><span className="num" style={{ fontSize: '1.625rem' }}>{doc.edges.length}</span><span className="stat-n">connections</span></div>
                <div className="stat"><span className="num" style={{ fontSize: '1.625rem' }}>{doc.nodes.length - visible.size}</span><span className="stat-n">hidden</span></div>
              </div>
              <button type="button" className="btn sm" style={{ minHeight: 44 }} onClick={() => setSheet('plan')}><IEdit size={16} />Plan options</button>
              <div className="note">Select a node to edit it, add the next step or connect it. Drag the background to move around; scroll to zoom. {doc.auto ? 'Auto layout is on: the tree re-arranges as you edit.' : 'Auto layout is off: nodes stay where you put them.'}</div>
              <span className="label hr-label">Legend</span>
              <Legend />
            </>
          )}
        </aside>
      </div>

      {!stale && sheet === 'add' && <AddNodeSheet parent={selNode ?? null} existingChildTechniqueIds={existingChildTechniqueIds} onAdd={addNode} onClose={() => setSheet(null)} />}
      {sheet === 'find' && <FindSheet nodes={doc.nodes} visible={visible} onPick={reveal} onClose={() => setSheet(null)} />}
      {sheet === 'node' && selNode && (
        <Sheet title="Edit node" onClose={() => setSheet(null)} footer={<button className="btn grow" onClick={() => setSheet(null)}>Done</button>}>{nodeForm}</Sheet>
      )}
      {sheet === 'edge' && selEdge && (
        <Sheet
          title="Edit connection" onClose={() => setSheet(null)}
          footer={<><button className="btn ghost" onClick={() => reverseEdge(selEdge.id)}><ISwap size={16} />Reverse</button><button className="btn grow" onClick={() => setSheet(null)}>Done</button></>}
        >{edgeForm}</Sheet>
      )}
      {sheet === 'link' && selNode && (
        <Sheet title="Link to encyclopedia" onClose={() => setSheet(null)}><TechniquePicker onPick={(t) => linkNode(selNode.id, t)} autoFocus /></Sheet>
      )}
      {sheet === 'plan' && (
        <Sheet title="Plan options" onClose={() => setSheet(null)} footer={<button className="btn grow" onClick={() => setSheet(null)}>Done</button>}>
          <label className="field"><span>Name</span>
            <input className="input" value={doc.name} maxLength={80} onChange={(e) => set((d) => ({ ...d, name: e.target.value }), 'name')} />
          </label>
          <div className="field"><span className="field-l">Attire</span>
            <Seg<Attire> value={doc.attire} onChange={(attire) => set((d) => ({ ...d, attire }))} label="Attire" options={[{ value: 'both', label: 'Both' }, { value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
          </div>
          <label className="field"><span>Notes</span>
            <textarea className="textarea" value={doc.description} maxLength={600} placeholder="What this plan is for" onChange={(e) => set((d) => ({ ...d, description: e.target.value }), 'description')} />
          </label>
          <span className="label hr-label">View</span>
          <div className="field"><span className="field-l">Auto layout direction</span>
            <Seg<LayoutDirection> value={direction} onChange={changeDirection} label="Auto layout direction" options={[{ value: 'TB', label: 'Top down' }, { value: 'LR', label: 'Left to right' }]} />
            <small className="tiny dim">Changing this turns auto layout on and re-arranges the tree. Left to right packs large plans tighter.</small>
          </div>
          <div className="grid-2">
            <button type="button" className="gp-act" onClick={() => collapseAll()}><IFold size={16} />Collapse all</button>
            <button type="button" className="gp-act" onClick={expandAll}><IUnfold size={16} />Expand all</button>
          </div>
          <button type="button" className="gp-switch" aria-pressed={minimap} onClick={() => setMinimap(!minimap)}>Minimap<i /></button>
          <span className="label hr-label">Legend</span>
          <Legend />
          <span className="label hr-label">Plan file</span>
          <div className="gp-menu">
            <button type="button" onClick={() => { exportPlan(planOf(plan, doc)).then((ok) => toast(ok ? 'Plan exported' : 'Export was not saved')); }}><IDownload size={20} />Export as JSON</button>
            <button type="button" onClick={() => { void duplicate(); }}><ICopy size={20} />Duplicate plan</button>
            <button type="button" className="danger" onClick={() => setSheet('delete')}><ITrash size={20} />Delete plan</button>
          </div>
        </Sheet>
      )}
      {stale && (
        <Sheet
          title={stale === 'deleted' ? 'Plan deleted in another tab' : 'Plan changed in another tab'} onClose={onReload}
          footer={<button type="button" className="btn primary grow" onClick={onReload}>{stale === 'deleted' ? 'OK' : 'Load the latest'}</button>}
        >
          <p>{stale === 'deleted'
            ? 'Your last change was not saved, and the plan stays deleted.'
            : 'Your last change was not saved, so nothing from the other tab is lost. Load the plan as it is now, then make the change again.'}</p>
        </Sheet>
      )}
      {sheet === 'delete' && !stale && (
        <Confirm
          title="Delete this plan?" danger confirm="Delete plan" onClose={() => setSheet(null)} onConfirm={() => { void destroy(); }}
          body={<>“{doc.name || 'Untitled plan'}” and its {doc.nodes.length} {doc.nodes.length === 1 ? 'node' : 'nodes'} will be removed from this device. You can undo this in the list of plans straight afterwards.</>}
        />
      )}
    </div>
  );
}

function planOf(plan: GamePlan, doc: Doc): GamePlan {
  const description = doc.description.trim();
  return {
    id: plan.id, name: doc.name.trim() || 'Untitled plan', ...(description ? { description } : {}), attire: doc.attire,
    nodes: doc.nodes, edges: doc.edges, createdAt: plan.createdAt, updatedAt: localIso(),
  };
}

// ------------------------------------------------------------------------------------------------
// Forms shared by the desktop side panel and the mobile sheets

function NodeForm({ node, technique, outgoing, incoming, labelOf, onLabel, onKind, onLink, onUnlink, onJump }: {
  node: GameNode; technique: Technique | undefined; outgoing: GameEdge[]; incoming: GameEdge[]; labelOf: (id: string) => string;
  onLabel: (v: string) => void; onKind: (k: GameNodeKind) => void; onLink: () => void; onUnlink: () => void; onJump: (id: string) => void;
}) {
  const linkable = node.kind === 'technique' || node.kind === 'position';
  return (
    <div className="stack">
      <label className="field"><span>Label</span>
        <input className="input" value={node.label} maxLength={80} placeholder="Name this node" onChange={(e) => onLabel(e.target.value)} />
      </label>
      <div className="field"><span className="field-l">Kind</span><NodeKindPicker value={node.kind} onChange={onKind} /></div>
      {linkable && (
        <div className="field">
          <span className="field-l">Encyclopedia</span>
          {node.techniqueId && technique ? (
            <div className="panel stack tight">
              <div><div className="item-t">{technique.name}</div><div className="item-s">{techniqueMeta(technique)}</div></div>
              <div className="row wrap" style={{ gap: 6 }}>
                <a className="gp-act" href={href(`/learn/t/${technique.id}`)}>Open technique</a>
                <button type="button" className="gp-act" onClick={onLink}>Change</button>
                <button type="button" className="gp-act" onClick={onUnlink}>Unlink</button>
              </div>
            </div>
          ) : node.techniqueId ? (
            <div className="stack tight">
              <div className="note warn">This node links to “{node.techniqueId}”, which is not in the installed library.</div>
              <div className="row" style={{ gap: 6 }}><button type="button" className="gp-act" onClick={onLink}>Relink</button><button type="button" className="gp-act" onClick={onUnlink}>Unlink</button></div>
            </div>
          ) : (
            <button type="button" className="gp-act" onClick={onLink}><ISearch size={16} />Link to a technique or position</button>
          )}
        </div>
      )}
      {outgoing.length > 0 && (
        <div className="field"><span className="field-l">Leads to</span>
          <div className="gp-links">
            {outgoing.map((e) => (
              <button key={e.id} type="button" className="gp-link" onClick={() => onJump(e.to)}><span className="tag">{EDGE_KIND_LABEL[e.kind]}</span><span className="t">{labelOf(e.to)}</span></button>
            ))}
          </div>
        </div>
      )}
      {incoming.length > 0 && (
        <div className="field"><span className="field-l">Comes from</span>
          <div className="gp-links">
            {incoming.map((e) => (
              <button key={e.id} type="button" className="gp-link" onClick={() => onJump(e.from)}><span className="tag">{EDGE_KIND_LABEL[e.kind]}</span><span className="t">{labelOf(e.from)}</span></button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EdgeForm({ edge, from, to, onKind, onLabel, onJump }: {
  edge: GameEdge; from: GameNode; to: GameNode; onKind: (k: GameEdgeKind) => void; onLabel: (v: string) => void; onJump: (id: string) => void;
}) {
  return (
    <div className="stack">
      <div className="gp-links">
        <button type="button" className="gp-link" onClick={() => onJump(from.id)}><span className="tag">From</span><span className="t">{from.label || 'Untitled'}</span></button>
        <button type="button" className="gp-link" onClick={() => onJump(to.id)}><span className="tag">To</span><span className="t">{to.label || 'Untitled'}</span></button>
      </div>
      <div className="field"><span className="field-l">Kind</span><EdgeKindPicker value={edge.kind} onChange={onKind} /></div>
      <label className="field"><span>Label (optional)</span>
        <input className="input" value={edge.label ?? ''} maxLength={28} placeholder="For example: they post a hand" onChange={(e) => onLabel(e.target.value)} />
      </label>
    </div>
  );
}

function Legend() {
  return (
    <div className="gp-legend">
      {NODE_KINDS.map((k) => <Fragment key={k}><KindSwatch kind={k} width={52} /><span><b>{NODE_KIND_LABEL[k]}</b> · {NODE_KIND_HELP[k].toLowerCase()}</span></Fragment>)}
      {EDGE_KINDS.map((k) => <Fragment key={k}><EdgeSwatch kind={k} width={52} /><span><b>{EDGE_KIND_LABEL[k]}</b></span></Fragment>)}
    </div>
  );
}

function FindSheet({ nodes, visible, onPick, onClose }: { nodes: GameNode[]; visible: Set<string>; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = nodes.filter((n) => { const h = `${n.label} ${nodeSub(n)}`.toLowerCase(); return words.every((w) => h.includes(w)); });
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [nodes, q]);
  return (
    <Sheet title="Find a node" onClose={onClose}>
      <div className="search">
        <ISearch size={20} />
        <input className="input" type="search" value={q} autoFocus placeholder="Search this plan" aria-label="Search this plan" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) onPick(results[0].id); }} />
      </div>
      {nodes.length === 0 ? (
        <div className="note">This plan has no nodes yet.</div>
      ) : results.length === 0 ? (
        <div className="note">No node in this plan matches “{q}”.</div>
      ) : (
        <>
          <span className="label">{results.length} {results.length === 1 ? 'node' : 'nodes'}</span>
          <div className="list">
            {results.slice(0, 60).map((n) => (
              <button key={n.id} type="button" className="item" onClick={() => onPick(n.id)}>
                <KindSwatch kind={n.kind} width={40} />
                <div className="grow"><div className="item-t">{n.label || 'Untitled'}</div><div className="item-s">{nodeSub(n)}{visible.has(n.id) ? '' : ' · in a collapsed branch'}</div></div>
              </button>
            ))}
          </div>
          {results.length > 60 && <p className="tiny dim">Showing the first 60. Keep typing to narrow it down.</p>}
        </>
      )}
    </Sheet>
  );
}
