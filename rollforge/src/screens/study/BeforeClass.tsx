// Before class, on one screen: what was written last time, the one thing to work on, what to ask, the notes worth
// re-reading, and this week's aim. One list and one main action. Nothing here needs filling in.
import { useMemo, useState } from 'react';
import { cameFrom, href } from '../../app/router';
import { useUI } from '../../app/store';
import { useTrainingInput } from '../../app/useCoach';
import { useNow } from '../../app/useNow';
import { useProfile } from '../../data/db';
import { beforeClass, todaysFocus, weeklyObjective, type Focus, type TechniqueRef } from '../../logic/training';
import { ActionBar, Collapsible, fmtDate, Meter, PageHeader, PageSkeleton, relDay, Section } from '../../ui/kit';
import { sentenceCase } from '../../ui/names';
import { withShownNames } from '../../ui/shownNames';
import { IChevron, IPlus } from '../../ui/icons';
import { NoteItem } from '../../ui/NoteItem';
import { AddNoteSheet, plural, TechRow } from '../../ui/study';
import { POSITION_LABEL } from '../../data/types';

export function FocusTechniques({ items }: { items: TechniqueRef[] }) {
  if (!items.length) return null;
  return <div className="list">{items.map((t) => <TechRow key={t.id} id={t.id} name={t.name} demoId={t.demoId} />)}</div>;
}

function AlsoFocus({ f }: { f: Focus }) {
  return (
    <div className="stack tight">
      <h3 className="item-t">{withShownNames(f.title)}</h3>
      <p className="small muted">{f.evidence}</p>
      <FocusTechniques items={f.techniques.slice(0, 2)} />
      {f.problemId && <a className="linkish" href={href('/train/wrong/' + f.problemId)}>Open the plan for this</a>}
    </div>
  );
}

