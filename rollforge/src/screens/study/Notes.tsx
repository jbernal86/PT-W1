// TRAIN > NOTES: questions for the instructor, bookmarks and notes (those relevant now first, with why), and review
// collections. COLLECTION: one collection of techniques and notes that can be put into the review queue together.
import { useMemo, useState } from 'react';
import { back, href, nav } from '../../app/router';
import { useCoachInput, useStoredSessions } from '../../app/useCoach';
import { offerUndo } from '../../app/undo';
import { useProfile } from '../../data/db';
import { addToCollection, createCollection, deleteCollection, queueForReview, removeFromCollection, restoreCollection, updateCollection } from '../../data/notes';
import type { ReviewCollection, StudyNote } from '../../data/types';
import { TECHNIQUES, searchTechniques, techniqueById } from '../../data/techniques';
import { instructorQuestions, resurface } from '../../logic/studyNotes';
import { suggestedQuestions } from '../../logic/training';
import { demoForTechnique } from '../../demos';
import { ActionBar, Collapsible, Empty, Field, PageHeader, PageSkeleton, Section, Sheet, useSave } from '../../ui/kit';
import { NoteItem } from '../../ui/NoteItem';
import { UndoNote } from '../../ui/UndoNote';
import { AddNoteSheet, SaveQuestion, plural, useStoredCollections, useStoredNotes } from '../../ui/study';
import { sentenceCase } from '../../ui/names';
import { withShownNames } from '../../ui/shownNames';
import { IChevron, IClose, IEdit, IPlus, IReplay, ISearch, ITrash } from '../../ui/icons';
import '../../styles/study.css';

const collectionSize = (c: ReviewCollection) => [plural(c.techniqueIds.length, 'technique'), c.noteIds?.length ? plural(c.noteIds.length, 'note') : ''].filter(Boolean).join(' · ');

function CollectionSheet({ existing, onClose }: { existing?: ReviewCollection; onClose: () => void }) {
  const write = useSave();
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    let id = existing?.id ?? '';
    const ok = await write(async () => { if (existing) await updateCollection(existing.id, { name, description }); else id = await createCollection(name, [], description); }, existing ? 'Collection updated' : 'Collection created');
    if (!ok) { setBusy(false); return; }
    onClose();
    if (!existing) nav('/train/collections/' + id);
  };
  return (
    <Sheet title={existing ? 'Edit collection' : 'New collection'} onClose={onClose} keepsTyping
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn primary grow" disabled={!name.trim() || busy} onClick={() => { void save(); }}>{existing ? 'Save' : 'Create'}</button></>}>
      <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Side control week" /></Field>
      <Field label="What it is for (optional)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
    </Sheet>
  );
}

