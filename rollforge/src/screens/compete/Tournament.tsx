// Tournament detail (prep checklist, matches, linked game plan) and the tournament editor.
import { useEffect, useMemo, useState } from 'react';
import { db, kvSet, localDate, localIso, uid } from '../../data/db';
import { href, nav } from '../../app/router';
import type { GamePlan, MatchRecord, Tournament } from '../../data/types';
import { RULESETS, rulesetById, type Ruleset } from '../../data/rulesets';
import { ICheck, IChevron, IClose, IEdit, IPlus, ITrash, ITree } from '../../ui/icons';
import { Confirm, Empty, ErrorNote, Field, Loader, Seg, useToast } from '../../ui/kit';
import { competitionRecord, daysUntil, recordLine, sortMatches } from './record';
import { BackLink, KV, Provenance, fullDate, shortName, useLoad } from './shared';
import { MatchRow, MatchSheet, type MatchDraft } from './MatchSheet';

type Status = Tournament['status'];
const STATUS_LABEL: Record<Status, string> = { planned: 'Planned', done: 'Done', withdrawn: 'Withdrawn' };
const STATUS_OPTIONS = (['planned', 'done', 'withdrawn'] as const).map((value) => ({ value, label: STATUS_LABEL[value] }));

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}
interface StoredChecklist {
  items: ChecklistItem[];
}

/** Starting checklist. Deliberately generic: it sends the user to the organiser for anything rule-shaped. */
export function defaultChecklist(attire: Tournament['attire']): ChecklistItem[] {
  return [
    'Register and confirm your division',
    "Read the organiser's current rule book",
    'Check the weigh-in time and how it is done',
    'Check your weight a week out',
    attire === 'gi' ? "Check your gi against the organiser's uniform rules" : "Check your no-gi kit against the organiser's uniform rules",
    'Pack kit, ID, water and food',
    'Plan travel and arrival time',
    'Review your game plan',
    'Plan your warm-up',
  ].map((text, i) => ({ id: `d${i}`, text, done: false }));
}

// ------------------------------------------------------------------------------------------------

export function TournamentScreen({ id, query }: { id: string; query: URLSearchParams }) {
  const isNew = id === 'new';
  const data = useLoad(async () => {
    const [tournament, matches, gamePlans, tournaments, checklist] = await Promise.all([
      isNew ? undefined : db.tournaments.get(id),
      isNew ? [] : db.matches.where('tournamentId').equals(id).toArray(),
      db.gamePlans.toArray(),
      db.tournaments.toArray(),
      isNew ? undefined : db.kv.get(KV.checklist(id)),
    ]);
    return { tournament, matches, gamePlans, tournaments, checklist: checklist?.value as StoredChecklist | undefined };
  }, [id]);

  if (data.state === 'loading') return <div className="page"><Loader label="Loading tournament" /></div>;
  if (data.state === 'error') {
    return (
      <div className="page">
        <BackLink to="/compete">Competition</BackLink>
        <ErrorNote>This tournament could not be read: {data.message}</ErrorNote>
      </div>
    );
  }
  const { tournament, matches, gamePlans, tournaments, checklist } = data.data;
  if (isNew) return <TournamentForm gamePlans={gamePlans} />;
  if (!tournament) {
    return (
      <div className="page">
        <BackLink to="/compete">Competition</BackLink>
        <Empty title="Tournament not found" action={<a className="btn" href={href('/compete')}>Back to competition</a>}>
          It may have been deleted, or the link is from another device.
        </Empty>
      </div>
    );
  }
  if (query.get('edit')) return <TournamentForm existing={tournament} gamePlans={gamePlans} />;
  return <TournamentDetail t={tournament} matches={matches} gamePlans={gamePlans} tournaments={tournaments} stored={checklist} />;
}

// ------------------------------------------------------------------------------------------------
// Detail

