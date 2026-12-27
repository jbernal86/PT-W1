import { describe, expect, it } from 'vitest';
import type { GameEdge, GameEdgeKind, GameNode, GameNodeKind, Session, TechniqueProgress } from '../data/types';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES, techniqueById } from '../data/techniques';
import { suggestGate } from './youth';
import {
  NODE_H, NODE_W, TEMPLATES, addToPlan, ancestors, applyPositions, autoLayout, blankPlan, boundsOf, buildIndex, buildMyGame, buildTemplate, missingFromPlan, myGameSources, templatesFor, collapseBelow, collapsedAbove,
  depthMap, descendants, duplicatePlan, findOverlaps, fitViewport, freeSpot, generatePlan, hiddenCounts, layoutVisible, lineage, outgoingByKind,
  parsePlanFile, placeChild, planToFile, repairPlan, roots, routeEdge, templateTechniqueIds, traverse, validatePlan, visibleNodeIds, wrapText,
} from './gametree';

const node = (id: string, kind: GameNodeKind = 'technique', x = 0, y = 0): GameNode => ({ id, kind, label: id.toUpperCase(), x, y });
const edge = (from: string, to: string, kind: GameEdgeKind = 'then'): GameEdge => ({ id: `${from}>${to}`, from, to, kind });
const counter = () => { let i = 0; return () => `id${i++}`; };

/** every node has a finite position and no two boxes overlap */
function expectClean(nodes: GameNode[], edges: GameEdge[], opts: Parameters<typeof autoLayout>[2] = {}) {
  const pos = autoLayout(nodes, edges, opts);
  expect(Object.keys(pos).sort()).toEqual([...new Set(nodes.map((n) => n.id))].sort());
  for (const p of Object.values(pos)) { expect(Number.isFinite(p.x)).toBe(true); expect(Number.isFinite(p.y)).toBe(true); }
  const laid = applyPositions(nodes, pos);
  expect(findOverlaps(laid)).toEqual([]);
  return { pos, laid };
}

//   a ─ b ─ d
//   └── c ─ d      e (alone)
const A = [node('a', 'position'), node('b'), node('c'), node('d', 'goal'), node('e', 'note')];
const E = [edge('a', 'b'), edge('a', 'c', 'if-defended'), edge('b', 'd', 'if-success'), edge('c', 'd', 'counter')];

describe('traversal helpers', () => {
  const ix = buildIndex(A, E);
  it('finds descendants and ancestors without the node itself', () => {
    expect([...descendants('a', ix)].sort()).toEqual(['b', 'c', 'd']);
    expect([...descendants('d', ix)]).toEqual([]);
    expect([...ancestors('d', ix)].sort()).toEqual(['a', 'b', 'c']);
    expect([...ancestors('a', ix)]).toEqual([]);
    expect([...lineage('b', ix)].sort()).toEqual(['a', 'b', 'd']);
  });
  it('finds the roots, including unconnected nodes', () => {
    expect(roots(A, E)).toEqual(['a', 'e']);
  });
  it('uses the first node of a pure cycle as its root', () => {
    const n = [node('x'), node('y'), node('z'), node('solo')];
    const e = [edge('x', 'y'), edge('y', 'z'), edge('z', 'x')];
    expect(roots(n, e)).toEqual(['solo', 'x']);
  });
  it('is cycle safe', () => {
    const n = [node('r'), node('x'), node('y'), node('z')];
    const e = [edge('r', 'x'), edge('x', 'y'), edge('y', 'z'), edge('z', 'x')];
    const ix2 = buildIndex(n, e);
    expect([...descendants('x', ix2)].sort()).toEqual(['y', 'z']);
    expect([...ancestors('x', ix2)].sort()).toEqual(['r', 'y', 'z']);
    expect(roots(n, e)).toEqual(['r']);
    const visits: string[] = [];
    traverse(['r'], (id) => (ix2.out.get(id) ?? []).map((x) => x.to), (id) => { visits.push(id); });
    expect(visits).toEqual(['r', 'x', 'y', 'z']);
  });
  it('ignores dangling connections and self loops', () => {
    const ix2 = buildIndex([node('a'), node('b')], [edge('a', 'b'), edge('a', 'ghost'), edge('ghost', 'b'), edge('a', 'a')]);
    expect(ix2.out.get('a')!.map((e) => e.to)).toEqual(['b']);
    expect(ix2.inn.get('b')!.map((e) => e.from)).toEqual(['a']);
  });
  it('measures depth as the shortest distance from a root', () => {
    const d = depthMap(A, E);
    expect([d.get('a'), d.get('b'), d.get('d'), d.get('e')]).toEqual([0, 1, 2, 0]);
  });
  it('groups outgoing branches by kind in walkthrough order', () => {
    const n = [node('t'), node('w'), node('d1'), node('d2'), node('n'), node('c')];
    const e = [edge('t', 'c', 'counter'), edge('t', 'n', 'then'), edge('t', 'd1', 'if-defended'), edge('t', 'w', 'if-success'), edge('t', 'd2', 'if-defended'), edge('t', 'ghost', 'then')];
    const groups = outgoingByKind('t', n, e);
    expect(groups.map((g) => g.kind)).toEqual(['if-success', 'if-defended', 'then', 'counter']);
    expect(groups.map((g) => g.title)).toEqual(['If it works', 'If they defend', 'Then', 'They counter']);
    expect(groups[1].branches.map((b) => b.node.id)).toEqual(['d1', 'd2']);
    expect(outgoingByKind('w', n, e)).toEqual([]);
  });
});

