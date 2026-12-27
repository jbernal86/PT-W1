import { useEffect, useMemo, useState } from 'react';
import { db, useLive, useProfile, useSessions } from '../data/db';
import { patchProgress, setProficiency } from '../data/actions';
import { CATEGORY_LABEL, OUTCOME_LABEL, POSITION_LABEL, PROFICIENCY_HELP, PROFICIENCY_LABEL, PROFICIENCY_ORDER, type Proficiency, type TechniqueOutcome } from '../data/types';
import { techniqueById } from '../data/techniques';
import { demoForTechnique } from '../demos';
import { back, href } from '../app/router';
import { useUI } from '../app/store';
import { DemoPlayer } from '../ui/StageView';
import { rankToLook } from '../ui/AthleteCustomizer';
import { Empty, Pip, ReviewTag, relDay, useToast } from '../ui/kit';
import { IBack, IBookmark, IChevron, IInfo, IPlus, IShield, IStar, IWarn } from '../ui/icons';

const STATES: Proficiency[] = [...PROFICIENCY_ORDER, 'needs-review'];

function Linked({ ids, title }: { ids?: string[]; title: string }) {
  const items = (ids ?? []).map((id) => techniqueById(id)).filter((t): t is NonNullable<typeof t> => !!t);
  if (!items.length) return null;
  return (
    <section className="stack tight">
      <div className="section-h"><h2>{title}</h2></div>
      <div className="list">
        {items.map((t) => (
          <a key={t.id} className="item" href={href('/learn/t/' + t.id)} style={{ minHeight: 52 }}>
            <div className="grow"><div className="item-t">{t.name}</div><div className="item-s">{CATEGORY_LABEL[t.category]}</div></div>
            <IChevron className="chev" size={18} />
          </a>
        ))}
      </div>
    </section>
  );
}

