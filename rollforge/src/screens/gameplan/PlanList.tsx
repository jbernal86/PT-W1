// Saved game plans: open, create (blank or from a starter template), rename, duplicate, export/import, delete.
import { useMemo, useRef, useState } from 'react';
import { cameFrom, href, nav } from '../../app/router';
import { UndoNote } from '../../ui/UndoNote';
import { db, useLive, useProfile } from '../../data/db';
import { CURRICULUM } from '../../data/curriculum';
import { TECHNIQUES, techniqueById } from '../../data/techniques';
import { POSITION_LABEL, type Attire, type GamePlan, type PlanContext } from '../../data/types';
import { useStoredProgress, useStoredSessions } from '../../app/useCoach';
import { TEMPLATES, boundsOf, missingFromPlan, myGameSources, templatesFor, type GameSource } from '../../logic/gametree';
import { isYouth, suggestGate, YOUTH_NOTE } from '../../logic/youth';
import { Confirm, Empty, ErrorNote, Loader, Seg, Sheet, relDay, useSave, useToast, PageHeader } from '../../ui/kit';
import { sentenceCase } from '../../ui/names';
import { IChevron, ICopy, IDownload, IEdit, IMore, IPlay, IPlus, ITrash, ITree, IUpload } from '../../ui/icons';
import { copyPlan, createMyGame, createPlan, describePlan, exportPlan, extendPlan, importPlan, removePlan } from './store';
import { planGaps, PLAN_CONTEXT_LABEL } from '../../logic/myGame';

const ATTIRE_LABEL: Record<Attire, string> = { gi: 'Gi', nogi: 'No-gi', both: 'Gi and no-gi' };
const ATTIRE_OPTIONS: { value: Attire; label: string }[] = [{ value: 'both', label: 'Both' }, { value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }];
const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const CONTEXT_OPTIONS = (Object.keys(PLAN_CONTEXT_LABEL) as PlanContext[]).map((value) => ({ value, label: value === 'objective' ? 'Objective' : PLAN_CONTEXT_LABEL[value] }));
const contextOf = (x: string | null): PlanContext | null => (x && Object.hasOwn(PLAN_CONTEXT_LABEL, x) ? (x as PlanContext) : null);

/** Tiny picture of the plan's shape for the list row. */
function Thumb({ plan }: { plan: GamePlan }) {
  const view = useMemo(() => {
    const b = boundsOf(plan.nodes);
    if (!b) return null;
    const pad = 60;
    return { b, box: `${b.x0 - pad} ${b.y0 - pad} ${b.x1 - b.x0 + pad * 2} ${b.y1 - b.y0 + pad * 2}`, s: Math.max((b.x1 - b.x0 + pad * 2) / 56, (b.y1 - b.y0 + pad * 2) / 44) };
  }, [plan.nodes]);
  if (!view) return <svg className="gp-thumb" aria-hidden="true" />;
  const byId = new Map(plan.nodes.map((n) => [n.id, n]));
  // keep marks at least ~3 px on screen however big the plan is
  const w = Math.max(176, view.s * 4), h = Math.max(60, view.s * 3);
  return (
    <svg className="gp-thumb" viewBox={view.box} aria-hidden="true">
      {plan.nodes.length <= 60 && plan.edges.map((e) => {
        const a = byId.get(e.from), c = byId.get(e.to);
        return a && c ? <line key={e.id} x1={a.x} y1={a.y} x2={c.x} y2={c.y} vectorEffect="non-scaling-stroke" /> : null;
      })}
      {plan.nodes.map((n) => <rect key={n.id} className={n.kind === 'position' ? 'pos' : undefined} x={n.x - w / 2} y={n.y - h / 2} width={w} height={h} />)}
    </svg>
  );
}

const SHOWN = 6;
const sourceLine = (x: GameSource) => [x.inGame ? 'In my game' : x.favourite ? 'Favorite' : '', x.hits ? `hit ${x.hits === 1 ? 'once' : `${x.hits} times`}` : ''].filter(Boolean).join(' · ');

