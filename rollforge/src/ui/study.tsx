// Pieces the study screens share: the stored notes, a technique row, saving a question, and the labels for a moment in a demo.
import { useState } from 'react';
import { href } from '../app/router';
import { db, useLive } from '../data/db';
import { addNote, type NewNote } from '../data/notes';
import type { DemoMoment, ReviewCollection, StudyNote } from '../data/types';
import { demoById } from '../demos';
import { sentenceCase } from './names';
import { Field, Seg, Sheet, useSave } from './kit';
import { ICheck, IChevron, IPlus } from './icons';
import '../styles/study.css';

/** undefined while still being read, so that "no notes" is only said once it is true */
export const useStoredNotes = (): StudyNote[] | undefined => useLive(() => db.notes.toArray(), []);
export const useStoredCollections = (): ReviewCollection[] | undefined => useLive(() => db.collections.orderBy('id').toArray(), []);

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** "Scissor sweep · step 3, Pull and kick · 0:04". Empty when the demonstration is not there any more. */
export function momentLabel(m: DemoMoment): string {
  const demo = demoById(m.demoId);
  if (!demo) return '';
  const step = demo.steps[m.step];
  return [sentenceCase(demo.name), `step ${m.step + 1}${step ? `, ${step.title}` : ''}`, m.time !== undefined ? clock(m.time) : ''].filter(Boolean).join(' · ');
}

/** Where a moment plays: the technique page when there is one, the Lab otherwise. */
export function momentHref(m: DemoMoment): string {
  const demo = demoById(m.demoId);
  const at = `?step=${m.step + 1}${m.time !== undefined ? `&at=${m.time.toFixed(1)}` : ''}`;
  return href((demo?.techniqueId ? `/learn/t/${demo.techniqueId}` : `/lab/d/${m.demoId}`) + at);
}

export function TechRow({ id, name, sub, demoId, tag }: { id: string; name: string; sub?: React.ReactNode; demoId?: string; tag?: React.ReactNode }) {
  return (
    <a className="item" href={href('/learn/t/' + id)}>
      <div className="grow">
        <div className="item-t">{sentenceCase(name)}</div>
        {sub && <div className="item-s">{sub}</div>}
      </div>
      {tag}
      {demoId && <span className="tag" title="Has a 3D demonstration">3D</span>}
      <IChevron className="chev" size={18} />
    </a>
  );
}

/** Writes one question for the instructor, once: it says "Saved" while the same open question is in the journal. */
export function SaveQuestion({ note, notes }: { note: Omit<NewNote, 'kind'>; notes: StudyNote[] | undefined }) {
  const write = useSave();
  const [busy, setBusy] = useState(false);
  const have = !!notes?.some((n) => n.kind === 'question' && n.status === 'open' && n.text === note.text.trim());
  if (have) return <span className="tag ok"><ICheck size={12} style={{ marginRight: 4 }} />In your questions</span>;
  return (
    <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={busy || !notes} aria-label={`Save question: ${note.text}`}
      onClick={async () => { setBusy(true); await write(() => addNote({ ...note, kind: 'question' }), 'Saved to your questions'); setBusy(false); }}>
      <IPlus size={16} />Save question
    </button>
  );
}

export const NOTE_KIND_LABEL: Record<StudyNote['kind'], string> = { question: 'Question', note: 'Note', bookmark: 'Bookmark' };

/** Write a note or a question, or keep a moment of a demonstration (then the words are optional). */
export function AddNoteSheet({ context, about, onClose, kind: first = 'note' }: {
  context?: Partial<Omit<NewNote, 'kind' | 'text'>>;
  /** what it is about, in words, shown above the text */
  about?: string;
  onClose: () => void;
  kind?: StudyNote['kind'];
}) {
  const write = useSave();
  const moment = context?.moment;
  const [kind, setKind] = useState<StudyNote['kind']>(first);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const can = !!text.trim() || (kind === 'bookmark' && !!moment);
  const options: { value: StudyNote['kind']; label: string }[] = [
    ...(moment ? [{ value: 'bookmark' as const, label: 'Bookmark' }] : []),
    { value: 'question', label: 'Question' }, { value: 'note', label: 'Note' },
  ];
  const save = async () => {
    if (!can || busy) return;
    setBusy(true);
    const done = kind === 'question' ? 'Saved to your questions' : kind === 'bookmark' ? 'Moment bookmarked' : 'Note saved';
    if (await write(() => addNote({ ...context, kind, text }), done)) onClose();
    else setBusy(false);
  };
  const title = moment ? 'This moment' : kind === 'question' ? 'Question for your instructor' : 'New note';
  return (
    <Sheet title={title} onClose={onClose} keepsTyping
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary grow" onClick={() => { void save(); }} disabled={!can || busy}><ICheck size={20} />Save</button></>}>
      {(about || moment) && <p className="small muted">{about ?? momentLabel(moment!)}</p>}
      <Seg label="Kind" value={kind} onChange={setKind} options={options} />
      <Field label={kind === 'question' ? 'What do you want to ask?' : kind === 'bookmark' ? 'Why this moment (optional)' : 'Note'}>
        <textarea className="textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <p className="tiny dim">It comes back before a class it is relevant to, and stays until you mark it done.</p>
    </Sheet>
  );
}
