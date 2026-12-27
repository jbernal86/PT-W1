// TRAIN: journal, review queue (spaced repetition) and quiz.
import { useEffect, useMemo, useState } from 'react';
import { db, useLive, useProgress, useReviews, useSessions } from '../data/db';
import { deleteSession, gradeReview } from '../data/actions';
import { OUTCOME_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, SESSION_LABEL, type ReviewGrade, type Session, type SessionType } from '../data/types';
import { TECHNIQUES, techniqueById, techniqueName } from '../data/techniques';
import { demoForTechnique } from '../demos';
import { dueQueue, retention, review } from '../logic/srs';
import { buildQuiz, seededRng, type QuizQuestion } from '../logic/quiz';
import { back, href, nav } from '../app/router';
import { useUI } from '../app/store';
import { ActionBar, Chip, Confirm, Empty, PageHeader, Pip, Seg, fmtDate, relDay, useToast } from '../ui/kit';
import { ICheck, IChevron, IClose, IEdit, ILab, IPlus, IQuiz, IReplay, ISearch, ITimer, ITrash } from '../ui/icons';
import '../styles/flows.css';

const GRADES: { g: ReviewGrade; label: string; hint: string }[] = [
  { g: 'again', label: 'Blank', hint: 'Could not recall it' },
  { g: 'hard', label: 'Shaky', hint: 'Got it with effort' },
  { g: 'good', label: 'Solid', hint: 'Recalled it cleanly' },
  { g: 'easy', label: 'Automatic', hint: 'No thought needed' },
];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hours = (min: number) => `${Math.round(min / 6) / 10} h`;

function Tabs({ tab, due }: { tab: string; due: number }) {
  const tabs = [{ id: 'journal', label: 'Journal', to: '/train' }, { id: 'review', label: `Review${due ? ` · ${due}` : ''}`, to: '/train/review' }, { id: 'quiz', label: 'Quiz', to: '/train/quiz' }];
  return (
    <div className="seg" role="tablist" aria-label="Train sections">
      {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} aria-pressed={tab === t.id} onClick={() => nav(t.to)}>{t.label}</button>)}
    </div>
  );
}

function SessionRow({ s }: { s: Session }) {
  return (
    <a className="item fl-sess" href={href('/train/s/' + s.id)}>
      <div className="fl-sess-d">
        <span className="num">{new Date(s.date).getDate()}</span>
        <span className="label">{fmtDate(s.date, { weekday: 'short' })}</span>
      </div>
      <div className="grow">
        <div className="item-t">{SESSION_LABEL[s.type]} · {s.attire === 'gi' ? 'Gi' : 'No-gi'}</div>
        <div className="item-s">{s.durationMin} min{s.rounds ? ` · ${plural(s.rounds, 'round')}` : ''} · intensity {s.intensity}/5</div>
        {s.techniques.length > 0 && <div className="item-s clamp-2">{s.techniques.map((t) => techniqueName(t.techniqueId)).join(', ')}</div>}
        {s.notes && <div className="small clamp-2" style={{ marginTop: 4 }}>{s.notes}</div>}
      </div>
      <IChevron className="chev" size={18} style={{ marginTop: 4 }} />
    </a>
  );
}