describe('collapse', () => {
  it('hides a collapsed branch but keeps nodes another open branch still reaches', () => {
    const vis = visibleNodeIds(A, E, ['b']);
    expect([...vis].sort()).toEqual(['a', 'b', 'c', 'd', 'e']); // d is still reached through c
    const vis2 = visibleNodeIds(A, E, ['b', 'c']);
    expect([...vis2].sort()).toEqual(['a', 'b', 'c', 'e']);
    expect(hiddenCounts(A, E, ['b', 'c']).get('b')).toBe(1);
    const vis3 = visibleNodeIds(A, E, ['a']);
    expect([...vis3].sort()).toEqual(['a', 'e']);
    expect(hiddenCounts(A, E, ['a']).get('a')).toBe(3);
  });
  it('lists the collapsed ancestors that hide a node', () => {
    expect(collapsedAbove('d', ['a', 'e'], buildIndex(A, E))).toEqual(['a']);
  });
  it('collapseBelow leaves only the top levels open', () => {
    const { nodes, edges } = generatePlan(120, { seed: 7 });
    const closed = collapseBelow(nodes, edges, 1);
    const vis = visibleNodeIds(nodes, edges, closed);
    const d = depthMap(nodes, edges);
    for (const id of vis) expect(d.get(id)!).toBeLessThanOrEqual(1);
    expect(vis.size).toBeLessThan(nodes.length);
  });
  it('layoutVisible packs the visible nodes and carries hidden ones along', () => {
    const { nodes, edges } = generatePlan(120, { seed: 7 });
    const closed = collapseBelow(nodes, edges, 2);
    const vis = visibleNodeIds(nodes, edges, closed);
    const pos = layoutVisible(nodes, edges, closed);
    expect(Object.keys(pos).length).toBe(nodes.length);
    const laid = applyPositions(nodes, pos);
    expect(findOverlaps(laid.filter((n) => vis.has(n.id)))).toEqual([]);
    const full = boundsOf(nodes)!, packed = boundsOf(laid.filter((n) => vis.has(n.id)))!;
    expect(packed.x1 - packed.x0).toBeLessThan(full.x1 - full.x0);
    // a hidden node keeps its offset from the collapsed node above it
    const ix = buildIndex(nodes, edges);
    const c = closed.find((id) => vis.has(id))!;
    const h = [...descendants(c, ix)].find((id) => !vis.has(id))!;
    const before = { dx: ix.byId.get(h)!.x - ix.byId.get(c)!.x, dy: ix.byId.get(h)!.y - ix.byId.get(c)!.y };
    expect({ dx: pos[h].x - pos[c].x, dy: pos[h].y - pos[c].y }).toEqual(before);
  });
});

