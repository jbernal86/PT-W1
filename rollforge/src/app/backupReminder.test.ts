import { describe, expect, it } from 'vitest';
import { backupReminder, backupState, BACKUP_EVERY } from './backupReminder';

const NOW = new Date('2026-06-15T18:00:00');
const made = (n: number, from: string) => Array.from({ length: n }, (_, i) => ({ createdAt: new Date(new Date(from).getTime() + i * 3_600_000).toISOString() }));

describe('where the backup stands', () => {
  it('counts everything when there has never been a backup', () => {
    expect(backupState(made(5, '2026-06-01T10:00:00'), null, null)).toEqual({ last: null, restored: false, since: 5 });
  });
  it('counts only what was logged after the last export', () => {
    const sessions = [...made(3, '2026-05-01T10:00:00'), ...made(2, '2026-06-02T10:00:00')];
    expect(backupState(sessions, '2026-06-01T00:00:00.000Z', null)).toMatchObject({ since: 2, restored: false });
  });
  it('treats the file a device was restored from as its backup, unless a newer export exists', () => {
    expect(backupState([], '2026-05-01T00:00:00.000Z', '2026-06-01T00:00:00')).toMatchObject({ restored: true, last: '2026-06-01T00:00:00' });
    expect(backupState([], '2026-06-10T00:00:00.000Z', '2026-06-01T00:00:00')).toMatchObject({ restored: false, last: '2026-06-10T00:00:00.000Z' });
  });
});

describe('the reminder', () => {
  const never = { last: null, restored: false };
  const old = { last: '2026-04-01T00:00:00.000Z', restored: false };
  const fresh = { last: '2026-06-14T00:00:00.000Z', restored: false };
  it('says nothing for a few sessions', () => {
    expect(backupReminder({ ...never, since: 0 }, null, NOW)).toBeNull();
    expect(backupReminder({ ...never, since: BACKUP_EVERY - 1 }, null, NOW)).toBeNull();
    expect(backupReminder({ ...fresh, since: 2 }, null, NOW)).toBeNull();
  });
  it('speaks after enough sessions, with the count', () => {
    expect(backupReminder({ ...fresh, since: BACKUP_EVERY }, null, NOW)).toBe(`${BACKUP_EVERY} sessions since your last backup.`);
    expect(backupReminder({ ...never, since: 20 }, null, NOW)).toBe('20 sessions logged and no backup yet.');
  });
  it('speaks after a long gap with something new to lose, and only then', () => {
    expect(backupReminder({ ...old, since: 1 }, null, NOW)).toBe('1 session since your last backup.');
    expect(backupReminder({ ...old, since: 0 }, null, NOW)).toBeNull();
  });
  it('stays quiet after "not now" until that many more have been logged', () => {
    const snooze = { since: 10, last: null };
    expect(backupReminder({ ...never, since: 10 }, snooze, NOW)).toBeNull();
    expect(backupReminder({ ...never, since: 10 + BACKUP_EVERY - 1 }, snooze, NOW)).toBeNull();
    expect(backupReminder({ ...never, since: 10 + BACKUP_EVERY }, snooze, NOW)).not.toBeNull();
  });
  it('forgets "not now" once a backup has been made since', () => {
    expect(backupReminder({ ...fresh, since: BACKUP_EVERY }, { since: 30, last: null }, NOW)).not.toBeNull();
  });
});
