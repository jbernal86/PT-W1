// What a journal entry links to (problems, next time, game plan, the session it carries on from, notes) and, for a
// session logged in the last few days, the short after-class questions. Every question is one tap and can be passed over.
import { useMemo, useState } from 'react';
import { href } from '../app/router';
import { useTrainingInput } from '../app/useCoach';
import { saveSession } from '../data/actions';
import { db, useLive, useProfile } from '../data/db';
import { queueForReview, resolveNote } from '../data/notes';
import { PROBLEMS, problemById } from '../data/problems';
import { techniqueName } from '../data/techniques';
import { SESSION_LABEL, type GamePlan, type Session } from '../data/types';
import { dayDiff, parseDate } from '../logic/dates';
import { afterClass, type AfterPrompt } from '../logic/training';
import { Chip, fmtDate, useSave } from './kit';
import { sentenceCase } from './names';
import { withShownNames } from './shownNames';
import { ICheck, IChevron, IPlus } from './icons';
import { NoteItem } from './NoteItem';
import { AddNoteSheet, TechRow, useStoredNotes } from './study';

/** After-class questions are asked about a session this recent; later it is just a journal entry. */
export const AFTER_DAYS = 3;

function Prompt({ p, s, onDone }: { p: AfterPrompt; s: Session; onDone: () => void }) {
  const write = useSave();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const change = (patch: Partial<Session>, done: string) => write(() => saveSession({ ...s, ...patch }, false, s), done);
  const no = (label: string) => <button type="button" className="btn sm quiet" onClick={onDone}>{label}</button>;
  return (
    <li>
      <p>{withShownNames(p.text)}</p>
      {p.kind === 'tried' && p.techniqueId && (
        <div className="st-actions">
          <button type="button" className="btn sm" onClick={async () => { if (await change({ techniques: [...s.techniques, { techniqueId: p.techniqueId!, outcome: 'drilled' }] }, 'Added to this session')) onDone(); }}><ICheck size={16} />Yes, add it</button>
          {no('Not this time')}
        </div>
      )}
      {p.kind === 'ask' && p.noteId && (open ? (
        <div className="stack tight">
          <textarea className="textarea" rows={2} autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="What your instructor said (optional)" placeholder="What did they say? (optional)" />
          <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await write(() => resolveNote(p.noteId!, text), 'Marked as answered')) onDone(); }}><ICheck size={16} />Save</button>
        </div>
      ) : (
        <div className="st-actions">
          <button type="button" className="btn sm" onClick={() => setOpen(true)}><ICheck size={16} />Yes</button>
          {no('Not yet')}
        </div>
      ))}
      {p.kind === 'review' && p.techniqueId && (
        <div className="st-actions">
          <button type="button" className="btn sm" onClick={async () => { if (await write(() => queueForReview(p.techniqueId!), 'Added to today’s review')) onDone(); }}><IPlus size={16} />Add to review</button>
          {no('No')}
        </div>
      )}
      {p.kind === 'went-wrong' && (
        <div className="stack tight">
          <div className="chips scroll" role="group" aria-label="What went wrong">
            {PROBLEMS.map((x) => <Chip key={x.id} red on={false} onClick={() => { void change({ problems: [...(s.problems ?? []), x.id] }, 'Noted on this session'); }}>{x.short}</Chip>)}
          </div>
          <div className="st-actions">{no('Nothing')}</div>
        </div>
      )}
      {p.kind === 'next' && (
        <form className="st-actions" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await change({ next: text.trim() }, 'Saved for next time')) onDone(); }}>
          <input className="input" style={{ flex: '1 1 200px' }} value={text} onChange={(e) => setText(e.target.value)} aria-label="Next time" placeholder="One thing" />
          <button type="submit" className="btn sm" disabled={!text.trim()}>Save</button>
        </form>
      )}
    </li>
  );
}

function AfterClass({ s }: { s: Session }) {
  const profile = useProfile();
  const input = useTrainingInput(profile);
  const [passed, setPassed] = useState<string[]>([]);
  const data = useMemo(() => (input ? afterClass(input, s, new Date()) : null), [input, s]);
  if (!data) return null;
  const prompts = data.prompts.filter((p) => !passed.includes(p.kind));
  if (!prompts.length) return null;
  return (
    <section className="panel tick stack tight" aria-label="After class">
      <span className="label">After class · answer what you like</span>
      <ul className="st-questions">{prompts.map((p) => <Prompt key={p.kind} p={p} s={s} onDone={() => setPassed((x) => [...x, p.kind])} />)}</ul>
      <p className="tiny dim">{data.notice}</p>
    </section>
  );
}

export function SessionStudy({ s }: { s: Session }) {
  const notes = useStoredNotes();
  const earlier = useLive<Session | null>(() => (s.previousSessionId ? db.sessions.get(s.previousSessionId).then((x) => x ?? null) : Promise.resolve(null)), [s.previousSessionId], null);
  const plan = useLive<GamePlan | null>(() => (s.planId ? db.gamePlans.get(s.planId).then((x) => x ?? null) : Promise.resolve(null)), [s.planId], null);
  const [adding, setAdding] = useState(false);
  const mine = (notes ?? []).filter((n) => n.sessionId === s.id);
  const recent = dayDiff(parseDate(s.date), new Date()) <= AFTER_DAYS;
  const problems = (s.problems ?? []).flatMap((id) => problemById(id) ?? []);
  return (
    <>
      {recent && <AfterClass s={s} />}
      {problems.length > 0 && (
        <section className="stack tight">
          <div className="section-h"><h2>What went wrong</h2></div>
          <div className="list">{problems.map((p) => <a key={p.id} className="item" href={href('/train/wrong/' + p.id)}><span className="grow item-t">{p.short}</span><IChevron className="chev" size={18} /></a>)}</div>
        </section>
      )}
      {(s.next || !!s.nextTechniqueIds?.length) && (
        <section className="stack tight">
          <div className="section-h"><h2>Next time</h2></div>
          {s.next && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.next}</p>}
          {!!s.nextTechniqueIds?.length && <div className="list">{s.nextTechniqueIds.map((id) => <TechRow key={id} id={id} name={techniqueName(id)} />)}</div>}
        </section>
      )}
      {(plan || earlier) && (
        <section className="stack tight">
          <div className="section-h"><h2>Linked</h2></div>
          <div className="list">
            {plan && <a className="item" href={href('/game/' + plan.id)}><div className="grow"><div className="item-t">{plan.name}</div><div className="item-s">Game plan used</div></div><IChevron className="chev" size={18} /></a>}
            {earlier && <a className="item" href={href('/train/s/' + earlier.id)}><div className="grow"><div className="item-t">{`${SESSION_LABEL[earlier.type]}, ${fmtDate(earlier.date)}`}</div><div className="item-s">Carries on from this session{earlier.next ? `: ${earlier.next}` : ''}</div></div><IChevron className="chev" size={18} /></a>}
          </div>
        </section>
      )}
      <section className="stack tight">
        <div className="section-h"><h2>Questions and notes</h2></div>
        {mine.length > 0 && <div>{mine.map((n) => <NoteItem key={n.id} note={n} />)}</div>}
        <div className="st-actions">
          <button type="button" className="btn sm" onClick={() => setAdding(true)}><IPlus size={16} />Add a note or question</button>
          <a className="btn sm quiet" href={href('/train/wrong')}>What went wrong</a>
        </div>
      </section>
      {adding && <AddNoteSheet context={{ sessionId: s.id }} about={`${sentenceCase(SESSION_LABEL[s.type])}, ${fmtDate(s.date)}`} onClose={() => setAdding(false)} />}
    </>
  );
}
