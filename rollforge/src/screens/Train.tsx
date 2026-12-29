// TRAIN: journal, review queue (spaced repetition) and quiz.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { db, useLive, useProfile } from '../data/db';
import { deleteSession, gradeReview, restoreSession } from '../data/actions';
import { OUTCOME_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, SESSION_LABEL, type Profile, type ReviewGrade, type Session, type SessionType } from '../data/types';
import { TECHNIQUES, techniqueById, techniqueName } from '../data/techniques';
import { sentenceCase } from '../ui/names';
import { withShownNames } from '../ui/shownNames';
import { CURRICULUM } from '../data/curriculum';
import { demoForTechnique } from '../demos';
import { daysAway, dueForReview } from '../logic/coach';
import { dueQueue, retention, review, reviewBatch, REVIEW_BREAK_DAYS } from '../logic/srs';
import { buildQuiz, seededRng, type QuizQuestion } from '../logic/quiz';
import { learnQuiz, LEARN_KINDS, LEARN_KIND_LABEL, type LearnKind } from '../logic/learning';
import { estimateBlock, filterJournal, journalMonths, searchText, type JournalBlock, type JournalMonth } from '../logic/journal';
import { answerQuiz, gradeCard, isLive, nextQuestion, reviewCard, showAnswer, startQuiz, startReview } from '../logic/studyRun';
import { isYouth, suggestGate, YOUTH_NOTE } from '../logic/youth';
import { back, href, nav } from '../app/router';
import { useUI } from '../app/store';
import { useStudy } from '../app/study';
import { offerUndo } from '../app/undo';
import { UndoNote } from '../ui/UndoNote';
import { SessionStudy } from '../ui/SessionStudy';
import { CollectionScreen, NotesTab } from './study/Notes';
import { BackupReminder } from '../ui/BackupReminder';
import { useNow } from '../app/useNow';
import { useStoredProgress, useStoredReviews, useStoredSessions } from '../app/useCoach';
import { ActionBar, Chip, Confirm, Empty, PageHeader, PageSkeleton, Pip, Seg, Tabs, arrowKeys, fmtDate, relDay, tabPanel, useSave, useToast } from '../ui/kit';
import { ICheck, IChevron, IClose, IEdit, ILab, IPlus, IQuiz, IReplay, ISearch, ITimer, ITrash } from '../ui/icons';
import '../styles/flows.css';
import '../styles/study.css';

const GRADES: { g: ReviewGrade; label: string; hint: string }[] = [
  { g: 'again', label: 'Blank', hint: 'Could not recall it' },
  { g: 'hard', label: 'Shaky', hint: 'Got it with effort' },
  { g: 'good', label: 'Solid', hint: 'Recalled it cleanly' },
  { g: 'easy', label: 'Automatic', hint: 'No thought needed' },
];
const shownName = (id: string) => sentenceCase(techniqueName(id));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const toTop = () => document.getElementById('main')?.scrollTo({ top: 0 });
const hours = (min: number) => `${Math.round(min / 6) / 10} h`;

type Tab = 'journal' | 'review' | 'quiz' | 'notes';
const TAB_ROUTE: Record<Tab, string> = { journal: '/train', review: '/train/review', quiz: '/train/quiz', notes: '/train/notes' };

// one formatter each: building one per row is most of the cost of drawing a long journal
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

/** Search text per stored session, kept as long as that row object lives. Prepared in idle moments, so the first key is as quick as the rest. */
const texts = new WeakMap<Session, string>();
const textOf = (s: Session): string => {
  let t = texts.get(s);
  if (t === undefined) { t = searchText(s, techniqueName, (p) => POSITION_LABEL[p as keyof typeof POSITION_LABEL] ?? p); texts.set(s, t); }
  return t;
};

/** Shown while stored data is being read. Never an empty state: "not read yet" is not "nothing logged". */
const RowsSkeleton = () => (
  <div className="stack tight" role="status" aria-busy="true"><span className="sr-only">Loading</span>{[1, 0.8, 0.6, 0.4].map((o) => <div key={o} className="skel" style={{ height: 64, opacity: o }} />)}</div>
);

const held = (s: Session, outcome: 'stuck' | 'escaped') => (s.positionOutcomes ?? []).filter((o) => o.outcome === outcome).map((o) => POSITION_LABEL[o.position]);

