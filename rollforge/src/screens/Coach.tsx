// COACH. The AI coach reads the log and talks it through. It runs only where the page has been given Claude, and only
// when the user taps: the exact text that would be sent is on the screen to read first. Elsewhere the app's own
// rule-based suggestions stand in.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { keepAsk, keepChat, keptAsk, keptChat } from '../app/coachChat';
import { untilStopped } from '../app/coachRequest';
import { IS_ARTIFACT } from '../app/env';
import { href } from '../app/router';
import { useCoach } from '../app/useCoach';
import { useNow } from '../app/useNow';
import { useDaysOff, useProfile } from '../data/db';
import { TECHNIQUES } from '../data/techniques';
import { DEMO_TECHNIQUE_IDS } from '../demos';
import { attendance, recordStart } from '../logic/attendance';
import { coachBrief, coachInput, OVERALL_ASK, type Turn } from '../logic/coachBrief';
import { isYouth } from '../logic/youth';
import { lastTrainedText } from '../ui/Attendance';
import { FocusMoves } from '../ui/FocusMoves';
import { todaysFocus } from '../logic/training';
import { Collapsible, PageHeader, PageSkeleton, Section } from '../ui/kit';
import { withShownNames } from '../ui/shownNames';

type Sample = (input: Turn[], opts: { onText: (x: { text: string }) => void; signal: AbortSignal; cache: false; modelTier: 'default' }) => Promise<{ text: string; truncated: boolean }>;
type Claude = { use: (name: string) => Promise<unknown> };

/** undefined while looking, null when this view has no AI coach. */
function useSample(): Sample | null | undefined {
  // held in a box: React would call a bare function given to a state setter
  const [got, setGot] = useState<{ fn: Sample | null } | undefined>(IS_ARTIFACT ? undefined : { fn: null });
  useEffect(() => {
    if (!IS_ARTIFACT) return;
    let alive = true;
    const claude = (window as unknown as { claude?: Claude }).claude;
    const wait = window.setTimeout(() => { if (alive) setGot((g) => g ?? { fn: null }); }, 8000);
    (claude ? claude.use('sample') : Promise.resolve<unknown>(null))
      .then((s) => { if (alive) setGot({ fn: (s as Sample | null) ?? null }); })
      .catch(() => { if (alive) setGot({ fn: null }); });
    return () => { alive = false; window.clearTimeout(wait); };
  }, []);
  return got?.fn === undefined ? undefined : got.fn;
}

const IDEAS = ['What should I work on next class?', 'Why do I keep getting stuck?', 'Plan my training week'];
const WHY: Record<string, string> = {
  rate_limited: 'Claude is busy, or your usage limit is used up. Try again later.',
  not_granted: 'This page was not allowed to ask Claude. Reload it and allow it when asked.',
};

const ANSWER_LIMIT = 90_000;

