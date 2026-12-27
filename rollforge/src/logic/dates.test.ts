import { describe, expect, it } from 'vitest';
import { addDays, dateProblem, dayDiff, isValidDate, isWithinLastDays, isoDate, isoWeek, isoWeekKey, parseDate, startOfDay, startOfWeek, toLocalIso } from './dates';

// All dates are built from local components, so these tests hold in any time zone.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('parseDate', () => {
  it('reads a date-only string as LOCAL midnight, not UTC', () => {
    const d = parseDate('2026-12-27');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 27, 0, 0]);
  });

  it('reads a zone-less date-time as local wall-clock time', () => {
    const d = parseDate('2026-12-27T19:30');
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([27, 19, 30]);
    expect(parseDate('2026-12-27 19:30:05').getSeconds()).toBe(5);
  });

  it('keeps an explicit instant and copies Date input', () => {
    expect(parseDate('2026-06-01T10:00:00.000Z').getTime()).toBe(Date.UTC(2026, 5, 1, 10));
    const src = at(2026, 3, 4);
    const copy = parseDate(src);
    expect(copy).not.toBe(src);
    expect(copy.getTime()).toBe(src.getTime());
  });

  it('returns an Invalid Date for garbage instead of throwing', () => {
    expect(isValidDate(parseDate('not a date'))).toBe(false);
    expect(isValidDate(parseDate('2026-12-27'))).toBe(true);
  });
});

describe('startOfWeek (Monday)', () => {
  it('maps every day of a week to its Monday', () => {
    // 2026-12-21 is a Monday, 2026-12-27 a Sunday
    for (let day = 21; day <= 27; day++) expect(isoDate(startOfWeek(at(2026, 12, day, 23, 59)))).toBe('2026-12-21');
    expect(isoDate(startOfWeek(at(2026, 12, 28, 0, 0)))).toBe('2026-12-28');
  });

  it('returns local midnight and crosses month and year boundaries', () => {
    const monday = startOfWeek(at(2027, 1, 1, 15)); // Friday 1 Jan 2027
    expect(toLocalIso(monday)).toBe('2026-12-28T00:00:00');
    expect(isoDate(startOfWeek(at(2026, 3, 1)))).toBe('2026-02-23'); // Sunday 1 March
  });
});

describe('dayDiff', () => {
  it('counts calendar days, not 24-hour blocks', () => {
    expect(dayDiff(at(2026, 12, 27, 23, 59), at(2026, 12, 28, 0, 1))).toBe(1);
    expect(dayDiff(at(2026, 12, 27, 0, 1), at(2026, 12, 27, 23, 59))).toBe(0);
    expect(dayDiff(at(2026, 12, 28), at(2026, 12, 27))).toBe(-1);
    expect(dayDiff(at(2026, 12, 31), at(2027, 1, 1))).toBe(1);
    expect(dayDiff(at(2024, 2, 28), at(2024, 3, 1))).toBe(2); // leap day
  });
});

describe('addDays', () => {
  it('moves by calendar days and keeps the wall-clock time', () => {
    expect(toLocalIso(addDays(at(2026, 12, 30, 19, 30), 3))).toBe('2027-01-02T19:30:00');
    expect(toLocalIso(addDays(at(2026, 3, 1, 8, 0), -1))).toBe('2026-02-28T08:00:00');
  });

  it('does not mutate its input', () => {
    const d = at(2026, 5, 5);
    addDays(d, 10);
    expect(isoDate(d)).toBe('2026-05-05');
  });

  it('stays consistent with dayDiff and startOfDay on every day of a year (covers daylight-saving changes where the zone has them)', () => {
    const jan1 = at(2026, 1, 1, 0, 0);
    for (let i = 0; i < 366; i++) {
      const d = addDays(jan1, i);
      expect(dayDiff(jan1, d)).toBe(i);
      expect(startOfDay(d).getDate()).toBe(d.getDate());
      expect(dayDiff(startOfWeek(d), d)).toBeGreaterThanOrEqual(0);
      expect(dayDiff(startOfWeek(d), d)).toBeLessThanOrEqual(6);
      expect(startOfWeek(d).getDay()).toBe(1);
    }
  });
});

describe('isoDate / toLocalIso', () => {
  it('formats local components with zero padding', () => {
    expect(isoDate(at(2026, 1, 5, 23, 59))).toBe('2026-01-05');
    expect(toLocalIso(new Date(2026, 0, 5, 7, 8, 9))).toBe('2026-01-05T07:08:09');
  });

  it('round-trips through parseDate', () => {
    const d = new Date(2026, 6, 14, 6, 45, 30);
    expect(parseDate(toLocalIso(d)).getTime()).toBe(d.getTime());
    expect(parseDate(isoDate(d)).getTime()).toBe(startOfDay(d).getTime());
  });
});

describe('isoWeek', () => {
  it('follows ISO-8601 around year boundaries', () => {
    expect(isoWeekKey(at(2026, 12, 27))).toBe('2026-W52');
    expect(isoWeekKey(at(2026, 12, 28))).toBe('2026-W53'); // 2026 has 53 ISO weeks
    expect(isoWeekKey(at(2027, 1, 3))).toBe('2026-W53');
    expect(isoWeekKey(at(2027, 1, 4))).toBe('2027-W01');
    expect(isoWeek(at(2021, 1, 3))).toEqual({ year: 2020, week: 53 });
    expect(isoWeek(at(2025, 12, 29))).toEqual({ year: 2026, week: 1 });
  });
});

describe('isWithinLastDays', () => {
  const now = at(2026, 12, 27, 9, 0);
  it('counts today as day 1 and excludes the future', () => {
    expect(isWithinLastDays(at(2026, 12, 27, 22, 0), now, 1)).toBe(true); // later today still counts
    expect(isWithinLastDays(at(2026, 12, 21, 0, 0), now, 7)).toBe(true);
    expect(isWithinLastDays(at(2026, 12, 20, 23, 59), now, 7)).toBe(false);
    expect(isWithinLastDays(at(2026, 12, 28, 0, 0), now, 7)).toBe(false);
    expect(isWithinLastDays(new Date(NaN), now, 7)).toBe(false);
  });
});

describe('dateProblem', () => {
  const max = '2026-06-15';
  it('accepts a real date up to the latest day', () => {
    expect(dateProblem('2020-02-29', 'the belt date', { max })).toBeNull();
    expect(dateProblem(max, 'the belt date', { max })).toBeNull();
  });
  it('asks for a missing date only when it is required', () => {
    expect(dateProblem('', 'the belt date')).toBe('Pick the belt date.');
    expect(dateProblem('', 'the belt date', { required: false })).toBeNull();
  });
  it('rejects days that do not exist, slipped years and the future, each with its own reason', () => {
    for (const bad of ['2026-02-30', '2025-02-29', '2026-13-01', '2026-6-1', 'soon']) expect(dateProblem(bad, 'the belt date', { max }), bad).toMatch(/not a real date/);
    expect(dateProblem('0026-06-01', 'the belt date', { max })).toMatch(/year 26/);
    expect(dateProblem('2205-06-01', 'the belt date', { max })).toMatch(/in the future/);
    expect(dateProblem('2026-06-16', 'the date', { max, tooLate: 'Too late.' })).toBe('Too late.');
  });
});
