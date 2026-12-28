// "Add node" bottom sheet: search the encyclopedia or write a free-text node, attached to the selected node or standalone.
import { useMemo, useState } from 'react';
import type { GameEdgeKind, GameNode, GameNodeKind, Technique, TechniqueCategory } from '../../data/types';
import { CATEGORY_LABEL, POSITION_LABEL } from '../../data/types';
import { useProfile } from '../../data/db';
import { CURRICULUM } from '../../data/curriculum';
import { TECHNIQUES, searchTechniques, techniqueById } from '../../data/techniques';
import { EDGE_KINDS, EDGE_KIND_LABEL, NODE_KINDS, NODE_KIND_HELP, NODE_KIND_LABEL } from '../../logic/gametree';
import { suggestGate } from '../../logic/youth';
import { Seg, Sheet } from '../../ui/kit';
import { sentenceCase } from '../../ui/names';
import { IPlus, ISearch } from '../../ui/icons';
import { EdgeSwatch, KindSwatch } from './Canvas';

export interface NewNodeSpec { kind: GameNodeKind; label: string; techniqueId?: string }
export interface Attach { parentId: string; edgeKind: GameEdgeKind }

const MAX_ROWS = 40;
const CATEGORIES = Object.keys(CATEGORY_LABEL) as TechniqueCategory[];
const USED_CATEGORIES = CATEGORIES.filter((c) => TECHNIQUES.some((t) => t.category === c));

export const techniqueMeta = (t: Technique) => `${CATEGORY_LABEL[t.category]} · ${POSITION_LABEL[t.position]}`;
export const specForTechnique = (t: Technique): NewNodeSpec => ({ kind: t.category === 'position' ? 'position' : 'technique', label: t.name, techniqueId: t.id });

/** The connection kind a new step most likely needs, given what it hangs from. */
export function defaultEdgeKind(parent: GameNode | null): GameEdgeKind {
  return parent?.kind === 'technique' ? 'if-defended' : 'then';
}

function TechniqueRow({ t, onPick, hint }: { t: Technique; onPick: (t: Technique) => void; hint?: string }) {
  return (
    <button type="button" className="item" onClick={() => onPick(t)}>
      <div className="grow">
        <div className="item-t">{sentenceCase(t.name)}</div>
        <div className="item-s">{hint ? `${hint} · ` : ''}{techniqueMeta(t)}</div>
      </div>
      <IPlus size={18} className="chev" />
    </button>
  );
}