function Journal() {
  const sessions = useSessions();
  const openLog = useUI((s) => s.openLog);
  const [type, setType] = useState<SessionType | 'all'>('all');
  const [q, setQ] = useState('');
  const types = useMemo(() => [...new Set(sessions.map((s) => s.type))], [sessions]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sessions.filter((s) => (type === 'all' || s.type === type) && (!needle || [SESSION_LABEL[s.type], s.notes, s.wins, s.struggles, s.instructor, ...s.tags, ...s.techniques.map((t) => techniqueName(t.techniqueId))].join(' ').toLowerCase().includes(needle)));
  }, [sessions, type, q]);
  const months = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of list) { const k = s.date.slice(0, 7); m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m.entries()];
  }, [list]);
  const filtering = type !== 'all' || q.trim() !== '';

  if (sessions.length === 0) {
    return (
      <Empty title="Your journal is empty" action={<button className="btn primary block" onClick={() => openLog()}><IPlus size={18} />Log your first session</button>}>
        A class takes two taps: the date and type are filled in for you. Add techniques and notes when you have a minute. Your review queue, progress and suggestions all build from what you log.
      </Empty>
    );
  }
  return (
    <>
      <div className="stack tight">
        <div className="search">
          <ISearch size={20} />
          <input className="input" type="search" placeholder="Search notes and techniques" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search journal" enterKeyHint="search" />
        </div>
        {types.length > 1 && (
          <div className="chips scroll" role="group" aria-label="Filter by session type">
            <Chip on={type === 'all'} onClick={() => setType('all')}>All · {sessions.length}</Chip>
            {types.map((t) => <Chip key={t} on={type === t} onClick={() => setType(t)}>{SESSION_LABEL[t]}</Chip>)}
          </div>
        )}
        {filtering && list.length > 0 && <span className="fl-hint" role="status">{plural(list.length, 'session')} of {sessions.length} match</span>}
      </div>
      {list.length === 0 && <Empty title="No sessions match" action={<button className="btn" onClick={() => { setQ(''); setType('all'); }}>Clear search and filter</button>}>Nothing in your journal matches that.</Empty>}
      {months.map(([k, items]) => {
        const rounds = items.reduce((a, s) => a + s.rounds, 0);
        return (
          <section key={k} aria-label={fmtDate(k + '-01T12:00:00', { month: 'long', year: 'numeric' })}>
            <div className="group-h">
              <h2>{fmtDate(k + '-01T12:00:00', { month: 'long', year: 'numeric' })}</h2>
              <span className="fl-month-sum">{plural(items.length, 'session')} · {hours(items.reduce((a, s) => a + s.durationMin, 0))}{rounds ? ` · ${plural(rounds, 'round')}` : ''}</span>
            </div>
            <div className="list">{items.map((s) => <SessionRow key={s.id} s={s} />)}</div>
          </section>
        );
      })}
    </>
  );
}

