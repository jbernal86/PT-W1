// TECHNIQUE. Phone order: title, 3D player (or the honest "no animation" notice), my proficiency, overview, safety, then
// collapsible sections, with Add to my game / Log pinned at the bottom. Desktop: content on the left, my progress on the right.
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
import { ActionBar, Collapsible, Empty, PageHeader, Pip, ReviewTag, relDay, useMedia, useToast } from '../ui/kit';
import { IBookmark, ICheck, IChevron, IInfo, IPlus, IShield, IStar, IWarn } from '../ui/icons';

const STATES: Proficiency[] = [...PROFICIENCY_ORDER, 'needs-review'];

function Linked({ ids, title }: { ids?: string[]; title: string }) {
  const items = (ids ?? []).map((id) => techniqueById(id)).filter((t): t is NonNullable<typeof t> => !!t);
  if (!items.length) return null;
  return (
    <div className="stack tight">
      <span className="label">{title}</span>
      <div className="list">
        {items.map((t) => (
          <a key={t.id} className="item" href={href('/learn/t/' + t.id)} style={{ minHeight: 48 }}>
            <div className="grow"><div className="item-t">{t.name}</div><div className="item-s">{CATEGORY_LABEL[t.category]}</div></div>
            <IChevron className="chev" size={18} />
          </a>
        ))}
      </div>
    </div>
  );
}

