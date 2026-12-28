// TECHNIQUE. Phone, with a 3D demo: immersive study (a compact header that stays, and the player on the whole first screen),
// then the tags, my proficiency, overview, safety and collapsible sections, with Add to my game / Log pinned at the bottom.
// Without one: title, the honest "no animation" notice, the same order. Desktop: content on the left, my progress on the right.
// `pane` shows the same record beside the library list on a laptop.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraftState } from '../app/useDraft';
import { StaleWriteError, db, useLive, useProfile, useSessions } from '../data/db';
import { patchProgress, setProficiency } from '../data/actions';
import { CATEGORY_LABEL, OUTCOME_LABEL, POSITION_LABEL, PROFICIENCY_HELP, PROFICIENCY_LABEL, PROFICIENCY_ORDER, type Proficiency, type SourceKind, type TechniqueOutcome } from '../data/types';
import { TECHNIQUES, contentStatus, isResearchChecked, techniqueById } from '../data/techniques';
import { queueForReview, addToCollection } from '../data/notes';
import { gripGuide, mistakeComparison, relatedTechniques } from '../logic/learning';
import { recommendedStages } from '../logic/levelGuide';
import { notesFor } from '../logic/studyNotes';
import { AddNoteSheet, useStoredCollections, useStoredNotes } from '../ui/study';
import { NoteItem } from '../ui/NoteItem';
import '../styles/study.css';
import { demoForTechnique } from '../demos';
import { back, href } from '../app/router';
import { useImmersive, useUI } from '../app/store';
import { CURRICULUM } from '../data/curriculum';
import { isYouth, suggestGate } from '../logic/youth';
import { DemoPlayer, webglAvailable } from '../ui/StageView';
import { FavoriteButton } from '../ui/FavoriteButton';
import { SceneControls } from '../ui/SceneControls';
import { rankToLook } from '../ui/AthleteCustomizer';
import { sentenceCase } from '../ui/names';
import { ActionBar, Collapsible, Empty, DraftNote, PageHeader, Pip, ReviewTag, Sheet, arrowKeys, fmtDate, relDay, reviewDue, useMedia, useSave } from '../ui/kit';
import { IBookmark, ICheck, IChevron, IInfo, IPlay, IPlus, IShield, IWarn } from '../ui/icons';

const STATES: Proficiency[] = [...PROFICIENCY_ORDER, 'needs-review'];

/** Where each hand holds, step by step, as the demonstration records it. */
function GripSteps({ demoId, techniqueId }: { demoId: string; techniqueId: string }) {
  const guide = gripGuide(demoId);
  if (!guide?.hasGrips) return null;
  return (
    <div className="stack tight">
      <span className="label">In the 3D demonstration</span>
      <div className="list">
        {guide.steps.filter((s) => s.grips.length).map((s) => (
          <a key={s.step} className="item" href={href(`/learn/t/${techniqueId}?step=${s.step + 1}`)}>
            <div className="grow">
              <div className="item-t">Step {s.step + 1} · {s.title}</div>
              {s.grips.map((g, i) => <div key={i} className="item-s">{g.who}, {g.hand} hand: {g.label}</div>)}
            </div>
            <IPlay size={16} />
          </a>
        ))}
      </div>
    </div>
  );
}