describe('autoLayout', () => {
  it('lays out a 120-node generated tree with no overlapping boxes', () => {
    const { nodes, edges } = generatePlan(120, { seed: 3, crossEdges: 0 });
    expect(nodes.length).toBe(120);
    expect(edges.length).toBe(119);
    expectClean(nodes, edges);
    expectClean(nodes, edges, { direction: 'LR' });
  });
  it('handles 120 nodes with cross connections and cycles', () => {
    for (const seed of [1, 2, 3, 4, 5, 11, 99]) {
      const { nodes, edges } = generatePlan(120, { seed, crossEdges: 0.1, cycles: 4 });
      expectClean(nodes, edges);
      expectClean(nodes, edges, { direction: 'LR' });
    }
  });
  it('points every tree edge down the page (top-down) or to the right (left-right)', () => {
    const { nodes, edges } = generatePlan(120, { seed: 5, crossEdges: 0.1 });
    const tb = autoLayout(nodes, edges);
    for (const e of edges) expect(tb[e.to].y).toBeGreaterThan(tb[e.from].y);
    const lr = autoLayout(nodes, edges, { direction: 'LR' });
    for (const e of edges) expect(lr[e.to].x).toBeGreaterThan(lr[e.from].x);
  });
  it('leaves room between ranks and between siblings', () => {
    const pos = autoLayout(A, E, { siblingGap: 30, rankGap: 80 });
    expect(pos.b.y - pos.a.y).toBe(NODE_H + 80);
    expect(pos.c.x - pos.b.x).toBe(NODE_W + 30);
    expect(pos.a.x).toBe((pos.b.x + pos.c.x) / 2);
    expect(pos.d.y - pos.b.y).toBe(NODE_H + 80);
  });
  it('is deterministic', () => {
    const { nodes, edges } = generatePlan(120, { seed: 8, crossEdges: 0.1, cycles: 3 });
    expect(autoLayout(nodes, edges)).toEqual(autoLayout(nodes, edges));
    const shuffledPositions = nodes.map((n, i) => ({ ...n, x: i * 13, y: -i * 7 }));
    expect(autoLayout(shuffledPositions, edges)).toEqual(autoLayout(nodes, edges));
  });
  it('terminates on cycles, including a graph that is nothing but a cycle', () => {
    const n = [node('x'), node('y'), node('z')];
    const { pos } = expectClean(n, [edge('x', 'y'), edge('y', 'z'), edge('z', 'x')]);
    expect(pos.x.y).toBeLessThan(pos.y.y);
    expect(pos.y.y).toBeLessThan(pos.z.y);
    expectClean([node('p'), node('q')], [edge('p', 'q'), edge('q', 'p')]);
    expectClean([node('p')], [edge('p', 'p')]);
    // two interlocking cycles hanging off a root
    const n2 = ['r', 'a', 'b', 'c', 'd'].map((id) => node(id));
    expectClean(n2, [edge('r', 'a'), edge('a', 'b'), edge('b', 'c'), edge('c', 'a'), edge('c', 'd'), edge('d', 'b')]);
  });
  it('handles multiple roots and disconnected nodes', () => {
    const n = ['r1', 'a', 'b', 'r2', 'c', 'lonely1', 'r3', 'lonely2', 'd'].map((id) => node(id));
    const e = [edge('r1', 'a'), edge('r1', 'b'), edge('r2', 'c'), edge('r3', 'c'), edge('r3', 'd')];
    const { pos } = expectClean(n, e);
    expect(new Set([pos.r1.y, pos.r2.y, pos.r3.y]).size).toBe(1); // roots share the first rank
    const drawn = boundsOf(['r1', 'a', 'b', 'r2', 'c', 'r3', 'd'].map((id) => pos[id]))!;
    expect(pos.lonely1.y - NODE_H / 2).toBeGreaterThan(drawn.y1); // parked under the drawing
    expect(pos.lonely2.y).toBe(pos.lonely1.y);
    expectClean(n, e, { direction: 'LR' });
  });
  it('stacks separate wide trees in rows instead of one long strip', () => {
    // six roots with six children each: side by side that is ~7400 px wide and 196 px tall
    const n: GameNode[] = [], e: GameEdge[] = [];
    for (let r = 0; r < 6; r++) {
      n.push(node(`r${r}`));
      for (let c = 0; c < 6; c++) { n.push(node(`r${r}c${c}`)); e.push(edge(`r${r}`, `r${r}c${c}`)); }
    }
    const roots6 = [0, 1, 2, 3, 4, 5].map((r) => `r${r}`);
    const strip = autoLayout(n, e, { view: null });
    expect(new Set(roots6.map((id) => strip[id].y)).size).toBe(1);
    const stripBox = boundsOf(Object.values(strip))!;

    const { pos } = expectClean(n, e); // default view, 980 x 700
    const box = boundsOf(Object.values(pos))!;
    expect(new Set(roots6.map((id) => pos[id].y)).size).toBeGreaterThan(1);
    expect(box.x1 - box.x0).toBeLessThan((stripBox.x1 - stripBox.x0) / 2);
    const fit = (b: typeof box) => Math.min(980 / (b.x1 - b.x0 + NODE_W), 700 / (b.y1 - b.y0 + NODE_H), 1);
    expect(fit(box)).toBeGreaterThan(fit(stripBox) * 1.5);
    // every child still sits exactly one rank under its own root
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) expect(pos[`r${r}c${c}`].y - pos[`r${r}`].y).toBe(NODE_H + 76);

    // a tall phone screen wraps harder than a wide desktop one
    const phone = boundsOf(Object.values(autoLayout(n, e, { view: { w: 390, h: 740 } })))!;
    const desk = boundsOf(Object.values(autoLayout(n, e, { view: { w: 1600, h: 700 } })))!;
    expect(phone.x1 - phone.x0).toBeLessThan(desk.x1 - desk.x0);

    // left to right: the rows become columns
    const lr = expectClean(n, e, { direction: 'LR' }).pos;
    expect(new Set(roots6.map((id) => lr[id].x)).size).toBeGreaterThan(1);
    for (let r = 0; r < 6; r++) expect(lr[`r${r}c0`].x - lr[`r${r}`].x).toBe(NODE_W + 104);
    // small plans are left alone: three little trees stay on one line
    const small = autoLayout([node('a'), node('a1'), node('b'), node('b1'), node('c'), node('c1')], [edge('a', 'a1'), edge('b', 'b1'), edge('c', 'c1')]);
    expect(new Set([small.a.y, small.b.y, small.c.y]).size).toBe(1);
  });
  it('handles only-disconnected nodes, an empty plan and dangling connections', () => {
    expect(autoLayout([], [])).toEqual({});
    expectClean(Array.from({ length: 10 }, (_, i) => node(`s${i}`)), []);
    expectClean([node('a'), node('b')], [edge('a', 'ghost'), edge('ghost', 'b')]);
  });
  it('does not overflow the stack on a 3,000-node chain', () => {
    const n = Array.from({ length: 3000 }, (_, i) => node(`c${i}`));
    const e = n.slice(1).map((x, i) => edge(`c${i}`, x.id));
    const pos = autoLayout(n, e);
    expect(pos.c2999.y).toBeGreaterThan(pos.c0.y);
    expect(pos.c2999.x).toBe(pos.c0.x);
  });
  it('places a node shared by two parents one rank below the deeper parent', () => {
    // a -> b -> c, a -> c : c must sit below b, not beside it
    const { pos } = expectClean([node('a'), node('b'), node('c')], [edge('a', 'c'), edge('a', 'b'), edge('b', 'c')]);
    expect(pos.c.y).toBeGreaterThan(pos.b.y);
  });
});