export function TechniqueDetail({ id }: { id: string }) {
  const t = techniqueById(id);
  const profile = useProfile();
  const sessions = useSessions();
  const toast = useToast();
  const openLog = useUI((s) => s.openLog);
  const wide = useMedia('(min-width: 960px)');
  const progress = useLive(() => db.progress.get(id), [id]);
  const demo = useMemo(() => demoForTechnique(id), [id]);
  const [note, setNote] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);

  useEffect(() => { setNote(progress?.note ?? ''); setNoteDirty(false); }, [progress?.note, id]);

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
  const pick = (s: Proficiency) => { setProficiency(id, s); toast(`Marked: ${PROFICIENCY_LABEL[s]}`); };
  const nLinked = (t.prerequisites?.length ?? 0) + (t.followUps?.length ?? 0) + (t.counters?.length ?? 0);

  const player = demo ? (
    <DemoPlayer demo={demo} height={wide ? 'clamp(300px, calc(100dvh - 440px), 560px)' : 'min(40dvh, 400px)'} lookA={fit(lookA)} lookB={fit(profile?.opponentLook)} environment={profile?.environment} quality={profile?.quality} mirror={profile?.dominantSide === 'left'} />
  ) : (
    <div className="note" role="note">
      <IInfo size={18} style={{ flex: 'none', marginTop: 1 }} />
      <div>
        <b>No 3D animation yet.</b> Written record only. Animations are authored by hand and none is shown until it exists.
        <div className="row wrap" style={{ gap: 16, marginTop: 4 }}><a className="linkish" href={href('/lab')}>See available 3D demos</a><a className="linkish" href={href('/lab/editor')}>Open the editor</a></div>
      </div>
    </div>
  );

  const overview = (
    <section className="stack tight" aria-label="Overview">
      <p>{t.summary}</p>
      <p className="small muted"><b style={{ color: 'var(--text)' }}>Goal.</b> {t.objective}</p>
      {t.aka && t.aka.length > 0 && <p className="small dim">Also called: {t.aka.join(' · ')}</p>}
    </section>
  );

  const safety = t.safety && t.safety.length > 0 && (
    <section className="note warn" aria-label="Safety">
      <IShield size={18} style={{ flex: 'none', marginTop: 1 }} />
      <div className="stack tight"><b>Train it safely</b><ul className="prose small">{t.safety.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
    </section>
  );

  const mine = wide ? (
    <section className="panel tick stack" aria-label="Where I am with this">
      <div className="row between"><span className="label">Where I am with this</span><Pip state={state} /></div>
      <div className="stack tight" role="radiogroup" aria-label="Proficiency">
        {STATES.map((s) => (
          <button key={s} role="radio" aria-checked={state === s} onClick={() => pick(s)}
            style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', textAlign: 'left', border: `1px solid ${state === s ? 'var(--text)' : 'var(--line-2)'}`, background: state === s ? 'var(--ob-3)' : 'transparent', borderRadius: 2, minHeight: 44 }}>
            <Pip state={s} />
            <span className="grow"><span className="cond" style={{ fontSize: 15, textTransform: 'uppercase', letterSpacing: '.06em' }}>{PROFICIENCY_LABEL[s]}</span><span className="tiny dim" style={{ display: 'block' }}>{PROFICIENCY_HELP[s]}</span></span>
            {state === s && <ICheck size={18} />}
          </button>
        ))}
      </div>
      <p className="tiny dim">Self-assessed. It drives your review schedule and suggestions, nothing else.{progress?.due && state !== 'unseen' ? ` Next review: ${relDay(progress.due)}.` : ''}</p>
    </section>
  ) : (
    <section className="stack tight" aria-label="Where I am with this">
      <div className="row between"><span className="label">Where I am with this</span>{progress?.due && state !== 'unseen' && <span className="tiny dim">Next review: {relDay(progress.due)}</span>}</div>
      <div className="chips scroll" role="radiogroup" aria-label="Proficiency">
        {STATES.map((s) => (
          <button key={s} role="radio" aria-checked={state === s} className="radio-chip" onClick={() => pick(s)}>
            <Pip state={s} />{PROFICIENCY_LABEL[s]}{state === s && <ICheck size={16} />}
          </button>
        ))}
      </div>
      <p className="tiny dim"><span style={{ color: 'var(--text-2)' }}>{PROFICIENCY_LABEL[state]}: {PROFICIENCY_HELP[state].toLowerCase()}.</span> Self-assessed. It only drives your review schedule and suggestions.</p>
    </section>
  );

  const actions = (
    <>
      <button className="btn grow" aria-pressed={!!progress?.inGame} onClick={() => { patchProgress(id, { inGame: !progress?.inGame }); toast(progress?.inGame ? 'Removed from my game' : 'Added to my game'); }}>
        <IBookmark size={18} style={{ fill: progress?.inGame ? 'currentColor' : 'none' }} />{progress?.inGame ? 'In my game' : 'Add to my game'}
      </button>
      <button className="btn primary" onClick={() => openLog({ techniques: [{ techniqueId: id, outcome: 'drilled' }] })} aria-label="Log this technique in a session"><IPlus size={18} />Log</button>
    </>
  );

  const content = (
    <div className="folds">
      <Collapsible title="Steps" meta={t.steps.length} defaultOpen>
        <ol className="prose">{t.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      </Collapsible>
      <Collapsible title="Key details" meta={t.keyDetails.length} defaultOpen>
        <ul className="prose">{t.keyDetails.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </Collapsible>
      <Collapsible title="Common mistakes" meta={t.commonMistakes.length} defaultOpen={wide}>
        <ul className="prose bad">{t.commonMistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </Collapsible>
      {t.grips && t.grips.length > 0 && <Collapsible title="Grips" meta={t.grips.length} defaultOpen={wide}><ul className="prose">{t.grips.map((s, i) => <li key={i}>{s}</li>)}</ul></Collapsible>}
      {t.commonReactions && t.commonReactions.length > 0 && <Collapsible title="What they usually do" meta={t.commonReactions.length}><ul className="prose">{t.commonReactions.map((s, i) => <li key={i}>{s}</li>)}</ul></Collapsible>}
      {t.drills && t.drills.length > 0 && <Collapsible title="Drills" meta={t.drills.length}><ul className="prose">{t.drills.map((s, i) => <li key={i}>{s}</li>)}</ul></Collapsible>}
    </div>
  );

  const context = (
    <div className="folds">
      <Collapsible title="My notes and history" meta={history.n ? `${history.n} log${history.n === 1 ? '' : 's'}` : note ? 'Note' : undefined} defaultOpen={wide || history.n > 0 || !!note}>
        {history.n === 0 ? <p className="small muted">Not logged yet. Add it to a session and your history shows up here.</p> : (
          <div className="stack tight">
            <div className="row wrap" style={{ gap: 6 }}>
              {(Object.keys(history.counts) as TechniqueOutcome[]).map((o) => <span key={o} className={`tag${o === 'got-caught' ? ' red' : ''}`}>{OUTCOME_LABEL[o]} × {history.counts[o]}</span>)}
            </div>
            <p className="tiny dim">{history.n} log entr{history.n === 1 ? 'y' : 'ies'} · last {history.last ? relDay(history.last) : ''}</p>
          </div>
        )}
        <label className="field"><span>My notes</span>
          <textarea className="textarea" value={note} onChange={(e) => { setNote(e.target.value); setNoteDirty(true); }} placeholder="Your own cues, what your coach said, what to fix next time." />
        </label>
        {noteDirty && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={async () => { await patchProgress(id, { note }); setNoteDirty(false); toast('Note saved'); }}>Save note</button>}
      </Collapsible>
      {nLinked > 0 && (
        <Collapsible title="What next" meta={nLinked} defaultOpen={wide}>
          <Linked ids={t.prerequisites} title="Learn first" />
          <Linked ids={t.followUps} title="What comes next" />
          <Linked ids={t.counters} title="How they counter" />
        </Collapsible>
      )}
      {t.legality && t.legality.length > 0 && (
        <Collapsible title="Rules" meta={[...new Set(t.legality.map((l) => l.ruleset.toUpperCase()))].join(' · ')} defaultOpen={wide}>
          {t.legality.map((l, i) => (
            <div key={i} className="stack tight">
              <div className="row" style={{ gap: 6 }}><span className="tag">{l.ruleset.toUpperCase()}</span><span className={`tag ${l.verified ? 'ok' : 'draft'}`}>{l.verified ? 'Checked against rule book' : 'Unverified'}</span></div>
              <p className="small">{l.text}</p>
            </div>
          ))}
          <p className="tiny dim"><IWarn size={12} /> Rules change and differ by organiser, age and belt. Confirm with the current rule book and your coach. <a className="linkish" href={href('/compete/rules')}>Rulesets</a></p>
        </Collapsible>
      )}
      <Collapsible title="About this record" meta={t.reviewStatus === 'instructor-reviewed' ? 'Reviewed' : 'Draft'}>
        <p className="small muted">{t.reviewStatus === 'instructor-reviewed' ? `Reviewed by ${t.reviewedBy}.` : 'Draft. Written from general, widely taught fundamentals and not yet reviewed by a qualified instructor. Your coach’s version wins.'}</p>
        <p className="tiny dim">Usually introduced around {t.level} belt · difficulty {t.difficulty}/5 (a study suggestion, not a requirement).</p>
        {t.sources && t.sources.length > 0 && <ul className="prose small">{t.sources.map((s, i) => <li key={i}>{s.url ? <a className="linkish" href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> : s.title}{s.note ? ` — ${s.note}` : ''}</li>)}</ul>}
      </Collapsible>
    </div>
  );

  const draftLine = t.reviewStatus !== 'instructor-reviewed' && (
    <p className="tiny dim">Draft content, not yet reviewed by a qualified instructor. Your coach’s version wins.</p>
  );

  return (
    <div className={`page wide${wide ? '' : ' has-actionbar'}`}>
      <div className="stack tight">
        <PageHeader
          title={t.name}
          back={{ label: 'Library', onClick: () => back('/learn') }}
          top={
            <button className="icon-btn" aria-pressed={!!progress?.favourite} aria-label={progress?.favourite ? 'Remove from favourites' : 'Add to favourites'} onClick={() => patchProgress(id, { favourite: !progress?.favourite })}>
              <IStar style={{ color: progress?.favourite ? 'var(--text)' : undefined, fill: progress?.favourite ? 'currentColor' : 'none' }} />
            </button>
          }
        />
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="tag">{CATEGORY_LABEL[t.category]}</span>
          <span className="tag">{POSITION_LABEL[t.position]}</span>
          <span className="tag">{t.attire === 'both' ? 'Gi + No-gi' : t.attire === 'gi' ? 'Gi' : 'No-gi'}</span>
          <ReviewTag status={t.reviewStatus} />
        </div>
      </div>

      {wide ? (
        <div className="split">
          <div className="stack loose">{player}{overview}{safety}{content}{draftLine}</div>
          <aside className="stack loose">
            <div className="row">{actions}</div>
            {mine}
            {context}
          </aside>
        </div>
      ) : (
        <>
          {player}
          {mine}
          {overview}
          {safety}
          {content}
          {context}
          {draftLine}
          <ActionBar label="Technique actions">{actions}</ActionBar>
        </>
      )}
    </div>
  );
}
