import { useMemo, useState } from 'react';
import { useProgress, progressMap } from '../data/db';
import { ADULT_BELTS, CATEGORY_LABEL, POSITION_LABEL, type AdultBelt, type PositionId, type Technique, type TechniqueCategory } from '../data/types';
import { TECHNIQUES, searchTechniques } from '../data/techniques';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { href, nav } from '../app/router';
import { Chip, Empty, Pip, Seg } from '../ui/kit';
import { IBookmark, IChevron, IClose, ILab, ISearch, IStar } from '../ui/icons';

const CATS = Object.keys(CATEGORY_LABEL) as TechniqueCategory[];
const POSITIONS = (Object.keys(POSITION_LABEL) as PositionId[]).filter((p) => TECHNIQUES.some((t) => t.position === p));
type View = 'all' | 'positions';
type Quick = 'none' | '3d' | 'game' | 'fav';

export function TechniqueRow({ t, state, inGame, favourite }: { t: Technique; state?: string; inGame?: boolean; favourite?: boolean }) {
  return (
    <a className="item" href={href('/learn/t/' + t.id)}>
      <Pip state={(state as never) ?? 'unseen'} />
      <div className="grow">
        <div className="item-t">{t.name}</div>
        <div className="item-s">{CATEGORY_LABEL[t.category]} · {POSITION_LABEL[t.position]}{t.attire !== 'both' ? ` · ${t.attire === 'gi' ? 'Gi' : 'No-gi'}` : ''}</div>
      </div>
      {favourite && <IStar size={16} style={{ color: 'var(--ti-2)' }} aria-label="Favourite" />}
      {inGame && <IBookmark size={16} style={{ color: 'var(--red)' }} aria-label="In my game" />}
      {DEMO_TECHNIQUE_IDS.has(t.id) && <span className="tag red"><ILab size={12} />3D</span>}
      <IChevron className="chev" size={18} />
    </a>
  );
}

export function Learn({ query }: { query: URLSearchParams }) {
  const progress = useProgress();
  const pm = useMemo(() => progressMap(progress), [progress]);
  const q = query.get('q') ?? '';
  const category = (query.get('cat') ?? 'all') as TechniqueCategory | 'all';
  const position = (query.get('pos') ?? 'all') as PositionId | 'all';
  const level = (query.get('lvl') ?? 'all') as AdultBelt | 'all';
  const attire = (query.get('att') ?? 'all') as 'gi' | 'nogi' | 'all';
  const quick = (query.get('quick') ?? 'none') as Quick;
  const view = (query.get('view') ?? 'all') as View;
  const [showFilters, setShowFilters] = useState(level !== 'all' || attire !== 'all' || position !== 'all');

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(query);
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === 'all' || v === 'none' || v === '') next.delete(k); else next.set(k, v); }
    const s = next.toString();
    nav('/learn' + (s ? '?' + s : ''), true);
  };

  const list = useMemo(() => {
    let out = searchTechniques({ q, category, position, level, attire });
    if (quick === '3d') out = out.filter((t) => DEMO_TECHNIQUE_IDS.has(t.id));
    if (quick === 'game') out = out.filter((t) => pm.get(t.id)?.inGame);
    if (quick === 'fav') out = out.filter((t) => pm.get(t.id)?.favourite);
    if (!q) out = [...out].sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [q, category, position, level, attire, quick, pm]);

  const active = [category, position, level, attire].filter((x) => x !== 'all').length + (quick !== 'none' ? 1 : 0);
  const grouped = useMemo(() => {
    if (view !== 'positions') return null;
    return POSITIONS.map((p) => ({ p, items: list.filter((t) => t.position === p) })).filter((g) => g.items.length);
  }, [view, list]);

  return (
    <div className="page">
      <header className="row between">
        <h1 className="display d-lg">Library</h1>
        <a className="btn sm" href={href('/learn/curriculum')}>Study plan</a>
      </header>

      <div className="search">
        <ISearch size={20} />
        <input className="input" type="search" placeholder={`Search ${TECHNIQUES.length} techniques`} value={q} onChange={(e) => setParam({ q: e.target.value })} aria-label="Search techniques" />
      </div>

      <div className="chips scroll" role="group" aria-label="Category">
        <Chip on={category === 'all'} onClick={() => setParam({ cat: null })}>All</Chip>
        {CATS.map((c) => <Chip key={c} on={category === c} onClick={() => setParam({ cat: category === c ? null : c })}>{CATEGORY_LABEL[c]}</Chip>)}
      </div>

      <div className="row wrap">
        <Chip on={quick === '3d'} onClick={() => setParam({ quick: quick === '3d' ? null : '3d' })}><ILab size={14} />3D demo</Chip>
        <Chip on={quick === 'game'} onClick={() => setParam({ quick: quick === 'game' ? null : 'game' })}><IBookmark size={14} />My game</Chip>
        <Chip on={quick === 'fav'} onClick={() => setParam({ quick: quick === 'fav' ? null : 'fav' })}><IStar size={14} />Favourites</Chip>
        <button className="chip" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>More filters</button>
        {active > 0 && <button className="linkish row" onClick={() => nav('/learn' + (q ? '?q=' + encodeURIComponent(q) : ''), true)}><IClose size={14} />Clear</button>}
      </div>

      {showFilters && (
        <div className="panel stack">
          <div className="grid-2">
            <label className="field"><span>Position</span>
              <select className="select" value={position} onChange={(e) => setParam({ pos: e.target.value })}>
                <option value="all">Any position</option>
                {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
              </select>
            </label>
            <label className="field"><span>Usually introduced at</span>
              <select className="select" value={level} onChange={(e) => setParam({ lvl: e.target.value })}>
                <option value="all">Any belt</option>
                {ADULT_BELTS.map((b) => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1)}</option>)}
              </select>
            </label>
          </div>
          <div className="row between wrap">
            <Seg small label="Attire" value={attire} onChange={(v) => setParam({ att: v })} options={[{ value: 'all', label: 'Any' }, { value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
            <Seg small label="Layout" value={view} onChange={(v) => setParam({ view: v === 'all' ? null : v })} options={[{ value: 'all', label: 'A–Z' }, { value: 'positions', label: 'By position' }]} />
          </div>
        </div>
      )}

      <div className="row between">
        <span className="label">{list.length} technique{list.length === 1 ? '' : 's'}</span>
        <span className="tiny dim">All content is draft until instructor reviewed</span>
      </div>

      {list.length === 0 ? (
        <Empty title="No matches" action={<button className="btn" onClick={() => nav('/learn', true)}>Clear search and filters</button>}>Try a different name, or remove a filter. Portuguese and Japanese names work too.</Empty>
      ) : grouped ? (
        grouped.map((g) => (
          <section key={g.p} className="stack tight">
            <div className="section-h"><h2>{POSITION_LABEL[g.p]}</h2><span className="tiny dim">{g.items.length}</span></div>
            <div className="list">{g.items.map((t) => <TechniqueRow key={t.id} t={t} state={pm.get(t.id)?.state} inGame={pm.get(t.id)?.inGame} favourite={pm.get(t.id)?.favourite} />)}</div>
          </section>
        ))
      ) : (
        <div className="list">{list.map((t) => <TechniqueRow key={t.id} t={t} state={pm.get(t.id)?.state} inGame={pm.get(t.id)?.inGame} favourite={pm.get(t.id)?.favourite} />)}</div>
      )}
    </div>
  );
}
