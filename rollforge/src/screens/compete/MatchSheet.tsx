// Match record editor (a Sheet) and the row used wherever matches are listed.
import { useEffect, useMemo, useState } from 'react';
import { db, localDate, localIso, uid } from '../../data/db';
import type { MatchMethod, MatchRecord, Technique, Tournament } from '../../data/types';
import { IChevron, IClose, ISearch, ITrash } from '../../ui/icons';
import { Chip, ErrorNote, Field, Seg, Sheet, Stepper, fmtDate, useToast } from '../../ui/kit';
import { METHODS, METHOD_LABEL, RESULT_LABEL, RESULT_LETTER, fmtDuration } from './record';

export interface MatchDraft {
  /** edit this match; omitted = new match */
  match?: MatchRecord;
  /** preselect a tournament for a new match */
  tournamentId?: string;
  /** default date for a new match */
  date?: string;
}

// ------------------------------------------------------------------------------------------------
// Encyclopedia access. Loaded on demand so the competition screens do not pull the whole library into
// their chunk, and so a missing or broken library degrades to free text instead of breaking the editor.

interface TechniqueLib {
  search: (q: string) => Technique[];
  name: (idOrText: string) => string;
  has: (id: string) => boolean;
}
let libPromise: Promise<TechniqueLib | null> | null = null;
function loadTechniqueLib(): Promise<TechniqueLib | null> {
  libPromise ??= import('../../data/techniques/index')
    .then((m): TechniqueLib => ({
      // a finish is a submission: those first, then anything else that matches
      search: (q) => {
        const subs = m.searchTechniques({ q, category: 'submission' });
        const rest = m.searchTechniques({ q }).filter((t) => t.category !== 'submission');
        return [...subs, ...rest].slice(0, 8);
      },
      name: (x) => m.techniqueById(x)?.name ?? x,
      has: (x) => m.techniqueById(x) !== undefined,
    }))
    .catch((e) => {
      console.warn('[compete] technique library unavailable, finish falls back to free text', e);
      return null;
    });
  return libPromise;
}
/** undefined while loading, null when the library could not be loaded. */
export function useTechniqueLib(): TechniqueLib | null | undefined {
  const [lib, setLib] = useState<TechniqueLib | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadTechniqueLib().then((l) => { if (live) setLib(l); });
    return () => { live = false; };
  }, []);
  return lib;
}

// ------------------------------------------------------------------------------------------------

export function matchScoreLine(m: MatchRecord): string {
  const scored = m.pointsFor !== 0 || m.pointsAgainst !== 0 || m.method === 'points' || m.method === 'advantages';
  return scored ? `${m.pointsFor}–${m.pointsAgainst}` : '';
}

export function MatchRow({ match, showDate, onOpen }: { match: MatchRecord; showDate?: boolean; onOpen: () => void }) {
  const lib = useTechniqueLib();
  const finish = match.finish ? (lib ? lib.name(match.finish) : match.finish) : '';
  const bits = [
    match.method === 'submission' ? finish : '',
    matchScoreLine(match),
    fmtDuration(match.durationSec),
    showDate ? fmtDate(match.date, { day: 'numeric', month: 'short', year: 'numeric' }) : '',
  ].filter(Boolean);
  return (
    <button className="item" onClick={onOpen} data-testid="match-row" aria-label={`Edit match: ${RESULT_LABEL[match.result]} by ${METHOD_LABEL[match.method]}`}>
      <span className={`cp-res ${match.result}`} aria-hidden="true">{RESULT_LETTER[match.result]}</span>
      <div className="grow">
        <div className="item-t">{RESULT_LABEL[match.result]} by {METHOD_LABEL[match.method].toLowerCase()}</div>
        <div className="item-s">{bits.join(' · ')}</div>
        {match.notes && <div className="item-s clamp-2">{match.notes}</div>}
      </div>
      <IChevron className="chev" size={18} />
    </button>
  );
}

// ------------------------------------------------------------------------------------------------

