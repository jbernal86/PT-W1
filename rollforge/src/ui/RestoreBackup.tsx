// Restore from a backup file: pick, check, compare, then replace or merge. Used by Settings > Your data and by the first
// screen of setup (`<RestoreBackup firstRun />`), so a new phone does not need a throwaway profile first.
import { useRef, useState } from 'react';
import { db, readBackupFile, restoreBackup, tableCount, TABLE_LABEL, TABLES, useLive, type CheckedBackup } from '../data/db';
import { nav } from '../app/router';
import { ErrorNote, Sheet, rankLabel, useSave } from './kit';
import { IUpload, IWarn } from './icons';

export const fmtInstant = (iso: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'on an unknown date');
/** What a backup holds, in the order people care about. */
export const DATA_ROWS = [
  ['sessions', 'Sessions'], ['progress', 'Technique states'], ['reviews', 'Reviews'], ['curriculumMarks', 'Study plan marks'],
  ['gamePlans', 'Game plans'], ['tournaments', 'Tournaments'], ['matches', 'Matches'], ['customDemos', 'Custom demos'],
  ['notes', 'Notes, questions and bookmarks'], ['collections', 'Collections'], ['daysOff', 'Days off'],
] as const;

export function RestoreBackup({ firstRun, onRestored }: {
  /** on the first screen of setup: there is nothing to replace or merge with, and the app opens on Home afterwards */
  firstRun?: boolean; onRestored?: (mode: 'replace' | 'merge') => void;
}) {
  const save = useSave();
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState<(CheckedBackup & { name: string }) | null>(null);
  const [busy, setBusy] = useState<'read' | 'write' | null>(null);
  const here = useLive(async () => {
    const out: Record<string, number> = {};
    for (const t of TABLES) out[t] = await db.table(t).count();
    return out;
  }, []);

  const onFile = async (f: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!f) return;
    setErr(null); setBusy('read');
    const v = await readBackupFile(f);
    setBusy(null);
    if (!v.ok) setErr(v.error);
    else if (firstRun && v.noReplace) setErr('This backup has no readable profile, so it cannot set up this device. Set up a profile first, then merge the file under Settings, Your data.');
    else setPending({ ...v, name: f.name });
  };

  const run = async (mode: 'replace' | 'merge') => {
    if (!pending || busy) return;
    setBusy('write'); setErr(null);
    let file = pending.file;
    // a backup made in the middle of setup still opens the app, not setup again
    if (firstRun && !file.data.profile[0].onboarded) file = { ...file, data: { ...file.data, profile: [{ ...file.data.profile[0], onboarded: true }] } };
    let report = { added: 0, updated: 0, kept: 0 };
    let failure: unknown = null;
    try { report = await restoreBackup(file, mode); } catch (e) { failure = e; }
    setBusy(null);
    if (failure) {
      setPending(null);
      setErr((failure as Error).name === 'SafetyCopyError' ? (failure as Error).message : 'The backup could not be written, so nothing was restored. Your data is as it was before.');
      console.error('[restore]', failure);
      return;
    }
    setPending(null);
    await save(() => undefined, mode === 'replace' ? 'Backup restored' : `Merged: ${report.added} added, ${report.updated} updated`);
    onRestored?.(mode);
    if (firstRun) nav('/home', true);
  };

  const damaged = !!pending && pending.skipped.length > 0;
  const lost = pending?.skipped.reduce((n, s) => n + s.n, 0) ?? 0;
  const profile = pending?.file.data.profile[0];
  return (
    <>
      <button type="button" className={`btn block${firstRun ? ' ghost' : ''}`} disabled={busy === 'read'} onClick={() => input.current?.click()}>
        <IUpload size={20} />{busy === 'read' ? 'Checking the file' : firstRun ? 'Restore a backup' : 'Restore from a backup file'}
      </button>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Choose a backup file" />
      {err && <ErrorNote>{err}{/nothing was restored|as it was/i.test(err) ? '' : ' Nothing on this device was changed.'}</ErrorNote>}

      {pending && (
        <Sheet title="Restore this backup?" onClose={() => { if (!busy) setPending(null); }}
          footer={<>
            <button className="btn ghost" disabled={!!busy} onClick={() => setPending(null)}>Cancel</button>
            {pending.noReplace
              ? <button className="btn primary grow" disabled={!!busy} onClick={() => run('merge')}>{busy ? 'Merging' : 'Merge into my data'}</button>
              : <button className={`btn grow ${firstRun ? 'primary' : 'danger'}`} disabled={!!busy} onClick={() => run('replace')}>
                {busy ? 'Restoring' : firstRun ? 'Restore' : damaged ? 'Replace with what is readable' : 'Replace my data'}</button>}
          </>}>
          <p className="small muted" style={{ overflowWrap: 'anywhere' }}>
            <b style={{ color: 'var(--text)' }}>{pending.name}</b><br />
            Exported {fmtInstant(pending.file.exportedAt)}
            {profile ? <> · {profile.name || 'No name'}, {rankLabel(profile.rank)}</> : ' · no profile in the file'}
          </p>
          {damaged && (
            <div className="note warn" role="alert"><IWarn size={18} style={{ flex: 'none', color: 'var(--warn)', marginTop: 1 }} />
              <div>
                <b>This file is damaged. {lost} record{lost === 1 ? '' : 's'} will be left out.</b>
                <ul className="prose small" style={{ marginTop: 6 }}>
                  {pending.skipped.slice(0, 8).map((s) => <li key={s.table + s.reason}>{tableCount(s.table, s.n)}: {s.reason}</li>)}
                  {pending.skipped.length > 8 && <li>and {pending.skipped.length - 8} more kinds of problem</li>}
                </ul>
              </div>
            </div>
          )}
          {pending.trimmed.length > 0 && (
            <p className="small muted">Restored without these unreadable details: {pending.trimmed.slice(0, 6).map((s) => `${s.reason} (${s.n} ${TABLE_LABEL[s.table][s.n === 1 ? 0 : 1]})`).join(', ')}.</p>
          )}
          <table className="fl-table">
            <thead><tr><th>Records</th><th>In the file</th>{!firstRun && <th>Here now</th>}</tr></thead>
            <tbody>{DATA_ROWS.map(([k, l]) => <tr key={k}><td>{l}</td><td className="hot">{pending.counts[k]}</td>{!firstRun && <td>{here?.[k] ?? 0}</td>}</tr>)}</tbody>
          </table>
          {pending.noReplace && <div className="note"><div>{pending.noReplace}</div></div>}
          {!firstRun && !pending.noReplace && (
            <>
              <div className="note red"><IWarn size={18} style={{ flex: 'none', marginTop: 1 }} /><div><b>Replace</b> removes everything in the “Here now” column, including your profile and rank, and loads the file in its place. A safety copy of your current data is kept on this device, so you can undo it.</div></div>
              <div className="stack tight">
                <button className="btn block" disabled={!!busy} onClick={() => run('merge')}>Merge instead</button>
                <span className="fl-hint">Merge adds records that are only in the file. Where both have the same record, the later change wins. Your profile, rank and settings stay as they are here. Records you deleted here come back if the file has them.</span>
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