/** Review, collections and notes for one technique. */
function StudyTools({ id, name }: { id: string; name: string }) {
  const save = useSave();
  const notes = useStoredNotes();
  const collections = useStoredCollections();
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const mine = notes ? notesFor(notes, { techniqueId: id }).filter((n) => n.status === 'open') : [];
  return (
    <div className="stack tight">
      {mine.length > 0 && <div>{mine.map((n) => <NoteItem key={n.id} note={n} />)}</div>}
      <div className="st-actions">
        <button type="button" className="btn sm" onClick={() => setAdding(true)}><IPlus size={16} />Note or question</button>
        <button type="button" className="btn sm" onClick={() => { void save(() => queueForReview(id), 'Added to today’s review'); }}><IPlus size={16} />Review today</button>
        {!!collections?.length && <button type="button" className="btn sm" onClick={() => setPicking(true)}><IPlus size={16} />Collection</button>}
      </div>
      {adding && <AddNoteSheet context={{ techniqueId: id }} about={name} onClose={() => setAdding(false)} />}
      {picking && (
        <Sheet title="Add to a collection" onClose={() => setPicking(false)}>
          <div className="list">
            {collections!.map((c) => {
              const has = c.techniqueIds.includes(id);
              return (
                <button key={c.id} type="button" className="item" disabled={has} onClick={() => { void save(() => addToCollection(c.id, { techniqueId: id }), `Added to ${c.name}`).then((ok) => { if (ok) setPicking(false); }); }}>
                  <span className="grow item-t">{c.name}</span>{has ? <span className="tag ok">In it</span> : <IPlus size={18} />}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}

const SOURCE_KIND: Record<SourceKind, string> = { official: 'Official body or published study', instructor: 'Named instructor', secondary: 'General reference site' };

/** The user's own note. Unsaved typing is kept as a draft, and a note changed in another tab is never silently replaced. */
function NoteField({ id, stored }: { id: string; stored: string }) {
  const save = useSave();
  const d = useDraftState(`technique-note:${id}`, { note: stored });
  const opened = useRef(stored);
  if (!d.dirty) opened.current = stored;
  const write = () => save(() => db.transaction('rw', db.progress, async () => {
    const now = (await db.progress.get(id))?.note ?? '';
    if (now !== opened.current) { opened.current = now; throw new StaleWriteError('changed'); }
    await patchProgress(id, { note: d.value.note });
  }), 'Note saved').then((ok) => { if (ok) d.done(); });
  const conflict = d.dirty && d.note !== 'stale' && opened.current !== stored;
  return (
    <>
      <DraftNote note={d.note} onDiscard={d.discard} />
      <label className="field"><span>My notes</span>
        <textarea className="textarea" value={d.value.note} onChange={(e) => d.setValue({ note: e.target.value })} placeholder="Your own cues, what your coach said, what to fix next time." />
      </label>
      {(conflict || (d.dirty && d.note === 'stale')) && <p className="small muted" style={{ overflowWrap: 'anywhere' }}>Saved elsewhere meanwhile: “{stored || 'an empty note'}”</p>}
      {d.dirty && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={write}>Save note</button>}
    </>
  );
}

export function TechniqueDetail({ id, pane = false }: { id: string; pane?: boolean }) {
  const t = techniqueById(id);
  const profile = useProfile();
  const sessions = useSessions();
  const save = useSave();
  const openLog = useUI((s) => s.openLog);
  // a phone on its side can be 960 px wide: it has no height for the laptop layout
  const wide = useMedia('(min-width: 960px) and (min-height: 521px)') && !pane;
  const loaded = useLive(async () => ({ id, row: await db.progress.get(id) }), [id]);
  const progress = loaded?.row;
  const demo = useMemo(() => demoForTechnique(id), [id]);
  // a phone with a 3D demo opens on the demonstration: the app's bars step aside and the header below is the way back
  const first = !!demo && !wide && !pane;
  const study = first && !!t && webglAvailable();
  useImmersive(study);
  // the row of states is wider than a phone: bring the chosen one into it once it is known
  const stateRow = useRef<HTMLDivElement>(null);
  // under a study player the written part is out of sight, and a swipe on the scene turns the camera instead of scrolling
  const text = useRef<HTMLDivElement>(null);
  const showText = () => { text.current?.scrollIntoView({ block: 'start' }); text.current?.focus({ preventScroll: true }); };
  const known = loaded?.id === id;
  useEffect(() => {
    const row = stateRow.current, chosen = row?.querySelector('[aria-checked=true]');
    if (!known || !row || !chosen) return;
    const a = row.getBoundingClientRect(), b = chosen.getBoundingClientRect();
    row.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [known, id, wide]);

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
  const attireMismatch = !!profile && !!attireForDemo && profile.look.outfit.attire !== attireForDemo;
  const pick = (s: Proficiency) => save(() => setProficiency(id, s), `Marked: ${PROFICIENCY_LABEL[s]}`);
  const status = contentStatus(t, demo ? 'draft' : 'none');
  const checked = isResearchChecked(t);
  const note = progress?.note ?? '';
  const related = profile ? relatedTechniques(id, { techniques: TECHNIQUES, rank: profile.rank, curriculum: CURRICULUM, limit: 10 }) : [];
  const compare = mistakeComparison(t);
  const stageRefs = recommendedStages(id, CURRICULUM);
  const stageRef = profile?.rank.system === 'youth' ? stageRefs.youth : stageRefs.adult;

  const favourite = <FavoriteButton id={id} />;
  const kitNote = attireMismatch && <p className="tiny dim">Made for {attireForDemo === 'gi' ? 'the gi' : 'no-gi'}, so the athletes wear the default {attireForDemo === 'gi' ? 'gi' : 'no-gi'} kit.</p>;
  // under a study player the tags are one line, so the first screen stays the demonstration
  const tags = (
    <div className={`row${first ? ' tech-tags' : ' wrap'}`} style={{ gap: 6 }} {...(first ? { role: 'group', 'aria-label': 'Type, position, attire and status', tabIndex: 0 } : {})}>
      <span className="tag">{CATEGORY_LABEL[t.category]}</span>
      <span className="tag">{POSITION_LABEL[t.position]}</span>
      <span className="tag">{t.attire === 'both' ? 'Gi + No-gi' : t.attire === 'gi' ? 'Gi' : 'No-gi'}</span>
      <ReviewTag status={status} />
    </div>
  );
  const header = (
    <div className="stack tight">
      <PageHeader
        title={sentenceCase(t.name)}
        level={pane ? 2 : 1}
        back={pane ? undefined : { label: 'Library', onClick: () => back('/learn') }}
        {...{ [pane ? 'actions' : 'top']: favourite }}
      />
      {!first && tags}
    </div>
  );
  const player = demo ? (
    <>
    <DemoPlayer demo={demo} compact={pane}
      mistakes={t.commonMistakes}
      header={study ? (options) => <PageHeader compact title={sentenceCase(t.name)} back={{ label: 'Library', onClick: () => back('/learn') }} actions={<>{favourite}{options}</>} /> : undefined}
      scene={(close) => (
        <div className="stack">
          <span className="label">Scene</span>
          <SceneControls><div className="row wrap"><a className="btn sm ghost" href={href('/settings/athlete')} onClick={close}>Customize athletes</a></div></SceneControls>
        </div>
      )}
      fit={!wide && !pane} /* phone: the scene takes what .tech-first leaves it */
      above={wide && !pane ? header : undefined} /* laptop: title, scene and controls fit the window together */
      more={study ? { label: t.safety?.length ? 'Steps & safety' : 'Written steps', onClick: showText } : undefined}
      height={wide ? undefined : pane ? 'clamp(240px, 44dvh, 460px)' : '176px'} lookA={fit(lookA)} lookB={fit(profile?.opponentLook)} environment={profile?.environment} quality={profile?.quality} mirror={profile?.dominantSide === 'left'} />
    {!study && kitNote}
    </>
  ) : (
    <div className="note" role="note">
      <IInfo size={18} style={{ flex: 'none', marginTop: 1 }} />
      <div>
        <b>No 3D animation yet.</b> This one is written only. Animations are made by hand, one at a time.
        <div className="row wrap" style={{ gap: 16, marginTop: 4 }}><a className="linkish" href={href('/lab')}>See available 3D demos</a></div>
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
      <div className="stack tight" role="radiogroup" aria-label="Proficiency" onKeyDown={(e) => arrowKeys(e, 'radio', false)}>
        {STATES.map((s) => (
          <button key={s} role="radio" aria-checked={state === s} tabIndex={state === s ? 0 : -1} onClick={() => pick(s)}
            style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', textAlign: 'left', border: `1px solid ${state === s ? 'var(--text)' : 'var(--line-ctl)'}`, background: state === s ? 'var(--ob-3)' : 'transparent', borderRadius: 2, minHeight: 44 }}>
            <Pip state={s} />
            <span className="grow"><span className="cond" style={{ fontSize: '0.9375rem', textTransform: 'uppercase', letterSpacing: '.06em' }}>{PROFICIENCY_LABEL[s]}</span><span className="tiny dim" style={{ display: 'block' }}>{PROFICIENCY_HELP[s]}</span></span>
            {state === s && <ICheck size={18} />}
          </button>
        ))}
      </div>
      <p className="tiny dim">Self-assessed. It drives your review schedule and suggestions, nothing else.{progress?.due && state !== 'unseen' ? ` ${reviewDue(progress.due)}.` : ''}</p>
    </section>
  ) : (
    <section className="stack tight" aria-label="Where I am with this">
      <div className="row between"><span className="label">Where I am with this</span>{progress?.due && state !== 'unseen' && <span className="tiny dim">{reviewDue(progress.due)}</span>}</div>
      <div ref={stateRow} className={pane ? 'chips' : 'chips scroll'} role="radiogroup" aria-label="Proficiency" onKeyDown={(e) => arrowKeys(e, 'radio', false)}>
        {STATES.map((s) => (
          <button key={s} role="radio" aria-checked={state === s} tabIndex={state === s ? 0 : -1} className="radio-chip" onClick={() => pick(s)}>
            <Pip state={s} />{PROFICIENCY_LABEL[s]}{state === s && <ICheck size={16} />}
          </button>
        ))}
      </div>
      <p className="tiny dim"><span style={{ color: 'var(--text-2)' }}>{PROFICIENCY_LABEL[state]}: {PROFICIENCY_HELP[state].toLowerCase()}.</span> Self-assessed. It only drives your review schedule and suggestions.</p>
    </section>
  );

  const actions = (
    <>
      <button className="btn grow" aria-pressed={!!progress?.inGame} onClick={() => save(() => patchProgress(id, { inGame: !progress?.inGame }), progress?.inGame ? 'Removed from my game' : 'Added to my game')}>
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
        {compare.instead.length > 0 && (
          <details className="fold" style={{ borderBottom: 0 }}>
            <summary style={{ minHeight: 44 }}><span className="label grow" style={{ color: 'var(--text-2)' }}>Compare with what to do instead</span></summary>
            <ul className="prose">{compare.instead.map((s, i) => <li key={i}>{s}</li>)}</ul>
            <p className="tiny dim">{compare.note}</p>
          </details>
        )}
      </Collapsible>
      {((t.grips?.length ?? 0) > 0 || (demo && gripGuide(demo.id)?.hasGrips)) && (
        <Collapsible title="Grips" meta={t.grips?.length || undefined} defaultOpen={wide}>
          {t.grips && <ul className="prose">{t.grips.map((s, i) => <li key={i}>{s}</li>)}</ul>}
          {demo && <GripSteps demoId={demo.id} techniqueId={id} />}
        </Collapsible>
      )}
      {t.commonReactions && t.commonReactions.length > 0 && <Collapsible title="What they usually do" meta={t.commonReactions.length}><ul className="prose">{t.commonReactions.map((s, i) => <li key={i}>{s}</li>)}</ul></Collapsible>}
      {t.drills && t.drills.length > 0 && <Collapsible title="Drills" meta={t.drills.length}><ul className="prose">{t.drills.map((s, i) => <li key={i}>{s}</li>)}</ul></Collapsible>}
    </div>
  );

  const context = (
    <div className="folds">
      <Collapsible title="My notes and history" meta={history.n ? `${history.n} log${history.n === 1 ? '' : 's'}` : note ? 'Note' : undefined} defaultOpen={wide || pane || history.n > 0 || !!note}>
        {history.n === 0 ? <p className="small muted">Not logged yet. Add it to a session and your history shows up here.</p> : (
          <div className="stack tight">
            <div className="row wrap" style={{ gap: 6 }}>
              {(Object.keys(history.counts) as TechniqueOutcome[]).map((o) => <span key={o} className={`tag${o === 'got-caught' ? ' red' : ''}`}>{OUTCOME_LABEL[o]} × {history.counts[o]}</span>)}
            </div>
            <p className="tiny dim">{history.n} log entr{history.n === 1 ? 'y' : 'ies'} · last {history.last ? relDay(history.last) : ''}</p>
          </div>
        )}
        {loaded?.id === id && <NoteField key={id} id={id} stored={note} />}
        <StudyTools id={id} name={sentenceCase(t.name)} />
      </Collapsible>
      {related.length > 0 && (
        <Collapsible title="Related techniques" meta={related.length} defaultOpen={wide}>
          <div className="list">
            {related.map((r) => (
              <a key={r.id} className="item" href={href('/learn/t/' + r.id)} style={{ minHeight: 48 }}>
                <div className="grow"><div className="item-t">{sentenceCase(r.name)}</div><div className="item-s">{r.reason}</div></div>
                {r.demoId && <span className="tag">3D</span>}
                <IChevron className="chev" size={18} />
              </a>
            ))}
          </div>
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
          <p className="tiny dim"><IWarn size={12} /> Rules change and differ by organizer, age and belt. Confirm with the current rule book and your coach. <a className="linkish" href={href('/compete/rules')}>Rulesets</a></p>
        </Collapsible>
      )}
      <Collapsible title="About this record" meta={t.sources?.length ? `${t.sources.length} source${t.sources.length === 1 ? '' : 's'}` : status.label}>
        <div className="row wrap" style={{ gap: 6 }}><ReviewTag status={status} /></div>
        <p className="small muted">{status.explanation}{t.reviewStatus === 'instructor-reviewed' ? '' : ' Your coach’s version wins.'}</p>
        <p className="tiny dim">Usually introduced around {t.level} belt · difficulty {t.difficulty}/5 (a study suggestion, not a requirement).</p>
        {stageRef && <a className="linkish st-link" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }} href={href('/learn/curriculum?stage=' + stageRef.stageId)}>In the suggested study plan: {stageRef.belt} belt, {stageRef.stripe} stripe{stageRef.stripe === 1 ? '' : 's'}</a>}
        {t.sources && t.sources.length > 0 && (
          <div className="stack tight">
            <span className="label">{checked ? 'Compared with these public sources' : 'Sources for part of this record'}</span>
            <ul className="prose small sources">
              {t.sources.map((s, i) => (
                <li key={i}>
                  {s.url ? <a className="source-link" href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> : <b>{s.title}</b>}
                  {(s.kind || s.accessed) && <span className="tiny dim" style={{ display: 'block' }}>{[s.kind && SOURCE_KIND[s.kind], s.accessed && `opened ${fmtDate(s.accessed, { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ')}</span>}
                  {(s.supports ?? s.note) && <span className="muted" style={{ display: 'block' }}>{s.supports ? `Used for: ${s.supports}` : s.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Collapsible>
    </div>
  );

  const youthNote = profile && isYouth(profile.rank) && !suggestGate(profile.rank, CURRICULUM)(t) && (
    <div className="note warn" role="note"><IWarn size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>Not suggested for a youth belt.</b> This is not in the study plan for your belt, and many children’s divisions restrict or ban moves like it. Only practice it if your coach has taught it to you and is there.</div></div>
  );
  const statusLine = t.reviewStatus !== 'instructor-reviewed' && (t.needsInstructor
    ? <div className="note red" role="note"><IWarn size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>{status.label}.</b> {status.explanation}</div></div>
    : <p className="tiny dim">{checked ? `Text compared with public sources on ${fmtDate(t.researchChecked!, { day: 'numeric', month: 'short', year: 'numeric' })}. No instructor has reviewed it yet.` : 'Draft content. No instructor has reviewed it yet.'} Your coach’s version wins.</p>);

  if (pane) {
    return (
      <>
        {header}
        {player}
        <div className="row wrap">{actions}<a className="btn ghost" href={href('/learn/t/' + id)}>Own page<IChevron size={16} /></a></div>
        {youthNote}
        {mine}
        {overview}
        {t.needsInstructor && statusLine}
        {safety}
        {content}
        {context}
        {!t.needsInstructor && statusLine}
      </>
    );
  }

  if (wide) {
    return (
      <div className="page wide">
        {!demo && header}
        <div className="split">
          <div className="stack loose">{player}{youthNote}{overview}{t.needsInstructor && statusLine}{safety}{content}{!t.needsInstructor && statusLine}</div>
          <aside className="stack loose">
            <div className="row">{actions}</div>
            {mine}
            {context}
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className={`page wide has-actionbar${study ? ' study' : ''}`}>
      {study ? player : first ? <div className="tech-first">{header}{player}</div> : <>{header}{player}</>}
      {/* The action bar sticks within this block only, so however short the screen is it can never cover the player above it */}
      <div className="after-player">
        {first && tags}
        {study && kitNote}
        {youthNote}
        {mine}
        {overview}
        {t.needsInstructor && statusLine}
        <div ref={text} className="stack loose" tabIndex={-1} role="group" aria-label={t.safety?.length ? 'Steps and safety' : 'Written steps'}>
          {safety}
          {content}
        </div>
        {context}
        {!t.needsInstructor && statusLine}
        <ActionBar label="Technique actions">{actions}</ActionBar>
      </div>
    </div>
  );
}
