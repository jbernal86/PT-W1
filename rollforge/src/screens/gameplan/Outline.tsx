// The plan as an outline: the same nodes and connections as the map, written top to bottom at reading size. The default
// on a narrow screen, where the whole map only fits at a size nobody can read. Each node appears once, under the
// connection that reaches it soonest; every other way into it is a short line naming it, so loops end.
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { GameEdge, GameNode } from '../../data/types';
import { EDGE_KIND_LABEL, PLAY_ORDER, roots, type GraphIndex } from '../../logic/gametree';
import { KindSwatch, nodeSub } from './Canvas';
import { IConnect } from './icons';

interface Props {
  nodes: GameNode[]; edges: GameEdge[]; ix: GraphIndex;
  /** nodes whose branches are folded away, with how many each hides */
  collapsed: Set<string>; hidden: Map<string, number>;
  selNode: string | null; selEdge: string | null;
  onNode: (id: string) => void; onEdge: (id: string) => void;
}

/** A node's outgoing connections in the order the walkthrough offers them. */
const ordered = (ix: GraphIndex, id: string) => [...(ix.out.get(id) ?? [])].sort((a, b) => PLAY_ORDER.indexOf(a.kind) - PLAY_ORDER.indexOf(b.kind));

export function Outline({ nodes, edges, ix, collapsed, hidden, selNode, selEdge, onNode, onEdge }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const starts = useMemo(() => roots(nodes, edges, ix), [nodes, edges, ix]);
  // breadth first from the starts: the connection that reaches a node soonest is where it is written out
  const home = useMemo(() => {
    const by = new Map<string, string>(); // node id -> edge id
    const seen = new Set(starts);
    const queue = [...starts];
    for (let i = 0; i < queue.length; i++) {
      if (collapsed.has(queue[i])) continue;
      for (const e of ordered(ix, queue[i])) if (!seen.has(e.to)) { seen.add(e.to); by.set(e.to, e.id); queue.push(e.to); }
    }
    return by;
  }, [starts, ix, collapsed]);

  // a node chosen elsewhere (found, just added) is brought into sight
  useEffect(() => {
    box.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selNode, selEdge, nodes.length]);

  const name = (n: GameNode) => n.label || 'Untitled';
  const item = (id: string, via?: GameEdge): ReactNode => {
    const n = ix.byId.get(id)!;
    const here = !via || home.get(id) === via.id;
    const out = here && !collapsed.has(id) ? ordered(ix, id) : [];
    const kind = via ? `${EDGE_KIND_LABEL[via.kind]}${via.label ? ` · ${via.label}` : ''}` : 'Start';
    return (
      <li key={via?.id ?? id}>
        <div className="gp-o-row">
          <button type="button" className={`gp-o-node${here ? '' : ' ref'}`} aria-current={(here && selNode === id) || undefined} data-node={here ? id : undefined} onClick={() => onNode(id)}>
            {here && <KindSwatch kind={n.kind} width={34} />}
            <span className="grow">
              <span className="gp-o-kind">{kind}</span>
              <span className="gp-o-t">{name(n)}</span>
              <span className="gp-o-s">{here ? `${nodeSub(n)}${hidden.get(id) ? ` · ${hidden.get(id)} folded away` : ''}` : 'Listed elsewhere in this outline'}</span>
            </span>
          </button>
          {via && (
            <button type="button" className="gp-o-link" aria-current={selEdge === via.id || undefined} aria-label={`Connection: ${EDGE_KIND_LABEL[via.kind]}, from ${name(ix.byId.get(via.from)!)} to ${name(n)}`} title="Change or delete this connection" onClick={() => onEdge(via.id)}><IConnect size={18} /></button>
          )}
        </div>
        {out.length > 0 && <ul>{out.map((e) => item(e.to, e))}</ul>}
      </li>
    );
  };

  return (
    <div ref={box} className="gp-outline" role="region" aria-label="Plan outline">
      <ul>{starts.map((id) => item(id))}</ul>
    </div>
  );
}