describe('placement', () => {
  it('finds a free spot next to an occupied one', () => {
    const p = freeSpot({ x: 0, y: 0 }, [{ x: 0, y: 0 }]);
    expect(p.y).toBe(0);
    expect(Math.abs(p.x)).toBeGreaterThanOrEqual(NODE_W);
    expect(freeSpot({ x: 500, y: 500 }, [{ x: 0, y: 0 }])).toEqual({ x: 500, y: 500 });
  });
  it('puts a new child one rank below its parent and beside its siblings without overlap', () => {
    const connected = A.filter((n) => n.id !== 'e');
    const laid = applyPositions(connected, autoLayout(connected, E));
    const first = placeChild('d', laid, E);
    const d = laid.find((n) => n.id === 'd')!;
    expect(first.x).toBe(d.x);
    expect(first.y).toBeGreaterThan(d.y + NODE_H);
    const next = placeChild('a', laid, E);
    expect(findOverlaps([...laid, { id: 'new', x: next.x, y: next.y }])).toEqual([]);
    expect(next.y).toBe(laid.find((n) => n.id === 'b')!.y);
    const lr = applyPositions(A, autoLayout(A, E, { direction: 'LR' }));
    const right = placeChild('d', lr, E, 'LR');
    expect(right.x).toBeGreaterThan(lr.find((n) => n.id === 'd')!.x + NODE_W);
  });
});

