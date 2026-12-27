// LIBRARY. Search, one row of filters, then results. Everything else about filtering lives in the filter sheet.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProgress, progressMap } from '../data/db';
import { ADULT_BELTS, CATEGORY_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, type AdultBelt, type PositionId, type Proficiency, type Technique, type TechniqueCategory } from '../data/types';
import { TECHNIQUES, searchTechniques } from '../data/techniques';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { href, nav } from '../app/router';
import { Chip, Empty, PageHeader, Pip, Seg, Sheet } from '../ui/kit';
import { IBookmark, IChevron, IClose, IFilter, ILab, ISearch, IStar } from '../ui/icons';

const CATS = Object.keys(CATEGORY_LABEL) as TechniqueCategory[];
const POSITIONS = (Object.keys(POSITION_LABEL) as PositionId[]).filter((p) => TECHNIQUES.some((t) => t.position === p));
const WITH_3D = TECHNIQUES.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id));
type View = 'positions' | 'cat' | 'az';
type Quick = 'none' | '3d' | 'game' | 'fav';
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function TechniqueRow({ t, state, inGame, favourite, sub = 'both' }: { t: Technique; state?: string; inGame?: boolean; favourite?: boolean; sub?: 'both' | 'category' | 'position' }) {
  const s = (state as Proficiency | undefined) ?? 'unseen';
  const where = sub === 'category' ? CATEGORY_LABEL[t.category] : sub === 'position' ? POSITION_LABEL[t.position] : `${CATEGORY_LABEL[t.category]} · ${POSITION_LABEL[t.position]}`;
  return (
    <a className="item" href={href('/learn/t/' + t.id)}>
      <Pip state={s} />
      <div className="grow">
        <div className="item-t">{t.name}</div>
        <div className="item-s">{where}{t.attire !== 'both' ? ` · ${t.attire === 'gi' ? 'Gi' : 'No-gi'}` : ''}{s !== 'unseen' && <> · <span style={{ color: 'var(--text-2)' }}>{PROFICIENCY_LABEL[s]}</span></>}</div>
      </div>
      {favourite && <IStar size={16} style={{ color: 'var(--ti-2)', fill: 'currentColor', flex: 'none' }} aria-label="Favourite" />}
      {inGame && <IBookmark size={16} style={{ color: 'var(--text)', fill: 'currentColor', flex: 'none' }} aria-label="In my game" />}
      {DEMO_TECHNIQUE_IDS.has(t.id) && <span className="tag red" title="Has a 3D demonstration"><ILab size={12} style={{ marginRight: 4 }} />3D</span>}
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

  const list = useMemo(() => {
    let out = searchTechniques({ q, category, position, level, attire });
    if (quick === '3d') out = out.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id));
    if (quick === 'game') out = out.filter((t) => pm.get(t.id)?.inGame);
    if (quick === 'fav') out = out.filter((t) => pm.get(t.id)?.favourite);
    if (!q) out = [...out].sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [q, category, position, level, attire, quick, pm]);

  const active = [category, position, level, attire].filter((x) => x !== 'all').length + (quick !== 'none' ? 1 : 0);
  // a search ranks by relevance, so it stays one flat list
  const grouped = useMemo(() => {
    if (q || view === 'az') return null;
    if (view === 'cat') return CATS.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c], items: list.filter((t) => t.category === c) })).filter((g) => g.items.length);
    return POSITIONS.map((p) => ({ key: p as string, label: POSITION_LABEL[p], items: list.filter((t) => t.position === p) })).filter((g) => g.items.length);
  }, [view, list, q]);
  const rowSub = grouped ? (view === 'cat' ? 'position' : 'category') : 'both';
  const row = (t: Technique) => <TechniqueRow key={t.id} t={t} sub={rowSub} state={pm.get(t.id)?.state} inGame={pm.get(t.id)?.inGame} favourite={pm.get(t.id)?.favourite} />;
  const showRail = !q && active === 0 && WITH_3D.length > 0;

  return (
    <div className="page">
      <PageHeader title="Library" actions={<a className="btn sm" href={href('/learn/curriculum')}>Study plan</a>} />

      <div className="stack">
        <div className="search">
          <ISearch size={20} />
          <input className="input" type="search" placeholder={`Search ${TECHNIQUES.length} techniques`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search techniques" enterKeyHint="search" />
        </div>

        <div className="chips scroll" role="group" aria-label="Filters">
          <button className="chip" aria-haspopup="dialog" aria-label={active ? `Filters, ${active} active` : 'Filters'} onClick={() => setSheet(true)}><IFilter size={16} />Filters{active > 0 && <span className="n">{active}</span>}</button>
          {active > 0 && <button className="chip" aria-label="Clear all filters" onClick={clearAll}><IClose size={14} />Clear</button>}
          <Chip on={quick === '3d'} onClick={() => setParam({ quick: quick === '3d' ? null : '3d' })}><ILab size={14} />3D demo</Chip>
          <Chip on={quick === 'game'} onClick={() => setParam({ quick: quick === 'game' ? null : 'game' })}><IBookmark size={14} />My game</Chip>
          <Chip on={quick === 'fav'} onClick={() => setParam({ quick: quick === 'fav' ? null : 'fav' })}><IStar size={14} />Favourites</Chip>
          <i className="sep" aria-hidden="true" />
          <Chip on={category === 'all'} onClick={() => setParam({ cat: null })}>All</Chip>
          {CATS.map((c) => <Chip key={c} on={category === c} onClick={() => setParam({ cat: category === c ? null : c })}>{CATEGORY_LABEL[c]}</Chip>)}
        </div>
      </div>

      {showRail && (
        <section className="stack tight" aria-label="Techniques with a 3D demonstration">
          <div className="section-h"><span className="label">With a 3D demo · {WITH_3D.length} of {TECHNIQUES.length}</span><button className="linkish" onClick={() => setParam({ quick: '3d' })}>See all</button></div>
          <div className="rail">
            {WITH_3D.map((t) => (
              <a key={t.id} className="rail-card" href={href('/learn/t/' + t.id)}>
                <span className="t clamp-2">{t.name}</span>
                <span className="s"><ILab size={13} style={{ color: 'var(--red)' }} />3D · {CATEGORY_LABEL[t.category]}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="stack tight" aria-label="Results">
        <div className="row between">
          <span className="label" role="status">{list.length} technique{list.length === 1 ? '' : 's'}</span>
          {!TECHNIQUES.some((t) => t.reviewStatus === 'instructor-reviewed') && <span className="tiny dim">Not yet reviewed by an instructor</span>}
        </div>

        {list.length === 0 ? (
          <Empty title="No matches" action={<button className="btn" onClick={() => { synced.current = ''; setQ(''); nav('/learn', true); }}>Clear search and filters</button>}>Try a different name, or remove a filter. Portuguese and Japanese names work too.</Empty>
        ) : grouped ? (
          grouped.map((g) => (
            <div key={g.key}>
              <div className="group-h"><h2>{g.label}</h2><span className="tiny dim">{g.items.length}</span></div>
              <div className="list">{g.items.map(row)}</div>
            </div>
          ))
        ) : (
          <div className="list">{list.map(row)}</div>
        )}
      </section>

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
              <Chip on={quick === 'fav'} onClick={() => setParam({ quick: quick === 'fav' ? null : 'fav' })}><IStar size={14} />Favourites</Chip>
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
