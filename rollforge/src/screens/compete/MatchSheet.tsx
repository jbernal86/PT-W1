// Match record editor (a Sheet) and the row used wherever matches are listed.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraftState } from '../../app/useDraft';
import { db, localDate, localIso, uid } from '../../data/db';
import type { MatchMethod, MatchRecord, Technique, Tournament } from '../../data/types';
import { IChevron, IClose, ISearch, ITrash } from '../../ui/icons';
import { dateProblem } from '../../logic/dates';
import { Chip, DraftNote, ErrorNote, Field, Seg, Sheet, Stepper, fmtDate, useSave, useToast } from '../../ui/kit';
import { sentenceCase } from '../../ui/names';
import { METHODS, METHOD_LABEL, RESULT_LABEL, RESULT_LETTER, fmtDuration, matchOutcomeProblem } from './record';
import { saveRow } from './shared';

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
  const finish = match.finish ? (lib ? sentenceCase(lib.name(match.finish)) : match.finish) : '';
  const bits = [
    match.method === 'submission' ? finish : '',
    matchScoreLine(match),
    fmtDuration(match.durationSec),
    showDate ? fmtDate(match.date, { day: 'numeric', month: 'short', year: 'numeric' }) : '',
  ].filter(Boolean);
  return (
    <button className="item" onClick={onOpen} data-testid="match-row">
      <span className="sr-only">Edit match:</span>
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

interface MatchForm {
  result: MatchRecord['result'] | ''; method: MatchMethod | ''; pointsFor: number; pointsAgainst: number; finish: string;
  mins: string; secs: string; date: string; tournamentId: string; notes: string;
}
function formOf(draft: MatchDraft): MatchForm {
  const m = draft.match;
  const today = localDate();
  const day = (draft.date ?? today).slice(0, 10);
  return {
    result: m?.result ?? '', method: m?.method ?? '', pointsFor: m?.pointsFor ?? 0, pointsAgainst: m?.pointsAgainst ?? 0, finish: m?.finish ?? '',
    mins: m?.durationSec !== undefined ? String(Math.floor(m.durationSec / 60)) : '', secs: m?.durationSec !== undefined ? String(m.durationSec % 60) : '',
    // a match in a tournament that is still ahead was not fought on the tournament date
    date: m ? m.date.slice(0, 10) : day > today ? today : day,
    tournamentId: m?.tournamentId ?? draft.tournamentId ?? '', notes: m?.notes ?? '',
  };
}

export function MatchSheet({ draft, tournaments, onClose }: { draft: MatchDraft; tournaments: Tournament[]; onClose: () => void }) {
  const toast = useToast();
  const write = useSave();
  const editing = draft.match;
  const [initial] = useState(() => formOf(draft));
  const d = useDraftState<MatchForm>(`match:${editing?.id ?? `new:${draft.tournamentId ?? ''}`}`, initial);
  const f = d.value;
  const { result, method, pointsFor, pointsAgainst, finish, mins, secs, date, tournamentId, notes } = f;
  const [error, setError] = useState('');
  const set = (patch: Partial<MatchForm>) => { setError(''); d.setValue((cur) => ({ ...cur, ...patch })); };
  const opened = useRef<Tournament | MatchRecord | undefined>(editing);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sortedTournaments = useMemo(() => [...tournaments].sort((a, b) => b.date.localeCompare(a.date)), [tournaments]);

  async function save() {
    // an old record can still have its notes corrected without being argued with about its score
    const outcomeTouched = !editing || result !== initial.result || method !== initial.method || pointsFor !== initial.pointsFor || pointsAgainst !== initial.pointsAgainst;
    const problem = (outcomeTouched ? matchOutcomeProblem(f) : null)
      ?? (editing && date === initial.date ? null : dateProblem(date, 'the date of the match', { max: localDate(), tooLate: 'The date of the match is in the future.' }));
    if (problem || !result || !method) { setError(problem ?? 'Choose the result.'); return; }
    const m = mins.trim() === '' ? 0 : Number(mins);
    const s = secs.trim() === '' ? 0 : Number(secs);
    if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0 || s > 59) { setError('Duration needs whole minutes and 0–59 seconds.'); return; }
    const hasDuration = mins.trim() !== '' || secs.trim() !== '';
    const row: MatchRecord = {
      ...editing,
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
    const failed = await saveRow('matches', row, opened);
    setBusy(false);
    if (failed) { setError(failed); return; }
    d.done();
    toast(editing ? 'Match updated' : 'Match saved');
    onClose();
  }

  async function remove() {
    if (!editing) return;
    if (await write(() => db.matches.delete(editing.id), 'Match deleted')) { d.done(); onClose(); }
  }

  const footer = confirmDelete ? (
    <>
      <button className="btn ghost grow" onClick={() => setConfirmDelete(false)}>Keep</button>
      <button className="btn danger grow" onClick={remove} data-testid="match-delete-confirm">Delete match</button>
    </>
  ) : (
    <>
      {editing && <button className="icon-btn" style={{ width: 48, height: 48 }} onClick={() => setConfirmDelete(true)} aria-label="Delete match" data-testid="match-delete"><ITrash /></button>}
      <button className="btn ghost grow" onClick={() => { d.discard(); onClose(); }}>Cancel</button>
      <button className="btn primary grow" onClick={save} disabled={busy} data-testid="match-save">{editing ? 'Save' : 'Save match'}</button>
    </>
  );

  return (
    <Sheet title={editing ? 'Edit match' : 'Log a match'} onClose={onClose} footer={footer} keepsTyping>
      <DraftNote note={d.note} onDiscard={d.discard} />
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="field">
        <span className="field-l">Result</span>
        <Seg<MatchRecord['result'] | ''> label="Result" value={result} onChange={(v) => set({ result: v })} options={[{ value: 'win', label: 'Win' }, { value: 'loss', label: 'Loss' }, { value: 'draw', label: 'Draw' }]} />
      </div>

      <div className="field">
        <span className="field-l">Decided by</span>
        <div className="chips" role="group" aria-label="Method">
          {METHODS.map((m) => <Chip key={m} on={method === m} onClick={() => set({ method: m })}>{METHOD_LABEL[m]}</Chip>)}
        </div>
      </div>

      {method === 'submission' && <FinishPicker value={finish} onChange={(v) => set({ finish: v })} lost={result === 'loss'} />}

      <div className="cp-two">
        <div className="field"><span className="field-l">Points for</span><Stepper label="Points for" value={pointsFor} onChange={(v) => set({ pointsFor: v })} min={-20} max={99} /></div>
        <div className="field"><span className="field-l">Points against</span><Stepper label="Points against" value={pointsAgainst} onChange={(v) => set({ pointsAgainst: v })} min={-20} max={99} /></div>
      </div>

      <div className="cp-two">
        <div className="field">
          <span className="field-l">Match time</span>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" inputMode="numeric" pattern="[0-9]*" placeholder="min" aria-label="Minutes" value={mins} onChange={(e) => set({ mins: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            <span className="num" style={{ fontSize: '1.375rem' }}>:</span>
            <input className="input" inputMode="numeric" pattern="[0-9]*" placeholder="sec" aria-label="Seconds" value={secs} onChange={(e) => set({ secs: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
          </div>
        </div>
        <Field label="Date">
          <input className="input" type="date" value={date} max={localDate()} onChange={(e) => set({ date: e.target.value })} />
        </Field>
      </div>

      <Field label="Tournament" hint="Leave on “none” for a match outside a tournament.">
        <select className="select" value={tournamentId} onChange={(e) => set({ tournamentId: e.target.value })} data-testid="match-tournament">
          <option value="">None</option>
          {sortedTournaments.map((t) => <option key={t.id} value={t.id}>{t.name} ({fmtDate(t.date, { month: 'short', year: 'numeric' })})</option>)}
          {tournamentId && !tournaments.some((t) => t.id === tournamentId) && <option value={tournamentId}>Deleted tournament</option>}
        </select>
      </Field>

      <Field label="Notes">
        <textarea className="textarea" value={notes} onChange={(e) => set({ notes: e.target.value })} placeholder="What worked, what to fix, how the opponent played." />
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
          <span className="grow" style={{ fontWeight: 600 }}>{sentenceCase(lib.name(value))}</span>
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
              <div style={{ fontWeight: 600 }}>{sentenceCase(t.name)}</div>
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