function TournamentDetail({ t, matches, gamePlans, tournaments, stored }: { t: Tournament; matches: MatchRecord[]; gamePlans: GamePlan[]; tournaments: Tournament[]; stored: StoredChecklist | undefined }) {
  const toast = useToast();
  const [sheet, setSheet] = useState<MatchDraft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const ruleset = rulesetById(t.rulesetId);
  const plan = t.gamePlanId ? gamePlans.find((g) => g.id === t.gamePlanId) : undefined;
  const sorted = useMemo(() => sortMatches(matches), [matches]);
  const record = useMemo(() => competitionRecord(matches), [matches]);
  const days = daysUntil(t.date, localDate());

  const when =
    t.status !== 'planned' ? fullDate(t.date)
    : days > 1 ? `${fullDate(t.date)} · ${days} days out`
    : days === 1 ? `${fullDate(t.date)} · tomorrow`
    : days === 0 ? `${fullDate(t.date)} · today`
    : `${fullDate(t.date)} · date has passed`;

  async function setStatus(status: Status) {
    try {
      await db.tournaments.update(t.id, { status });
      toast(`Marked ${STATUS_LABEL[status].toLowerCase()}`);
    } catch (e) {
      setError(`Could not save: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  async function remove() {
    try {
      await db.transaction('rw', db.tournaments, db.matches, db.kv, async () => {
        await db.matches.where('tournamentId').equals(t.id).delete();
        await db.kv.delete(KV.checklist(t.id));
        await db.tournaments.delete(t.id);
      });
      toast('Tournament deleted');
      nav('/compete', true);
    } catch (e) {
      setError(`Could not delete: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  return (
    <div className="page">
      <BackLink to="/compete">Competition</BackLink>
      <header className="stack tight">
        <span className="label red">{STATUS_LABEL[t.status]} tournament</span>
        <h1 className="display d-lg" style={{ overflowWrap: 'anywhere' }} data-testid="tournament-name">{t.name}</h1>
        <p className="muted">{when}</p>
      </header>
      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="row wrap">
        <a className="btn" href={href(`/compete/t/${t.id}?edit=1`)}><IEdit size={18} />Edit details</a>
        <button className="btn ghost" onClick={() => setSheet({ tournamentId: t.id, date: t.date })} data-testid="add-match"><IPlus size={18} />Add match</button>
      </div>

      <dl className="cp-facts" style={{ margin: 0 }}>
        <div>
          <dt>Ruleset</dt>
          <dd>{ruleset ? <a href={href(`/compete/rules/${ruleset.id}`)} style={{ textDecoration: 'underline', textDecorationColor: 'var(--line-2)', textUnderlineOffset: 4 }}>{shortName(ruleset.name)}</a> : t.rulesetId}</dd>
        </div>
        <div><dt>Attire</dt><dd>{t.attire === 'gi' ? 'Gi' : 'No-gi'}</dd></div>
        <div><dt>Division</dt><dd>{t.division || <span className="dim">Not set</span>}</dd></div>
        <div><dt>Weight class</dt><dd>{t.weightClass || <span className="dim">Not set</span>}</dd></div>
        <div><dt>Location</dt><dd>{t.location || <span className="dim">Not set</span>}</dd></div>
        <div><dt>Placing</dt><dd>{t.placing || <span className="dim">{t.status === 'done' ? 'Not set' : 'Not yet'}</span>}</dd></div>
      </dl>

      <div className="field">
        <span className="field-l">Status</span>
        <Seg label="Status" value={t.status} onChange={setStatus} options={STATUS_OPTIONS} />
      </div>

      <section className="stack">
        <div className="section-h"><h2>Game plan</h2><a href={href(`/compete/t/${t.id}?edit=1`)}>{plan ? 'Change' : 'Link one'}</a></div>
        {plan ? (
          <div className="list">
            <a className="item" href={href(`/game/${plan.id}`)} data-testid="game-plan-link">
              <ITree />
              <div className="grow"><div className="item-t">{plan.name}</div><div className="item-s">{plan.nodes.length} {plan.nodes.length === 1 ? 'step' : 'steps'} · {plan.attire === 'both' ? 'gi and no-gi' : plan.attire === 'gi' ? 'gi' : 'no-gi'}</div></div>
              <IChevron className="chev" size={18} />
            </a>
          </div>
        ) : t.gamePlanId ? (
          <p className="muted small">The linked game plan no longer exists.</p>
        ) : (
          <p className="muted small">No game plan linked. {gamePlans.length === 0 ? 'Build one under Game plans, then link it here.' : 'Pick one in the details.'}</p>
        )}
      </section>

      <Checklist key={t.id} tournament={t} stored={stored} onError={setError} />

      <section className="stack">
        <div className="section-h">
          <h2>Matches</h2>
          {matches.length > 0 && <span className="tiny dim" data-testid="tournament-record">{recordLine(record)} (W-L-D) from {record.n}</span>}
        </div>
        {sorted.length === 0 ? (
          <p className="muted small">No matches logged for this tournament.</p>
        ) : (
          <div className="list">{sorted.map((m) => <MatchRow key={m.id} match={m} onOpen={() => setSheet({ match: m })} />)}</div>
        )}
        <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setSheet({ tournamentId: t.id, date: t.date })}><IPlus size={18} />Add match</button>
      </section>

      {t.notes && (
        <section className="stack">
          <div className="section-h"><h2>Notes</h2></div>
          <p className="muted" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.notes}</p>
        </section>
      )}

      <button className="btn quiet danger" style={{ alignSelf: 'flex-start', borderColor: 'transparent' }} onClick={() => setConfirmDelete(true)} data-testid="tournament-delete"><ITrash size={18} />Delete tournament</button>

      {sheet && <MatchSheet draft={sheet} tournaments={tournaments} onClose={() => setSheet(null)} />}
      {confirmDelete && (
        <Confirm
          title="Delete tournament" confirm="Delete" danger onConfirm={remove} onClose={() => setConfirmDelete(false)}
          body={<>Delete <b style={{ color: 'var(--text)' }}>{t.name}</b>{matches.length ? `, its ${matches.length} ${matches.length === 1 ? 'match' : 'matches'}` : ''} and its checklist. This cannot be undone.</>}
        />
      )}
    </div>
  );
}

function Checklist({ tournament, stored, onError }: { tournament: Tournament; stored: StoredChecklist | undefined; onError: (m: string) => void }) {
  // Local copy for instant feedback; every change is written to the kv table, which also travels in backups.
  const [items, setItems] = useState<ChecklistItem[]>(() => stored?.items ?? defaultChecklist(tournament.attire));
  const [text, setText] = useState('');
  const done = items.filter((i) => i.done).length;

  function commit(next: ChecklistItem[]) {
    setItems(next);
    kvSet(KV.checklist(tournament.id), { items: next } satisfies StoredChecklist).catch((e: unknown) =>
      onError(`Checklist not saved: ${e instanceof Error ? e.message : 'unknown error'}`));
  }
  function add() {
    const t = text.trim();
    if (!t) return;
    commit([...items, { id: uid(), text: t, done: false }]);
    setText('');
  }

  return (
    <section className="stack" data-testid="checklist">
      <div className="section-h"><h2>Prep checklist</h2><span className="tiny dim" data-testid="checklist-count">{done} of {items.length} done</span></div>
      <div className="list">
        {items.map((it) => (
          <div className="cp-check" key={it.id} data-done={it.done} data-testid="check-item">
            <button className="tgl" role="checkbox" aria-checked={it.done} onClick={() => commit(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}>
              <span className="box">{it.done && <ICheck size={18} strokeWidth={2.6} />}</span>
              <span className="txt">{it.text}</span>
            </button>
            <button className="icon-btn" aria-label={`Remove “${it.text}”`} onClick={() => commit(items.filter((x) => x.id !== it.id))}><IClose size={18} /></button>
          </div>
        ))}
        <form className="cp-addrow" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add your own item" aria-label="New checklist item" data-testid="check-input" />
          <button className="btn" type="submit" disabled={!text.trim()} aria-label="Add checklist item"><IPlus size={18} /></button>
        </form>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------
// Editor

function TournamentForm({ existing, gamePlans }: { existing?: Tournament; gamePlans: GamePlan[] }) {
  const toast = useToast();
  const [name, setName] = useState(existing?.name ?? '');
  const [date, setDate] = useState(existing?.date.slice(0, 10) ?? '');
  const [rulesetId, setRulesetId] = useState(existing?.rulesetId ?? RULESETS[0]?.id ?? '');
  const [attire, setAttire] = useState<Tournament['attire']>(existing?.attire ?? 'gi');
  const [division, setDivision] = useState(existing?.division ?? '');
  const [weightClass, setWeightClass] = useState(existing?.weightClass ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [status, setStatus] = useState<Status>(existing?.status ?? 'planned');
  const [placing, setPlacing] = useState(existing?.placing ?? '');
  const [gamePlanId, setGamePlanId] = useState(existing?.gamePlanId ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // a validation message goes away as soon as the form is touched again
  useEffect(() => { setError(''); }, [name, date, rulesetId]);

  const ruleset = rulesetById(rulesetId);
  const backTo = existing ? `/compete/t/${existing.id}` : '/compete';
  const weightOptions = useMemo(() => weightSuggestions(ruleset, attire), [ruleset, attire]);
  const divisionOptions = useMemo(() => [...new Set((ruleset?.matchDurations ?? []).map((d) => d.division))], [ruleset]);

  async function save() {
    if (!name.trim()) { setError('Give the tournament a name.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError('Pick the date.'); return; }
    if (!rulesetId) { setError('Pick a ruleset.'); return; }
    const row: Tournament = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      date,
      rulesetId,
      attire,
      division: division.trim() || undefined,
      weightClass: weightClass.trim() || undefined,
      location: location.trim() || undefined,
      status,
      placing: placing.trim() || undefined,
      notes: notes.trim() || undefined,
      gamePlanId: gamePlanId || undefined,
      createdAt: existing?.createdAt ?? localIso(),
    };
    setBusy(true);
    try {
      await db.tournaments.put(row);
      toast(existing ? 'Tournament updated' : 'Tournament saved');
      nav(`/compete/t/${row.id}`, true);
    } catch (e) {
      setError(`Could not save: ${e instanceof Error ? e.message : 'unknown error'}`);
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <BackLink to={backTo}>{existing ? existing.name : 'Competition'}</BackLink>
      <header className="stack tight">
        <span className="label red">Compete</span>
        <h1 className="display d-lg">{existing ? 'Edit tournament' : 'Plan a tournament'}</h1>
      </header>

      <form className="cp-form" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="City Open" autoComplete="off" data-testid="t-name" />
        </Field>
        <div className="cp-two">
          <Field label="Date">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="t-date" />
          </Field>
          <div className="field">
            <span className="field-l">Attire</span>
            <Seg label="Attire" value={attire} onChange={setAttire} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
          </div>
        </div>

        <div className="stack tight">
          <Field label="Ruleset">
            <select className="select" value={rulesetId} onChange={(e) => setRulesetId(e.target.value)} data-testid="t-ruleset">
              {RULESETS.map((r) => <option key={r.id} value={r.id}>{shortName(r.name)}{r.verified ? '' : ' — unverified'}</option>)}
              {!ruleset && rulesetId && <option value={rulesetId}>{rulesetId} (not in the ruleset data)</option>}
            </select>
          </Field>
          {ruleset && <Provenance ruleset={ruleset} />}
        </div>

        <div className="cp-two">
          <Field label="Division" hint={divisionOptions.length ? 'Free text. Suggestions use the division names in the ruleset data.' : 'Free text, e.g. Adult / Master 1 / white belt.'}>
            <input className="input" value={division} onChange={(e) => setDivision(e.target.value)} list="cp-divisions" placeholder="Adult, blue belt" data-testid="t-division" />
          </Field>
          <Field
            label="Weight class"
            hint={weightOptions.length
              ? `Free text. ${weightOptions.length} ${attire === 'gi' ? 'gi' : 'no-gi'} classes in the ruleset data are offered as suggestions.`
              : 'Free text. The ruleset data has no weight classes for this choice.'}
          >
            <input className="input" value={weightClass} onChange={(e) => setWeightClass(e.target.value)} list="cp-weights" placeholder="Light, -76 kg" data-testid="t-weight" />
          </Field>
        </div>
        <datalist id="cp-divisions">{divisionOptions.map((d) => <option key={d} value={d} />)}</datalist>
        <datalist id="cp-weights" data-testid="t-weight-options">{weightOptions.map((w) => <option key={w.name} value={w.name} label={w.label} />)}</datalist>

        <Field label="Location">
          <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Venue, city" data-testid="t-location" />
        </Field>

        <div className="field">
          <span className="field-l">Status</span>
          <Seg label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        </div>
        {status === 'done' && (
          <Field label="Placing" hint="However you want to record it: Gold, 2nd, lost in the quarter-final.">
            <input className="input" value={placing} onChange={(e) => setPlacing(e.target.value)} placeholder="Silver" data-testid="t-placing" />
          </Field>
        )}

        <Field label="Game plan" hint={gamePlans.length === 0 ? 'No game plans yet. Build one under Game plans and link it later.' : undefined}>
          <select className="select" value={gamePlanId} onChange={(e) => setGamePlanId(e.target.value)} data-testid="t-gameplan">
            <option value="">None</option>
            {gamePlans.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            {gamePlanId && !gamePlans.some((g) => g.id === gamePlanId) && <option value={gamePlanId}>Deleted game plan</option>}
          </select>
        </Field>
        {gamePlanId && gamePlans.some((g) => g.id === gamePlanId) && (
          <a className="linkish row" style={{ alignSelf: 'flex-start', minHeight: 44 }} href={href(`/game/${gamePlanId}`)}><ITree size={16} />Open this game plan</a>
        )}

        <Field label="Notes">
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Travel, bracket, goals for the day." data-testid="t-notes" />
        </Field>

        <div className="cp-form-foot">
          <a className="btn ghost grow" href={href(backTo)}>Cancel</a>
          <button className="btn primary grow" type="submit" disabled={busy} data-testid="t-save">{existing ? 'Save changes' : 'Save tournament'}</button>
        </div>
      </form>
    </div>
  );
}

/** One suggestion per class name; the label lists the limits the data holds for each sex. */
export function weightSuggestions(ruleset: Ruleset | undefined, attire: Tournament['attire']): { name: string; label: string }[] {
  if (!ruleset) return [];
  const by = new Map<string, string[]>();
  for (const w of ruleset.weightClasses) {
    if (w.attire !== attire) continue;
    const limit = w.maxKg === null ? 'no upper limit' : `up to ${w.maxKg} kg${w.maxLb !== null ? ` / ${w.maxLb} lb` : ''}`;
    by.set(w.name, [...(by.get(w.name) ?? []), `${w.sex === 'male' ? 'M' : 'F'} ${limit}`]);
  }
  return [...by.entries()].map(([name, limits]) => ({ name, label: limits.join(' · ') }));
}
