// Shown instead of a screen when the on-device database cannot be opened or read: what happened, what to do, and a way
// to save whatever can still be read. The technical text is there, but folded away.
import { useState } from 'react';
import { downloadJson, exportReadable, localDate, openDatabase } from '../data/db';
import { STORAGE_TEXT, useStorageStatus } from '../data/storage';
import { Collapsible } from './kit';
import { IDownload } from './icons';

export function StorageProblem() {
  const st = useStorageStatus();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const t = STORAGE_TEXT[st.kind ?? 'unknown'];
  const trying = st.state === 'opening';
  const rescue = async () => {
    setBusy(true); setNote(null);
    try {
      const { file, rows, failed } = await exportReadable();
      if (!rows) { setNote('Nothing could be read, so there is no file to save.'); return; }
      const saved = await downloadJson(`rollforge-rescue-${localDate()}.json`, file);
      setNote(!saved ? 'The file was not saved.' : failed.length ? `Saved ${rows} records. These could not be read: ${failed.join(', ')}.` : `Saved ${rows} records: everything that is on this device.`);
    } catch { setNote('The file could not be made.'); } finally { setBusy(false); }
  };
  return (
    <div className="page" data-screen="storage-problem" role="alert">
      <h1 className="display d-md">{t.title}</h1>
      <p className="muted">{t.what}</p>
      <ol className="prose">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="row wrap">
        <button className="btn primary" disabled={trying} onClick={() => void openDatabase()}>{trying ? 'Trying' : 'Try again'}</button>
        <button className="btn" onClick={() => location.reload()}>Reload the app</button>
      </div>
      {st.kind !== 'unavailable' && <button className="btn ghost" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={rescue}><IDownload size={18} />{busy ? 'Reading' : 'Save what can be read'}</button>}
      {note && <p className="small" role="status">{note}</p>}
      {st.detail && <div className="folds"><Collapsible title="Technical details"><p className="small muted" style={{ overflowWrap: 'anywhere' }}>{st.detail}</p></Collapsible></div>}
    </div>
  );
}
