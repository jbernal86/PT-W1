// "What happens next?" — walk a game plan one node at a time.
// Study: the branches are shown. Recall: think first, reveal, then mark yourself. The tally is self-assessed and is
// never stored or presented as a test result.
import { useEffect, useMemo, useRef, useState } from 'react';
import { href } from '../../app/router';
import { db, useLive } from '../../data/db';
import type { GameNode, GamePlan } from '../../data/types';
import { techniqueById } from '../../data/techniques';
import { demoForTechnique } from '../../demos';
import { buildIndex, outgoingByKind, repairPlan, roots, type BranchGroup } from '../../logic/gametree';
import { Empty, Loader, Seg } from '../../ui/kit';
import { IBack, ICheck, IChevron, IClose, IEdit, ILab, IReplay, ITree } from '../../ui/icons';
import { techniqueMeta } from './AddNodeSheet';
import { EdgeSwatch, KindSwatch, nodeSub } from './Canvas';

type Mode = 'study' | 'recall';
type Mark = 'knew' | 'missed';

export function PlayScreen({ planId, query }: { planId: string; query: URLSearchParams }) {
  const stored = useLive<GamePlan | null | undefined>(() => db.gamePlans.get(planId).then((p) => p ?? null), [planId], undefined);
  const plan = useMemo(() => (stored ? { ...stored, ...repairPlan({ nodes: stored.nodes ?? [], edges: stored.edges ?? [] }).plan } : stored), [stored]);
  if (plan === undefined) return <Loader label="Opening plan" />;
  if (plan === null) {
    return (
      <div className="page">
        <a className="linkish row" href={href('/game')} data-back><IBack size={16} />Game plans</a>
        <Empty title="Plan not found" action={<a className="btn" href={href('/game')} data-back>All game plans</a>}>This plan is not on this device. It may have been deleted.</Empty>
      </div>
    );
  }
  return <Walk key={plan.id} plan={plan} startId={query.get('from')} startMode={query.get('mode') === 'recall' ? 'recall' : 'study'} />;
}

