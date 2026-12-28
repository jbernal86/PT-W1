// When to mention a backup. Everything lives on the device, so a backup file is the only other copy. The reminder says how
// many sessions would be lost, appears only once that is worth mentioning, and can be put off.

/** This many sessions without a backup, or anything new after STALE, is worth a line. */
export const BACKUP_EVERY = 8;
export const STALE_DAYS = 30;

export interface BackupState {
  /** when the newest backup that holds this device's data was made */
  last: string | null;
  /** that backup is the file the device was restored from */
  restored: boolean;
  /** sessions logged since, or all of them when there is none */
  since: number;
}
/** What "Not now" remembers: the count and the backup it was said about. */
export interface BackupSnooze { since: number; last: string | null }

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);

export function backupState(sessions: { createdAt: string }[], exported: string | null, restoredFrom: string | null): BackupState {
  const restored = Number.isFinite(time(restoredFrom)) && !(time(exported) >= time(restoredFrom));
  const last = restored ? restoredFrom : exported;
  const at = time(last);
  if (!Number.isFinite(at)) return { last: null, restored: false, since: sessions.length };
  return { last, restored, since: sessions.filter((s) => time(s.createdAt) > at).length };
}

export function backupReminder(state: BackupState, snooze: BackupSnooze | null, now: Date): string | null {
  const { since, last } = state;
  const old = last !== null && now.getTime() - time(last) >= STALE_DAYS * 86_400_000;
  if (since < BACKUP_EVERY && !(old && since > 0)) return null;
  if (snooze && snooze.last === last && since < snooze.since + BACKUP_EVERY) return null;
  const sessions = `${since} session${since === 1 ? '' : 's'}`;
  return last === null ? `${sessions} logged and no backup yet.` : `${sessions} since your last backup.`;
}
