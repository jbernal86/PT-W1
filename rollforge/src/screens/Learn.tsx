// LIBRARY. Search, one row of filters, then results. Everything else about filtering lives in the filter sheet.
// A question typed in plain words also gets the screens that answer it, above the records (logic/librarySearch.ts).
// From 1100 px the list keeps its place on the left and the chosen record opens beside it (the address remembers which).
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useProfile, useProgress, progressMap } from '../data/db';
import { ADULT_BELTS, CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, type AdultBelt, type PositionId, type Proficiency, type Rank, type Technique, type TechniqueCategory } from '../data/types';
import { TECHNIQUES, techniqueById, splitByName } from '../data/techniques';
import { BROWSE_LINKS, librarySearch, type AnswerLink } from '../logic/librarySearch';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { href, nav } from '../app/router';
import { Chip, Collapsible, Empty, Loader, PageHeader, Pip, Seg, Sheet, useMedia } from '../ui/kit';
import { sentenceCase } from '../ui/names';
import { IBookmark, IChevron, IClose, IFilter, ILab, ISearch, IStar } from '../ui/icons';

/** the record brings the 3D engine with it, so a phone never loads it for the list */
const Pane = lazy(() => import('./TechniqueDetail').then((m) => ({ default: m.TechniqueDetail })));

const CATS = Object.keys(CATEGORY_LABEL) as TechniqueCategory[];
const POSITIONS = (Object.keys(POSITION_LABEL) as PositionId[]).filter((p) => TECHNIQUES.some((t) => t.position === p));
const WITH_3D = TECHNIQUES.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id));
type View = 'positions' | 'cat' | 'az';
type Quick = 'none' | '3d' | 'game' | 'fav';
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const DEFAULT_RANK: Rank = { system: 'adult', belt: 'white', stripes: 0 };
/** the groups left open, so coming back from a move finds the list as it was */
const openGroups = new Set<string>();

const Screens = ({ links }: { links: AnswerLink[] }) => (
  <div className="list">
    {links.map((l) => (
      <a key={l.to} className="item" href={href(l.to)}>
        <span className="grow"><span className="item-t" style={{ display: 'block' }}>{l.title}</span><span className="item-s" style={{ display: 'block' }}>{l.sub}</span></span>
        <IChevron className="chev" size={18} />
      </a>
    ))}
  </div>
);

export function TechniqueRow({ t, state, inGame, favourite, sub = 'both', current, onSelect }: { t: Technique; state?: string; inGame?: boolean; favourite?: boolean; sub?: 'both' | 'category' | 'position'; current?: boolean; onSelect?: () => void }) {
  const s = (state as Proficiency | undefined) ?? 'unseen';
  const where = sub === 'category' ? CATEGORY_LABEL[t.category] : sub === 'position' ? POSITION_LABEL[t.position] : `${CATEGORY_LABEL[t.category]} · ${POSITION_LABEL[t.position]}`;
  return (
    <a className="item" href={href('/learn/t/' + t.id)} aria-current={current ? 'true' : undefined}
      onClick={onSelect && ((e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onSelect(); })}>
      <Pip state={s} />
      <div className="grow">
        <div className="item-t">{sentenceCase(t.name)}</div>
        <div className="item-s">{where}{t.attire !== 'both' ? ` · ${t.attire === 'gi' ? 'Gi' : 'No-gi'}` : ''}{s !== 'unseen' && <> · <span style={{ color: 'var(--text-2)' }}>{PROFICIENCY_LABEL[s]}</span></>}</div>
      </div>
      {favourite && <IStar size={16} style={{ color: 'var(--ti-2)', fill: 'currentColor', flex: 'none' }} aria-label="Favorite" />}
      {inGame && <IBookmark size={16} style={{ color: 'var(--text)', fill: 'currentColor', flex: 'none' }} aria-label="In my game" />}
      {DEMO_TECHNIQUE_IDS.has(t.id) && <span className="tag" title="Has a 3D demonstration"><ILab size={12} style={{ marginRight: 4 }} />3D</span>}
      <IChevron className="chev" size={18} />
    </a>
  );
}