export function NotesTab({ ask, onAsked }: { ask: boolean; onAsked: () => void }) {
  const profile = useProfile();
  const input = useCoachInput(profile);
  const notes = useStoredNotes();
  const sessions = useStoredSessions();
  const collections = useStoredCollections();
  const [adding, setAdding] = useState<StudyNote['kind'] | null>(null);
  const [making, setMaking] = useState(false);
  const view = useMemo(() => {
    if (!notes || !sessions) return null;
    const now = new Date();
    const q = instructorQuestions(notes);
    const surfaced = resurface({ notes, sessions, techniques: TECHNIQUES, now });
    const why = new Map(surfaced.items.map((i) => [i.note.id, i.reasons]));
    const rank = new Map(surfaced.items.map((i, k) => [i.note.id, k]));
    const rest = notes.filter((n) => n.kind !== 'question' && n.status === 'open')
      .sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || b.createdAt.localeCompare(a.createdAt));
    const closed = notes.filter((n) => n.status === 'done').sort((a, b) => (b.resolvedAt ?? b.updatedAt).localeCompare(a.resolvedAt ?? a.updatedAt));
    return { open: q.open, rest, closed, why };
  }, [notes, sessions]);
  const suggested = useMemo(() => (input && notes ? suggestedQuestions({ ...input, notes }, new Date()).filter((s) => !s.noteId && !notes.some((n) => n.kind === 'question' && n.text === s.text)) : []), [input, notes]);

  const sheet = ask ? 'question' : adding;
  if (!view || !collections) return <div role="status" aria-busy="true"><span className="sr-only">Loading</span><div className="skel" style={{ height: 64 }} /></div>;
  const { open, rest, closed, why } = view;
  return (
    <div className="stack loose">
      <UndoNote place="note" />
      <UndoNote place="collection" />
      <Section title="Ask your instructor" count={open.length || undefined} tight>
        {open.length > 0 && <div>{open.map((n) => <NoteItem key={n.id} note={n} reasons={why.get(n.id)} full />)}</div>}
        {open.length === 0 && <p className="small muted">No open questions. Write one when it comes to mind and it is here before class.</p>}
        <button type="button" className="btn primary block" onClick={() => setAdding('question')}><IPlus size={18} />Add a question</button>
        {suggested.length > 0 && (
          <div className="folds">
            <Collapsible title="Suggested from your journal" meta={suggested.length} level={3}>
              <ul className="st-questions">
                {suggested.map((s) => (
                  <li key={s.text}>
                    <p>{withShownNames(s.text)}</p>
                    <p className="tiny dim">{withShownNames(s.why)}</p>
                    <SaveQuestion note={{ text: s.text, problemId: s.problemId, techniqueId: s.techniqueId }} notes={notes} />
                  </li>
                ))}
              </ul>
            </Collapsible>
          </div>
        )}
      </Section>

      <Section title="Notes and bookmarks" count={rest.length || undefined} tight>
        {rest.length > 0 ? <div>{rest.map((n) => <NoteItem key={n.id} note={n} reasons={why.get(n.id)} full />)}</div>
          : <p className="small muted">Keep a thought here, or bookmark an exact moment from the 3D player’s options.</p>}
        <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding('note')}><IPlus size={16} />Add a note</button>
      </Section>

      <Section title="Review collections" count={collections.length || undefined} tight>
        {collections.length > 0 ? (
          <div className="list">
            {[...collections].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
              <a key={c.id} className="item" href={href('/train/collections/' + c.id)}>
                <div className="grow"><div className="item-t">{c.name}</div><div className="item-s">{collectionSize(c)}</div></div>
                <IChevron className="chev" size={18} />
              </a>
            ))}
          </div>
        ) : <p className="small muted">Group techniques you want to go over together, then put them all in your review queue at once.</p>}
        <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setMaking(true)}><IPlus size={16} />New collection</button>
      </Section>

      {closed.length > 0 && (
        <div className="folds">
          <Collapsible title="Answered and done" meta={closed.length}>
            <div>{closed.map((n) => <NoteItem key={n.id} note={n} full />)}</div>
          </Collapsible>
        </div>
      )}
      {sheet && <AddNoteSheet kind={sheet} onClose={() => { setAdding(null); if (ask) onAsked(); }} />}
      {making && <CollectionSheet onClose={() => setMaking(false)} />}
    </div>
  );
}

function AddTechniques({ collection, onClose }: { collection: ReviewCollection; onClose: () => void }) {
  const write = useSave();
  const [q, setQ] = useState('');
  const found = q.trim() ? searchTechniques({ q }).filter((t) => !collection.techniqueIds.includes(t.id)).slice(0, 8) : [];
  return (
    <Sheet title="Add techniques" onClose={onClose} footer={<button className="btn primary block" onClick={onClose}>Done</button>}>
      <div className="search"><ISearch size={20} /><input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search techniques" aria-label="Search techniques" /></div>
      <p className="tiny dim" role="status">{plural(collection.techniqueIds.length, 'technique')} in this collection</p>
      <div className="list">
        {found.map((t) => (
          <button key={t.id} type="button" className="item" onClick={() => { void write(() => addToCollection(collection.id, { techniqueId: t.id }), 'Added'); }}>
            <span className="grow item-t">{sentenceCase(t.name)}</span><IPlus size={18} />
          </button>
        ))}
      </div>
      {q.trim() && !found.length && <p className="small muted">Nothing else matches.</p>}
    </Sheet>
  );
}