const SessionRow = memo(function SessionRow({ s }: { s: Session }) {
  const stuck = held(s, 'stuck');
  const d = new Date(s.date);
  return (
    <a className="item fl-sess" href={href('/train/s/' + s.id)}>
      <div className="fl-sess-d">
        <span className="num">{d.getDate()}</span>
        <span className="label">{WEEKDAY.format(d)}</span>
      </div>
      <div className="grow">
        <div className="item-t">{SESSION_LABEL[s.type]} · {s.attire === 'gi' ? 'Gi' : 'No-gi'}</div>
        <div className="item-s">{s.durationMin} min{s.rounds ? ` · ${plural(s.rounds, 'round')}` : ''}{s.intensity ? ` · intensity ${s.intensity}/5` : ''}</div>
        {s.techniques.length > 0 && <div className="item-s clamp-2">{s.techniques.map((t) => shownName(t.techniqueId)).join(', ')}</div>}
        {stuck.length > 0 && <div className="item-s clamp-2">Stuck in {stuck.join(', ')}</div>}
        {s.notes && <div className="small clamp-2" style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{s.notes.slice(0, 240)}</div>}
      </div>
      <IChevron className="chev" size={18} style={{ marginTop: 4 }} />
    </a>
  );
});

/** Measured block heights, so coming back to the journal finds the same scroll position before the rows are drawn. */
const blockHeights = new Map<string, number>();
const blockKey = (b: JournalBlock) => `${b.id}:${b.items.length}:${b.items[b.items.length - 1].id}`;

