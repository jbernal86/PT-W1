import { describe, expect, it } from 'vitest';
import { attendance, calendar, recordStart } from './attendance';
import { blankSession } from '../data/actions';
import type { DayOff } from '../data/types';

const now = new Date(2026, 11, 30, 9, 0); // Wednesday 30 December 2026
const on = (day: string) => blankSession({ date: `${day}T19:00:00` });
const off = (id: string, reason: DayOff['reason']): DayOff => ({ id, reason, updatedAt: `${id}T08:00:00` });

describe('attendance', () => {
  const sessions = [on('2026-12-28'), on('2026-12-28'), on('2026-12-21')];
  const marks = [off('2026-12-29', 'hurt'), off('2026-12-23', 'rest'), off('2026-12-21', 'sick')];
  const start = recordStart(sessions, marks, '2026-12-20T10:00:00');

  it('counts days, not sessions, and a trained day beats a mark', () => {
    const a = attendance(sessions, marks, start, now);
    expect(a).toMatchObject({ span: 11, trained: 2, lastTrained: 2 });
    expect(a.off).toEqual({ rest: 1, hurt: 1, sick: 0, busy: 0, skipped: 0 });
  });

  it('never calls an empty day skipped, and does not count today as empty', () => {
    const a = attendance(sessions, marks, start, now);
    expect(a.blank).toBe(11 - 2 - 2 - 1); // 11 days less trained, marked and today
  });

  it('has nothing to say before the record starts or after today', () => {
    const weeks = calendar(sessions, marks, start, now, 2);
    expect(weeks).toHaveLength(2);
    expect(weeks[0][0]).toMatchObject({ key: '2026-12-21', state: 'trained' });
    expect(weeks[1].map((d) => d.state)).toEqual(['trained', 'hurt', 'blank', 'future', 'future', 'future', 'future']);
    expect(calendar([], [], '2026-12-29', now, 1)[0][0].state).toBe('before');
  });

  it('works across a year end and a clock change', () => {
    const a = attendance([on('2026-12-25')], [], '2026-12-25', new Date(2027, 0, 2, 23, 30));
    expect(a).toMatchObject({ lastTrained: 8, span: 9, blank: 7 });
  });

  it('says nothing was ever logged rather than guessing', () => {
    expect(attendance([], [], '2026-12-30', now)).toMatchObject({ lastTrained: null, span: 1, blank: 0 });
  });
});
