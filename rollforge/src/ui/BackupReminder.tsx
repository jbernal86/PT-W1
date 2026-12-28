// One line about backing up, only when enough would be lost (logic/backupReminder.ts). "Not now" puts it off until the same
// number of sessions has been logged again.
import { href } from '../app/router';
import { db, kvGet, kvSet, restoredFrom, useLive } from '../data/db';
import { backupReminder, backupState, type BackupSnooze } from '../logic/backupReminder';
import { useSave } from './kit';
import { IDownload } from './icons';
import '../styles/study.css';

export const BACKUP_SNOOZE_KEY = 'backup.snooze';

export function BackupReminder() {
  const write = useSave();
  const found = useLive(async () => {
    const [sessions, exported, snooze] = await Promise.all([db.sessions.toArray(), kvGet<string | null>('backup.last', null), kvGet<BackupSnooze | null>(BACKUP_SNOOZE_KEY, null)]);
    const state = backupState(sessions, exported, restoredFrom());
    return { state, text: backupReminder(state, snooze, new Date()) };
  }, []);
  if (!found?.text) return null;
  const { state, text } = found;
  return (
    <div className="note st-backup" role="note">
      <IDownload size={18} style={{ flex: 'none', marginTop: 2 }} />
      <div className="grow"><b>{text}</b> A backup file is the only copy outside this device.</div>
      <div className="st-actions">
        <a className="btn sm" href={href('/settings/data')}>Back up</a>
        <button type="button" className="btn sm quiet" onClick={() => { void write(() => kvSet(BACKUP_SNOOZE_KEY, { since: state.since, last: state.last } satisfies BackupSnooze)); }}>Not now</button>
      </div>
    </div>
  );
}