export function TechniqueDetail({ id }: { id: string }) {
  const t = techniqueById(id);
  const profile = useProfile();
  const sessions = useSessions();
  const toast = useToast();
  const openLog = useUI((s) => s.openLog);
  const progress = useLive(() => db.progress.get(id), [id]);
  const demo = useMemo(() => demoForTechnique(id), [id]);
  const [note, setNote] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);

  useEffect(() => { setNote(progress?.note ?? ''); setNoteDirty(false); }, [progress?.note, id]);
  useEffect(() => { document.getElementById('main')?.scrollTo(0, 0); }, [id]);

  const history = useMemo(() => {
    const counts = {} as Record<TechniqueOutcome, number>;
    let last: string | null = null;
    let n = 0;
    for (const s of sessions) for (const st of s.techniques) if (st.techniqueId === id) {
      counts[st.outcome] = (counts[st.outcome] ?? 0) + 1; n++;
      if (!last || s.date > last) last = s.date;
    }
    return { counts, last, n };
  }, [sessions, id]);

  if (!t) return <div className="page"><Empty title="Technique not found" action={<a className="btn" href={href('/learn')}>Open the library</a>}>This record does not exist in the encyclopedia.</Empty></div>;

  const state = progress?.state ?? 'unseen';
  const lookA = profile ? { ...profile.look, ...rankToLook(profile.rank) } : undefined;
  const attireForDemo = demo && demo.attire !== 'both' ? demo.attire : undefined;
  const fit = (l: typeof lookA) => (l && attireForDemo && l.outfit.attire !== attireForDemo ? undefined : l);

  return (
    <div className="page wide">
      <div className="row between">
        <button className="linkish row" onClick={() => back('/learn')}><IBack size={16} />Library</button>
        <div className="row">
          <button className="icon-btn" aria-pressed={!!progress?.favourite} aria-label={progress?.favourite ? 'Remove from favourites' : 'Add to favourites'} onClick={() => patchProgress(id, { favourite: !progress?.favourite })}>
            <IStar style={{ color: progress?.favourite ? 'var(--text)' : undefined, fill: progress?.favourite ? 'currentColor' : 'none' }} />
          </button>
        </div>
      </div>

      <header className="stack tight">
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tag">{CATEGORY_LABEL[t.category]}</span>
          <span className="tag">{POSITION_LABEL[t.position]}</span>
          <span className="tag">{t.attire === 'both' ? 'Gi + No-gi' : t.attire === 'gi' ? 'Gi' : 'No-gi'}</span>
          <ReviewTag status={t.reviewStatus} />
        </div>
        <h1 className="display d-lg">{t.name}</h1>
        {t.aka && t.aka.length > 0 && <p className="small dim">Also: {t.aka.join(' · ')}</p>}
        <p className="muted">{t.summary}</p>
      </header>

      <div className="split">
        <div className="stack">
          {demo ? (
            <DemoPlayer demo={demo} lookA={fit(lookA)} lookB={fit(profile?.opponentLook)} environment={profile?.environment} quality={profile?.quality} mirror={profile?.dominantSide === 'left'} />
          ) : (
            <div className="panel stack tight" style={{ borderStyle: 'dashed' }}>
              <div className="row"><IInfo size={18} /><span className="item-t">No 3D animation yet</span></div>
              <p className="small muted">This technique has a written record only. Animations are authored by hand, one at a time, and none is shown until it exists. You can build one yourself in the pose editor.</p>
              <div className="row wrap"><a className="btn sm" href={href('/lab')}>See available 3D demos</a><a className="btn sm ghost" href={href('/lab/editor')}>Open the editor</a></div>
            </div>
          )}

          <section className="stack tight">
            <div className="section-h"><h2>How to do it</h2></div>
            <p className="small"><b>Goal.</b> {t.objective}</p>
            <ol className="prose">{t.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </section>

          <section className="stack tight">
            <div className="section-h"><h2>Key details</h2></div>
            <ul className="prose">{t.keyDetails.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </section>

          <section className="stack tight">
            <div className="section-h"><h2>Common mistakes</h2></div>
            <ul className="prose">{t.commonMistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </section>

          {t.safety && t.safety.length > 0 && (
            <section className="note warn" aria-label="Safety">
              <IShield size={18} />
              <div className="stack tight"><b>Train it safely</b><ul className="prose small">{t.safety.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
            </section>
          )}

          {t.grips && t.grips.length > 0 && <section className="stack tight"><div className="section-h"><h2>Grips</h2></div><ul className="prose">{t.grips.map((s, i) => <li key={i}>{s}</li>)}</ul></section>}
          {t.commonReactions && t.commonReactions.length > 0 && <section className="stack tight"><div className="section-h"><h2>What they usually do</h2></div><ul className="prose">{t.commonReactions.map((s, i) => <li key={i}>{s}</li>)}</ul></section>}
          {t.drills && t.drills.length > 0 && <section className="stack tight"><div className="section-h"><h2>Drills</h2></div><ul className="prose">{t.drills.map((s, i) => <li key={i}>{s}</li>)}</ul></section>}
        </div>

        <aside className="stack">
          <section className="panel tick stack">
            <div className="row between"><span className="label">Where I am with this</span><Pip state={state} /></div>
            <div className="stack tight" role="radiogroup" aria-label="Proficiency">
              {STATES.map((s) => (
                <button key={s} role="radio" aria-checked={state === s} onClick={() => { setProficiency(id, s); toast(PROFICIENCY_LABEL[s]); }}
                  style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 10px', textAlign: 'left', border: `1px solid ${state === s ? 'var(--text)' : 'var(--line)'}`, background: state === s ? 'var(--ob-3)' : 'transparent', borderRadius: 2, minHeight: 44 }}>
                  <Pip state={s} />
                  <span className="grow"><span className="cond" style={{ fontSize: 15, textTransform: 'uppercase', letterSpacing: '.06em' }}>{PROFICIENCY_LABEL[s]}</span><span className="tiny dim" style={{ display: 'block' }}>{PROFICIENCY_HELP[s]}</span></span>
                </button>
              ))}
            </div>
            <p className="tiny dim">Self-assessed. It drives your review schedule and suggestions, nothing else.</p>
            {progress?.due && state !== 'unseen' && <p className="small muted">Next review: {relDay(progress.due)}</p>}
          </section>

          <div className="row">
            <button className="btn grow" aria-pressed={!!progress?.inGame} onClick={() => { patchProgress(id, { inGame: !progress?.inGame }); toast(progress?.inGame ? 'Removed from my game' : 'Added to my game'); }}>
              <IBookmark size={18} style={{ fill: progress?.inGame ? 'currentColor' : 'none' }} />{progress?.inGame ? 'In my game' : 'Add to my game'}
            </button>
            <button className="btn" onClick={() => openLog({ techniques: [{ techniqueId: id, outcome: 'drilled' }] })}><IPlus size={18} />Log</button>
          </div>

          <section className="panel stack tight">
            <span className="label">On the mat</span>
            {history.n === 0 ? <p className="small muted">Not logged yet. Add it to a session and your history shows up here.</p> : (
              <>
                <div className="row wrap" style={{ gap: 6 }}>
                  {(Object.keys(history.counts) as TechniqueOutcome[]).map((o) => <span key={o} className={`tag${o === 'got-caught' ? ' red' : ''}`}>{OUTCOME_LABEL[o]} × {history.counts[o]}</span>)}
                </div>
                <p className="tiny dim">{history.n} log entr{history.n === 1 ? 'y' : 'ies'} · last {history.last ? relDay(history.last) : ''}</p>
              </>
            )}
          </section>

          <section className="stack tight">
            <label className="field"><span>My notes</span>
              <textarea className="textarea" value={note} onChange={(e) => { setNote(e.target.value); setNoteDirty(true); }} placeholder="Your own cues, what your coach said, what to fix next time." />
            </label>
            {noteDirty && <button className="btn sm" onClick={async () => { await patchProgress(id, { note }); setNoteDirty(false); toast('Note saved'); }}>Save note</button>}
          </section>

          {t.legality && t.legality.length > 0 && (
            <section className="panel stack tight">
              <span className="label">Competition legality</span>
              {t.legality.map((l, i) => (
                <div key={i} className="stack tight">
                  <div className="row" style={{ gap: 6 }}><span className="tag">{l.ruleset.toUpperCase()}</span><span className={`tag ${l.verified ? 'ok' : 'draft'}`}>{l.verified ? 'Checked against rule book' : 'Unverified'}</span></div>
                  <p className="small">{l.text}</p>
                </div>
              ))}
              <p className="tiny dim"><IWarn size={12} /> Rules change and differ by organiser, age and belt. Confirm with the current rule book and your coach. <a className="linkish" href={href('/compete/rules')}>Rulesets</a></p>
            </section>
          )}

          <Linked ids={t.prerequisites} title="Learn first" />
          <Linked ids={t.followUps} title="What comes next" />
          <Linked ids={t.counters} title="How they counter" />

          <section className="panel stack tight">
            <span className="label">About this record</span>
            <p className="small muted">{t.reviewStatus === 'instructor-reviewed' ? `Reviewed by ${t.reviewedBy}.` : 'Draft. Written from general, widely taught fundamentals and not yet reviewed by a qualified instructor. Your coach’s version wins.'}</p>
            <p className="tiny dim">Usually introduced around {t.level} belt · difficulty {t.difficulty}/5 (a study suggestion, not a requirement).</p>
            {t.sources && t.sources.length > 0 && <ul className="prose small">{t.sources.map((s, i) => <li key={i}>{s.url ? <a className="linkish" href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> : s.title}{s.note ? ` — ${s.note}` : ''}</li>)}</ul>}
          </section>
        </aside>
      </div>
    </div>
  );
}