/** Search box + category chips + results. Shared by "add node" and "link to encyclopedia". */
export function TechniquePicker({ onPick, autoFocus, suggestions }: { onPick: (t: Technique) => void; autoFocus?: boolean; suggestions?: { t: Technique; hint: string }[] }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<TechniqueCategory | 'all'>('all');
  const results = useMemo(() => {
    const list = searchTechniques({ q, category });
    return q.trim() ? list : [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [q, category]);
  const showSuggestions = !q.trim() && category === 'all' && !!suggestions?.length;
  return (
    <div className="stack">
      <div className="search">
        <ISearch size={20} />
        <input className="input" type="search" placeholder="Search techniques and positions" aria-label="Search the encyclopedia" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} enterKeyHint="search" />
      </div>
      <div className="chips scroll" role="group" aria-label="Category">
        <button type="button" className="chip" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>All</button>
        {USED_CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? 'all' : c)}>{CATEGORY_LABEL[c]}</button>
        ))}
      </div>
      {showSuggestions && (
        <div className="stack tight">
          <span className="label">Suggested from the encyclopedia</span>
          <div className="list">{suggestions!.map((s) => <TechniqueRow key={s.t.id + s.hint} t={s.t} hint={s.hint} onPick={onPick} />)}</div>
        </div>
      )}
      <div className="stack tight">
        <span className="label">{q.trim() ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}` : `${results.length} in the library`}</span>
        {results.length === 0 ? (
          <div className="note">Nothing in the encyclopedia matches. Use the free text tab to add it in your own words.</div>
        ) : (
          <div className="list">{results.slice(0, MAX_ROWS).map((t) => <TechniqueRow key={t.id} t={t} onPick={onPick} />)}</div>
        )}
        {results.length > MAX_ROWS && <p className="tiny dim">Showing the first {MAX_ROWS}. Keep typing to narrow it down.</p>}
      </div>
    </div>
  );
}

export function EdgeKindPicker({ value, onChange }: { value: GameEdgeKind; onChange: (k: GameEdgeKind) => void }) {
  return (
    <div className="gp-kindlist" role="group" aria-label="Connection kind">
      {EDGE_KINDS.map((k) => (
        <button key={k} type="button" className="gp-kind" aria-pressed={value === k} onClick={() => onChange(k)}>
          <EdgeSwatch kind={k} width={36} />
          <span><b>{EDGE_KIND_LABEL[k]}</b></span>
        </button>
      ))}
    </div>
  );
}

export function NodeKindPicker({ value, onChange, kinds = NODE_KINDS }: { value: GameNodeKind; onChange: (k: GameNodeKind) => void; kinds?: GameNodeKind[] }) {
  return (
    <div className="gp-kindlist" role="group" aria-label="Node kind">
      {kinds.map((k) => (
        <button key={k} type="button" className="gp-kind" aria-pressed={value === k} onClick={() => onChange(k)}>
          <KindSwatch kind={k} width={40} />
          <span><b>{NODE_KIND_LABEL[k]}</b><small>{NODE_KIND_HELP[k]}</small></span>
        </button>
      ))}
    </div>
  );
}

export function AddNodeSheet({ parent, existingChildTechniqueIds, onAdd, onClose }: {
  parent: GameNode | null;
  existingChildTechniqueIds: Set<string>;
  onAdd: (spec: NewNodeSpec, attach: Attach | null) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'library' | 'text'>('library');
  const [linked, setLinked] = useState(!!parent);
  const [edgeKind, setEdgeKind] = useState<GameEdgeKind>(defaultEdgeKind(parent));
  const [kind, setKind] = useState<GameNodeKind>(parent?.kind === 'technique' ? 'reaction' : 'position');
  const [label, setLabel] = useState('');
  const attach = (override?: GameEdgeKind): Attach | null => (parent && linked ? { parentId: parent.id, edgeKind: override ?? edgeKind } : null);

  const profile = useProfile();
  const suggestions = useMemo(() => {
    const t = parent?.techniqueId ? techniqueById(parent.techniqueId) : undefined;
    if (!t || !linked || !profile) return [];
    const may = suggestGate(profile.rank, CURRICULUM); // the search below still finds the whole library
    const out: { t: Technique; hint: string; edge?: GameEdgeKind }[] = [];
    for (const id of t.followUps ?? []) { const f = techniqueById(id); if (f && may(f) && !existingChildTechniqueIds.has(id)) out.push({ t: f, hint: 'Follow-up' }); }
    for (const id of t.counters ?? []) { const c = techniqueById(id); if (c && may(c) && !existingChildTechniqueIds.has(id)) out.push({ t: c, hint: 'Their counter', edge: 'counter' }); }
    return out;
  }, [parent, linked, existingChildTechniqueIds, profile]);

  const pick = (t: Technique) => {
    // a suggested counter is always joined with a "counter" connection
    const s = suggestions.find((x) => x.t.id === t.id && x.edge);
    onAdd(specForTechnique(t), attach(s?.edge));
  };
  const addText = () => { if (label.trim()) onAdd({ kind, label: label.trim() }, attach()); };

  return (
    <Sheet
      title="Add node" onClose={onClose}
      footer={tab === 'text' ? <><button className="btn ghost grow" onClick={onClose}>Cancel</button><button className="btn primary grow" disabled={!label.trim()} onClick={addText}>Add node</button></> : undefined}
    >
      {parent && (
        <div className="stack tight">
          <span className="label">Where it goes</span>
          <Seg value={linked ? 'child' : 'alone'} onChange={(v) => setLinked(v === 'child')} label="Where the new node goes" options={[{ value: 'child', label: 'Next step' }, { value: 'alone', label: 'Standalone' }]} />
          {linked ? (
            <>
              <p className="small muted">Follows <b style={{ color: 'var(--text)', fontWeight: 600 }}>{parent.label || 'Untitled'}</b>. Pick how the two are joined.</p>
              <EdgeKindPicker value={edgeKind} onChange={setEdgeKind} />
            </>
          ) : (
            <p className="small muted">Placed on its own in the middle of the view. Connect it later.</p>
          )}
        </div>
      )}
      {/* wrapped: a bare .seg (overflow hidden) is squashed flat by the sheet's flex column when the list below is long */}
      <div className="gp-fixed"><Seg value={tab} onChange={setTab} label="Node source" options={[{ value: 'library', label: 'Encyclopedia' }, { value: 'text', label: 'Free text' }]} /></div>
      {tab === 'library' ? (
        <TechniquePicker onPick={pick} suggestions={suggestions} />
      ) : (
        <div className="stack">
          <NodeKindPicker value={kind} onChange={setKind} />
          <label className="field">
            <span>Label</span>
            <input
              className="input" value={label} maxLength={80} autoFocus placeholder={kind === 'reaction' ? 'They post a hand' : kind === 'goal' ? 'Finish from the back' : kind === 'note' ? 'Keep the elbows tight' : kind === 'position' ? 'Collar and sleeve guard' : 'Name the technique'}
              onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addText(); }} enterKeyHint="done"
            />
          </label>
        </div>
      )}
    </Sheet>
  );
}
