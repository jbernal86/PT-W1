// TRAIN: journal, review queue (spaced repetition) and quiz.
import { useEffect, useMemo, useState } from 'react';
import { db, useLive, useProgress, useReviews, useSessions } from '../data/db';
import { deleteSession, gradeReview } from '../data/actions';
import { OUTCOME_LABEL, POSITION_LABEL, PROFICIENCY_LABEL, SESSION_LABEL, type ReviewGrade, type Session, type SessionType } from '../data/types';
import { TECHNIQUES, techniqueById, techniqueName } from '../data/techniques';
import { demoForTechnique } from '../demos';
import { dueQueue, retention } from '../logic/srs';
import { buildQuiz, seededRng, type QuizQuestion } from '../logic/quiz';
import { back, href, nav } from '../app/router';
import { useUI } from '../app/store';
import { Chip, Confirm, Empty, Pip, fmtDate, relDay, useToast } from '../ui/kit';
import { IBack, ICheck, IChevron, IClose, IEdit, ILab, IPlus, IQuiz, IReplay, ITimer, ITrash } from '../ui/icons';

const GRADES: { g: ReviewGrade; label: string; hint: string }[] = [
  { g: 'again', label: 'Blank', hint: 'Could not recall it' },
  { g: 'hard', label: 'Shaky', hint: 'Got it with effort' },
  { g: 'good', label: 'Solid', hint: 'Recalled it cleanly' },
  { g: 'easy', label: 'Automatic', hint: 'No thought needed' },
];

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
    <a className="item" href={href('/train/s/' + s.id)} style={{ alignItems: 'flex-start', paddingTop: 12, paddingBottom: 12 }}>
      <div style={{ width: 46, flex: 'none', textAlign: 'center' }}>
        <div className="num" style={{ fontSize: 24 }}>{new Date(s.date).getDate()}</div>
        <div className="label" style={{ fontSize: 11 }}>{fmtDate(s.date, { month: 'short' })}</div>
      </div>
      <div className="grow">
        <div className="item-t">{SESSION_LABEL[s.type]} · {s.attire === 'gi' ? 'Gi' : 'No-gi'}</div>
        <div className="item-s">{fmtDate(s.date, { weekday: 'short' })} · {s.durationMin} min{s.rounds ? ` · ${s.rounds} round${s.rounds === 1 ? '' : 's'}` : ''} · intensity {s.intensity}/5</div>
        {s.techniques.length > 0 && <div className="item-s clamp-2">{s.techniques.map((t) => techniqueName(t.techniqueId)).join(', ')}</div>}
        {s.notes && <div className="small clamp-2" style={{ marginTop: 4 }}>{s.notes}</div>}
      </div>
      <IChevron className="chev" size={18} />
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
    return sessions.filter((s) => (type === 'all' || s.type === type) && (!needle || [s.notes, s.wins, s.struggles, s.instructor, ...s.tags, ...s.techniques.map((t) => techniqueName(t.techniqueId))].join(' ').toLowerCase().includes(needle)));
  }, [sessions, type, q]);
  const months = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of list) { const k = s.date.slice(0, 7); m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m.entries()];
  }, [list]);

  if (sessions.length === 0) {
    return <Empty title="Your journal is empty" action={<button className="btn primary" onClick={() => openLog()}><IPlus size={18} />Log a session</button>}>Log a class in two taps. Add techniques and notes when you have a minute; the review queue, analytics and suggestions all build from here.</Empty>;
  }
  return (
    <>
      <div className="row">
        <input className="input grow" type="search" placeholder="Search notes and techniques" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search journal" />
        <button className="btn primary" onClick={() => openLog()} aria-label="Log a session"><IPlus size={18} />Log</button>
      </div>
      {types.length > 1 && (
        <div className="chips scroll">
          <Chip on={type === 'all'} onClick={() => setType('all')}>All</Chip>
          {types.map((t) => <Chip key={t} on={type === t} onClick={() => setType(t)}>{SESSION_LABEL[t]}</Chip>)}
        </div>
      )}
      {list.length === 0 && <Empty title="No sessions match">Change the search or the filter.</Empty>}
      {months.map(([k, items]) => (
        <section key={k} className="stack tight">
          <div className="section-h"><h2>{fmtDate(k + '-01T12:00:00', { month: 'long', year: 'numeric' })}</h2><span className="tiny dim">{items.length} session{items.length === 1 ? '' : 's'} · {Math.round(items.reduce((a, s) => a + s.durationMin, 0) / 6) / 10} h</span></div>
          <div className="list">{items.map((s) => <SessionRow key={s.id} s={s} />)}</div>
        </section>
      ))}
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
    <div className="page">
      <div className="row between">
        <button className="linkish row" onClick={() => back('/train')}><IBack size={16} />Journal</button>
        <div className="row">
          <button className="btn sm" onClick={() => openLog(undefined, s.id)}><IEdit size={16} />Edit</button>
          <button className="icon-btn" aria-label="Delete session" onClick={() => setDel(true)}><ITrash size={18} /></button>
        </div>
      </div>
      <header className="stack tight">
        <span className="label">{fmtDate(s.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {relDay(s.date)}</span>
        <h1 className="display d-lg">{SESSION_LABEL[s.type]}</h1>
        <div className="row wrap" style={{ gap: 6 }}><span className="tag">{s.attire === 'gi' ? 'Gi' : 'No-gi'}</span>{s.instructor && <span className="tag">{s.instructor}</span>}{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
      </header>
      <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
        <div className="stat"><span className="label">Duration</span><span className="num">{s.durationMin}<small>MIN</small></span></div>
        <div className="stat"><span className="label">Rounds</span><span className="num">{s.rounds}</span></div>
        <div className="stat"><span className="label">Intensity</span><span className="num">{s.intensity}<small>/ 5</small></span></div>
        <div className="stat"><span className="label">Felt</span><span className="num">{s.feel}<small>/ 5</small></span></div>
        {(s.subsFor > 0 || s.subsAgainst > 0) && <div className="stat"><span className="label">Subs for / against</span><span className="num">{s.subsFor}<small>/ {s.subsAgainst}</small></span></div>}
      </div>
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
      {del && <Confirm title="Delete this session?" body="It is removed from the journal and the analytics. Technique progress already recorded stays as it is." confirm="Delete" danger onClose={() => setDel(false)} onConfirm={async () => { await deleteSession(s.id); toast('Session deleted'); nav('/train', true); }} />}
    </div>
  );
}

function Review() {
  const progress = useProgress();
  const reviews = useReviews();
  const toast = useToast();
  const now = useMemo(() => new Date(), []);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState({ done: 0, good: 0 });
  const due = useMemo(() => dueQueue(progress, now), [progress, now]);
  const ret = useMemo(() => retention(reviews, now, 30), [reviews, now]);

  // freeze the queue when the session starts so it does not reshuffle as cards are graded
  useEffect(() => { if (queue === null && progress.length > 0) setQueue(due.map((d) => d.techniqueId)); }, [due, queue, progress.length]);

  const tracked = progress.filter((p) => p.state !== 'unseen').length;
  if (tracked === 0) return <Empty title="Nothing to review yet" action={<a className="btn" href={href('/learn')}>Open the library</a>}>Rate a technique “Introduced” or better and it enters a spaced review schedule. Reviews come back just before you would forget them.</Empty>;
  const ids = queue ?? [];
  const id = ids[i];
  const t = id ? techniqueById(id) : undefined;

  if (!t) {
    return (
      <div className="stack">
        <div className="panel tick stack tight" style={{ textAlign: 'center', padding: '28px 16px' }}>
          <ICheck size={28} style={{ margin: '0 auto', color: 'var(--ok)' }} />
          <h2 className="display d-md">{tally.done ? 'Review complete' : 'All caught up'}</h2>
          <p className="muted small">{tally.done ? `${tally.done} card${tally.done === 1 ? '' : 's'} reviewed · ${tally.good} recalled cleanly.` : 'Nothing is due right now.'}</p>
          {(() => { const next = progress.filter((p) => p.due && p.state !== 'unseen').sort((a, b) => a.due!.localeCompare(b.due!))[0]; return next?.due && new Date(next.due) > now ? <p className="tiny dim">Next: {techniqueName(next.techniqueId)}, {relDay(next.due)}</p> : null; })()}
        </div>
        <div className="grid-2">
          <div className="stat"><span className="label">Tracked</span><span className="num">{tracked}</span><span className="stat-n">techniques on a schedule</span></div>
          <div className="stat"><span className="label">30-day recall</span><span className="num">{ret.rate === null ? '–' : Math.round(ret.rate * 100)}<small>{ret.rate === null ? '' : '%'}</small></span><span className="stat-n">{ret.n ? `n = ${ret.n} review${ret.n === 1 ? '' : 's'}` : 'no reviews yet'}</span></div>
        </div>
        <a className="btn" href={href('/train/quiz')}><IQuiz size={18} />Take a quiz instead</a>
      </div>
    );
  }
  const p = progress.find((x) => x.techniqueId === id);
  const grade = async (g: ReviewGrade) => {
    await gradeReview(id, g, 'recall');
    setTally({ done: tally.done + 1, good: tally.good + (g === 'good' || g === 'easy' ? 1 : 0) });
    setShown(false); setI(i + 1);
    if (g === 'again') toast('Back tomorrow');
  };
  return (
    <div className="stack">
      <div className="row between"><span className="label">Card {i + 1} of {ids.length}</span><span className="tiny dim">{p ? PROFICIENCY_LABEL[p.state] : ''}</span></div>
      <div className="meter"><i style={{ width: `${(i / ids.length) * 100}%` }} /></div>
      <div className="panel cut stack" style={{ minHeight: 260 }}>
        <span className="label red">Recall it before you look</span>
        <h2 className="display d-lg">{t.name}</h2>
        <p className="muted">From {POSITION_LABEL[t.position].toLowerCase()}. Run the steps in your head: grips, the key detail, how it finishes.</p>
        {!shown ? (
          <button className="btn primary block" style={{ marginTop: 'auto' }} onClick={() => setShown(true)}>Show the answer</button>
        ) : (
          <>
            <ol className="prose small">{t.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
            <div className="note"><div><b>Key detail.</b> {t.keyDetails[0]}</div></div>
            <div className="row wrap">
              <a className="btn sm ghost" href={href('/learn/t/' + t.id)}>Full record</a>
              {demoForTechnique(t.id) && <a className="btn sm ghost" href={href('/learn/t/' + t.id)}><ILab size={16} />Watch in 3D</a>}
            </div>
          </>
        )}
      </div>
      {shown && (
        <div className="stack tight">
          <span className="label">How well did you recall it</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            {GRADES.map(({ g, label, hint }) => (
              <button key={g} className="btn" style={{ flexDirection: 'column', height: 60, gap: 2, padding: '0 4px', borderColor: g === 'again' ? 'var(--red-lo)' : undefined }} onClick={() => grade(g)} title={hint}>
                <span>{label}</span><span className="tiny dim" style={{ textTransform: 'none', letterSpacing: 0, fontFamily: 'var(--f-body)' }}>{hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Quiz() {
  const progress = useProgress();
  const [qs, setQs] = useState<QuizQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [len, setLen] = useState(8);
  const [scope, setScope] = useState<'known' | 'all'>('known');
  const known = useMemo(() => new Set(progress.filter((p) => p.state !== 'unseen').map((p) => p.techniqueId)), [progress]);
  const enoughKnown = known.size >= 4;

  const start = () => {
    const pool = scope === 'known' && enoughKnown ? TECHNIQUES.filter((t) => known.has(t.id)) : TECHNIQUES;
    setQs(buildQuiz(pool, progress, new Date(), len, seededRng(Date.now() % 2147483647)));
    setI(0); setPicked(null); setScore(0);
  };

  if (!qs) {
    return (
      <div className="stack">
        <div className="panel tick stack">
          <h2 className="display d-md">Test your recall</h2>
          <p className="muted small">Multiple-choice questions built from the technique records: key details, starting positions, common mistakes and what comes next. Answers on techniques you track feed your review schedule.</p>
          <div className="field"><span className="field-l">Questions</span><div className="chips">{[5, 8, 12].map((n) => <Chip key={n} on={len === n} onClick={() => setLen(n)}>{n}</Chip>)}</div></div>
          <div className="field"><span className="field-l">From</span>
            <div className="chips"><Chip on={scope === 'known' && enoughKnown} onClick={() => setScope('known')}>Techniques I track{enoughKnown ? ` (${known.size})` : ''}</Chip><Chip on={scope === 'all' || !enoughKnown} onClick={() => setScope('all')}>Whole library</Chip></div>
            {!enoughKnown && <span className="tiny dim">Track at least four techniques to quiz only on your own.</span>}
          </div>
          <button className="btn primary block" onClick={start}><IQuiz size={20} />Start quiz</button>
        </div>
        <p className="tiny dim">Questions quote draft technique records that have not been instructor reviewed.</p>
      </div>
    );
  }
  if (qs.length === 0) return <Empty title="Not enough material for a quiz" action={<button className="btn" onClick={() => setQs(null)}>Back</button>}>Try the whole library.</Empty>;

  if (i >= qs.length) {
    const pct = Math.round((score / qs.length) * 100);
    return (
      <div className="panel cut stack" style={{ textAlign: 'center', padding: '28px 16px' }}>
        <span className="label">Result</span>
        <div className="num" style={{ fontSize: 72 }}>{score}<span className="dim" style={{ fontSize: 36 }}> / {qs.length}</span></div>
        <p className="muted">{pct >= 80 ? 'Sharp. The misses are queued for review.' : pct >= 50 ? 'Solid base. The misses are queued for review.' : 'That is what the quiz is for. The misses are queued for review.'}</p>
        <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={start}><IReplay size={18} />Again</button><a className="btn ghost" href={href('/train/review')}>Review queue</a></div>
      </div>
    );
  }
  const q = qs[i];
  const answer = async (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const right = k === q.answerIndex;
    if (right) setScore(score + 1);
    if (known.has(q.techniqueId)) await gradeReview(q.techniqueId, right ? 'good' : 'again', 'quiz');
  };
  return (
    <div className="stack">
      <div className="row between"><span className="label">Question {i + 1} of {qs.length}</span><button className="linkish row" onClick={() => setQs(null)}><IClose size={14} />Quit</button></div>
      <div className="meter"><i style={{ width: `${(i / qs.length) * 100}%` }} /></div>
      <h2 style={{ fontFamily: 'var(--f-label)', fontWeight: 600, fontSize: 22, lineHeight: 1.25 }}>{q.prompt}</h2>
      <div className="stack tight" role="radiogroup" aria-label="Answers">
        {q.options.map((o, k) => {
          const isAns = k === q.answerIndex;
          const state = picked === null ? '' : isAns ? 'ok' : k === picked ? 'bad' : 'off';
          return (
            <button key={k} role="radio" aria-checked={picked === k} disabled={picked !== null} onClick={() => answer(k)}
              style={{ textAlign: 'left', padding: '14px 14px', minHeight: 56, borderRadius: 2, border: `1px solid ${state === 'ok' ? 'var(--ok)' : state === 'bad' ? 'var(--red)' : 'var(--line-2)'}`, background: state === 'ok' ? 'rgba(60,207,145,.1)' : state === 'bad' ? 'rgba(255,42,60,.1)' : 'var(--ob-2)', opacity: state === 'off' ? 0.55 : 1, display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="cond dim" style={{ width: 18 }}>{'ABCD'[k]}</span><span className="grow">{o}</span>
              {state === 'ok' && <ICheck size={18} style={{ color: 'var(--ok)' }} />}{state === 'bad' && <IClose size={18} style={{ color: 'var(--red)' }} />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <>
          <div className={`note${picked === q.answerIndex ? '' : ' red'}`}><div><b>{picked === q.answerIndex ? 'Correct.' : 'Not quite.'}</b> {q.explain} <a className="linkish" href={href('/learn/t/' + q.techniqueId)}>Open the record</a></div></div>
          <button className="btn primary block" onClick={() => { setI(i + 1); setPicked(null); }}>{i + 1 === qs.length ? 'See result' : 'Next question'}</button>
        </>
      )}
    </div>
  );
}

export function Train({ parts }: { parts: string[]; query: URLSearchParams }) {
  const progress = useProgress();
  const openLog = useUI((s) => s.openLog);
  const sub = parts[1];
  const due = useMemo(() => dueQueue(progress, new Date()).length, [progress]);

  // deep link used by coach suggestions
  useEffect(() => { if (sub === 'log') { openLog(); nav('/train', true); } }, [sub, openLog]);

  if (sub === 's' && parts[2]) return <SessionDetail id={parts[2]} />;
  const tab = sub === 'review' ? 'review' : sub === 'quiz' ? 'quiz' : 'journal';
  return (
    <div className="page">
      <header className="row between">
        <h1 className="display d-lg">Train</h1>
        <a className="btn sm" href={href('/compete/timer')}><ITimer size={16} />Round timer</a>
      </header>
      <Tabs tab={tab} due={due} />
      {tab === 'journal' && <Journal />}
      {tab === 'review' && <Review />}
      {tab === 'quiz' && <Quiz />}
    </div>
  );
}
