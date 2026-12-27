// Pose / technique editor (developer-facing). Mounted by the app shell for routes beginning /lab/editor.
//
//   /lab/editor                      list: custom demos, built-ins (opened as copies), new, import
//   /lab/editor/<customDemoId>       the editor for one stored custom demo
//   /lab/editor/new?from=<demoId>    create an editable copy of a built-in (or custom) demo, then open it
//   /lab/editor/new?blank=1          create a blank two-athlete demo, then open it
//
// Optional on every route: ?q=low|medium|high forces the 3D quality (used by the dev harness / screenshots).
import { useEffect, useRef, useState, type JSX } from 'react';
import { href, nav, safeDecode } from '../../app/router';
import { db, localIso } from '../../data/db';
import { demoById } from '../../demos';
import type { TechniqueDemo } from '../../engine/demo';
import type { Quality } from '../../engine/stage';
import { copyOfDemo, importDemo, newBlankDemo, normalizeDemo } from '../../logic/editorState';
import { IBack } from '../../ui/icons';
import { Empty, ErrorNote, Loader } from '../../ui/kit';
import { EditorList, newDemoId, storeDemo } from './EditorList';
import { takePending, Workspace } from './Workspace';
import './editor.css';

const QUALITIES = ['low', 'medium', 'high'];

export function EditorScreen({ parts, query }: { parts: string[]; query: URLSearchParams }): JSX.Element {
  const id = parts[2];
  const q = query.get('q');
  const quality = q && QUALITIES.includes(q) ? (q as Quality) : undefined;
  const qs = quality ? `?q=${quality}` : '';
  const listPath = `/lab/editor${qs}`;
  const editorPath = (demoId: string) => `/lab/editor/${encodeURIComponent(demoId)}${qs}`;

  if (!id) return <EditorList editorPath={editorPath} />;
  if (id === 'new') return <CreateAndOpen from={query.get('from')} editorPath={editorPath} listPath={listPath} />;
  return <LoadAndEdit key={id} id={safeDecode(id)} quality={quality} listPath={listPath} />;
}

type Loaded = { state: 'loading' } | { state: 'missing' } | { state: 'error'; errors: string[] } | { state: 'ready'; demo: TechniqueDemo };

function LoadAndEdit({ id, quality, listPath }: { id: string; quality?: Quality; listPath: string }) {
  const [rec, setRec] = useState<Loaded>({ state: 'loading' });
  useEffect(() => {
    let alive = true;
    db.customDemos.get(id).then(async (r) => {
      if (!alive) return;
      if (!r) { setRec({ state: 'missing' }); return; }
      // edits made in the last moment before the page was closed are stashed in localStorage: finish that save
      const pending = takePending(id);
      const stashed = pending ? importDemo(pending) : null;
      if (stashed?.ok) {
        const demo = normalizeDemo({ ...stashed.demo, id: r.id });
        await db.customDemos.put({ id: r.id, demo, updatedAt: localIso() });
        if (alive) setRec({ state: 'ready', demo });
        return;
      }
      const checked = importDemo(r.demo);
      if (!checked.ok) { setRec({ state: 'error', errors: checked.errors }); return; }
      setRec({ state: 'ready', demo: normalizeDemo({ ...checked.demo, id: r.id }) });
    }).catch((e) => { if (alive) setRec({ state: 'error', errors: [e instanceof Error ? e.message : 'The demo could not be read from this device.'] }); });
    return () => { alive = false; };
  }, [id]);

  if (rec.state === 'loading') return <div className="page"><Loader label="Opening demo" /></div>;
  if (rec.state === 'ready') return <Workspace id={id} initial={rec.demo} quality={quality} listHref={href(listPath)} />;
  const builtIn = demoById(id);
  return (
    <div className="page">
      <a className="linkish row ed-back" href={href(listPath)} data-back><IBack size={16} />Editor</a>
      {rec.state === 'missing' ? (
        <Empty title="No such custom demo" action={builtIn
          ? <button className="btn primary" onClick={() => nav(`/lab/editor/new?from=${encodeURIComponent(id)}${quality ? `&q=${quality}` : ''}`)}>Edit a copy</button>
          : <a className="btn" href={href(listPath)}>Back to the list</a>}>
          {builtIn ? `“${builtIn.name}” is a built-in demo. Built-ins are never modified — the editor works on a copy.` : 'It may have been deleted on this device.'}
        </Empty>
      ) : (
        <>
          <ErrorNote>
            <b>This demo is damaged and cannot be opened.</b>
            <ul className="prose small" style={{ marginTop: 6 }}>{rec.errors.slice(0, 6).map((e, i) => <li key={i}>{e}</li>)}</ul>
          </ErrorNote>
          <a className="btn" href={href(listPath)}>Back to the list</a>
        </>
      )}
    </div>
  );
}

/** /lab/editor/new — create the demo, then replace the route with its editor. */
function CreateAndOpen({ from, editorPath, listPath }: { from: string | null; editorPath: (id: string) => string; listPath: string }) {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    if (!started.current) {
      // run once even when effects are double-invoked in development, so only one demo is created
      started.current = true;
      (async () => {
        const newId = newDemoId();
        let demo: TechniqueDemo;
        if (from) {
          const src = demoById(from) ?? (await db.customDemos.get(from))?.demo;
          if (!src) { if (mounted.current) setError(`There is no demo with the id “${from}”.`); return; }
          demo = copyOfDemo(newId, src);
        } else demo = newBlankDemo(newId);
        await storeDemo(demo);
        if (mounted.current) nav(editorPath(newId), true);
      })().catch((e) => { if (mounted.current) setError(e instanceof Error ? e.message : 'The demo could not be created.'); });
    }
    return () => { mounted.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!error) return <div className="page"><Loader label="Creating demo" /></div>;
  return (
    <div className="page">
      <a className="linkish row ed-back" href={href(listPath)} data-back><IBack size={16} />Editor</a>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