/** What the user marked "Add to my game", starred or hit, and the two ways to turn it into a plan. */
function MyTechniques({ plans }: { plans: GamePlan[] }) {
  const profile = useProfile();
  const progress = useStoredProgress();
  const sessions = useStoredSessions();
  const write = useSave();
  const busy = useRef(false);
  const [all, setAll] = useState(false);
  const { list, leftOut } = useMemo(() => {
    if (!profile || !progress || !sessions) return { list: null, leftOut: 0 };
    const own = myGameSources(progress, sessions, TECHNIQUES);
    const may = suggestGate(profile.rank, CURRICULUM);
    const ok = own.filter((x) => may(x.technique));
    return { list: ok, leftOut: own.length - ok.length };
  }, [profile, progress, sessions]);
  if (!list || !profile) return null;
  const techniques = list.map((x) => x.technique);
  const latest = plans[0];
  const missing = latest ? missingFromPlan(latest, techniques) : [];
  const make = async (fn: () => Promise<GamePlan | null>, done: string) => {
    if (busy.current) return;
    busy.current = true;
    let plan: GamePlan | null = null;
    const ok = await write(async () => { plan = await fn(); }, done);
    busy.current = false;
    if (ok && plan) nav(`/game/${(plan as GamePlan).id}`);
  };
  return (
    <section className="stack">
      <div className="section-h"><h2>My techniques{list.length > 0 && <span className="count"> {list.length}</span>}</h2></div>
      {list.length === 0 ? (
        <>
          <p className="muted small">Tap “Add to my game” on a technique, or log one as hit. It shows up here, ready to go into a plan.</p>
          <div className="row"><a className="linkish" href={href('/learn')}>Open the library</a></div>
        </>
      ) : (
        <>
          <div className="list">
            {(all ? list : list.slice(0, SHOWN)).map((x) => (
              <a key={x.technique.id} className="item" href={href('/learn/t/' + x.technique.id)} style={{ minHeight: 52 }}>
                <div className="grow"><div className="item-t">{sentenceCase(x.technique.name)}</div><div className="item-s">{sourceLine(x)}</div></div>
                <span className="tag">{POSITION_LABEL[x.technique.position]}</span>
              </a>
            ))}
          </div>
          {list.length > SHOWN && <button type="button" className="linkish" style={{ minHeight: 44, alignSelf: 'flex-start' }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
          <div className="row wrap">
            <button type="button" className="btn" onClick={() => make(() => createMyGame(techniques), 'Plan built from your techniques')}><ITree size={18} />Build a plan from {list.length === 1 ? 'this' : `these ${list.length}`}</button>
            {latest && missing.length > 0 && <button type="button" className="btn ghost" style={{ whiteSpace: 'normal', textAlign: 'left' }} onClick={() => make(() => extendPlan(latest.id, techniques), `${count(missing.length, 'technique')} added`)}><IPlus size={18} />Add {missing.length} to {latest.name.length > 24 ? latest.name.slice(0, 23) + '…' : latest.name}</button>}
          </div>
          <p className="tiny dim">Each technique is placed under the position it starts from. Hits are counted from your journal.</p>
        </>
      )}
      {leftOut > 0 && <p className="small dim">{count(leftOut, 'technique')} left out. {YOUTH_NOTE}</p>}
    </section>
  );
}

export function PlanList({ query }: { query: URLSearchParams }) {
  const [from] = useState(() => cameFrom('/game', '/progress'));
  const toast = useToast();
  const plans = useLive<GamePlan[] | undefined>(() => db.gamePlans.orderBy('updatedAt').reverse().toArray(), [], undefined);
  const asked = contextOf(query.get('new'));
  const [creating, setCreating] = useState(asked !== null);
  const [menuFor, setMenuFor] = useState<GamePlan | null>(null);
  const [renaming, setRenaming] = useState<GamePlan | null>(null);
  const [deleting, setDeleting] = useState<GamePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const res = await importPlan(file);
      if (!res.ok) { setError(res.error); return; }
      toast(res.fixes ? `Imported. ${count(res.fixes, 'broken item')} left out` : 'Plan imported');
    } catch (e) {
      setError(`Could not import the file. ${e instanceof Error ? e.message : ''}`);
    }
  };
  const run = async (what: string, fn: () => Promise<unknown>) => {
    setError(null);
    try { await fn(); } catch (e) { setError(`${what} failed. ${e instanceof Error ? e.message : ''}`); }
  };

  const actions = (
    <div className="row wrap">
      <button type="button" className="btn primary" onClick={() => setCreating(true)}><IPlus size={18} />New plan</button>
      <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}><IUpload size={18} />Import</button>
      <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Import a game plan file" onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );

  return (
    <div className="page">
      <PageHeader title="Game plans" back={from} sub="Map what you do from each position and what happens next. Rehearse it before you roll." actions={<a className="btn sm" href={href('/game/mine')}>My game</a>} />

      {error && <ErrorNote>{error}</ErrorNote>}
      <UndoNote place="plan" />

      {plans === undefined ? (
        <Loader label="Loading plans" />
      ) : plans.length === 0 ? (
        <Empty title="No game plans yet" action={actions}>
          Start from the techniques you already use, from a blank canvas or from a starter chain, then make it yours.
        </Empty>
      ) : (
        <>
          {actions}
          <section className="stack">
            <div className="section-h"><h2>Saved plans</h2><span className="label">{count(plans.length, 'plan')}</span></div>
            <div className="list">
              {plans.map((p) => (
                <div className="gp-plan" key={p.id}>
                  <a href={href(`/game/${p.id}`)}>
                    <Thumb plan={p} />
                    <div className="grow">
                      <div className="item-t">{p.name}</div>
                      <div className="item-s">{p.context && p.context !== 'general' ? `${PLAN_CONTEXT_LABEL[p.context]} · ` : ''}{ATTIRE_LABEL[p.attire] ?? 'Gi and no-gi'} · {count(p.nodes.length, 'node')} · updated {relDay(p.updatedAt).toLowerCase()}</div>
                      {p.objective && <div className="item-s">{p.objective}</div>}
                      {planGaps(p, TECHNIQUES).length > 0 && <div className="item-s">{count(planGaps(p, TECHNIQUES).length, 'loose end')}</div>}
                    </div>
                    <IChevron className="chev" size={18} style={{ color: 'var(--text-3)', marginRight: 10 }} />
                  </a>
                  <button type="button" aria-label={`Actions for ${p.name}`} onClick={() => setMenuFor(p)}><IMore /></button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {plans && <MyTechniques plans={plans} />}

      {creating && <NewPlanSheet context={asked ?? 'general'} onClose={() => { setCreating(false); if (asked) nav('/game', true); }} onError={setError} />}

      {menuFor && (
        <Sheet title={menuFor.name} onClose={() => setMenuFor(null)}>
          <div className="gp-menu">
            <a href={href(`/game/${menuFor.id}`)}><ITree size={20} />Open in the editor</a>
            <a href={href(`/game/${menuFor.id}/play`)}><IPlay size={20} />What happens next?</a>
            <button type="button" onClick={() => { setRenaming(menuFor); setMenuFor(null); }}><IEdit size={20} />Name and purpose</button>
            <button type="button" onClick={() => { const p = menuFor; setMenuFor(null); void run('Duplicate', async () => { if (await copyPlan(p.id)) toast('Plan duplicated'); }); }}><ICopy size={20} />Duplicate</button>
            <button type="button" onClick={() => { exportPlan(menuFor).then((ok) => toast(ok ? 'Plan exported' : 'Export was not saved')); setMenuFor(null); }}><IDownload size={20} />Export as JSON</button>
            <button type="button" className="danger" onClick={() => { setDeleting(menuFor); setMenuFor(null); }}><ITrash size={20} />Delete</button>
          </div>
        </Sheet>
      )}
      {renaming && <DetailsSheet plan={renaming} onClose={() => setRenaming(null)} onSave={(d) => run('Saving', async () => { await describePlan(renaming.id, d); toast('Plan saved'); })} />}
      {deleting && (
        <Confirm
          title="Delete this plan?" danger confirm="Delete plan" onClose={() => setDeleting(null)}
          onConfirm={() => { const p = deleting; void run('Delete', async () => { await removePlan(p.id, p.name); toast('Plan deleted'); }); }}
          body={<>“{deleting.name}” and its {count(deleting.nodes.length, 'node')} will be removed from this device. You can undo this here straight afterwards.</>}
        />
      )}
    </div>
  );
}

type Details = { name: string; attire: Attire; context: PlanContext; objective: string };

function Purpose({ value, onChange }: { value: Details; onChange: (d: Details) => void }) {
  return (
    <>
      <div className="field"><span className="field-l">For</span><Seg<PlanContext> small value={value.context} onChange={(context) => onChange({ ...value, context })} label="What the plan is for" options={CONTEXT_OPTIONS} /></div>
      {value.context === 'objective' && (
        <label className="field"><span>Training objective</span>
          <input className="input" value={value.objective} maxLength={200} placeholder="Keep guard for a whole round" onChange={(e) => onChange({ ...value, objective: e.target.value })} />
        </label>
      )}
      <div className="field"><span className="field-l">Attire</span><Seg<Attire> value={value.attire} onChange={(attire) => onChange({ ...value, attire })} label="Attire" options={ATTIRE_OPTIONS} /></div>
    </>
  );
}

function DetailsSheet({ plan, onClose, onSave }: { plan: GamePlan; onClose: () => void; onSave: (d: Details) => void }) {
  const [d, setD] = useState<Details>({ name: plan.name, attire: plan.attire, context: plan.context ?? 'general', objective: plan.objective ?? '' });
  const save = () => { if (d.name.trim()) { onSave(d); onClose(); } };
  return (
    <Sheet title="Name and purpose" onClose={onClose} footer={<><button className="btn ghost grow" onClick={onClose}>Cancel</button><button className="btn primary grow" disabled={!d.name.trim()} onClick={save}>Save</button></>}>
      <label className="field"><span>Name</span>
        <input className="input" value={d.name} maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
      </label>
      <Purpose value={d} onChange={setD} />
    </Sheet>
  );
}

function NewPlanSheet({ context, onClose, onError }: { context: PlanContext; onClose: () => void; onError: (msg: string) => void }) {
  const [templateId, setTemplateId] = useState<string>('blank');
  const [d, setD] = useState<Details>({ name: '', attire: 'both', context, objective: '' });
  const { name, attire } = d;
  const [busy, setBusy] = useState(false);
  const profile = useProfile();
  // until the rank is known, offer only the blank canvas
  const templates = useMemo(() => {
    if (!profile) return [];
    const may = suggestGate(profile.rank, CURRICULUM);
    return templatesFor((id) => { const t = techniqueById(id); return !t || may(t); });
  }, [profile]);
  const template = templates.find((t) => t.id === templateId);
  const create = async () => {
    setBusy(true);
    try {
      const plan = await createPlan({ name: name.trim() || template?.name, attire, templateId: template?.id, context: d.context, objective: d.context === 'objective' ? d.objective : '' });
      onClose();
      nav(`/game/${plan.id}`);
    } catch (e) {
      setBusy(false);
      onClose();
      onError(`Could not create the plan. ${e instanceof Error ? e.message : ''}`);
    }
  };
  return (
    <Sheet title="New game plan" onClose={onClose} footer={<><button className="btn ghost grow" onClick={onClose}>Cancel</button><button className="btn primary grow" disabled={busy} onClick={() => { void create(); }}>Create plan</button></>}>
      <div className="stack tight" role="group" aria-label="Start from">
        <span className="label">Start from</span>
        <button type="button" className="gp-tpl" aria-pressed={templateId === 'blank'} onClick={() => setTemplateId('blank')}>
          <div className="grow"><div className="item-t">Blank canvas</div><div className="item-s">Build your own tree from nothing.</div></div>
        </button>
        {templates.map((t) => (
          <button key={t.id} type="button" className="gp-tpl" aria-pressed={templateId === t.id} onClick={() => setTemplateId(t.id)}>
            <div className="grow">
              <div className="item-t">{sentenceCase(t.name)}</div>
              <div className="item-s">{t.description}</div>
              <div className="row" style={{ gap: 6, marginTop: 8 }}><span className="tag">Starter</span><span className="tag">{count(t.nodes.length, 'node')}</span></div>
            </div>
          </button>
        ))}
        {profile && isYouth(profile.rank) && templates.length < TEMPLATES.length && <p className="tiny dim">{count(TEMPLATES.length - templates.length, 'starter')} not offered. {YOUTH_NOTE}</p>}
        {template && <p className="tiny dim">Starter chains link to draft encyclopedia records that have not been checked by a qualified instructor. Change anything that does not match how you were taught.</p>}
      </div>
      <label className="field"><span>Name</span>
        <input className="input" value={name} maxLength={80} placeholder={template?.name ?? 'Untitled plan'} onChange={(e) => setD({ ...d, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void create(); }} />
      </label>
      <Purpose value={d} onChange={setD} />
    </Sheet>
  );
}
