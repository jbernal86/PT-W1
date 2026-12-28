// /lab/editor — every demo that can be edited: stored custom demos, and built-ins (always opened as a copy).
import { useRef, useState } from 'react';
import { cameFrom, href, nav } from '../../app/router';
import { offerUndo } from '../../app/undo';
import { deleteDemo, putBack, type Removed } from '../../data/remove';
import { UndoNote } from '../../ui/UndoNote';
import { db, downloadJson, localIso, uid, useLive } from '../../data/db';
import type { CustomDemo } from '../../data/types';
import { ALL_DEMOS, POSITION_DEMOS } from '../../demos';
import type { TechniqueDemo } from '../../engine/demo';
import { copyOfDemo, duration, exportDemo, exportFileName, importDemoText, newBlankDemo, newFromPosition, normalizeDemo } from '../../logic/editorState';
import { IChevron, ICopy, IDownload, IEdit, IPlus, ITrash, IUpload } from '../../ui/icons';
import { Confirm, Empty, ErrorNote, Loader, Sheet, relDay, useSave, useToast, PageHeader } from '../../ui/kit';
import { pendingKey } from './Workspace';

export const newDemoId = () => `custom-${uid().replace(/-/g, '').slice(0, 10)}`;
export async function storeDemo(demo: TechniqueDemo): Promise<void> {
  await db.customDemos.put({ id: demo.id, demo, updatedAt: localIso() });
}

const summary = (d: TechniqueDemo) => `${d.keys.length} keys · ${d.steps.length} step${d.steps.length === 1 ? '' : 's'} · ${duration(d).toFixed(1)} s`;

