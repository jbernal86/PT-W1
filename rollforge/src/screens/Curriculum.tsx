// Belt-by-belt study plan. Items are grouped under a heading that says where they come from (suggested / academy / personal /
// official rule / competition legality), and every non-suggested line repeats that label. Nothing here awards or predicts a rank.
import { useEffect, useMemo, useState } from 'react';
import { useDraftState } from '../app/useDraft';
import { db, kvGet, kvSet, localIso, useLive, useProfile, useProgress, progressMap } from '../data/db';
import type { CurriculumItem, CurriculumMark, CurriculumSection, CurriculumStage, RequirementOrigin } from '../data/types';
import { TECHNIQUES, searchTechniques, techniqueById } from '../data/techniques';
import { PROFICIENCY_LABEL } from '../data/types';
import { SECTION_LABEL } from '../data/curriculumGuide';
import { addOwnItem, setItemHidden } from '../data/studyItems';
import { levelView } from '../logic/levelGuide';
import { CURRICULUM, OFFICIAL_NOTES, PROMOTION_DISCLAIMER, YOUTH_DISCLAIMER, stageId, withMovedMarks } from '../data/curriculum';
import { studyCount, studyItemDone } from '../logic/studyPlan';
import { sentenceCase } from '../ui/names';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { back, href, useRoute } from '../app/router';
import { TechRow } from '../ui/study';
import { withShownNames } from '../ui/shownNames';
import { Belt, Collapsible, Confirm, DraftNote, Field, Meter, PageHeader, PageSkeleton, Pip, Seg, Sheet, arrowKeys, tabPanel, useSave } from '../ui/kit';
import '../styles/study.css';
import { IBack, ICheck, IChevron, IDown, IInfo, ILab, IPlus, ITrash } from '../ui/icons';

export const ORIGIN_LABEL: Record<RequirementOrigin, string> = {
  official: 'Official rule', legality: 'Competition legality', suggested: 'Suggested milestone', academy: 'My academy', personal: 'Personal goal',
};
const ORIGIN_TAG: Record<RequirementOrigin, string> = { official: 'info', legality: 'draft', suggested: '', academy: 'ok', personal: 'ok' };
const ORIGIN_HELP: Record<RequirementOrigin, string> = {
  official: 'A published federation rule, quoted with its source. These are facts about time and age, never technique tests.',
  legality: 'What is legal in competition at this level under the cited rule book.',
  suggested: 'ROLLFORGE’s study suggestion. No federation or academy requires it.',
  academy: 'Something you added because your own academy asks for it.',
  personal: 'A goal you set for yourself.',
};
const NOTICE_KEY = 'curriculumNoticeSeen';

const stageRank = (s: CurriculumStage) => ({ system: s.system, belt: s.belt, stripes: s.stripe });
const beltBase = (b: string) => String(b).split('-')[0];

