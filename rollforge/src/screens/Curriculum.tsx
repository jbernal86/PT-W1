// Belt-by-belt study plan. Every line carries a label saying where it comes from. Nothing here awards or predicts a rank.
import { useEffect, useMemo, useState } from 'react';
import { db, localIso, uid, useLive, useProfile, useProgress, progressMap } from '../data/db';
import type { CurriculumItem, CurriculumMark, CurriculumStage, RequirementOrigin } from '../data/types';
import { techniqueById } from '../data/techniques';
import { CURRICULUM, OFFICIAL_NOTES, PROMOTION_DISCLAIMER, YOUTH_DISCLAIMER, stageId } from '../data/curriculum';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { back, href } from '../app/router';
import { Belt, Confirm, Field, Loader, Meter, Pip, Seg, Sheet, useToast } from '../ui/kit';
import { IBack, ICheck, IChevron, IInfo, ILab, IPlus, ITrash } from '../ui/icons';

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

const stageRank = (s: CurriculumStage) => ({ system: s.system, belt: s.belt, stripes: s.stripe });

export function Curriculum() {
  const profile = useProfile();
  const progress = useProgress();
  const toast = useToast();
  const marks = useLive(() => db.curriculumMarks.toArray(), [], [] as CurriculumMark[]);
  const pm = useMemo(() => progressMap(progress), [progress]);
  const [system, setSystem] = useState<'adult' | 'youth'>('adult');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ text: string; origin: 'academy' | 'personal' }>({ text: '', origin: 'academy' });
  const [remove, setRemove] = useState<CurriculumMark | null>(null);
  const [showOfficial, setShowOfficial] = useState(false);

  const currentId = profile ? stageId(profile.rank) : null;
  useEffect(() => { if (profile && openId === null) { setSystem(profile.rank.system); setOpenId(stageId(profile.rank)); } }, [profile, openId]);

  const stages = useMemo(() => CURRICULUM.filter((s) => s.system === system), [system]);
  const stage = stages.find((s) => s.id === openId) ?? stages[0];
  const markMap = useMemo(() => new Map(marks.map((m) => [m.id, m])), [marks]);
  if (!profile || !stage) return <Loader />;

  const custom = marks.filter((m) => m.stageId === stage.id && m.custom);
  const isDone = (it: CurriculumItem) => {
    const m = markMap.get(`${stage.id}:${it.id}`);
    if (m) return m.done;
    if (it.techniqueId) { const s = pm.get(it.techniqueId)?.state; return !!s && s !== 'unseen' && s !== 'introduced'; }
    return false;
  };
  const toggle = async (it: CurriculumItem, customMark?: CurriculumMark) => {
    const id = `${stage.id}:${it.id}`;
    const done = !isDone(it);
    await db.curriculumMarks.put({ ...(customMark ?? { id, stageId: stage.id, itemId: it.id }), done, updatedAt: localIso() });
  };
  const add = async () => {
    const text = draft.text.trim();
    if (!text) return;
    const itemId = 'c-' + uid();
    await db.curriculumMarks.put({ id: `${stage.id}:${itemId}`, stageId: stage.id, itemId, done: false, custom: { id: itemId, text, origin: draft.origin }, updatedAt: localIso() });
    setDraft({ text: '', origin: draft.origin }); setAdding(false); toast('Added to this stage');
  };

  const groups: { origin: RequirementOrigin; items: CurriculumItem[] }[] = (['suggested', 'academy', 'personal', 'official', 'legality'] as RequirementOrigin[]).map((origin) => ({
    origin, items: [...stage.items.filter((i) => i.origin === origin), ...custom.filter((m) => m.custom!.origin === origin).map((m) => m.custom!)],
  })).filter((g) => g.items.length);
  const checkable = groups.filter((g) => g.origin !== 'official' && g.origin !== 'legality').flatMap((g) => g.items);
  const doneCount = checkable.filter(isDone).length;

  return (
    <div className="page">
      <button className="linkish row" onClick={() => back('/learn')}><IBack size={16} />Library</button>
      <header className="stack tight">
        <h1 className="display d-lg">Study plan</h1>
        <p className="muted">A belt-by-belt guide to what is worth studying, and when. Edit it to match your academy.</p>
      </header>
      <div className="note red"><IInfo size={18} /><div><b>This is a study guide, not a grading sheet.</b> {PROMOTION_DISCLAIMER}</div></div>

      <Seg label="Belt system" value={system} onChange={(v) => { setSystem(v); setOpenId(CURRICULUM.find((s) => s.system === v && s.id === currentId)?.id ?? CURRICULUM.find((s) => s.system === v)!.id); }} options={[{ value: 'adult', label: 'Adult' }, { value: 'youth', label: 'Youth' }]} />

      <div className="chips scroll" role="tablist" aria-label="Stage">
        {stages.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === stage.id} aria-pressed={s.id === stage.id} className="chip" onClick={() => setOpenId(s.id)} style={{ gap: 8 }}>
            <i style={{ width: 22, height: 8, background: `var(--belt-${String(s.belt).split('-')[0]})`, border: '1px solid var(--line-2)' }} />
            {s.system === 'adult' && s.belt !== 'black' ? `${s.belt} ${s.stripe}` : s.belt}
            {s.id === currentId && <span className="tag solid" style={{ height: 16, fontSize: 10 }}>You</span>}
          </button>
        ))}
      </div>

      <section className="panel tick stack">
        <div className="row between"><h2 className="display d-md">{stage.title}</h2>{stage.id === currentId && <span className="tag red">Current</span>}</div>
        <Belt rank={stageRank(stage)} />
        <p className="muted">{stage.theme}</p>
        {stage.focus.length > 0 && <ul className="prose small">{stage.focus.map((f) => <li key={f}>{f}</li>)}</ul>}
        <div className="row between"><span className="label">Study progress</span><span className="num" style={{ fontSize: 20 }}>{doneCount}<span className="dim"> / {checkable.length}</span></span></div>
        <Meter value={checkable.length ? doneCount / checkable.length : 0} />
        <p className="tiny dim">Counts suggested, academy and personal items. A technique ticks itself once you rate it “Drilling” or better; you can override any tick.</p>
        {stage.system === 'youth' && <p className="small muted">{YOUTH_DISCLAIMER}</p>}
      </section>

      {groups.map((g) => {
        const informational = g.origin === 'official' || g.origin === 'legality';
        return (
          <section key={g.origin} className="stack tight">
            <div className="section-h"><h2>{ORIGIN_LABEL[g.origin]}</h2><span className="tiny dim">{g.items.length}</span></div>
            <p className="tiny dim">{ORIGIN_HELP[g.origin]}</p>
            <div className="list">
              {g.items.map((it) => {
                const t = it.techniqueId ? techniqueById(it.techniqueId) : undefined;
                const cm = custom.find((m) => m.itemId === it.id);
                const done = isDone(it);
                return (
                  <div key={it.id} className="item" style={{ alignItems: 'flex-start', paddingTop: 10, paddingBottom: 10 }}>
                    {!informational && (
                      <button role="checkbox" aria-checked={done} aria-label={`Mark ${t?.name ?? it.text} as ${done ? 'not done' : 'done'}`} onClick={() => toggle(it, cm)}
                        style={{ width: 28, height: 28, flex: 'none', display: 'grid', placeItems: 'center', border: `1px solid ${done ? 'var(--red)' : 'var(--line-2)'}`, background: done ? 'var(--red)' : 'transparent', color: '#fff', borderRadius: 2 }}>
                        {done && <ICheck size={18} />}
                      </button>
                    )}
                    <div className="grow">
                      {t ? (
                        <a href={href('/learn/t/' + t.id)} className="row" style={{ gap: 8 }}>
                          <Pip state={pm.get(t.id)?.state ?? 'unseen'} />
                          <span className="item-t">{t.name}</span>
                          {DEMO_TECHNIQUE_IDS.has(t.id) && <span className="tag red"><ILab size={12} />3D</span>}
                        </a>
                      ) : <div className={informational ? 'small' : 'item-t'} style={informational ? { color: 'var(--text)' } : undefined}>{it.text ?? it.techniqueId}</div>}
                      {t && it.text && <div className="item-s">{it.text}</div>}
                      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                        <span className={`tag ${ORIGIN_TAG[it.origin]}`}>{ORIGIN_LABEL[it.origin]}</span>
                        {it.source && <span className="tiny dim">Source: {it.source}</span>}
                      </div>
                    </div>
                    {cm ? <button className="icon-btn" aria-label="Remove this item" onClick={() => setRemove(cm)}><ITrash size={18} /></button> : t ? <a href={href('/learn/t/' + t.id)} aria-label={`Open ${t.name}`}><IChevron className="chev" size={18} /></a> : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <button className="btn block" onClick={() => setAdding(true)}><IPlus size={18} />Add an academy or personal item</button>

      <section className="stack tight">
        <button className="linkish row" aria-expanded={showOfficial} onClick={() => setShowOfficial(!showOfficial)}><IInfo size={16} />What is actually official?</button>
        {showOfficial && (
          <div className="panel stack">
            <p className="small muted">The only federation requirements in this app are the published IBJJF time, age and registration rules below. No federation publishes a technique list per belt or stripe; that part is always your instructor’s call.</p>
            {OFFICIAL_NOTES.map((n) => <div key={n.id} className="stack tight"><p className="small">{n.text}</p><p className="tiny dim">Source: {n.source}</p></div>)}
          </div>
        )}
      </section>

      {adding && (
        <Sheet title="Add to this stage" onClose={() => setAdding(false)} footer={<><button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button><button className="btn primary grow" disabled={!draft.text.trim()} onClick={add}>Add item</button></>}>
          <Seg label="Kind" value={draft.origin} onChange={(origin) => setDraft({ ...draft, origin })} options={[{ value: 'academy', label: 'My academy requires it' }, { value: 'personal', label: 'Personal goal' }]} />
          <Field label="What is it"><input className="input" autoFocus value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder={draft.origin === 'academy' ? 'e.g. Demonstrate two escapes from mount' : 'e.g. Hit a scissor sweep in live rolling'} onKeyDown={(e) => e.key === 'Enter' && add()} /></Field>
          <p className="tiny dim">Saved to “{stage.title}” on this device.</p>
        </Sheet>
      )}
      {remove && <Confirm title="Remove this item?" body={remove.custom?.text} confirm="Remove" danger onClose={() => setRemove(null)} onConfirm={async () => { await db.curriculumMarks.delete(remove.id); setRemove(null); }} />}
    </div>
  );
}