export function EditorList({ editorPath }: { editorPath: (id: string) => string }) {
  const toast = useToast();
  const write = useSave();
  // the editor is opened from Settings; a link to it from elsewhere goes back where it came from
  const [from] = useState(() => cameFrom('/lab/editor', '/settings'));
  const customs = useLive(() => db.customDemos.toArray().then((rows) => rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))), [], undefined as CustomDemo[] | undefined);
  const [position, setPosition] = useState(POSITION_DEMOS[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [importErr, setImportErr] = useState<{ file: string; errors: string[] } | null>(null);
  const [importNote, setImportNote] = useState<{ name: string; notes: string[] } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<CustomDemo | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const create = async (make: (id: string) => TechniqueDemo, open = true) => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      const demo = make(newDemoId());
      await storeDemo(demo);
      if (open) nav(editorPath(demo.id));
      return demo;
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The demo could not be saved on this device.');
    } finally { setBusy(false); }
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    setImportErr(null);
    setImportNote(null);
    let text: string;
    try { text = await f.text(); } catch { setImportErr({ file: f.name, errors: ['The file could not be read.'] }); return; }
    const r = importDemoText(text);
    if (!r.ok) { setImportErr({ file: f.name, errors: r.errors }); return; }
    const made = await create((id) => normalizeDemo({ ...r.demo, id }), false);
    if (made) {
      setImportNote({ name: made.name, notes: r.notes });
      toast('Demo imported');
    }
  };

  const duplicate = (c: CustomDemo) => create((id) => copyOfDemo(id, c.demo), false).then((d) => { if (d) toast('Duplicate created'); });
  const rename = async () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    const rec = await db.customDemos.get(renaming.id);
    if (rec && name) await db.customDemos.put({ ...rec, demo: { ...rec.demo, name }, updatedAt: localIso() });
    setRenaming(null);
  };

  const remove = async (c: CustomDemo) => {
    const key = pendingKey(c.id);
    let removed: Removed = [];
    if (!(await write(async () => { removed = await deleteDemo(c.id); }, 'Demo deleted'))) return;
    let unsaved: string | null = null; // changes the editor had not written yet belong to it too
    try { unsaved = localStorage.getItem(key); localStorage.removeItem(key); } catch { /* storage unavailable */ }
    offerUndo('demo', { text: `Demo deleted: ${c.demo.name}.`, done: 'Demo restored', putBack: async () => {
      await putBack(removed);
      try { if (unsaved !== null) localStorage.setItem(key, unsaved); } catch { /* storage unavailable */ }
    } });
  };

  return (
    <div className="page wide ed-listpage" data-screen="editor-list">
      <PageHeader title="Technique editor" back={{ label: from.label, to: from.to }}
        sub="Pose two athletes, set the movement between poses and write the steps. What you make stays on this device as a draft that no instructor has checked." />

      <section className="stack">
        <div className="section-h"><h2>Start something</h2></div>
        <div className="ed-start">
          <div className="panel stack tight">
            <span className="label">Blank</span>
            <p className="small muted grow">Both athletes in a neutral standing pose.</p>
            <button className="btn primary" data-act="new-blank" disabled={busy} onClick={() => create((id) => newBlankDemo(id))}><IPlus size={18} />New blank</button>
          </div>
          <div className="panel stack tight">
            <span className="label">From a position</span>
            <select className="select" aria-label="Starting position" value={position} onChange={(e) => setPosition(e.target.value)} data-sel="position">
              {POSITION_DEMOS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button className="btn" data-act="new-from-position" disabled={busy || !position} onClick={() => { const p = POSITION_DEMOS.find((x) => x.id === position); if (p) create((id) => newFromPosition(id, p)); }}><IPlus size={18} />New from position</button>
          </div>
          <div className="panel stack tight">
            <span className="label">From a file</span>
            <p className="small muted grow">A demo exported from this editor.</p>
            <input ref={file} type="file" accept="application/json,.json" className="sr-only" aria-label="Import a demo file" data-input="import" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onImport(f); }} />
            <button className="btn" data-act="import" disabled={busy} onClick={() => file.current?.click()}><IUpload size={18} />Import a demo</button>
          </div>
        </div>
        {importErr && (
          <ErrorNote>
            <div data-note="import-error">
              <b>“{importErr.file}” was not imported.</b> Nothing was changed.
              <ul className="prose small" style={{ marginTop: 6 }}>
                {importErr.errors.slice(0, 6).map((e, i) => <li key={i}>{e}</li>)}
                {importErr.errors.length > 6 && <li>…and {importErr.errors.length - 6} more problem{importErr.errors.length - 6 === 1 ? '' : 's'}.</li>}
              </ul>
            </div>
          </ErrorNote>
        )}
        {importNote && (
          <div className="note" data-note="import-ok"><div><b>Imported “{importNote.name}”.</b> It is in your demos below as a draft.{importNote.notes.map((n, i) => <span key={i}> {n}</span>)}</div></div>
        )}
        {failed && <ErrorNote>{failed}</ErrorNote>}
      </section>

      <section className="stack">
        <div className="section-h"><h2>Your demos</h2>{customs && customs.length > 0 && <span className="label">{customs.length}</span>}</div>
        <UndoNote place="demo" />
        {customs === undefined ? <Loader label="Loading demos" /> : customs.length === 0 ? (
          <Empty title="No demos of your own yet">Start blank, start from a position, or open a copy of a built-in demo below.</Empty>
        ) : (
          <div className="list" data-region="custom-demos">
            {customs.map((c) => (
              <div className="ed-demo-row" key={c.id} data-demo={c.id}>
                <a className="item" href={href(editorPath(c.id))}>
                  <div className="grow">
                    <div className="item-t">{c.demo.name || 'Untitled'}</div>
                    <div className="item-s">{summary(c.demo)} · edited {relDay(c.updatedAt).toLowerCase()}</div>
                  </div>
                  <span className="tag draft">Draft</span>
                  <IChevron className="chev" size={18} />
                </a>
                <div className="ed-demo-acts">
                  <button className="icon-btn" aria-label={`Rename ${c.demo.name}`} title="Rename" data-act="rename" onClick={() => setRenaming({ id: c.id, name: c.demo.name })}><IEdit size={20} /></button>
                  <button className="icon-btn" aria-label={`Duplicate ${c.demo.name}`} title="Duplicate" data-act="duplicate" onClick={() => duplicate(c)}><ICopy size={20} /></button>
                  <button className="icon-btn" aria-label={`Export ${c.demo.name} as a file`} title="Export a file" data-act="export" onClick={() => { downloadJson(exportFileName(c.demo), exportDemo(c.demo)).then((ok) => toast(ok ? 'Demo exported' : 'Export was not saved')); }}><IDownload size={20} /></button>
                  <button className="icon-btn" aria-label={`Delete ${c.demo.name}`} title="Delete" data-act="delete" onClick={() => setDeleting(c)}><ITrash size={20} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="stack">
        <div className="section-h"><h2>Built-in demos</h2><span className="label">Open as a copy</span></div>
        <p className="small muted">Built-ins are never modified. Choosing one makes a copy in your demos and opens it.</p>
        <div className="list" data-region="builtin-demos">
          {ALL_DEMOS.map((d) => (
            <button className="item" key={d.id} data-builtin={d.id} disabled={busy} onClick={() => create((id) => copyOfDemo(id, d))}>
              <div className="grow">
                <div className="item-t">{d.name}</div>
                <div className="item-s">{d.kind === 'position' ? 'Position' : 'Technique'} · {summary(d)}</div>
              </div>
              <span className="cond small dim">Edit a copy</span>
              <IChevron className="chev" size={18} />
            </button>
          ))}
        </div>
      </section>

      {renaming && (
        <Sheet title="Rename demo" onClose={() => setRenaming(null)} footer={<><button className="btn ghost grow" onClick={() => setRenaming(null)}>Cancel</button><button className="btn primary grow" data-act="rename-save" disabled={!renaming.name.trim()} onClick={rename}>Save name</button></>}>
          <label className="field"><span>Name</span>
            <input className="input" autoFocus value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && renaming.name.trim()) void rename(); }} />
          </label>
        </Sheet>
      )}
      {deleting && (
        <Confirm danger title="Delete this demo" confirm="Delete" onClose={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
          body={<>“{deleting.demo.name}” will be removed from this device. You can undo this here straight afterwards.</>} />
      )}
    </div>
  );
}