export function MatchSheet({ draft, tournaments, onClose }: { draft: MatchDraft; tournaments: Tournament[]; onClose: () => void }) {
  const toast = useToast();
  const editing = draft.match;
  const [result, setResult] = useState<MatchRecord['result']>(editing?.result ?? 'win');
  const [method, setMethod] = useState<MatchMethod>(editing?.method ?? 'points');
  const [pointsFor, setPointsFor] = useState(editing?.pointsFor ?? 0);
  const [pointsAgainst, setPointsAgainst] = useState(editing?.pointsAgainst ?? 0);
  const [finish, setFinish] = useState(editing?.finish ?? '');
  const [mins, setMins] = useState(editing?.durationSec !== undefined ? String(Math.floor(editing.durationSec / 60)) : '');
  const [secs, setSecs] = useState(editing?.durationSec !== undefined ? String(editing.durationSec % 60) : '');
  const [date, setDate] = useState((editing?.date ?? draft.date ?? localDate()).slice(0, 10));
  const [tournamentId, setTournamentId] = useState(editing?.tournamentId ?? draft.tournamentId ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sortedTournaments = useMemo(() => [...tournaments].sort((a, b) => b.date.localeCompare(a.date)), [tournaments]);

  async function save() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError('Pick the date of the match.'); return; }
    const m = mins.trim() === '' ? 0 : Number(mins);
    const s = secs.trim() === '' ? 0 : Number(secs);
    if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0 || s > 59) { setError('Duration needs whole minutes and 0–59 seconds.'); return; }
    const hasDuration = mins.trim() !== '' || secs.trim() !== '';
    const row: MatchRecord = {
      id: editing?.id ?? uid(),
      tournamentId: tournamentId || undefined,
      date,
      result,
      method,
      pointsFor,
      pointsAgainst,
      finish: method === 'submission' && finish.trim() ? finish.trim() : undefined,
      durationSec: hasDuration ? Math.round(m) * 60 + Math.round(s) : undefined,
      notes: notes.trim() || undefined,
      createdAt: editing?.createdAt ?? localIso(),
    };
    setBusy(true);
    try {
      await db.matches.put(row);
      toast(editing ? 'Match updated' : 'Match saved');
      onClose();
    } catch (e) {
      setError(`Could not save: ${e instanceof Error ? e.message : 'unknown error'}`);
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing) return;
    try {
      await db.matches.delete(editing.id);
      toast('Match deleted');
      onClose();
    } catch (e) {
      setError(`Could not delete: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  const footer = confirmDelete ? (
    <>
      <button className="btn ghost grow" onClick={() => setConfirmDelete(false)}>Keep</button>
      <button className="btn danger grow" onClick={remove} data-testid="match-delete-confirm">Delete match</button>
    </>
  ) : (
    <>
      {editing && <button className="icon-btn" style={{ width: 48, height: 48 }} onClick={() => setConfirmDelete(true)} aria-label="Delete match" data-testid="match-delete"><ITrash /></button>}
      <button className="btn ghost grow" onClick={onClose}>Cancel</button>
      <button className="btn primary grow" onClick={save} disabled={busy} data-testid="match-save">{editing ? 'Save' : 'Save match'}</button>
    </>
  );

  return (
    <Sheet title={editing ? 'Edit match' : 'Log a match'} onClose={onClose} footer={footer}>
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="field">
        <span className="field-l">Result</span>
        <Seg label="Result" value={result} onChange={setResult} options={[{ value: 'win', label: 'Win' }, { value: 'loss', label: 'Loss' }, { value: 'draw', label: 'Draw' }]} />
      </div>

      <div className="field">
        <span className="field-l">Decided by</span>
        <div className="chips" role="group" aria-label="Method">
          {METHODS.map((m) => <Chip key={m} on={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</Chip>)}
        </div>
      </div>

      {method === 'submission' && <FinishPicker value={finish} onChange={setFinish} lost={result === 'loss'} />}

      <div className="cp-two">
        <div className="field"><span className="field-l">Points for</span><Stepper label="Points for" value={pointsFor} onChange={setPointsFor} min={-20} max={99} /></div>
        <div className="field"><span className="field-l">Points against</span><Stepper label="Points against" value={pointsAgainst} onChange={setPointsAgainst} min={-20} max={99} /></div>
      </div>

      <div className="cp-two">
        <div className="field">
          <span className="field-l">Match time</span>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" inputMode="numeric" pattern="[0-9]*" placeholder="min" aria-label="Minutes" value={mins} onChange={(e) => setMins(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            <span className="num" style={{ fontSize: 22 }}>:</span>
            <input className="input" inputMode="numeric" pattern="[0-9]*" placeholder="sec" aria-label="Seconds" value={secs} onChange={(e) => setSecs(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
        </div>
        <Field label="Date">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <Field label="Tournament" hint="Leave on “none” for a match outside a tournament.">
        <select className="select" value={tournamentId} onChange={(e) => setTournamentId(e.target.value)} data-testid="match-tournament">
          <option value="">None</option>
          {sortedTournaments.map((t) => <option key={t.id} value={t.id}>{t.name} ({fmtDate(t.date, { month: 'short', year: 'numeric' })})</option>)}
          {tournamentId && !tournaments.some((t) => t.id === tournamentId) && <option value={tournamentId}>Deleted tournament</option>}
        </select>
      </Field>

      <Field label="Notes">
        <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What worked, what to fix, how the opponent played." />
      </Field>
    </Sheet>
  );
}

function FinishPicker({ value, onChange, lost }: { value: string; onChange: (v: string) => void; lost: boolean }) {
  const lib = useTechniqueLib();
  const picked = !!lib && !!value && lib.has(value);
  const [q, setQ] = useState(picked ? '' : value);
  const hits = useMemo(() => (lib && q.trim().length >= 2 ? lib.search(q.trim()) : []), [lib, q]);
  const label = lost ? 'Finish (what caught you)' : 'Finish';

  if (picked && lib) {
    return (
      <div className="field">
        <span className="field-l">{label}</span>
        <div className="cp-picked" data-testid="finish-picked">
          <span className="grow" style={{ fontWeight: 600 }}>{lib.name(value)}</span>
          <span className="tag">Encyclopedia</span>
          <button className="icon-btn" onClick={() => { onChange(''); setQ(''); }} aria-label="Clear finish"><IClose size={20} /></button>
        </div>
      </div>
    );
  }
  return (
    <div className="field">
      <span className="field-l">{label}</span>
      <div className="search">
        <ISearch size={20} />
        <input
          className="input" value={q} placeholder="Search the encyclopedia or type it" aria-label={label} data-testid="finish-input"
          onChange={(e) => { setQ(e.target.value); onChange(e.target.value); }}
        />
      </div>
      {hits.length > 0 && (
        <div className="cp-pick" role="listbox" aria-label="Matching techniques">
          {hits.map((t) => (
            <button key={t.id} type="button" role="option" aria-selected="false" onClick={() => { onChange(t.id); setQ(''); }} data-testid="finish-option">
              <div style={{ fontWeight: 600 }}>{t.name}</div>
              <div className="item-s">{t.category} · {t.position.replace(/-/g, ' ')}</div>
            </button>
          ))}
        </div>
      )}
      <small className="tiny dim">
        {lib === null
          ? 'The technique library could not be loaded. Whatever you type is saved as text.'
          : 'Pick a match to link it to the encyclopedia, or leave your own wording.'}
      </small>
    </div>
  );
}