/** A run of rows that is only drawn while it is near the screen. Elsewhere an empty box keeps its place. */
const Rows = memo(function Rows({ block, first }: { block: JournalBlock; first: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(first || typeof IntersectionObserver === 'undefined');
  const key = blockKey(block);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => setNear(es[es.length - 1].isIntersecting), { root: document.getElementById('main'), rootMargin: '900px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  useLayoutEffect(() => { if (near && ref.current) blockHeights.set(key, ref.current.offsetHeight); });
  return (
    <div ref={ref} style={near ? undefined : { height: blockHeights.get(key) ?? estimateBlock(block) }}>
      {near && block.items.map((s) => <SessionRow key={s.id} s={s} />)}
    </div>
  );
});

function Month({ m: { month, count, minutes, rounds, blocks }, first }: { m: JournalMonth; first: boolean }) {
  const name = MONTH.format(new Date(month + '-01T12:00:00'));
  return (
    <section aria-label={name}>
      <div className="group-h">
        <h2>{name}</h2>
        <span className="fl-month-sum">{plural(count, 'session')} · {hours(minutes)}{rounds ? ` · ${plural(rounds, 'round')}` : ''}</span>
      </div>
      <div className="list">{blocks.map((b, n) => <Rows key={blockKey(b)} block={b} first={first && n === 0} />)}</div>
    </section>
  );
}

function Journal() {
  const sessions = useStoredSessions();
  const openLog = useUI((s) => s.openLog);
  const { q, type } = useStudy((st) => st.journal); // kept while a result is open
  const setFilter = (patch: { q?: string; type?: SessionType | 'all' }) => useStudy.setState({ journal: { q, type, ...patch } });
  const all = sessions ?? [];
  const types = useMemo(() => [...new Set(all.map((s) => s.type))], [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let i = 0, timer: ReturnType<typeof setTimeout>;
    const step = () => { const end = Math.min(all.length, i + 100); for (; i < end; i++) textOf(all[i]); if (i < all.length) timer = setTimeout(step, 16); };
    timer = setTimeout(step, 300);
    return () => clearTimeout(timer);
  }, [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const searching = q.trim() !== '';
  const list = useMemo(() => filterJournal(all, textOf, q, type), [sessions, type, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const months = useMemo(() => journalMonths(list), [list]);
  const filtering = type !== 'all' || searching;

  if (!sessions) return <RowsSkeleton />;
  if (sessions.length === 0) {
    return (
      <>
        <UndoNote place="session" />
        <Empty title="Your journal is empty" action={<button className="btn primary block" onClick={() => openLog()}><IPlus size={18} />Log your first session</button>}>
          A class takes two taps: the date and type are filled in for you. Add techniques and notes when you have a minute. Your review queue, progress and suggestions all build from what you log.
        </Empty>
      </>
    );
  }
  return (
    <>
      <UndoNote place="session" />
      <BackupReminder />
      <div className="stack tight">
        <div className="search">
          <ISearch size={20} />
          <input className="input" type="search" placeholder="Search notes and techniques" value={q} onChange={(e) => setFilter({ q: e.target.value })} aria-label="Search journal" enterKeyHint="search" />
        </div>
        {(types.length > 1 || type !== 'all') && (
          <div className="chips scroll" role="group" aria-label="Filter by session type">
            <Chip on={type === 'all'} onClick={() => setFilter({ type: 'all' })}>All · {sessions.length}</Chip>
            {types.map((t) => <Chip key={t} on={type === t} onClick={() => setFilter({ type: t })}>{SESSION_LABEL[t]}</Chip>)}
          </div>
        )}
        {filtering && list.length > 0 && <span className="fl-hint" role="status">{plural(list.length, 'session')} of {sessions.length} match</span>}
      </div>
      {list.length === 0 && <Empty title="No sessions match" action={<button className="btn" onClick={() => setFilter({ q: '', type: 'all' })}>Clear search and filter</button>}>Nothing in your journal matches that.</Empty>}
      {months.map((m, k) => <Month key={m.month} m={m} first={k === 0} />)}
    </>
  );
}

/** Long unbroken words (a pasted link, a held key) wrap instead of running off the page. */
const WRAP = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as const;

function SessionDetail({ id }: { id: string }) {
  const s = useLive(() => db.sessions.get(id).then((x) => x ?? null), [id]);
  const openLog = useUI((st) => st.openLog);
  const write = useSave();
  const [del, setDel] = useState(false);
  const [gone, setGone] = useState(false);
  if (s === undefined || (gone && s === null)) return <PageSkeleton />;
  if (s === null) return <div className="page"><Empty title="Session not found" action={<a className="btn" href={href('/train')} data-back>Back to the journal</a>} /></div>;
  return (
    <div className="page has-actionbar fl-fill">
      <PageHeader title={SESSION_LABEL[s.type]} back={{ label: 'Journal', onClick: () => back('/train') }}
        eyebrow={`${fmtDate(s.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${relDay(s.date)}`} />
      <div className="row wrap" style={{ gap: 6 }}><span className="tag">{s.attire === 'gi' ? 'Gi' : 'No-gi'}</span>{s.instructor && <span className="tag" style={WRAP}>{s.instructor}</span>}{s.tags.map((t) => <span key={t} className="tag" style={WRAP}>{t}</span>)}</div>
      <div className="fl-strip" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div><span className="k">Duration</span><span className="num">{s.durationMin}<small>MIN</small></span></div>
        <div><span className="k">Rounds</span><span className="num">{s.rounds}</span></div>
        <div><span className="k">Intensity</span><span className="num">{s.intensity || '–'}<small>/ 5</small></span></div>
        <div><span className="k">Felt</span><span className="num">{s.feel || '–'}<small>/ 5</small></span></div>
      </div>
      {(s.subsFor > 0 || s.subsAgainst > 0) && <p className="small muted">Submissions: {s.subsFor} for, {s.subsAgainst} against.</p>}
      {s.techniques.length > 0 && (
        <section className="stack tight">
          <div className="section-h"><h2>Techniques</h2></div>
          <div className="list">
            {s.techniques.map((t) => (
              <a key={t.techniqueId} className="item" href={href('/learn/t/' + t.techniqueId)} style={{ minHeight: 52 }}>
                <span className="grow item-t">{shownName(t.techniqueId)}</span>
                <span className={`tag${t.outcome === 'got-caught' ? ' red' : ''}`}>{OUTCOME_LABEL[t.outcome]}</span>
                <IChevron className="chev" size={18} />
              </a>
            ))}
          </div>
        </section>
      )}
      {!!s.positionOutcomes?.length && (
        <section className="stack tight"><div className="section-h"><h2>Held and escaped</h2></div>
          <div className="row wrap" style={{ gap: 6 }}>{s.positionOutcomes.map((o) => <span key={o.outcome + o.position} className={`tag${o.outcome === 'stuck' ? ' red' : ''}`}>{o.outcome === 'stuck' ? 'Stuck in' : 'Escaped from'} {POSITION_LABEL[o.position]}{o.count && o.count > 1 ? ` ×${o.count}` : ''}</span>)}</div>
        </section>
      )}
      {s.positions.length > 0 && <section className="stack tight"><div className="section-h"><h2>Positions worked</h2></div><div className="row wrap" style={{ gap: 6 }}>{s.positions.map((p) => <span key={p} className="tag">{POSITION_LABEL[p]}</span>)}</div></section>}
      {s.notes && <section className="stack tight"><div className="section-h"><h2>Notes</h2></div><p style={WRAP}>{s.notes}</p></section>}
      {s.wins && <section className="stack tight"><div className="section-h"><h2>Went well</h2></div><p style={WRAP}>{s.wins}</p></section>}
      {s.struggles && <section className="stack tight"><div className="section-h"><h2>Struggled with</h2></div><p style={WRAP}>{s.struggles}</p></section>}
      {s.techniques.length === 0 && !s.positionOutcomes?.length && !s.notes && !s.wins && !s.struggles && !s.problems?.length && !s.next && <p className="fl-hint">No techniques or notes on this one yet. Edit the session to add them.</p>}
      <SessionStudy s={s} />
      <ActionBar label="Session actions">
        <button className="btn ghost danger" onClick={() => setDel(true)} aria-label="Delete session"><ITrash size={18} />Delete</button>
        <button className="btn grow" onClick={() => openLog(undefined, s.id)}><IEdit size={18} />Edit session</button>
      </ActionBar>
      {del && <Confirm title="Delete this session?" body="It is removed from the journal and the analytics. Technique progress already recorded stays as it is. You can undo this in the journal straight afterwards." confirm="Delete" danger onClose={() => setDel(false)} onConfirm={async () => {
        setGone(true);
        if (!(await write(() => deleteSession(s.id)))) { setGone(false); return; }
        offerUndo('session', { text: `Session deleted: ${SESSION_LABEL[s.type].toLowerCase()}, ${fmtDate(s.date)}.`, done: 'Session restored', putBack: () => restoreSession(s) });
        back('/train');
      }} />}
    </div>
  );
}

/** The review in progress, or null when there is none or it was left for hours. */
const useReviewRun = () => { const r = useStudy((st) => st.review); return isLive(r, Date.now()) && reviewCard(r) ? r : null; };
const useQuizRun = () => { const r = useStudy((st) => st.quiz); return isLive(r, Date.now()) ? r : null; };

function Review({ profile, now: clock }: { profile: Profile; now: Date }) {
  const stored = useStoredProgress();
  const reviews = useStoredReviews();
  const sessions = useStoredSessions();
  // taken again whenever something is stored, so what was done a minute ago is not in the future
  const now = useMemo(() => new Date(), [clock, stored, reviews, sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const progress = stored ?? [];
  const toast = useToast();
  const write = useSave();
  const openLog = useUI((s) => s.openLog);
  const run = useReviewRun();
  const [tally, setTally] = useState<{ done: number; good: number } | null>(null);
  const busy = useRef(false);
  const due = useMemo(() => dueForReview(progress, TECHNIQUES, suggestGate(profile.rank, CURRICULUM), now), [stored, profile.rank, now]); // eslint-disable-line react-hooks/exhaustive-deps
  // due, in the library, but not something the app puts in front of a youth belt by itself
  const leftOut = useMemo(() => (isYouth(profile.rank) ? dueQueue(progress, now).filter((p) => techniqueById(p.techniqueId)).length - due.length : 0), [stored, due, profile.rank, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const ret = useMemo(() => retention(reviews ?? [], now, 30), [reviews, now]);
  const away = useMemo(() => daysAway(sessions ?? [], reviews ?? [], now), [sessions, reviews, now]);
  const tracked = progress.filter((p) => p.state !== 'unseen').length;

  // the queue is frozen when the review starts, so it does not reshuffle as cards are graded
  const start = (count: number) => { setTally(null); useStudy.setState({ review: startReview(due.slice(0, count).map((p) => p.techniqueId), Date.now()) }); toTop(); };
  const stop = () => { if (run) setTally({ done: run.done, good: run.good }); useStudy.setState({ review: null }); };

  const id = reviewCard(run);
  const t = id ? techniqueById(id) : undefined;
  // a queued id with no record (removed from the library) must not leave the page stuck
  useEffect(() => { if (run && !t) useStudy.setState({ review: null }); }, [run, t]);

  if (!stored || !reviews || !sessions) return <RowsSkeleton />;
  if (tracked === 0) {
    return (
      <Empty title="Nothing to review yet">
        <p>Review brings a technique back just before you would forget it. Cards get here in two ways:</p>
        <ol className="fl-steps-how">
          <li><span><b>Rate a technique.</b> Open one in the library and mark it Introduced or better.</span></li>
          <li><span><b>Or log it.</b> Add the technique to a session in your journal.</span></li>
          <li><span><b>Then it comes due.</b> Recall it here, grade yourself, and the next date moves out or in.</span></li>
        </ol>
        <div className="fl-actions">
          <a className="btn primary" href={href('/learn')}>Open the library</a>
          <button className="btn ghost" onClick={() => openLog()}>Log a session</button>
        </div>
      </Empty>
    );
  }

  if (run && t && id) {
    const { i, queue, shown } = run;
    const p = progress.find((x) => x.techniqueId === id);
    const nextFor = (g: ReviewGrade) => { if (!p) return ''; const d = review(p, g, new Date(), 'recall').progress.due; return d ? relDay(d) : ''; };
    const grade = async (g: ReviewGrade) => {
      const next = gradeCard(run, id, g, Date.now());
      if (!next || busy.current) return; // a second tap on a card that is already being graded
      busy.current = true;
      const ok = await write(() => gradeReview(id, g, 'recall'));
      busy.current = false;
      if (!ok || useStudy.getState().review !== run) return; // not saved: stay on the card
      if (reviewCard(next)) useStudy.setState({ review: next });
      else { setTally({ done: next.done, good: next.good }); useStudy.setState({ review: null }); } // last card: the tabs come back with the summary
      toTop();
      if (g === 'again') toast('Back tomorrow');
    };
    return (
      <>
        <div className="stack tight">
          <div className="row between">
            <span className="label">Review · card {i + 1} of {queue.length}</span>
            <button className="linkish row" style={{ minHeight: 44, gap: 6 }} onClick={stop}><IClose size={14} />End review</button>
          </div>
          <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={i}><i style={{ width: `${(i / queue.length) * 100}%` }} /></div>
        </div>
        <div className={`fl-card focus${shown ? '' : ' fl-grow'}`}>
          <span className="label">{shown ? 'Compare with what you recalled' : 'Recall it before you look'}</span>
          <h2 className="display">{sentenceCase(t.name)}</h2>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="tag">{POSITION_LABEL[t.position]}</span>
            {p && <span className="tag"><Pip state={p.state} />&nbsp;{PROFICIENCY_LABEL[p.state]}</span>}
            <span className="tag draft">Draft</span>
          </div>
          {!shown ? (
            <>
              <p className="muted">Run it in your head: the grips, the key detail, how it finishes. Then show the answer.</p>
              <p className="fl-hint">Grading yourself honestly is the point. A card you blank on simply comes back tomorrow.</p>
            </>
          ) : (
            <>
              <div className="prose small"><ol>{t.steps.map((st, k) => <li key={k}><span>{st}</span></li>)}</ol></div>
              {t.keyDetails[0] && <div className="note"><div><b>Key detail.</b> {t.keyDetails[0]}</div></div>}
              <div className="row wrap" style={{ alignItems: 'center' }}>
                <a className="btn sm ghost" href={href('/learn/t/' + t.id)}>{demoForTechnique(t.id) ? <><ILab size={16} />Record and 3D</> : 'Full record'}</a>
                <span className="fl-hint">Back returns to this card.</span>
              </div>
            </>
          )}
        </div>
        <ActionBar label={shown ? 'How well did you recall it' : 'Review'}>
          {!shown ? (
            <button className="btn primary block" style={{ minHeight: 56 }} onClick={() => useStudy.setState({ review: showAnswer(run, Date.now()) })}>Show the answer</button>
          ) : (
            <div className="stack tight" style={{ width: '100%' }}>
              <span className="label">How well did you recall it</span>
              <div className="fl-grades">
                {GRADES.map(({ g, label, hint }) => (
                  <button key={g} type="button" className={g} onClick={() => grade(g)}>
                    <span className="fl-grade-h"><b>{label}</b><i>{nextFor(g)}</i></span>
                    <span>{hint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </ActionBar>
      </>
    );
  }

  const finished = tally !== null && tally.done > 0;
  const batch = reviewBatch(due.length, away);
  const next = progress.filter((p) => p.due && p.state !== 'unseen' && new Date(p.due) > now).sort((a, b) => a.due!.localeCompare(b.due!))[0];
  return (
    <div className="stack">
      {finished && (
        <div className="note" role="status"><ICheck size={18} style={{ flex: 'none', color: 'var(--ok)', marginTop: 1 }} /><div><b>{plural(tally.done, 'card')} reviewed.</b> {tally.good} recalled cleanly{tally.done - tally.good > 0 ? `, ${tally.done - tally.good} coming back sooner` : ''}.</div></div>
      )}
      {due.length > 0 ? (
        <div className="panel tick stack">
          <div className="row between" style={{ alignItems: 'flex-end' }}>
            <div><span className="label">Due now</span><div className="num fl-hero-num">{due.length}<small> card{due.length === 1 ? '' : 's'}</small></div></div>
            <span className="fl-hint" style={{ textAlign: 'right', paddingBottom: 6 }}>One at a time.<br />Recall, check, grade.</span>
          </div>
          {batch < due.length && <p className="small muted">{away >= REVIEW_BREAK_DAYS ? `It has been ${away} days, so start small. ` : ''}The {batch} most overdue come first. The rest keep: nothing is lost by doing them another day.</p>}
          <button className="btn primary block" onClick={() => start(batch)}>{finished ? 'Keep going' : 'Start review'}{batch < due.length ? ` · ${batch} cards` : ''}</button>
          {batch < due.length && <button className="btn ghost block" onClick={() => start(due.length)}>Do all {due.length}</button>}
          <div className="stack tight">
            <span className="label">Up first</span>
            <ul className="stack tight">{due.slice(0, 4).map((d) => <li key={d.techniqueId} className="row small" style={{ gap: 8 }}><Pip state={d.state} /><span className="grow">{shownName(d.techniqueId)}</span><span className="dim tiny">{PROFICIENCY_LABEL[d.state]}</span></li>)}</ul>
            {due.length > 4 && <span className="fl-hint">and {due.length - 4} more</span>}
          </div>
        </div>
      ) : (
        <div className="panel tick stack tight">
          <span className="label">Review</span>
          <h2 className="display d-md">All caught up</h2>
          <p className="muted small">Nothing is due right now.{next?.due ? ` Next: ${shownName(next.techniqueId)}, ${relDay(next.due).toLowerCase()}.` : ''}</p>
          <a className="btn" href={href('/train/quiz')} style={{ alignSelf: 'flex-start' }}><IQuiz size={18} />Take a quiz instead</a>
        </div>
      )}
      {leftOut > 0 && <p className="fl-hint">{plural(leftOut, 'due technique')} left out of this queue. {YOUTH_NOTE} You can still read {leftOut === 1 ? 'it' : 'them'} in the library.</p>}
      <div className="fl-strip" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div><span className="k">On a schedule</span><span className="num">{tracked}</span><span className="n">technique{tracked === 1 ? '' : 's'}</span></div>
        <div><span className="k">30-day recall</span><span className="num">{ret.rate === null ? '–' : Math.round(ret.rate * 100)}{ret.rate !== null && <small>%</small>}</span><span className="n">{ret.n ? `n = ${plural(ret.n, 'review')}` : 'no reviews yet'}</span></div>
      </div>
      <p className="fl-hint">Cards arrive when you rate a technique Introduced or better in the <a href={href('/learn')} style={{ textDecoration: 'underline', color: 'var(--text-2)' }}>library</a>, or log it in a session.</p>
    </div>
  );
}

function Quiz({ profile }: { profile: Profile }) {
  const stored = useStoredProgress();
  const write = useSave();
  const run = useQuizRun();
  const [len, setLen] = useState(8);
  const [scope, setScope] = useState<'known' | 'all'>('known');
  const [tooFew, setTooFew] = useState(false);
  // 'facts' is the record quiz; the others are the study exercises, drawn from the whole library
  const [kind, setKind] = useState<'facts' | 'mixed' | LearnKind>('facts');
  const library = useMemo(() => TECHNIQUES.filter(suggestGate(profile.rank, CURRICULUM)), [profile.rank]);
  const known = useMemo(() => { const ok = new Set(library.map((t) => t.id)); return new Set((stored ?? []).filter((p) => p.state !== 'unseen' && ok.has(p.techniqueId)).map((p) => p.techniqueId)); }, [stored, library]);
  const enoughKnown = known.size >= 4;

  const start = () => {
    const pool = scope === 'known' && enoughKnown ? library.filter((t) => known.has(t.id)) : library;
    const rng = seededRng(Date.now() % 2147483647);
    const built: QuizQuestion[] = kind === 'facts' ? buildQuiz(pool, stored ?? [], new Date(), len, rng)
      : (learnQuiz({ techniques: TECHNIQUES, rank: profile.rank, curriculum: CURRICULUM, count: len, rng, kinds: kind === 'mixed' ? LEARN_KINDS : [kind] }) as unknown as QuizQuestion[]);
    setTooFew(built.length === 0);
    useStudy.setState({ quiz: built.length ? startQuiz(built, [...known], Date.now()) : null });
    toTop();
  };
  const quit = () => { setTooFew(false); useStudy.setState({ quiz: null }); };

  if (!stored) return <RowsSkeleton />;
  if (tooFew) return <Empty title="Not enough material for a quiz" action={<button className="btn" onClick={quit}>Back</button>}>Try the whole library.</Empty>;
  if (!run) {
    return (
      <div className="stack">
        <div className="panel tick stack">
          <div className="stack tight">
            <h2 className="display d-md">Quiz yourself</h2>
            <p className="muted small">Multiple choice from the technique records: key details, starting positions, common mistakes, what comes next.</p>
          </div>
          <div className="field"><span className="field-l">Questions</span><Seg label="Number of questions" value={String(len)} onChange={(v) => setLen(Number(v))} options={[5, 8, 12].map((n) => ({ value: String(n), label: String(n) }))} /></div>
          <label className="field"><span>About</span>
            <select className="select" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="facts">Key facts</option>
              {LEARN_KINDS.map((k) => <option key={k} value={k}>{LEARN_KIND_LABEL[k]}</option>)}
              <option value="mixed">A mix of positions, reactions, grips and mistakes</option>
            </select>
          </label>
          {kind === 'facts' && <div className="field"><span className="field-l">From</span>
            <Seg label="Question pool" value={scope === 'known' && enoughKnown ? 'known' : 'all'} onChange={(v) => setScope(v as 'known' | 'all')} options={[{ value: 'known', label: enoughKnown ? `My techniques · ${known.size}` : 'My techniques' }, { value: 'all', label: `Library · ${library.length}` }]} />
            {!enoughKnown && <p className="fl-hint">Track at least four techniques to quiz only on your own. Until then questions come from the whole library.</p>}
          </div>}
          <button className="btn primary block" onClick={start}><IQuiz size={20} />Start quiz</button>
        </div>
        <p className="fl-hint">Self-study recall practice. Questions quote draft technique records that have not been instructor reviewed. The first answer on a technique you track adjusts its review date.{isYouth(profile.rank) ? ` ${YOUTH_NOTE}` : ''}</p>
      </div>
    );
  }
  const { questions: qs, i, picks, graded } = run;
  if (i >= qs.length) {
    const missed = qs.map((q, k) => ({ q, k })).filter(({ q, k }) => picks[k] !== q.answerIndex);
    const score = qs.length - missed.length;
    const requeued = Object.values(graded).filter((g) => g === 'again').length;
    return (
      <>
        <div className="row between">
          <span className="label">Quiz · finished</span>
          <button className="linkish row" style={{ minHeight: 44, gap: 6 }} onClick={quit}><IClose size={14} />Close</button>
        </div>
        <div className="fl-card">
          <span className="label">You recalled</span>
          <div className="num fl-result-num">{score}<small> of {qs.length}</small></div>
          <p className="small muted">This is self-study recall practice on draft technique records. It is not a test result and it says nothing about rank.</p>
          {requeued > 0 && <p className="small muted">{requeued === 1 ? '1 technique you track is' : `${requeued} techniques you track are`} back in your review queue for tomorrow.</p>}
        </div>
        {missed.length > 0 && (
          <section className="stack tight">
            <div className="section-h"><h2>Worth another look<span className="count"> {missed.length}</span></h2></div>
            <div className="list">
              {missed.map(({ q, k }) => (
                <a key={k} className="item" href={href('/learn/t/' + q.techniqueId)}>
                  <div className="grow"><div className="item-t">{shownName(q.techniqueId)}</div><div className="item-s clamp-2">{withShownNames(q.prompt)} Answer: {withShownNames(q.options[q.answerIndex])}</div></div>
                  <IChevron className="chev" size={18} />
                </a>
              ))}
            </div>
          </section>
        )}
        <ActionBar label="After the quiz">
          <a className="btn ghost" href={href('/train/review')} onClick={quit}>Review queue</a>
          <button className="btn primary grow" onClick={start}><IReplay size={18} />Another quiz</button>
        </ActionBar>
      </>
    );
  }
  const q = qs[i];
  const picked = picks[i] ?? null;
  const answer = async (k: number) => {
    const res = answerQuiz(useStudy.getState().quiz, k, Date.now());
    if (!res) return;
    useStudy.setState({ quiz: res.run });
    const g = res.grade;
    if (g && !(await write(() => gradeReview(g.techniqueId, g.grade, 'quiz')))) {
      // not stored, so the result must not claim it was
      useStudy.setState((st) => { if (!st.quiz) return st; const { [g.techniqueId]: _drop, ...rest } = st.quiz.graded; return { quiz: { ...st.quiz, graded: rest } }; });
    }
  };
  return (
    <>
      <div className="stack tight">
        <div className="row between">
          <span className="label">Quiz · question {i + 1} of {qs.length}</span>
          <button className="linkish row" style={{ minHeight: 44, gap: 6 }} onClick={quit}><IClose size={14} />Quit</button>
        </div>
        <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={i}><i style={{ width: `${(i / qs.length) * 100}%` }} /></div>
      </div>
      <h2 className="fl-q">{withShownNames(q.prompt)}</h2>
      <div className="fl-opts" role="radiogroup" aria-label="Answers" onKeyDown={(e) => arrowKeys(e, 'radio', false)}>
        {q.options.map((o, k) => {
          const isAns = k === q.answerIndex;
          const state = picked === null ? '' : isAns ? 'ok' : k === picked ? 'bad' : 'off';
          return (
            <button key={k} type="button" role="radio" aria-checked={picked === k} disabled={picked !== null} onClick={() => answer(k)} className={`fl-opt ${state}`}>
              <span className="k">{'ABCD'[k]}</span><span className="grow">{withShownNames(o)}</span>
              {state === 'ok' && <ICheck size={18} style={{ color: 'var(--ok)' }} />}{state === 'bad' && <IClose size={18} style={{ color: 'var(--red)' }} />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className={`note${picked === q.answerIndex ? '' : ' red'}`} role="status"><div><b>{picked === q.answerIndex ? 'Correct.' : 'Not quite.'}</b> {withShownNames(q.explain)} <a className="linkish" href={href('/learn/t/' + q.techniqueId)}>Open the record</a></div></div>
      )}
      <ActionBar label="Quiz">
        {picked === null
          ? <span className="fl-bar-note">Choose an answer. Draft record, not instructor reviewed.</span>
          : <button className="btn primary block" style={{ minHeight: 52 }} onClick={() => { useStudy.setState({ quiz: nextQuestion(run, Date.now()) }); toTop(); }}>{i + 1 === qs.length ? 'See result' : 'Next question'}</button>}
      </ActionBar>
    </>
  );
}

export function Train({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const profile = useProfile();
  const progress = useStoredProgress();
  const openLog = useUI((s) => s.openLog);
  const now = useNow();
  const reviewing = useReviewRun() !== null;
  const quizzing = useQuizRun() !== null;
  const sub = parts[1];
  const due = useMemo(() => (profile && progress ? dueForReview(progress, TECHNIQUES, suggestGate(profile.rank, CURRICULUM), now).length : 0), [progress, profile, now]);
  const tab: Tab = sub === 'review' ? 'review' : sub === 'quiz' ? 'quiz' : sub === 'notes' ? 'notes' : 'journal';

  // deep link used by coach suggestions
  useEffect(() => { if (sub === 'log') { openLog(); nav('/train', true); } }, [sub, openLog]);

  if (sub === 's' && parts[2]) return <SessionDetail id={parts[2]} />;
  if (sub === 'collections' && parts[2]) return <CollectionScreen id={parts[2]} />;
  // focus: a review or quiz in progress takes the whole page; the header and tabs come back when it ends
  const focus = (tab === 'review' && reviewing) || (tab === 'quiz' && quizzing);
  return (
    <div className={`page${focus ? ' has-actionbar fl-fill' : ''}`}>
      {!focus && <PageHeader title="Journal" actions={<a className="btn sm" href={href('/compete/timer')}><ITimer size={16} />Round timer</a>} />}
      {!focus && <Tabs id="train" className="st-tabs" label="Train sections" value={tab} onChange={(v) => nav(TAB_ROUTE[v])} options={[{ value: 'journal', label: 'Journal' }, { value: 'review', label: `Review${due ? ` · ${due}` : ''}` }, { value: 'quiz', label: 'Quiz' }, { value: 'notes', label: 'Notes' }]} />}
      <div className="fl-panel" {...(focus ? {} : tabPanel('train', tab))}>
        {tab === 'journal' && <Journal />}
        {tab === 'review' && (profile ? <Review profile={profile} now={now} /> : <RowsSkeleton />)}
        {tab === 'quiz' && (profile ? <Quiz profile={profile} /> : <RowsSkeleton />)}
        {tab === 'notes' && <NotesTab ask={query.get('add') === 'question'} onAsked={() => nav('/train/notes', true)} />}
      </div>
    </div>
  );
}