function SessionDetail({ id }: { id: string }) {
  const s = useLive(() => db.sessions.get(id).then((x) => x ?? null), [id]);
  const openLog = useUI((st) => st.openLog);
  const toast = useToast();
  const [del, setDel] = useState(false);
  if (s === undefined) return null;
  if (s === null) return <div className="page"><Empty title="Session not found" action={<a className="btn" href={href('/train')}>Back to the journal</a>} /></div>;
  return (
    <div className="page has-actionbar fl-fill">
      <PageHeader title={SESSION_LABEL[s.type]} back={{ label: 'Journal', onClick: () => back('/train') }}
        eyebrow={`${fmtDate(s.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${relDay(s.date)}`} />
      <div className="row wrap" style={{ gap: 6 }}><span className="tag">{s.attire === 'gi' ? 'Gi' : 'No-gi'}</span>{s.instructor && <span className="tag">{s.instructor}</span>}{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
      <div className="fl-strip" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div><span className="k">Duration</span><span className="num">{s.durationMin}<small>MIN</small></span></div>
        <div><span className="k">Rounds</span><span className="num">{s.rounds}</span></div>
        <div><span className="k">Intensity</span><span className="num">{s.intensity}<small>/ 5</small></span></div>
        <div><span className="k">Felt</span><span className="num">{s.feel}<small>/ 5</small></span></div>
      </div>
      {(s.subsFor > 0 || s.subsAgainst > 0) && <p className="small muted">Submissions: {s.subsFor} for, {s.subsAgainst} against.</p>}
      {s.techniques.length > 0 && (
        <section className="stack tight">
          <div className="section-h"><h2>Techniques</h2></div>
          <div className="list">
            {s.techniques.map((t) => (
              <a key={t.techniqueId} className="item" href={href('/learn/t/' + t.techniqueId)} style={{ minHeight: 52 }}>
                <span className="grow item-t">{techniqueName(t.techniqueId)}</span>
                <span className={`tag${t.outcome === 'got-caught' ? ' red' : ''}`}>{OUTCOME_LABEL[t.outcome]}</span>
                <IChevron className="chev" size={18} />
              </a>
            ))}
          </div>
        </section>
      )}
      {s.positions.length > 0 && <section className="stack tight"><div className="section-h"><h2>Positions worked</h2></div><div className="row wrap" style={{ gap: 6 }}>{s.positions.map((p) => <span key={p} className="tag">{POSITION_LABEL[p]}</span>)}</div></section>}
      {s.notes && <section className="stack tight"><div className="section-h"><h2>Notes</h2></div><p style={{ whiteSpace: 'pre-wrap' }}>{s.notes}</p></section>}
      {s.wins && <section className="stack tight"><div className="section-h"><h2>Went well</h2></div><p>{s.wins}</p></section>}
      {s.struggles && <section className="stack tight"><div className="section-h"><h2>Struggled with</h2></div><p>{s.struggles}</p></section>}
      {s.techniques.length === 0 && !s.notes && !s.wins && !s.struggles && <p className="fl-hint">No techniques or notes on this one yet. Edit the session to add them.</p>}
      <ActionBar label="Session actions">
        <button className="btn ghost danger" onClick={() => setDel(true)} aria-label="Delete session"><ITrash size={18} />Delete</button>
        <button className="btn grow" onClick={() => openLog(undefined, s.id)}><IEdit size={18} />Edit session</button>
      </ActionBar>
      {del && <Confirm title="Delete this session?" body="It is removed from the journal and the analytics. Technique progress already recorded stays as it is." confirm="Delete" danger onClose={() => setDel(false)} onConfirm={async () => { await deleteSession(s.id); toast('Session deleted'); nav('/train', true); }} />}
    </div>
  );
}

type FocusProps = { focus: boolean; setFocus: (on: boolean) => void };

function Review({ focus, setFocus }: FocusProps) {
  const progress = useProgress();
  const reviews = useReviews();
  const toast = useToast();
  const openLog = useUI((s) => s.openLog);
  const now = useMemo(() => new Date(), []);
  const [queue, setQueue] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState<{ done: number; good: number } | null>(null);
  const due = useMemo(() => dueQueue(progress, now), [progress, now]);
  const ret = useMemo(() => retention(reviews, now, 30), [reviews, now]);
  const tracked = progress.filter((p) => p.state !== 'unseen').length;

  // freeze the queue when the session starts so it does not reshuffle as cards are graded
  const start = () => { setQueue(due.map((d) => d.techniqueId)); setI(0); setShown(false); setTally({ done: 0, good: 0 }); setFocus(true); };
  const stop = () => { setFocus(false); setShown(false); };

  const id = focus ? queue[i] : undefined;
  const t = id ? techniqueById(id) : undefined;
  // a queued id with no record (removed from the library) must not leave the page stuck in focus mode
  useEffect(() => { if (focus && !t) setFocus(false); }, [focus, t, setFocus]);

  if (tracked === 0) {
    return (
      <div className="empty">
        <div className="ticks" style={{ width: 64 }} />
        <h3>Nothing to review yet</h3>
        <p className="muted small">Review brings a technique back just before you would forget it. Cards get here in two ways:</p>
        <ol className="fl-steps-how">
          <li><span><b>Rate a technique.</b> Open one in the library and mark it Introduced or better.</span></li>
          <li><span><b>Or log it.</b> Add the technique to a session in your journal.</span></li>
          <li><span><b>Then it comes due.</b> Recall it here, grade yourself, and the next date moves out or in.</span></li>
        </ol>
        <div className="fl-actions">
          <a className="btn primary" href={href('/learn')}>Open the library</a>
          <button className="btn ghost" onClick={() => openLog()}>Log a session</button>
        </div>
      </div>
    );
  }


  if (focus && t && id) {
    const p = progress.find((x) => x.techniqueId === id);
    const nextFor = (g: ReviewGrade) => { if (!p) return ''; const d = review(p, g, new Date(), 'recall').progress.due; return d ? relDay(d) : ''; };
    const grade = async (g: ReviewGrade) => {
      await gradeReview(id, g, 'recall');
      setTally((c) => ({ done: (c?.done ?? 0) + 1, good: (c?.good ?? 0) + (g === 'good' || g === 'easy' ? 1 : 0) }));
      setShown(false); setI(i + 1);
      if (i + 1 >= queue.length) setFocus(false); // last card: the header and tabs come back with the summary
      document.getElementById('main')?.scrollTo({ top: 0 });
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
          <span className="label red">{shown ? 'Compare with what you recalled' : 'Recall it before you look'}</span>
          <h2 className="display">{t.name}</h2>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="tag">{POSITION_LABEL[t.position]}</span>
            {p && <span className="tag"><Pip state={p.state} />&nbsp;{PROFICIENCY_LABEL[p.state]}</span>}
            <span className="tag draft">Draft</span>
          </div>
          {!shown ? (
            <>
              <p className="muted">Run it in your head: the grips, the key detail, how it finishes. Then show the answer.</p>
              <p className="fl-hint" style={{ marginTop: 'auto' }}>Grading yourself honestly is the point. A card you blank on simply comes back tomorrow.</p>
            </>
          ) : (
            <>
              <div className="prose small"><ol>{t.steps.map((st, k) => <li key={k}><span>{st}</span></li>)}</ol></div>
              {t.keyDetails[0] && <div className="note"><div><b>Key detail.</b> {t.keyDetails[0]}</div></div>}
              <div className="row wrap">
                <a className="btn sm ghost" href={href('/learn/t/' + t.id)}>{demoForTechnique(t.id) ? <><ILab size={16} />Record and 3D</> : 'Full record'}</a>
              </div>
            </>
          )}
        </div>
        <ActionBar label={shown ? 'How well did you recall it' : 'Review'}>
          {!shown ? (
            <button className="btn primary block" style={{ minHeight: 56 }} onClick={() => setShown(true)}>Show the answer</button>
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
          <button className="btn primary block" onClick={start}>{finished ? 'Keep going' : 'Start review'}</button>
          <div className="stack tight">
            <span className="label">Up first</span>
            <ul className="stack tight">{due.slice(0, 4).map((d) => <li key={d.techniqueId} className="row small" style={{ gap: 8 }}><Pip state={d.state} /><span className="grow">{techniqueName(d.techniqueId)}</span><span className="dim tiny">{PROFICIENCY_LABEL[d.state]}</span></li>)}</ul>
            {due.length > 4 && <span className="fl-hint">and {due.length - 4} more</span>}
          </div>
        </div>
      ) : (
        <div className="panel tick stack tight">
          <span className="label">Review</span>
          <h2 className="display d-md">All caught up</h2>
          <p className="muted small">Nothing is due right now.{next?.due ? ` Next: ${techniqueName(next.techniqueId)}, ${relDay(next.due).toLowerCase()}.` : ''}</p>
          <a className="btn" href={href('/train/quiz')} style={{ alignSelf: 'flex-start' }}><IQuiz size={18} />Take a quiz instead</a>
        </div>
      )}
      <div className="fl-strip" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div><span className="k">On a schedule</span><span className="num">{tracked}</span><span className="n">technique{tracked === 1 ? '' : 's'}</span></div>
        <div><span className="k">30-day recall</span><span className="num">{ret.rate === null ? '–' : Math.round(ret.rate * 100)}{ret.rate !== null && <small>%</small>}</span><span className="n">{ret.n ? `n = ${plural(ret.n, 'review')}` : 'no reviews yet'}</span></div>
      </div>
      <p className="fl-hint">Cards arrive when you rate a technique Introduced or better in the <a href={href('/learn')} style={{ textDecoration: 'underline', color: 'var(--text-2)' }}>library</a>, or log it in a session.</p>
    </div>
  );
}

function Quiz({ focus, setFocus }: FocusProps) {
  const progress = useProgress();
  const [qs, setQs] = useState<QuizQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [len, setLen] = useState(8);
  const [scope, setScope] = useState<'known' | 'all'>('known');
  const known = useMemo(() => new Set(progress.filter((p) => p.state !== 'unseen').map((p) => p.techniqueId)), [progress]);
  const enoughKnown = known.size >= 4;
  const picked = picks[i] ?? null;

  const start = () => {
    const pool = scope === 'known' && enoughKnown ? TECHNIQUES.filter((t) => known.has(t.id)) : TECHNIQUES;
    const built = buildQuiz(pool, progress, new Date(), len, seededRng(Date.now() % 2147483647));
    setQs(built); setI(0); setPicks([]); setFocus(built.length > 0);
  };
  const quit = () => { setQs(null); setFocus(false); };
  useEffect(() => { if (!focus && qs && qs.length > 0) setQs(null); }, [focus, qs]);

  if (!qs) {
    return (
      <div className="stack">
        <div className="panel tick stack">
          <div className="stack tight">
            <h2 className="display d-md">Quiz yourself</h2>
            <p className="muted small">Multiple choice from the technique records: key details, starting positions, common mistakes, what comes next.</p>
          </div>
          <div className="field"><span className="field-l">Questions</span><Seg label="Number of questions" value={String(len)} onChange={(v) => setLen(Number(v))} options={[5, 8, 12].map((n) => ({ value: String(n), label: String(n) }))} /></div>
          <div className="field"><span className="field-l">From</span>
            <Seg label="Question pool" value={scope === 'known' && enoughKnown ? 'known' : 'all'} onChange={(v) => setScope(v as 'known' | 'all')} options={[{ value: 'known', label: enoughKnown ? `My techniques · ${known.size}` : 'My techniques' }, { value: 'all', label: `Library · ${TECHNIQUES.length}` }]} />
            {!enoughKnown && <p className="fl-hint">Track at least four techniques to quiz only on your own. Until then questions come from the whole library.</p>}
          </div>
          <button className="btn primary block" onClick={start}><IQuiz size={20} />Start quiz</button>
        </div>
        <p className="fl-hint">Self-study recall practice. Questions quote draft technique records that have not been instructor reviewed. Answers on techniques you track adjust their review dates.</p>
      </div>
    );
  }
  if (qs.length === 0) return <Empty title="Not enough material for a quiz" action={<button className="btn" onClick={quit}>Back</button>}>Try the whole library.</Empty>;

  if (i >= qs.length) {
    const missed = qs.map((q, k) => ({ q, k })).filter(({ q, k }) => picks[k] !== q.answerIndex);
    const score = qs.length - missed.length;
    const requeued = missed.filter(({ q }) => known.has(q.techniqueId)).length;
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
          {requeued > 0 && <p className="small muted">{requeued === 1 ? '1 miss on a technique you track is' : `${requeued} misses on techniques you track are`} back in your review queue for tomorrow.</p>}
        </div>
        {missed.length > 0 && (
          <section className="stack tight">
            <div className="section-h"><h2>Worth another look<span className="count"> {missed.length}</span></h2></div>
            <div className="list">
              {missed.map(({ q, k }) => (
                <a key={k} className="item" href={href('/learn/t/' + q.techniqueId)}>
                  <div className="grow"><div className="item-t">{techniqueName(q.techniqueId)}</div><div className="item-s clamp-2">{q.prompt} Answer: {q.options[q.answerIndex]}</div></div>
                  <IChevron className="chev" size={18} />
                </a>
              ))}
            </div>
          </section>
        )}
        <ActionBar label="After the quiz">
          <a className="btn ghost" href={href('/train/review')} onClick={() => setFocus(false)}>Review queue</a>
          <button className="btn primary grow" onClick={start}><IReplay size={18} />Another quiz</button>
        </ActionBar>
      </>
    );
  }
  const q = qs[i];
  const answer = async (k: number) => {
    if (picked !== null) return;
    setPicks((cur) => { const n = [...cur]; n[i] = k; return n; });
    if (known.has(q.techniqueId)) await gradeReview(q.techniqueId, k === q.answerIndex ? 'good' : 'again', 'quiz');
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
      <h2 className="fl-q">{q.prompt}</h2>
      <div className="fl-opts" role="radiogroup" aria-label="Answers">
        {q.options.map((o, k) => {
          const isAns = k === q.answerIndex;
          const state = picked === null ? '' : isAns ? 'ok' : k === picked ? 'bad' : 'off';
          return (
            <button key={k} type="button" role="radio" aria-checked={picked === k} disabled={picked !== null} onClick={() => answer(k)} className={`fl-opt ${state}`}>
              <span className="k">{'ABCD'[k]}</span><span className="grow">{o}</span>
              {state === 'ok' && <ICheck size={18} style={{ color: 'var(--ok)' }} />}{state === 'bad' && <IClose size={18} style={{ color: 'var(--red)' }} />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className={`note${picked === q.answerIndex ? '' : ' red'}`} role="status"><div><b>{picked === q.answerIndex ? 'Correct.' : 'Not quite.'}</b> {q.explain} <a className="linkish" href={href('/learn/t/' + q.techniqueId)}>Open the record</a></div></div>
      )}
      <ActionBar label="Quiz">
        {picked === null
          ? <span className="fl-bar-note">Choose an answer. Draft record, not instructor reviewed.</span>
          : <button className="btn primary block" style={{ minHeight: 52 }} onClick={() => { setI(i + 1); document.getElementById('main')?.scrollTo({ top: 0 }); }}>{i + 1 === qs.length ? 'See result' : 'Next question'}</button>}
      </ActionBar>
    </>
  );
}

export function Train({ parts }: { parts: string[]; query: URLSearchParams }) {
  const progress = useProgress();
  const openLog = useUI((s) => s.openLog);
  const sub = parts[1];
  const due = useMemo(() => dueQueue(progress, new Date()).length, [progress]);
  const [focus, setFocus] = useState(false);
  const tab = sub === 'review' ? 'review' : sub === 'quiz' ? 'quiz' : 'journal';

  // deep link used by coach suggestions
  useEffect(() => { if (sub === 'log') { openLog(); nav('/train', true); } }, [sub, openLog]);
  useEffect(() => { setFocus(false); }, [tab]);

  if (sub === 's' && parts[2]) return <SessionDetail id={parts[2]} />;
  // focus: a review or quiz in progress takes the whole page; the header and tabs come back when it ends
  return (
    <div className={`page${focus ? ' has-actionbar fl-fill' : ''}`}>
      {!focus && <PageHeader title="Train" actions={<a className="btn sm" href={href('/compete/timer')}><ITimer size={16} />Round timer</a>} />}
      {!focus && <Tabs tab={tab} due={due} />}
      {tab === 'journal' && <Journal />}
      {tab === 'review' && <Review focus={focus} setFocus={setFocus} />}
      {tab === 'quiz' && <Quiz focus={focus} setFocus={setFocus} />}
    </div>
  );
}