function Walk({ plan, startId, startMode }: { plan: GamePlan; startId: string | null; startMode: Mode }) {
  const ix = useMemo(() => buildIndex(plan.nodes, plan.edges), [plan.nodes, plan.edges]);
  // starting points: roots that lead somewhere (a loose note is not a place to start)
  const starts = useMemo(() => {
    const all = roots(plan.nodes, plan.edges, ix).map((id) => ix.byId.get(id)!);
    const leading = all.filter((n) => (ix.out.get(n.id)?.length ?? 0) > 0);
    return leading.length ? leading : all;
  }, [plan.nodes, plan.edges, ix]);
  const initial = (): string[] => (startId && ix.byId.has(startId) ? [startId] : starts.length === 1 ? [starts[0].id] : []);

  const [mode, setMode] = useState<Mode>(startMode);
  const [path, setPath] = useState<string[]>(initial);
  const [revealed, setRevealed] = useState(false);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [finished, setFinished] = useState(false);

  // the plan can change underneath us (it is a live query): drop steps that no longer exist
  useEffect(() => {
    setPath((p) => { const i = p.findIndex((id) => !ix.byId.has(id)); return i === -1 ? p : p.slice(0, i); });
  }, [ix]);

  // keep the newest step of the breadcrumb in view
  const crumbs = useRef<HTMLElement>(null);
  useEffect(() => { const el = crumbs.current; if (el) el.scrollLeft = el.scrollWidth; }, [path.length]);

  const currentId = path[path.length - 1];
  const current = currentId ? ix.byId.get(currentId) : undefined;
  const groups: BranchGroup[] = useMemo(() => (current ? outgoingByKind(current.id, plan.nodes, plan.edges, ix) : []), [current, plan.nodes, plan.edges, ix]);
  const branchCount = groups.reduce((n, g) => n + g.branches.length, 0);
  const knew = Object.values(marks).filter((m) => m === 'knew').length;
  const missed = Object.values(marks).filter((m) => m === 'missed').length;

  const go = (id: string) => { setPath((p) => [...p, id]); setRevealed(false); setFinished(false); };
  const jumpTo = (i: number) => { setPath((p) => p.slice(0, i + 1)); setRevealed(false); setFinished(false); };
  const back = () => { setPath((p) => p.slice(0, -1)); setRevealed(false); setFinished(false); };
  const restart = () => { setPath(initial()); setRevealed(false); setMarks({}); setFinished(false); };
  const switchMode = (m: Mode) => { setMode(m); setRevealed(false); setFinished(false); };
  const mark = (m: Mark) => { if (current) setMarks((x) => ({ ...x, [current.id]: m })); };

  const head = (
    <>
      <a className="linkish row gp-backlink" href={href(`/game/${plan.id}`)} aria-label={`Back to the editor: ${plan.name}`}><IBack size={16} /><span>{plan.name}</span></a>
      <header className="stack tight">
        <span className="label red">Walkthrough</span>
        <h1 className="display d-lg">What happens next?</h1>
      </header>
    </>
  );

  if (plan.nodes.length === 0) {
    return (
      <div className="page">
        {head}
        <Empty title="Nothing to walk through yet" action={<a className="btn primary" href={href(`/game/${plan.id}`)}><IEdit size={18} />Open the editor</a>}>
          Add a few nodes and connect them, then come back to rehearse the plan one step at a time.
        </Empty>
      </div>
    );
  }

  const modeSeg = <Seg<Mode> value={mode} onChange={switchMode} label="Walkthrough mode" options={[{ value: 'study', label: 'Study' }, { value: 'recall', label: 'Recall' }]} />;
  const modeHelp = mode === 'study'
    ? 'Study: every branch is shown. Tap one to follow it.'
    : 'Recall: the branches stay hidden until you have thought them through. Then mark yourself.';

  // ---------------------------------------------------------------- choose a starting point
  if (!current) {
    return (
      <div className="page">
        {head}
        {modeSeg}
        <p className="muted small">{modeHelp}</p>
        <section className="stack">
          <div className="section-h"><h2>Where do you start?</h2></div>
          <div className="list">
            {starts.map((n) => (
              <button key={n.id} type="button" className="gp-branch" onClick={() => go(n.id)}>
                <KindSwatch kind={n.kind} width={44} />
                <div className="grow"><div className="item-t">{n.label || 'Untitled'}</div><div className="item-s">{nodeSub(n)} · {ix.out.get(n.id)?.length ?? 0} {(ix.out.get(n.id)?.length ?? 0) === 1 ? 'branch' : 'branches'}</div></div>
                <IChevron className="chev" size={18} />
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const technique = current.techniqueId ? techniqueById(current.techniqueId) : undefined;
  const demo = technique ? demoForTechnique(technique.id) : undefined;
  const currentMark = marks[current.id];
  const showBranches = mode === 'study' || revealed;
  const seen = new Set(path);

  const tally = (
    <div className="stack tight" aria-live="polite">
      <div className="gp-tally">
        <div className="stat"><span className="num" style={{ fontSize: '1.875rem' }}>{knew}</span><span className="stat-n">knew it</span></div>
        <div className="stat"><span className="num" style={{ fontSize: '1.875rem' }}>{missed}</span><span className="stat-n">missed it</span></div>
        <div className="stat"><span className="num" style={{ fontSize: '1.875rem' }}>{knew + missed}</span><span className="stat-n">marked</span></div>
      </div>
      <p className="tiny dim">Self-assessed. These are your own marks for this session, from {knew + missed} decision {knew + missed === 1 ? 'point' : 'points'}. Not a test result, and nothing is saved.</p>
    </div>
  );

  return (
    <div className="page wide">
      {head}
      <div className="stack tight" style={{ maxWidth: 520 }}>
        {modeSeg}
        <p className="muted small">{modeHelp}</p>
      </div>

      <nav className="gp-crumbs" aria-label="Path taken" ref={crumbs}>
        {path.map((id, i) => {
          const n = ix.byId.get(id);
          const last = i === path.length - 1;
          return (
            <span key={`${id}-${i}`} style={{ display: 'contents' }}>
              {i > 0 && <IChevron size={14} />}
              <button type="button" className="gp-crumb" aria-current={last ? 'step' : undefined} onClick={() => jumpTo(i)}>
                <span>{n?.label || 'Untitled'}</span>
              </button>
            </span>
          );
        })}
      </nav>

      <div className="gp-play">
        <section className="panel raised tick gp-now" aria-label="Current step">
          <div className="row between">
            <span className="label">Step {path.length} · {nodeSub(current)}</span>
            <KindSwatch kind={current.kind} width={44} />
          </div>
          <h2 className="display d-lg">{current.label || 'Untitled'}</h2>
          {technique && <p className="muted small">{techniqueMeta(technique)}</p>}
          {technique && <p className="muted clamp-2">{technique.summary}</p>}
          {technique && (
            <div className="row wrap" style={{ gap: 8 }}>
              {demo
                ? <a className="btn sm" style={{ minHeight: 44 }} href={href(`/learn/t/${technique.id}`)}><ILab size={18} />Watch in 3D</a>
                : <a className="btn sm ghost" style={{ minHeight: 44 }} href={href(`/learn/t/${technique.id}`)}>Open technique</a>}
            </div>
          )}
        </section>

        <section className="stack loose" aria-label="What happens next">
          {finished ? (
            <div className="stack">
              <div className="section-h"><h2>Session tally</h2></div>
              {mode === 'recall' ? tally : <p className="muted">You walked {path.length} {path.length === 1 ? 'step' : 'steps'}. Switch to Recall to test yourself on the same lines.</p>}
            </div>
          ) : branchCount === 0 ? (
            <div className="stack">
              <div className="section-h"><h2>End of this line</h2></div>
              <p className="muted">Nothing is connected after this node. Go back and take another branch, or add what happens next in the editor.</p>
              {mode === 'recall' && knew + missed > 0 && tally}
            </div>
          ) : !showBranches ? (
            <div className="stack">
              <div className="section-h"><h2>What happens next?</h2></div>
              <div className="gp-veil">
                <span className="num">{branchCount}</span>
                <p><b style={{ fontWeight: 600 }}>{branchCount === 1 ? 'One branch leads' : `${branchCount} branches lead`} on from here.</b> <span className="muted">Name {branchCount === 1 ? 'it' : 'them'} out loud or picture {branchCount === 1 ? 'it' : 'them'}, then check.</span></p>
                <button type="button" className="btn primary" onClick={() => setRevealed(true)}>Show</button>
              </div>
            </div>
          ) : (
            <div className="stack">
              <div className="section-h"><h2>What happens next?</h2></div>
              {mode === 'recall' && (
                <div className="panel stack tight">
                  <span className="label">Did you have {branchCount === 1 ? 'it' : 'them'}? Mark yourself</span>
                  <div className="grid-2">
                    <button type="button" className="gp-act" aria-pressed={currentMark === 'knew'} onClick={() => mark('knew')}><ICheck size={16} />Knew it</button>
                    <button type="button" className="gp-act" aria-pressed={currentMark === 'missed'} onClick={() => mark('missed')}><IClose size={16} />Missed it</button>
                  </div>
                  <p className="tiny dim">Self-assessed · {knew} knew · {missed} missed so far</p>
                </div>
              )}
              {groups.map((g) => (
                <div key={g.kind} className="stack tight">
                  <div className="row" style={{ gap: 10 }}><EdgeSwatch kind={g.kind} width={40} /><span className="label" style={{ color: 'var(--text-2)' }}>{g.title}</span></div>
                  <div className="list">
                    {g.branches.map(({ edge, node }) => <BranchRow key={edge.id} node={node} note={edge.label} visited={seen.has(node.id)} onGo={() => go(node.id)} />)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="gp-foot">
            <button type="button" className="btn" disabled={path.length < 2 && starts.length < 2} onClick={back}><IBack size={18} />Back</button>
            <button type="button" className="btn ghost" onClick={restart}><IReplay size={18} />Restart</button>
            {mode === 'recall' && !finished && knew + missed > 0 && <button type="button" className="btn ghost" onClick={() => setFinished(true)}>Finish</button>}
            <a className="btn quiet" href={href(`/game/${plan.id}`)}><ITree size={18} />Editor</a>
          </div>
        </section>
      </div>
    </div>
  );
}

function BranchRow({ node, note, visited, onGo }: { node: GameNode; note?: string; visited: boolean; onGo: () => void }) {
  return (
    <button type="button" className="gp-branch" onClick={onGo}>
      <KindSwatch kind={node.kind} width={44} />
      <div className="grow">
        <div className="item-t">{node.label || 'Untitled'}</div>
        <div className="item-s">{nodeSub(node)}{note ? ` · ${note}` : ''}{visited ? ' · already on your path' : ''}</div>
      </div>
      <IChevron className="chev" size={18} />
    </button>
  );
}