describe('edge routing and view helpers', () => {
  it('routes from the bottom of the source to the top of the target in a top-down plan', () => {
    const r = routeEdge({ x: 0, y: 0 }, { x: 200, y: 200 }, 'TB');
    expect(r.d.startsWith(`M4.5 ${NODE_H / 2}`)).toBe(true);
    expect(r.arrow.startsWith(`204.5,${200 - NODE_H / 2}`)).toBe(true);
    expect(r.ly).toBeGreaterThan(NODE_H / 2);
    expect(r.ly).toBeLessThan(200 - NODE_H / 2);
  });
  it('steps around a box that sits on the direct path instead of running through it', () => {
    // a -> b skips a rank; `mid` sits exactly between them (what longest-path ranking produces for a shortcut edge)
    const a = { x: 0, y: 0 }, b = { x: 0, y: 272 }, mid = { x: 0, y: 136 }, aside = { x: 204, y: 136 };
    const direct = routeEdge(a, b, 'TB');
    expect(direct.d).not.toContain('L');
    // nothing in the way: the path is the same with or without the obstacle list
    expect(routeEdge(a, b, 'TB', undefined, [a, b, aside])).toEqual(direct);
    const r = routeEdge(a, b, 'TB', undefined, [a, b, mid, aside]);
    expect(r.d).toContain('L');
    // the straight run sits in the gap beside the blocking box, clear of it and of the neighbour
    const [, lane] = /C[^C]+ ([-\d.]+) [-\d.]+L/.exec(r.d)!;
    const laneX = Number(lane);
    expect(Math.abs(laneX - mid.x)).toBeGreaterThan(NODE_W / 2);
    expect(Math.abs(laneX - aside.x)).toBeGreaterThan(NODE_W / 2);
    expect(r.arrow).toBe(direct.arrow); // still arrives on the same spot
    expect(Math.abs(r.lx - mid.x)).toBeGreaterThan(NODE_W / 2); // the label moved out with it
    // boxes on both sides: it still picks a lane rather than crossing the middle box
    const walled = routeEdge(a, b, 'TB', undefined, [a, b, mid, aside, { x: -204, y: 136 }]);
    expect(walled.d).toContain('L');
    // left to right
    const la = { x: 0, y: 0 }, lb = { x: 560, y: 0 }, lmid = { x: 280, y: 0 };
    const lr = routeEdge(la, lb, 'LR', undefined, [la, lb, lmid]);
    expect(lr.d).toContain('L');
    const [, laneY] = /C[^C]+ [-\d.]+ ([-\d.]+)L/.exec(lr.d)!;
    expect(Math.abs(Number(laneY) - lmid.y)).toBeGreaterThan(NODE_H / 2);
    // adjacent ranks never detour: nothing can sit in the gap
    expect(routeEdge(a, mid, 'TB', undefined, [a, mid, b, aside]).d).not.toContain('L');
  });
  it('routes sideways in a left-right plan and keeps opposite edges apart', () => {
    const r = routeEdge({ x: 0, y: 0 }, { x: 400, y: 0 }, 'LR');
    expect(r.d.startsWith(`M${NODE_W / 2} 9`)).toBe(true);
    const back = routeEdge({ x: 400, y: 0 }, { x: 0, y: 0 }, 'LR');
    expect(back.d.startsWith(`M${400 - NODE_W / 2} -9`)).toBe(true);
    expect(routeEdge({ x: 0, y: 0 }, { x: 0, y: 0 }).d).not.toContain('NaN');
  });
  it('fits a box into the view', () => {
    const v = fitViewport({ x0: 0, y0: 0, x1: 1000, y1: 500 }, 500, 500, 0);
    expect(v.k).toBe(0.5);
    expect(v.x).toBe(0);
    expect(v.y).toBe(125);
    expect(fitViewport({ x0: 0, y0: 0, x1: 10, y1: 10 }, 500, 500).k).toBe(1); // never zooms past 1:1
    expect(fitViewport(null, 300, 200)).toEqual({ x: 150, y: 100, k: 1 });
  });
  it('wraps labels to the box and ends an overlong one with an ellipsis', () => {
    const measure = (s: string) => s.length * 10;
    expect(wrapText('Hip bump sweep', 100, 2, measure)).toEqual(['Hip bump', 'sweep']);
    expect(wrapText('Short', 100, 2, measure)).toEqual(['Short']);
    const long = wrapText('They posture up and hide the arm behind the knee', 100, 2, measure);
    expect(long.length).toBe(2);
    expect(long[1].endsWith('…')).toBe(true);
    for (const l of long) expect(measure(l)).toBeLessThanOrEqual(100);
    expect(wrapText('Supercalifragilistic', 100, 3, measure)).toEqual(['Supercalif', 'ragilistic']);
    expect(wrapText('   ', 100, 2, measure)).toEqual([]);
  });
});