/** The answer as plain lines and lists. A model can send markdown even when asked not to. */
function Reply({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.replace(/\*\*|__|`/g, '').split('\n')) {
    const item = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(raw);
    const line = item ? item[1] : raw.replace(/^\s*#+\s*/, '').trim();
    if (!line) { blocks.push({ list: false, lines: [] }); continue; }
    const last = blocks.at(-1);
    if (last && last.list === !!item && last.lines.length) last.lines.push(line);
    else blocks.push({ list: !!item, lines: [line] });
  }
  return <>{blocks.filter((b) => b.lines.length).map((b, i) => (b.list
    ? <ul key={i} className="prose">{b.lines.map((l, k) => <li key={k}>{l}</li>)}</ul>
    : <p key={i}>{b.lines.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{l}</Fragment>)}</p>))}</>;
}

export function Coach() {
  const profile = useProfile();
  const daysOff = useDaysOff();
  const clock = useNow();
  const { recs, input, loading } = useCoach(profile, clock);
  const sessions = useMemo(() => input?.sessions ?? [], [input]);
  const sample = useSample();
  const [turns, setTurns] = useState<Turn[]>(keptChat);
  const [live, setLive] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [ask, setAsk] = useState(keptAsk);
  const stop = useRef<AbortController | null>(null);
  const tail = useRef<HTMLDivElement>(null);
  // the box as it is now, for the moment the screen is left: a question still waiting for its answer goes back into it
  const box = useRef(ask);
  const sent = useRef('');
  useEffect(() => { box.current = ask; }, [ask]);
  useEffect(() => () => { keepAsk(sent.current || box.current); stop.current?.abort(); }, []);
  useEffect(() => { keepChat(turns); }, [turns]);

  const now = useMemo(() => new Date(), [clock, sessions, daysOff]); // eslint-disable-line react-hooks/exhaustive-deps
  // the same focus Home shows, so the two screens never give different advice
  const focus = useMemo(() => (input && input.sessions.length ? todaysFocus({ ...input, notes: [] }, now).focus : null), [input, now]);
  const brief = useMemo(() => (profile ? coachBrief({ profile, sessions, daysOff, techniques: TECHNIQUES, with3d: DEMO_TECHNIQUE_IDS, now, ...(focus && { focus }) }) : ''), [profile, sessions, daysOff, now, focus]);
  // until the log has been read, "Coach me" would coach an empty one
  if (!profile || loading || !input) return <PageSkeleton rows={4} />;
  const a = attendance(sessions, daysOff, recordStart(sessions, daysOff, profile.createdAt), now);
  const busy = live !== null;

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy || !sample) return;
    const next: Turn[] = [...turns, { role: 'user', content: q }];
    setTurns(next); setAsk(''); setProblem(''); setLive('');
    window.setTimeout(() => tail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
    const abort = new AbortController();
    stop.current = abort;
    sent.current = q;
    let late = false;
    const limit = window.setTimeout(() => { late = true; abort.abort(); }, ANSWER_LIMIT);
    try {
      const r = await untilStopped(sample(coachInput(brief, next), { onText: ({ text }) => setLive(text), signal: abort.signal, cache: false, modelTier: 'default' }), abort.signal);
      if (!r.text.trim()) throw new Error('empty');
      setTurns([...next, { role: 'assistant', content: r.truncated ? r.text + ' …' : r.text }]);
    } catch (e) {
      setTurns(turns); setAsk(q); // the question goes back in the box
      if (late) setProblem('The coach took too long. Try again.');
      else if (!abort.signal.aborted) setProblem(WHY[(e as { code?: string } | null)?.code ?? ''] ?? 'The coach could not answer. Check your connection and try again.');
    }
    window.clearTimeout(limit);
    sent.current = '';
    setLive(null);
  };

  return (
    <div className="page">
      <PageHeader title="Coach" sub={a.lastTrained === null ? 'No session logged yet.' : `${lastTrainedText(a)}.${a.span > 1 ? ` ${a.trained} of the last ${a.span} days trained.` : ''}`} />

      {focus && (
        <Section title="Today’s focus">
          <div>
            <div className="item-t">{withShownNames(focus.title)}</div>
            <div className="item-s">{withShownNames(focus.why)}</div>
            <FocusMoves focus={focus} />
          </div>
        </Section>
      )}

      {sample ? (
        <div className="stack">
          {turns.length === 0 && !busy && (
            <>
              <button className="btn primary block" onClick={() => void send(OVERALL_ASK)}>Coach me</button>
              <p className="tiny dim">Tapping sends your training log to Claude and uses your Claude usage. Nothing is sent until you tap.</p>
            </>
          )}
          {turns.map((t, i) => (t.role === 'user'
            ? <p key={i} className="coach-you">{t.content === OVERALL_ASK ? 'Coach me on the whole picture' : t.content}</p>
            : <div key={i} className="panel coach-say"><Reply text={t.content} /></div>))}
          {busy && <div className="panel coach-say" aria-busy="true">{live ? <Reply text={live} /> : 'Reading your log…'}</div>}
          {busy && <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => stop.current?.abort()}>Stop</button>}
          <div ref={tail} />
          {problem && <div className="note red" role="alert"><div>{problem}</div></div>}
          <form className="coach-ask" onSubmit={(e) => { e.preventDefault(); void send(ask); }}>
            <input className="input" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask your coach" aria-label="Ask your coach" enterKeyHint="send" />
            <button className="btn" type="submit" disabled={busy || !ask.trim()}>Ask</button>
          </form>
          <div className="chips" role="group" aria-label="Questions to ask">
            {IDEAS.map((x) => <button key={x} type="button" className="chip" disabled={busy} onClick={() => void send(x)}>{x}</button>)}
          </div>
          {turns.length > 0 && !busy && <button className="linkish" style={{ alignSelf: 'flex-start', minHeight: 44 }} onClick={() => setTurns([])}>Start over</button>}
          <div className="folds"><Collapsible title="What the coach is sent"><pre className="coach-brief">{brief}</pre></Collapsible></div>
          <p className="tiny dim">An AI coach can be wrong. Check technique advice with your instructor.</p>
        </div>
      ) : sample === undefined && <p className="note"><span>Opening the coach…</span></p>}

      {!sample && (
        <Section title={focus ? 'Also worth doing' : 'Work on next'} action={<a href={href('/progress/coach')}>All</a>}>
          <div className="list">
            {recs.filter((r) => r.title !== focus?.title).slice(0, focus ? 3 : 4).map((r) => {
              const body = <div className="grow"><div className="item-t">{withShownNames(r.title)}</div><div className="item-s">{withShownNames(r.why)}</div>{isYouth(profile.rank) && <div className="item-s dim">{withShownNames(r.evidence)}</div>}</div>;
              return r.action ? <a key={r.id} className="item" href={href(r.action.route)}>{body}</a> : <div key={r.id} className="item">{body}</div>;
            })}
          </div>
        </Section>
      )}
      <a className="btn" href={href('/progress')}>Days trained and not trained</a>
    </div>
  );
}