export function CollectionScreen({ id }: { id: string }) {
  const collections = useStoredCollections();
  const notes = useStoredNotes();
  const write = useSave();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  if (!collections || !notes) return <PageSkeleton />;
  const c = collections.find((x) => x.id === id);
  if (!c) return <div className="page"><Empty title="Collection not found" action={<a className="btn" href={href('/train/notes')}>Back to your notes</a>} /></div>;
  const techniques = c.techniqueIds.flatMap((t) => techniqueById(t) ?? []);
  const kept = (c.noteIds ?? []).flatMap((n) => notes.find((x) => x.id === n) ?? []);
  const loose = notes.filter((n) => n.status === 'open' && !c.noteIds?.includes(n.id));
  const review = async () => {
    if (await write(async () => { for (const t of techniques) await queueForReview(t.id); }, `${plural(techniques.length, 'technique')} in today’s review`)) nav('/train/review');
  };
  const remove = async () => {
    if (await write(() => deleteCollection(c.id), 'Collection deleted')) {
      offerUndo('collection', { text: `Collection deleted: ${c.name}`, done: 'Collection restored', putBack: () => restoreCollection(c) });
      back('/train/notes');
    }
  };
  return (
    <div className="page has-actionbar fl-fill">
      <PageHeader title={c.name} sub={c.description} eyebrow={collectionSize(c)} back={{ label: 'Notes', onClick: () => back('/train/notes') }}
        actions={<button className="icon-btn" aria-label="Edit name and description" onClick={() => setEditing(true)}><IEdit size={18} /></button>} />
      <Section title="Techniques" count={techniques.length || undefined} tight>
        {techniques.length > 0 ? (
          <div className="list">
            {techniques.map((t) => (
              <div key={t.id} className="st-pair">
                <a className="item grow" href={href('/learn/t/' + t.id)}>
                  <span className="grow item-t">{sentenceCase(t.name)}</span>
                  {demoForTechnique(t.id) && <span className="tag">3D</span>}
                  <IChevron className="chev" size={18} />
                </a>
                <button type="button" className="icon-btn" aria-label={`Remove ${t.name}`} onClick={() => { void write(() => removeFromCollection(c.id, { techniqueId: t.id }), 'Removed'); }}><IClose size={18} /></button>
              </div>
            ))}
          </div>
        ) : <p className="small muted">Nothing in it yet.</p>}
        <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding(true)}><IPlus size={16} />Add techniques</button>
      </Section>
      {(kept.length > 0 || loose.length > 0) && (
        <Section title="Notes" count={kept.length || undefined} tight>
          {kept.map((n) => (
            <div key={n.id}>
              <NoteItem note={n} />
              <button type="button" className="btn sm quiet" onClick={() => { void write(() => removeFromCollection(c.id, { noteId: n.id }), 'Removed'); }}>Remove from collection</button>
            </div>
          ))}
          {loose.length > 0 && (
            <select className="select" aria-label="Add a note to this collection" value="" onChange={(e) => { const v = e.target.value; if (v) void write(() => addToCollection(c.id, { noteId: v }), 'Added'); }}>
              <option value="">Add a note…</option>
              {loose.map((n) => <option key={n.id} value={n.id}>{(n.text || 'Bookmark').slice(0, 60)}</option>)}
            </select>
          )}
        </Section>
      )}
      <button type="button" className="btn ghost danger" style={{ alignSelf: 'flex-start' }} onClick={() => { void remove(); }}><ITrash size={18} />Delete collection</button>
      <ActionBar label="Collection">
        <button className="btn primary block" disabled={!techniques.length} onClick={() => { void review(); }}><IReplay size={18} />Review these</button>
      </ActionBar>
      {editing && <CollectionSheet existing={c} onClose={() => setEditing(false)} />}
      {adding && <AddTechniques collection={c} onClose={() => setAdding(false)} />}
    </div>
  );
}