export function Curriculum() {
  const profile = useProfile();
  const progress = useProgress();
  const save = useSave();
  const stored = useLive(() => db.curriculumMarks.toArray(), [], [] as CurriculumMark[]);
  // a tick on an item that has moved to another stage follows it there
  const marks = useMemo(() => withMovedMarks(stored), [stored]);
  const pm = useMemo(() => progressMap(progress), [progress]);
  const [system, setSystem] = useState<'adult' | 'youth'>('adult');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [remove, setRemove] = useState<CurriculumMark | null>(null);
  // The notice is shown in full the first time, then as one line that expands on request. It is never removed.
  const [noticeFull, setNoticeFull] = useState(true);
  useEffect(() => {
    let alive = true;
    kvGet<boolean>(NOTICE_KEY, false).then((seen) => { if (!alive) return; if (seen) setNoticeFull(false); else kvSet(NOTICE_KEY, true).catch(() => { /* shown again next time */ }); }, () => { /* stays in full */ });
    return () => { alive = false; };
  }, []);

  const currentId = profile ? stageId(profile.rank) : null;
  // a link from a technique can ask for the stage that first suggests it
  // read once, outside the search: a hook inside the callback ran a different number of times for each stage
  const askedId = useRoute().query.get('stage');
  const asked = CURRICULUM.find((s) => s.id === askedId);
  useEffect(() => { if (profile && openId === null) { setSystem(asked?.system ?? profile.rank.system); setOpenId(asked?.id ?? stageId(profile.rank)); } }, [profile, openId, asked]);

  const stages = useMemo(() => CURRICULUM.filter((s) => s.system === system), [system]);
  const stage = stages.find((s) => s.id === openId) ?? stages[0];
  const belts = useMemo(() => [...new Set(stages.map((s) => s.belt))], [stages]);
  const view = useMemo(() => (stage ? levelView(stage.id, { curriculum: CURRICULUM, techniques: TECHNIQUES, marks: stored, progress, now: new Date() }) : undefined), [stage, stored, progress]);
  if (!profile || !stage || !view) return <PageSkeleton label="Opening the study plan" />;

  const current = CURRICULUM.find((s) => s.id === currentId);
  const beltStages = stages.filter((s) => s.belt === stage.belt);
  const idx = stages.findIndex((s) => s.id === stage.id);
  const pickSystem = (v: 'adult' | 'youth') => { setSystem(v); setOpenId(CURRICULUM.find((s) => s.system === v && s.id === currentId)?.id ?? CURRICULUM.find((s) => s.system === v)!.id); };
  const pickBelt = (b: string) => {
    const list = stages.filter((s) => s.belt === b);
    // keep the stripe when the belt has it; land on your own stage when you pick your own belt
    setOpenId((list.find((s) => s.id === currentId) ?? list.find((s) => s.stripe === stage.stripe) ?? list[0]).id);
  };
  const goMine = () => { if (current) { setSystem(current.system); setOpenId(current.id); } };

  const custom = marks.filter((m) => m.stageId === stage.id && m.custom);
  const aside = new Set(view.hidden.map((i) => i.id));
  // an added line filed under a part of the guidance is shown with that part, not in the lists below
  const listed = custom.filter((m) => !m.custom!.section && !aside.has(m.itemId));
  const isDone = (it: CurriculumItem) => studyItemDone(stage.id, it, marks, pm);
  const toggle = async (it: CurriculumItem, customMark?: CurriculumMark) => {
    const id = `${stage.id}:${it.id}`;
    const done = !isDone(it);
    await save(() => db.curriculumMarks.put({ ...(customMark ?? { id, stageId: stage.id, itemId: it.id }), done, updatedAt: localIso() }));
  };
  // Facts that hold for every stripe of a belt are shown once for the belt. Anything that can be ticked stays in its stage.
  const wholeBelt = (i: CurriculumItem) => i.scope === 'belt' && (i.origin === 'official' || i.origin === 'legality');
  const beltFacts = stage.items.filter(wholeBelt);
  const groups: { origin: RequirementOrigin; items: CurriculumItem[] }[] = (['suggested', 'academy', 'personal', 'official', 'legality'] as RequirementOrigin[]).map((origin) => ({
    origin, items: [...stage.items.filter((i) => i.origin === origin && !wholeBelt(i) && !aside.has(i.id)), ...listed.filter((m) => m.custom!.origin === origin).map((m) => m.custom!)],
  })).filter((g) => g.items.length);
  const { done: doneCount, total } = studyCount(stage, marks, pm);
  const isCurrent = stage.id === currentId;
  const beltLabel = (b: string) => (system === 'youth' ? beltBase(b) : b);

  return (
    <div className="page">
      <PageHeader title="Study plan" sub="A stage-by-stage study guide you can edit." back={{ label: 'Library', onClick: () => back('/learn') }} />

      {noticeFull ? (
        <div className="note" role="note"><IInfo size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>This is a study guide, not a grading sheet.</b> {PROMOTION_DISCLAIMER}</div></div>
      ) : (
        <div className="note" role="note" style={{ alignItems: 'center', paddingTop: 4, paddingBottom: 4 }}>
          <div className="grow small"><b>A study guide, not a grading sheet.</b> Promotions are your instructor’s decision.</div>
          <button className="linkish" style={{ minHeight: 44, minWidth: 44, flex: 'none' }} aria-expanded={false} onClick={() => setNoticeFull(true)}>More</button>
        </div>
      )}

      <section className="stack" aria-label="Choose a stage">
        <div className="row between">
          <Seg small label="Belt system" value={system} onChange={pickSystem} options={[{ value: 'adult', label: 'Adult' }, { value: 'youth', label: 'Youth' }]} />
          {!isCurrent && current && <button className="btn sm" onClick={goMine}>Back to my stage</button>}
        </div>
        <div className="belt-pick" role="group" aria-label="Belt">
          {belts.map((b) => (
            <button key={b} type="button" aria-pressed={b === stage.belt} onClick={() => pickBelt(b)}>
              <i style={{ background: `var(--belt-${beltBase(b)})` }} />
              {beltLabel(b)}
              {current && current.system === system && current.belt === b && <span className="you">You</span>}
            </button>
          ))}
        </div>
        <div className="stripe-pick">
          <button className="icon-btn" aria-label="Previous stage" disabled={idx <= 0} onClick={() => setOpenId(stages[idx - 1].id)}><IBack size={20} /></button>
          {beltStages.length > 1 ? (
            <div role="tablist" aria-label="Stripes held" style={{ display: 'contents' }} onKeyDown={(e) => arrowKeys(e, 'tab')}>
              {beltStages.map((s) => (
                <button key={s.id} role="tab" id={`stage-tab-${s.id}`} aria-controls={s.id === stage.id ? 'stage-panel' : undefined} aria-selected={s.id === stage.id} tabIndex={s.id === stage.id ? 0 : -1} onClick={() => setOpenId(s.id)}>
                  <span className="sr-only">{beltLabel(s.belt)} </span>{s.stripe}<span className="sr-only"> stripe{s.stripe === 1 ? '' : 's'}</span>
                  {s.id === currentId && <span className="you">You</span>}
                </button>
              ))}
            </div>
          ) : <div className="single">One stage for this belt</div>}
          <button className="icon-btn" aria-label="Next stage" disabled={idx >= stages.length - 1} onClick={() => setOpenId(stages[idx + 1].id)}><IChevron size={20} /></button>
        </div>
        {beltStages.length > 1 && <span className="tiny dim" style={{ marginTop: -6 }}>Stripes held on the {beltLabel(stage.belt)} belt. The order is a study order only.</span>}
      </section>

      <div className="stack loose" {...(beltStages.length > 1 ? tabPanel('stage', stage.id) : { role: 'group', 'aria-label': 'Stage' })}>
      <section className="panel tick stack" aria-label="Stage">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <h2 className="display d-md">{stage.title}</h2>
          {isCurrent ? <span className="tag solid">Your stage</span> : <span className="tag">Browsing</span>}
        </div>
        <Belt rank={stageRank(stage)} small />
        <p className="muted">{stage.theme}</p>
        <div className="stack tight">
          <div className="row between"><span className="label">Study progress</span><span className="num" style={{ fontSize: '1.25rem' }}>{doneCount}<span className="dim"> / {total}</span></span></div>
          <Meter value={total ? doneCount / total : 0} />
          <p className="tiny dim">Counts suggested, academy and personal items. A technique ticks itself once you rate it “Drilling” or better; you can override any tick.</p>
        </div>
        {stage.focus.length > 0 && (
          <details className="fold" style={{ borderBottom: 0 }}>
            <summary style={{ minHeight: 44 }}><h3 className="label grow" style={{ color: 'var(--text-2)' }}>Focus for this stage · {stage.focus.length}</h3><IDown className="fold-chev" size={16} /></summary>
            <ul className="prose small" style={{ paddingBottom: 4 }}>{stage.focus.map((f) => <li key={f}>{f}</li>)}</ul>
          </details>
        )}
        {stage.system === 'youth' && <p className="small muted">{YOUTH_DISCLAIMER}</p>}
      </section>

      <section className="stack tight" aria-label="Guidance for this stage">
        <div className="section-h"><h2>What to understand</h2><span className="tag">Suggested</span></div>
        <p className="tiny dim">{view.notice}</p>
        <div className="folds">
          {view.sections.filter((x) => x.suggested.length || x.own.length).map((x, i) => (
            <Collapsible key={`${stage.id}:${x.key}`} level={3} title={x.label} meta={x.suggested.length + x.own.length} defaultOpen={i === 0}>
              <ul className="prose small">{x.suggested.map((line) => <li key={line}>{withShownNames(line)}</li>)}</ul>
              {x.own.map((o) => {
                const cm = custom.find((m) => m.itemId === o.itemId);
                const t = o.techniqueId ? techniqueById(o.techniqueId) : undefined;
                return (
                  <div key={o.itemId} className="row" style={{ alignItems: 'center', gap: 8 }}>
                    <Tick done={o.done} label={t ? sentenceCase(t.name) : o.text ?? ''} onClick={() => toggle({ id: o.itemId, origin: o.origin, techniqueId: o.techniqueId }, cm)} />
                    <span className="grow small">{t ? <a className="linkish st-link" href={href('/learn/t/' + t.id)}>{sentenceCase(t.name)}</a> : o.text}</span>
                    <span className={`tag ${ORIGIN_TAG[o.origin]}`}>{ORIGIN_LABEL[o.origin]}</span>
                    {cm && <button className="icon-btn" aria-label="Remove this item" onClick={() => setRemove(cm)}><ITrash size={18} /></button>}
                  </div>
                );
              })}
            </Collapsible>
          ))}
        </div>
      </section>

      {groups.map((g) => {
        const informational = g.origin === 'official' || g.origin === 'legality';
        return (
          <section key={g.origin} className="stack tight">
            <div className="section-h"><h2>{ORIGIN_LABEL[g.origin]}<span className="count"> {g.items.length}</span></h2></div>
            <p className="tiny dim">{ORIGIN_HELP[g.origin]}</p>
            <div className="list">
              {g.items.map((it) => {
                const t = it.techniqueId ? techniqueById(it.techniqueId) : undefined;
                const cm = custom.find((m) => m.itemId === it.id);
                const done = isDone(it);
                return (
                  <div key={it.id} className="item" style={{ alignItems: 'flex-start', padding: informational ? '10px 6px' : '6px 6px 6px 0' }}>
                    {!informational && <Tick done={done} label={t ? sentenceCase(t.name) : it.text ?? it.id} onClick={() => toggle(it, cm)} />}
                    <div className="grow" style={{ paddingTop: informational || t ? 0 : 8 }}>
                      {t ? (
                        <a href={href('/learn/t/' + t.id)} className="row" style={{ gap: 8, minHeight: 44 }}>
                          <Pip state={pm.get(t.id)?.state ?? 'unseen'} />
                          <span className="item-t">{sentenceCase(t.name)}</span>
                          {DEMO_TECHNIQUE_IDS.has(t.id) && <span className="tag"><ILab size={12} style={{ marginRight: 4 }} />3D</span>}
                        </a>
                      ) : <div className={informational ? 'small' : 'item-t'} style={informational ? { color: 'var(--text)' } : undefined}>{it.text ?? it.techniqueId}</div>}
                      {t && it.text && <div className="item-s">{it.text}</div>}
                      {(it.source || it.origin !== 'suggested') && (
                        <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                          {it.origin !== 'suggested' && <span className={`tag ${ORIGIN_TAG[it.origin]}`}>{ORIGIN_LABEL[it.origin]}</span>}
                          {it.source && <span className="tiny dim">Source: {it.source}</span>}
                        </div>
                      )}
                    </div>
                    {editing && !informational && !cm ? <button className="btn sm" style={{ alignSelf: 'center' }} aria-label={`Set aside: ${t ? t.name : it.text ?? ''}`} onClick={() => save(() => setItemHidden(stage.id, it.id, true), 'Set aside')}>Set aside</button>
                      : cm ? <button className="icon-btn" aria-label="Remove this item" onClick={() => setRemove(cm)}><ITrash size={18} /></button> : t ? <a href={href('/learn/t/' + t.id)} aria-label={`Open ${sentenceCase(t.name)}`} style={{ minWidth: 44, minHeight: 44, display: 'grid', placeItems: 'center' }}><IChevron className="chev" size={18} /></a> : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      </div>

      <div className="stack tight">
        <button className="btn block" onClick={() => setAdding(true)}><IPlus size={18} />Add an academy or personal item</button>
        <button className="btn ghost block" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done choosing' : 'Choose what to show'}</button>
      </div>

      <div className="folds">
        {view.hidden.length > 0 && (
          <Collapsible title="Set aside" meta={view.hidden.length}>
            {view.hidden.map((it) => (
              <div key={it.id} className="row" style={{ gap: 8, alignItems: 'center' }}>
                <span className="grow small">{it.techniqueId ? sentenceCase(techniqueById(it.techniqueId)?.name ?? it.techniqueId) : it.text}</span>
                <button className="btn sm" onClick={() => save(() => setItemHidden(stage.id, it.id, false), 'Back on your list')}>Bring back</button>
              </div>
            ))}
          </Collapsible>
        )}
        {view.mistakes.length > 0 && (
          <Collapsible key={`m:${stage.id}`} title="Mistakes to watch for" meta={view.mistakes.length}>
            <div className="list">{view.mistakes.map((m) => <TechRow key={m.techniqueId} id={m.techniqueId} name={m.name} sub={withShownNames(m.text)} />)}</div>
          </Collapsible>
        )}
        {view.review.length > 0 && (
          <Collapsible key={`r:${stage.id}`} title="Keep from earlier stages" meta={view.reviewTotal}>
            <div className="list">{view.review.map((r) => <TechRow key={r.id} id={r.id} name={r.name} sub={`${PROFICIENCY_LABEL[r.state]}${r.due ? ' · due for review' : ''}`} />)}</div>
            {view.reviewTotal > view.review.length && <p className="tiny dim">{view.review.length} of {view.reviewTotal}: the ones that need it most.</p>}
          </Collapsible>
        )}
        {view.buildsOn.length > 0 && (
          <Collapsible key={`b:${stage.id}`} title="What these build on" meta={view.buildsOn.length}>
            <div className="list">{view.buildsOn.map((b) => <TechRow key={b.techniqueId} id={b.techniqueId} name={b.name} sub={`First: ${b.prerequisites.map((x) => x.name).join(', ')}`} />)}</div>
          </Collapsible>
        )}
        {beltFacts.length > 0 && (
          <Collapsible key={stage.belt} title={`Rules for the whole ${beltLabel(stage.belt)} belt`} meta={beltFacts.length}>
            <p className="tiny dim">The same on every stripe. Published facts with their source, never something to complete.</p>
            {beltFacts.map((it) => (
              <div key={it.id} className="stack tight">
                <p className="small">{it.text}</p>
                <div className="row wrap" style={{ gap: 6 }}>
                  <span className={`tag ${ORIGIN_TAG[it.origin]}`}>{ORIGIN_LABEL[it.origin]}</span>
                  {it.source && <span className="tiny dim">Source: {it.source}</span>}
                </div>
              </div>
            ))}
          </Collapsible>
        )}
        <Collapsible title="What is actually official?" meta={OFFICIAL_NOTES.length}>
          <p className="small muted">The only federation requirements in this app are the published IBJJF time, age and registration rules below. No federation publishes a technique list per belt or stripe; that part is always your instructor’s call.</p>
          {OFFICIAL_NOTES.map((n) => <div key={n.id} className="stack tight"><p className="small">{n.text}</p><p className="tiny dim">Source: {n.source}</p></div>)}
        </Collapsible>
      </div>

      {adding && <AddItem key={stage.id} stage={stage} onClose={() => setAdding(false)} />}
      {remove && <Confirm title="Remove this item?" body={remove.custom?.text} confirm="Remove" danger onClose={() => setRemove(null)} onConfirm={() => save(() => db.curriculumMarks.delete(remove.id), 'Removed')} />}
    </div>
  );
}

function Tick({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onClick} style={{ width: 44, height: 44, flex: 'none', display: 'grid', placeItems: 'center' }}>
      <span style={{ width: 26, height: 26, display: 'grid', placeItems: 'center', border: `1px solid ${done ? 'var(--ti-2)' : 'var(--ti-1)'}`, background: done ? 'var(--ti-2)' : 'transparent', color: 'var(--ob-0)', borderRadius: 2 }}>{done && <ICheck size={18} />}</span>
    </button>
  );
}

function AddItem({ stage, onClose }: { stage: CurriculumStage; onClose: () => void }) {
  const save = useSave();
  const d = useDraftState<{ text: string; origin: 'academy' | 'personal'; section: CurriculumSection | '' }>(`curriculum:${stage.id}`, { text: '', origin: 'academy', section: '' });
  const { text, origin, section } = d.value;
  const [kind, setKind] = useState<'text' | 'technique'>('text');
  const [q, setQ] = useState('');
  const found = kind === 'technique' && q.trim() ? searchTechniques({ q }).slice(0, 6) : [];
  const add = async (techniqueId?: string) => {
    const clean = text.trim();
    if (!techniqueId && !clean) return;
    const ok = await save(() => addOwnItem(stage.id, { origin, ...(techniqueId ? { techniqueId } : { text: clean }), ...(section ? { section } : {}) }), 'Added to this stage');
    if (ok) { d.done(); onClose(); }
  };
  return (
    <Sheet title="Add to this stage" onClose={onClose} keepsTyping footer={<><button className="btn ghost" onClick={() => { d.discard(); onClose(); }}>Cancel</button>{kind === 'text' && <button className="btn primary grow" disabled={!text.trim()} onClick={() => { void add(); }}>Add item</button>}</>}>
      <DraftNote note={d.note} onDiscard={d.discard} />
      <Seg label="Kind" value={origin} onChange={(v) => d.setValue({ ...d.value, origin: v })} options={[{ value: 'academy', label: 'My academy requires it' }, { value: 'personal', label: 'Personal goal' }]} />
      <Seg small label="What to add" value={kind} onChange={setKind} options={[{ value: 'text', label: 'In words' }, { value: 'technique', label: 'A technique' }]} />
      {kind === 'text' ? (
        <Field label="What is it"><input className="input" autoFocus value={text} onChange={(e) => d.setValue({ ...d.value, text: e.target.value })} placeholder={origin === 'academy' ? 'e.g. Demonstrate two escapes from mount' : 'e.g. Hit a scissor sweep in live rolling'} onKeyDown={(e) => { if (e.key === 'Enter') void add(); }} /></Field>
      ) : (
        <>
          <Field label="Find a technique"><input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          <div className="list">{found.map((t) => <button key={t.id} type="button" className="item" onClick={() => { void add(t.id); }}><span className="grow item-t">{sentenceCase(t.name)}</span><IPlus size={18} /></button>)}</div>
        </>
      )}
      <Field label="Part of the guidance (optional)">
        <select className="select" value={section} onChange={(e) => d.setValue({ ...d.value, section: e.target.value as CurriculumSection | '' })}>
          <option value="">On the list for this stage</option>
          {(Object.keys(SECTION_LABEL) as CurriculumSection[]).map((k) => <option key={k} value={k}>{SECTION_LABEL[k]}</option>)}
        </select>
      </Field>
      <p className="tiny dim">Saved to “{stage.title}” on this device.</p>
    </Sheet>
  );
}
