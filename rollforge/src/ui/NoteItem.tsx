// One note, question or bookmark, with what can be done with it. Used before class, on the Notes tab and after class.
import { useState } from 'react';
import { href } from '../app/router';
import { offerUndo } from '../app/undo';
import { localIso } from '../data/db';
import { deleteNote, editNote, reopenNote, resolveNote, restoreNote, snoozeNote } from '../data/notes';
import { POSITION_LABEL, type StudyNote } from '../data/types';
import { problemById } from '../data/problems';
import { techniqueById } from '../data/techniques';
import { sentenceCase } from './names';
import { useSave } from './kit';
import { ICheck, IEdit, IPlay, ITrash } from './icons';
import { momentHref, momentLabel, NOTE_KIND_LABEL } from './study';

/** How long "Later" holds a note back. */
export const LATER_DAYS = 7;
const later = () => { const d = new Date(); d.setDate(d.getDate() + LATER_DAYS); return localIso(d); };

export function NoteItem({ note, reasons, full }: { note: StudyNote; reasons?: string[]; full?: boolean }) {
  const write = useSave();
  const [mode, setMode] = useState<'view' | 'answer' | 'edit'>('view');
  const [text, setText] = useState('');
  const technique = note.techniqueId ? techniqueById(note.techniqueId) : undefined;
  const moment = note.moment ? momentLabel(note.moment) : '';
  const problem = note.problemId ? problemById(note.problemId) : undefined;
  const done = note.status === 'done';
  const title = note.text || moment || 'Bookmark';

  const remove = async () => {
    if (await write(() => deleteNote(note.id), `${NOTE_KIND_LABEL[note.kind]} deleted`)) {
      offerUndo('note', { text: `${NOTE_KIND_LABEL[note.kind]} deleted: ${title.slice(0, 60)}`, done: 'Back in your notes', putBack: () => restoreNote(note) });
    }
  };
  const submit = async () => {
    const ok = mode === 'answer' ? await write(() => resolveNote(note.id, text), 'Marked as answered') : await write(() => editNote(note.id, text), 'Note updated');
    if (ok) setMode('view');
  };

  return (
    <div className="st-note">
      <div className="st-actions">
        <span className={`tag${note.kind === 'question' ? ' info' : ''}`}>{NOTE_KIND_LABEL[note.kind]}</span>
        {done && <span className="tag ok">{note.kind === 'question' ? 'Answered' : 'Done'}</span>}
        {technique && <a className="linkish st-link" href={href('/learn/t/' + technique.id)}>{sentenceCase(technique.name)}</a>}
        {!technique && note.position && <span className="tiny dim">{POSITION_LABEL[note.position]}</span>}
        {problem && <a className="linkish st-link" href={href('/train/wrong/' + problem.id)}>{problem.short}</a>}
      </div>
      <p className="item-t">{title}</p>
      {note.moment && note.text && moment && <p className="tiny dim">{moment}</p>}
      {note.answer && <p className="small muted">Answer: {note.answer}</p>}
      {reasons && reasons.length > 0 && <p className="tiny dim">Here because: {reasons.join('; ')}.</p>}
      {mode !== 'view' ? (
        <div className="stack tight">
          <textarea className="textarea" rows={2} autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label={mode === 'answer' ? 'What your instructor said (optional)' : 'Note text'} placeholder={mode === 'answer' ? 'What did they say? (optional)' : ''} />
          <div className="st-actions">
            <button type="button" className="btn sm" onClick={() => { void submit(); }}><ICheck size={16} />Save</button>
            <button type="button" className="btn sm quiet" onClick={() => setMode('view')}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="st-actions">
          {note.moment && moment && <a className="btn sm" href={momentHref(note.moment)}><IPlay size={16} />Play this moment</a>}
          {done ? (
            <button type="button" className="btn sm ghost" onClick={() => { void write(() => reopenNote(note.id), 'Open again'); }}>Reopen</button>
          ) : note.kind === 'question' ? (
            <button type="button" className="btn sm ghost" onClick={() => { setText(''); setMode('answer'); }}><ICheck size={16} />Answered</button>
          ) : (
            <button type="button" className="btn sm ghost" onClick={() => { void write(() => resolveNote(note.id), 'Marked as done'); }}><ICheck size={16} />Done</button>
          )}
          {!done && <button type="button" className="btn sm quiet" onClick={() => { void write(() => snoozeNote(note.id, later()), `Back in ${LATER_DAYS} days`); }}>Later</button>}
          {full && <button type="button" className="icon-btn" aria-label={`Edit: ${title}`} onClick={() => { setText(note.text); setMode('edit'); }}><IEdit size={18} /></button>}
          {full && <button type="button" className="icon-btn" aria-label={`Delete: ${title}`} onClick={() => { void remove(); }}><ITrash size={18} /></button>}
        </div>
      )}
    </div>
  );
}