export function BeforeClassScreen() {
  const [from] = useState(() => cameFrom('/train/next', '/home'));
  const profile = useProfile();
  const input = useTrainingInput(profile);
  const clock = useNow();
  const openLog = useUI((s) => s.openLog);
  const [asking, setAsking] = useState(false);
  const data = useMemo(() => {
    if (!input) return null;
    const now = new Date();
    return { b: beforeClass(input, now), week: weeklyObjective(input, now), also: todaysFocus(input, now).also };
  }, [input, clock]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <PageSkeleton rows={5} label="Reading your journal" />;
  const { b, week, also } = data;
  const { focus, lastSession: last } = b;
  const notes = b.notes.items.filter((i) => i.note.kind !== 'question');
  const since = b.daysSinceLast;
  const review = focus.route === '/train/review';
  const next = review ? { to: '/train/review', label: 'Start review' }
    : focus.route && focus.route !== '/train/log' ? { to: focus.route, label: withShownNames(focus.routeLabel ?? focus.title) }
    : focus.problemId ? { to: '/train/wrong/' + focus.problemId, label: 'Open the plan for this' }
    : b.technique ? { to: '/learn/t/' + b.technique.id, label: `Open ${sentenceCase(b.technique.name)}` } : null;

  // what was written in the last entry. Words that are today's focus are said there, not twice.
  const entry = last ? input?.sessions.find((x) => x.id === last.id) : undefined;
  const unsaid = (words?: string) => (words && !(focus.source === 'stated' && focus.why === words.trim()) ? words : undefined);
  const meant = unsaid(last?.next), struggled = unsaid(last?.struggles);
  const written = !!last && !!(meant || entry?.notes.trim() || struggled || last.wins || last.stuck.length || last.caughtBy.length || last.problems.length);
  const day = last ? relDay(last.date) : '';

  return (
    <div className="page has-actionbar">
      <PageHeader title="Before class" back={from} sub={since === null ? undefined : since === 0 ? 'You last trained today.' : `You last trained ${plural(since, 'day')} ago.`} />

      {last && written && (
        <Section title="Last time" action={<a href={href('/train/s/' + last.id)}>Open</a>}>
          <div className="stack tight">
            <p className="small muted">{day === fmtDate(last.date) ? day : `${day} · ${fmtDate(last.date)}`}</p>
            {meant && <p><b className="label">You meant to </b> {meant}</p>}
            {entry?.notes.trim() && <p className="st-lastnote">{entry.notes.trim()}</p>}
            {struggled && <p><b className="label">Struggled with </b> {struggled}</p>}
            {last.wins && <p><b className="label">Went well </b> {last.wins}</p>}
            {last.stuck.length > 0 && <p><b className="label">Stuck in </b> {last.stuck.map((p) => POSITION_LABEL[p].toLowerCase()).join(', ')}</p>}
            {last.caughtBy.length > 0 && <p><b className="label">Caught by </b> {last.caughtBy.map((t) => sentenceCase(t.name)).join(', ')}</p>}
            {last.problems.length > 0 && (
              <div className="st-actions">{last.problems.map((p) => <a key={p.id} className="btn sm" href={href('/train/wrong/' + p.id)}>{p.short}<IChevron size={16} /></a>)}</div>
            )}
          </div>
        </Section>
      )}

      <section className="panel tick stack tight" aria-label="Today’s focus">
        <span className="label">Today’s focus</span>
        <h2 className="item-t" style={{ fontSize: '1.125rem' }}>{withShownNames(focus.title)}</h2>
        <p>{withShownNames(focus.why)}</p>
        <p className="small dim">{focus.evidence}</p>
        <FocusTechniques items={focus.techniques} />
        {focus.problemId && next?.to !== '/train/wrong/' + focus.problemId && <a className="btn sm" style={{ alignSelf: 'flex-start' }} href={href('/train/wrong/' + focus.problemId)}>Open the plan for this<IChevron size={16} /></a>}
      </section>

      {since !== null && also.length > 0 && (
        <div className="folds">
          <Collapsible title="If that does not fit the class" meta={also.length}>{also.map((f) => <AlsoFocus key={f.title} f={f} />)}</Collapsible>
        </div>
      )}

      <Section title="Ask your instructor" count={b.questions.length || undefined} action={<a href={href('/train/notes')}>All notes</a>}>
        {b.questions.length > 0 && <div>{b.questions.map((q) => <NoteItem key={q.id} note={q} />)}</div>}
        <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAsking(true)}><IPlus size={16} />Add a question</button>
      </Section>

      {notes.length > 0 && (
        <Section title="Worth re-reading" count={notes.length}>
          <div>{notes.map((i) => <NoteItem key={i.note.id} note={i.note} reasons={i.reasons} />)}</div>
        </Section>
      )}

      {!review && b.due.total > 0 && (
        <a className="linkish row" href={href('/train/review')} style={{ minHeight: 44 }}>{plural(b.due.total, 'technique')} due for review<IChevron size={16} /></a>
      )}

      {!review && week.focus.route !== '/train/review' && (
        <Section title="This week">
          <p>{withShownNames(week.title)}</p>
          <Meter value={week.done / week.target} />
          <p className="small dim">{week.evidence}</p>
        </Section>
      )}

      <p className="tiny dim">{b.notice}</p>

      <ActionBar>
        {next ? (
          <>
            <a className="btn primary grow st-wrap" href={href(next.to)}>{next.label}</a>
            <button type="button" className="btn" onClick={() => openLog()}><IPlus size={18} />Log</button>
          </>
        ) : <button type="button" className="btn primary grow" onClick={() => openLog()}><IPlus size={20} />Log a session</button>}
      </ActionBar>
      {asking && <AddNoteSheet kind="question" context={{ ...(focus.problemId ? { problemId: focus.problemId } : {}), ...(focus.position ? { position: focus.position } : {}) }} about={focus.source === 'coach' ? undefined : withShownNames(focus.title)} onClose={() => setAsking(false)} />}
    </div>
  );
}