describe('validation and import', () => {
  it('accepts a healthy plan', () => {
    expect(validatePlan({ nodes: A, edges: E })).toEqual([]);
    for (const t of TEMPLATES) expect(validatePlan(buildTemplate(t, { uid: counter(), now: '2026-01-01T00:00:00' }))).toEqual([]);
  });
  it('reports duplicate ids, dangling connections, self loops and duplicate connections', () => {
    const bad = {
      nodes: [node('a'), node('a'), node('b')],
      edges: [edge('a', 'b'), { ...edge('a', 'b'), id: 'again' }, edge('a', 'ghost'), edge('b', 'b'), { ...edge('b', 'a'), id: 'a>b' }],
    };
    const codes = validatePlan(bad).map((i) => i.code).sort();
    expect(codes).toEqual(['dangling-edge', 'duplicate-edge', 'duplicate-edge-id', 'duplicate-node-id', 'self-loop']);
  });
  it('reports broken nodes', () => {
    const issues = validatePlan({ nodes: [{ ...node('a'), kind: 'banana' as GameNodeKind }, { ...node('b'), x: NaN }], edges: [] });
    expect(issues.map((i) => i.code)).toEqual(['bad-node', 'bad-node']);
  });
  it('repairs a broken plan into one that validates', () => {
    const bad = {
      nodes: [node('a'), node('a'), node('b'), { ...node('c'), x: NaN }],
      edges: [edge('a', 'b'), { ...edge('a', 'b'), id: 'again' }, edge('a', 'ghost'), edge('b', 'b'), edge('b', 'c')],
    };
    const { plan, fixes } = repairPlan(bad);
    expect(validatePlan(plan)).toEqual([]);
    expect(plan.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(plan.edges.map((e) => e.id)).toEqual(['a>b', 'b>c']);
    expect(fixes).toBe(5);
    expect(repairPlan({ nodes: A, edges: E }).fixes).toBe(0);
  });
  it('round-trips a plan through the export file with a fresh id', () => {
    const plan = buildTemplate(TEMPLATES[0], { uid: counter(), now: '2026-01-01T00:00:00' });
    const file = JSON.parse(JSON.stringify(planToFile(plan, '2026-01-02T00:00:00Z')));
    const res = parsePlanFile(file, { uid: () => 'fresh', now: '2026-02-01T00:00:00' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fixes).toBe(0);
    expect(res.plan.id).toBe('fresh');
    expect(res.plan.name).toBe(plan.name);
    expect(res.plan.nodes).toEqual(plan.nodes);
    expect(res.plan.edges).toEqual(plan.edges);
    expect(res.plan.updatedAt).toBe('2026-02-01T00:00:00');
  });
  it('rejects files that are not plans and repairs damaged ones', () => {
    const ctx = { uid: () => 'x', now: 'now' };
    expect(parsePlanFile(null, ctx).ok).toBe(false);
    expect(parsePlanFile('hello', ctx).ok).toBe(false);
    expect(parsePlanFile({ app: 'rollforge', schema: 1, data: {} }, ctx).ok).toBe(false);
    expect(parsePlanFile({ app: 'rollforge', kind: 'game-plan', schema: 2, plan: { nodes: [], edges: [] } }, ctx).ok).toBe(false);
    expect(parsePlanFile({ nodes: 'no', edges: [] }, ctx).ok).toBe(false);
    const res = parsePlanFile({ name: '  Bare  ', attire: 'pyjamas', nodes: [node('a')], edges: [edge('a', 'ghost')] }, ctx);
    expect(res.ok && res.plan.name).toBe('Bare');
    expect(res.ok && res.plan.attire).toBe('both');
    expect(res.ok && res.fixes).toBe(1);
    expect(res.ok && res.plan.edges).toEqual([]);
  });
  it('duplicates a plan without sharing objects', () => {
    const plan = buildTemplate(TEMPLATES[1], { uid: counter(), now: 'then' });
    const copy = duplicatePlan(plan, { uid: () => 'copy', now: 'now' });
    expect(copy.id).toBe('copy');
    expect(copy.name).toBe('Escape first (copy)');
    expect(copy.nodes).toEqual(plan.nodes);
    expect(copy.nodes[0]).not.toBe(plan.nodes[0]);
    expect(copy.createdAt).toBe('now');
  });
});

describe('templates and generator', () => {
  it('builds every template with unique ids, no overlaps and a root to start from', () => {
    for (const t of TEMPLATES) {
      for (const direction of ['TB', 'LR'] as const) {
        const plan = buildTemplate(t, { uid: counter(), now: 'now', direction });
        expect(plan.nodes.length).toBe(t.nodes.length);
        expect(plan.edges.length).toBe(t.edges.length);
        expect(new Set([...plan.nodes.map((n) => n.id), ...plan.edges.map((e) => e.id), plan.id]).size).toBe(t.nodes.length + t.edges.length + 1);
        expect(findOverlaps(plan.nodes)).toEqual([]);
        expect(roots(plan.nodes, plan.edges).length).toBeGreaterThan(0);
      }
    }
  });
  it('contains the chains the brief asks for', () => {
    const t = TEMPLATES.find((x) => x.id === 'closed-guard-attack-chain')!;
    expect(templateTechniqueIds(t)).toEqual(expect.arrayContaining([
      'closed-guard-position', 'hip-bump-sweep', 'kimura-from-closed-guard', 'guillotine-choke', 'armbar-from-closed-guard', 'triangle-choke', 'omoplata',
      'scissor-sweep', 'mount-position', 'americana-from-mount',
    ]));
    const e = TEMPLATES.find((x) => x.id === 'escape-first')!;
    expect(templateTechniqueIds(e)).toEqual(expect.arrayContaining(['mount-position', 'trap-and-roll-mount-escape', 'elbow-knee-mount-escape', 'closed-guard-position']));
  });
  it('drops links to techniques that are not in the installed library', () => {
    const plan = buildTemplate(TEMPLATES[0], { uid: counter(), now: 'now', hasTechnique: (id) => id !== 'omoplata' });
    const omoplata = plan.nodes.find((n) => n.label === 'Omoplata')!;
    expect(omoplata.techniqueId).toBeUndefined();
    expect(plan.nodes.find((n) => n.label === 'Mount')!.techniqueId).toBe('mount-position');
  });
  it('links only to ids that exist in the encyclopedia', async () => {
    const lib = await import('../data/techniques');
    for (const t of TEMPLATES) for (const id of templateTechniqueIds(t)) expect(lib.techniqueById(id), `${t.id}: ${id}`).toBeDefined();
  });
  it('makes a blank plan', () => {
    const p = blankPlan({ uid: () => 'p', now: 'now', name: '  ' });
    expect(p).toEqual({ id: 'p', name: 'Untitled plan', attire: 'both', nodes: [], edges: [], createdAt: 'now', updatedAt: 'now' });
  });
  it('generates the same plan for the same seed, and a different one for another seed', () => {
    const a = generatePlan(120, { seed: 4, crossEdges: 0.1, cycles: 2 });
    expect(generatePlan(120, { seed: 4, crossEdges: 0.1, cycles: 2 })).toEqual(a);
    expect(generatePlan(120, { seed: 5, crossEdges: 0.1, cycles: 2 })).not.toEqual(a);
    expect(validatePlan(a)).toEqual([]);
    expect(roots(a.nodes, a.edges)).toEqual(['n0']);
    expect(a.edges.length).toBe(119 + 12 + 2);
  });
});

describe('my game from the user\'s own techniques', () => {
  const t = (id: string) => techniqueById(id)!;
  const progress = (techniqueId: string, over: Partial<TechniqueProgress>) => ({ techniqueId, state: 'drilling', inGame: false, favourite: false, intervalDays: 1, ease: 2, reps: 0, lapses: 0, updatedAt: '', ...over }) as TechniqueProgress;
  const logged = (techniqueId: string, outcome: 'hit' | 'drilled' | 'got-caught', count?: number) => ({ techniques: [{ techniqueId, outcome, ...(count ? { count } : {}) }] }) as unknown as Session;

  it('lists what was marked, starred or hit, and nothing that was only drilled or conceded', () => {
    const src = myGameSources(
      [progress('triangle-choke', { inGame: true }), progress('scissor-sweep', { favourite: true }), progress('hip-escape', {})],
      [logged('knee-slice-pass', 'hit', 2), logged('knee-slice-pass', 'hit'), logged('toreando-pass', 'drilled'), logged('omoplata', 'got-caught')], TECHNIQUES,
    );
    expect(src.map((x) => [x.technique.id, x.inGame, x.hits])).toEqual([['triangle-choke', true, 0], ['knee-slice-pass', false, 3], ['scissor-sweep', false, 0]]);
  });

  it('builds a clean plan with every technique under the position it starts from', () => {
    const list = ['triangle-choke', 'scissor-sweep', 'americana-from-mount', 'mount-position', 'knee-slice-pass'].map(t);
    const plan = buildMyGame(list, { uid: counter(), now: '2026-12-27T10:00:00' });
    expect(validatePlan(plan)).toEqual([]);
    expect(findOverlaps(plan.nodes)).toEqual([]);
    expect(missingFromPlan(plan, list)).toEqual([]);
    const at = (label: string) => plan.nodes.find((n) => n.label === label)!;
    const from = (techniqueId: string) => plan.edges.filter((e) => e.kind === 'then' && plan.nodes.find((n) => n.id === e.to)?.techniqueId === techniqueId).map((e) => e.from);
    expect(from('triangle-choke')).toEqual([at('Closed guard').id]);
    // the sweep ends in mount, and mount is in the plan, so it leads there
    expect(plan.edges.some((e) => e.kind === 'if-success' && e.to === at('Mount').id && plan.nodes.find((n) => n.id === e.from)?.techniqueId === 'scissor-sweep')).toBe(true);
  });

  it('never makes a loop, even with the whole library', () => {
    const plan = buildMyGame(TECHNIQUES, { uid: counter(), now: '2026-12-27T10:00:00' });
    expect(validatePlan(plan)).toEqual([]);
    expect(findOverlaps(plan.nodes)).toEqual([]);
    const ix = buildIndex(plan.nodes, plan.edges);
    for (const n of plan.nodes) expect([...(ix.out.get(n.id) ?? [])].some((e) => descendants(e.to, ix).has(n.id)), n.label).toBe(false);
  });

  it('adds a new bookmark to a plan the user already arranged without moving or repeating anything', () => {
    const uid = counter();
    const plan = buildMyGame([t('triangle-choke')], { uid, now: '2026-12-27T10:00:00' });
    const moved = { ...plan, nodes: plan.nodes.map((n) => ({ ...n, x: n.x + 777, y: n.y - 50 })) };
    const next = addToPlan(moved, [t('triangle-choke'), t('scissor-sweep'), t('knee-slice-pass')], { uid, now: '2026-12-28T10:00:00' });
    for (const n of moved.nodes) expect(next.nodes.find((x) => x.id === n.id)).toEqual(n);
    expect(next.nodes.filter((n) => n.label === 'Closed guard')).toHaveLength(1);
    expect(next.nodes.filter((n) => n.techniqueId === 'triangle-choke')).toHaveLength(1);
    expect(next.nodes.map((n) => n.techniqueId)).toEqual(expect.arrayContaining(['scissor-sweep', 'knee-slice-pass']));
    expect(findOverlaps(next.nodes)).toEqual([]);
    expect(validatePlan(next)).toEqual([]);
  });

  it('offers a youth belt no starter plan with a technique that belt may not be pointed to', () => {
    for (const belt of ['white', 'grey', 'yellow', 'orange', 'green'] as const) {
      const may = suggestGate({ system: 'youth', belt }, CURRICULUM);
      const offered = templatesFor((id) => may(t(id)));
      expect(offered.map((x) => x.id), belt).toEqual(['escape-first']);
    }
    expect(templatesFor(() => true)).toHaveLength(TEMPLATES.length);
  });
});