export function Learn({ query }: { query: URLSearchParams }) {
  const progress = useProgress();
  const pm = useMemo(() => progressMap(progress), [progress]);
  const urlQ = query.get('q') ?? '';
  // The text lives here, so typing is never slower than the keyboard. The address follows a moment later.
  const [q, setQ] = useState(urlQ);
  const synced = useRef(urlQ);
  useEffect(() => { if (urlQ !== synced.current) { synced.current = urlQ; setQ(urlQ); } }, [urlQ]);
  const category = (query.get('cat') ?? 'all') as TechniqueCategory | 'all';
  const position = (query.get('pos') ?? 'all') as PositionId | 'all';
  const level = (query.get('lvl') ?? 'all') as AdultBelt | 'all';
  const attire = (query.get('att') ?? 'all') as 'gi' | 'nogi' | 'all';
  const quick = (query.get('quick') ?? 'none') as Quick;
  const rawView = query.get('view');
  const view: View = rawView === 'cat' || rawView === 'az' ? rawView : rawView === 'all' ? 'az' : 'positions';
  const [sheet, setSheet] = useState(false);

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(query);
    if (q) next.set('q', q); else next.delete('q');
    synced.current = q;
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === 'all' || v === 'none' || v === '') next.delete(k); else next.set(k, v); }
    const s = next.toString();
    nav('/learn' + (s ? '?' + s : ''), true);
  };
  useEffect(() => {
    if (q === synced.current) return;
    const id = window.setTimeout(() => setParam({}), 250);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, query]);
  const clearAll = () => { synced.current = q; nav('/learn' + (q ? '?q=' + encodeURIComponent(q) : ''), true); };

  const rank = useProfile()?.rank ?? DEFAULT_RANK;
  const found = useMemo(() => librarySearch({ q, category, position, level, attire }, rank), [q, category, position, level, attire, rank.system, rank.belt]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    let out = found.techniques;
    if (quick === '3d') out = out.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id));
    if (quick === 'game') out = out.filter((t) => pm.get(t.id)?.inGame);
    if (quick === 'fav') out = out.filter((t) => pm.get(t.id)?.favourite);
    if (!q) out = [...out].sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [found, q, quick, pm]);

  // records the words name come first; the ones that only mention them are set apart
  const split = useMemo(() => splitByName(list, q), [list, q]);
  const active = [category, position, level, attire].filter((x) => x !== 'all').length + (quick !== 'none' ? 1 : 0);
  const answered = !!(found.readAs || found.note || found.links.length);
  // a search ranks by relevance, so it stays one flat list
  const grouped = useMemo(() => {
    if (q || view === 'az') return null;
    if (view === 'cat') return CATS.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c], items: list.filter((t) => t.category === c) })).filter((g) => g.items.length);
    return POSITIONS.map((p) => ({ key: p as string, label: POSITION_LABEL[p], items: list.filter((t) => t.position === p) })).filter((g) => g.items.length);
  }, [view, list, q]);
  const rowSub = grouped ? (view === 'cat' ? 'position' : 'category') : 'both';
  const duo = useMedia('(min-width: 1100px) and (min-height: 521px)');
  // what the list shows first, in the order it shows it
  const ordered = grouped ? grouped.flatMap((g) => g.items) : list;
  // the open record stays open while the list beside it is searched or filtered, until another one is chosen
  const sel = query.get('sel');
  const open = useRef<Technique | undefined>(undefined);
  const selected = duo ? (sel ? techniqueById(sel) : undefined) ?? open.current ?? ordered[0] : undefined;
  open.current = selected;
  const listEl = useRef<HTMLDivElement>(null);
  // opened with a record in the address: show its row too. After the shell has set the scroll position of the screen.
  useEffect(() => {
    if (!duo || !sel) return;
    const id = window.setTimeout(() => {
      const el = listEl.current?.querySelector('.item[aria-current=true]'), main = document.getElementById('main');
      if (!el || !main) return;
      const r = el.getBoundingClientRect(), m = main.getBoundingClientRect();
      if (r.top < m.top || r.bottom > m.bottom) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, 120);
    return () => window.clearTimeout(id);
  }, [duo, sel]);
  const pane = useRef<HTMLElement>(null);
  useEffect(() => { pane.current?.scrollTo(0, 0); }, [selected?.id]);
  const row = (t: Technique) => <TechniqueRow key={t.id} t={t} current={t.id === selected?.id} onSelect={duo ? () => setParam({ sel: t.id }) : undefined} sub={rowSub} state={pm.get(t.id)?.state} inGame={pm.get(t.id)?.inGame} favourite={pm.get(t.id)?.favourite} />;
  const showRail = !duo && !q && active === 0 && WITH_3D.length > 0;

  return (
    <div className={duo ? 'page wide duo' : 'page'}>
      <PageHeader title="Moves" actions={<><a className="btn sm" href={href('/learn/positions')}>Positions</a><a className="btn sm" href={href('/learn/curriculum')}>Study plan</a></>} />

      <div className="duo-list" ref={listEl}>
      <div className="stack">
        <div className="search">
          <ISearch size={20} />
          <input className="input" type="search" placeholder={`Search ${TECHNIQUES.length} techniques`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search techniques" enterKeyHint="search" />
        </div>

        <div className={duo ? 'chips' : 'chips scroll'} role="group" aria-label="Filters">
          <button className="chip" aria-haspopup="dialog" aria-label={active ? `Filters, ${active} active` : 'Filters'} onClick={() => setSheet(true)}><IFilter size={16} />Filters{active > 0 && <span className="n">{active}</span>}</button>
          {active > 0 && <button className="chip" aria-label="Clear all filters" onClick={clearAll}><IClose size={14} />Clear</button>}
          <Chip on={quick === '3d'} onClick={() => setParam({ quick: quick === '3d' ? null : '3d' })}><ILab size={14} />3D demo</Chip>
          <Chip on={quick === 'game'} onClick={() => setParam({ quick: quick === 'game' ? null : 'game' })}><IBookmark size={14} />My game</Chip>
          <Chip on={quick === 'fav'} onClick={() => setParam({ quick: quick === 'fav' ? null : 'fav' })}><IStar size={14} />Favorites</Chip>
          {duo && <>
            <Chip on={category === 'all'} onClick={() => setParam({ cat: null })}>All</Chip>
            {CATS.map((c) => <Chip key={c} on={category === c} onClick={() => setParam({ cat: category === c ? null : c })}>{CATEGORY_LABEL[c]}</Chip>)}
          </>}
        </div>
      </div>

      {showRail && (
        <section className="stack tight" aria-label="Techniques with a 3D demonstration">
          <div className="section-h"><span className="label">With 3D</span><button className="linkish" onClick={() => setParam({ quick: '3d' })}>See all</button></div>
          <div className="rail">
            {WITH_3D.map((t) => (
              <a key={t.id} className="rail-card" href={href('/learn/t/' + t.id)}>
                <span className="t clamp-2">{sentenceCase(t.name)}</span>
                <span className="s"><ILab size={13} />3D · {CATEGORY_LABEL[t.category]}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {answered && (
        <section className="stack tight" aria-label="About your search">
          {found.readAs && <p className="small muted">Showing results for “{found.readAs}”.</p>}
          {found.note && <p className="small" role="status">{found.note}</p>}
          {found.youthNote && <div className="note warn" role="note"><div>{found.youthNote}</div></div>}
          {found.links.length > 0 && <Screens links={found.links} />}
        </section>
      )}

      {/* a question a screen answers has no records to count, and is not a failed search */}
      {!(list.length === 0 && active === 0 && (found.note || found.links.length > 0)) && <section className="stack tight" aria-label="Results">
        <div className="row between">
          <span className="label" role="status">{list.length} technique{list.length === 1 ? '' : 's'}</span>
        </div>

        {list.length === 0 ? (
          <>
            <Empty title="No matches" action={<button className="btn" onClick={() => { synced.current = ''; setQ(''); nav('/learn', true); }}>Clear search and filters</button>}>{active > 0 ? 'Try removing a filter.' : 'The library has nothing by that. Try a move or a position; Portuguese and Japanese names work too.'}</Empty>
            {active === 0 && <Screens links={BROWSE_LINKS} />}
          </>
        ) : grouped && !duo && active === 0 ? (
          <>
            <p className="tiny dim">Tap a position to see its moves.</p>
            <div className="folds">
              {grouped.map((g) => (
                <Collapsible key={g.key} title={g.label} meta={g.items.length} defaultOpen={openGroups.has(g.key)} onToggle={(o) => { if (o) openGroups.add(g.key); else openGroups.delete(g.key); }}>
                  <div className="list">{g.items.map(row)}</div>
                </Collapsible>
              ))}
            </div>
          </>
        ) : grouped ? (
          grouped.map((g) => (
            <div key={g.key}>
              <div className="group-h"><h2>{g.label}</h2><span className="tiny dim">{g.items.length}</span></div>
              <div className="list">{g.items.map(row)}</div>
            </div>
          ))
        ) : split.mentions.length > 0 && split.named.length > 0 ? (
          <>
            <div className="list">{split.named.map(row)}</div>
            <div className="group-h"><h2>Also mentions</h2><span className="tiny dim">{split.mentions.length}</span></div>
            <div className="list">{split.mentions.map(row)}</div>
          </>
        ) : (
          <div className="list">{list.map(row)}</div>
        )}
      </section>}
      </div>
      {selected && (
        <section className="duo-pane" aria-label="Selected technique" tabIndex={-1} ref={pane}>
          <Suspense fallback={<Loader label="Opening the record" />}><Pane id={selected.id} pane /></Suspense>
        </section>
      )}

      {sheet && (
        <Sheet title="Filters" onClose={() => setSheet(false)} footer={<><button className="btn ghost" disabled={active === 0} onClick={clearAll}>Clear all</button><button className="btn primary grow" onClick={() => setSheet(false)}>Show {list.length} technique{list.length === 1 ? '' : 's'}</button></>}>
          <div className="field"><span className="field-l">Category</span>
            <div className="chips" role="group" aria-label="Category">
              <Chip on={category === 'all'} onClick={() => setParam({ cat: null })}>All</Chip>
              {CATS.map((c) => <Chip key={c} on={category === c} onClick={() => setParam({ cat: category === c ? null : c })}>{CATEGORY_LABEL[c]}</Chip>)}
            </div>
          </div>
          <label className="field"><span>Position</span>
            <select className="select" value={position} onChange={(e) => setParam({ pos: e.target.value })}>
              <option value="all">Any position</option>
              {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
            </select>
          </label>
          <div className="field"><span className="field-l">Usually introduced at</span>
            <div className="chips" role="group" aria-label="Usually introduced at">
              <Chip on={level === 'all'} onClick={() => setParam({ lvl: null })}>Any belt</Chip>
              {ADULT_BELTS.map((b) => <Chip key={b} on={level === b} onClick={() => setParam({ lvl: level === b ? null : b })}>{cap(b)}</Chip>)}
            </div>
            <small className="tiny dim">A study suggestion, not a requirement for any belt.</small>
          </div>
          <div className="field"><span className="field-l">Attire</span>
            <Seg label="Attire" value={attire} onChange={(v) => setParam({ att: v })} options={[{ value: 'all', label: 'Any' }, { value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
          </div>
          <div className="field"><span className="field-l">Show</span>
            <div className="chips" role="group" aria-label="Show">
              <Chip on={quick === '3d'} onClick={() => setParam({ quick: quick === '3d' ? null : '3d' })}><ILab size={14} />3D demo</Chip>
              <Chip on={quick === 'game'} onClick={() => setParam({ quick: quick === 'game' ? null : 'game' })}><IBookmark size={14} />My game</Chip>
              <Chip on={quick === 'fav'} onClick={() => setParam({ quick: quick === 'fav' ? null : 'fav' })}><IStar size={14} />Favorites</Chip>
            </div>
          </div>
          <div className="field"><span className="field-l">Group by</span>
            <Seg label="Group by" value={view} onChange={(v) => setParam({ view: v === 'positions' ? null : v })} options={[{ value: 'positions', label: 'Position' }, { value: 'cat', label: 'Category' }, { value: 'az', label: 'A–Z' }]} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
