import { describe, expect, it } from 'vitest';
import { fmtDate, readableDates, reviewDue } from './kit';

describe('when a review is due', () => {
  const now = new Date(2026, 5, 15, 18, 30);
  it('says a past date was due, and never calls it the next review', () => {
    expect(reviewDue('2026-06-12', now)).toBe('Review was due 3 days ago');
    expect(reviewDue('2026-06-14', now)).toBe('Review was due yesterday');
    expect(reviewDue('2026-05-01', now)).toMatch(/^Review was due on .*1/);
  });
  it('names the day of one still ahead', () => {
    expect(reviewDue('2026-06-15', now)).toBe('Review is due today');
    expect(reviewDue('2026-06-16', now)).toBe('Next review tomorrow');
    expect(reviewDue('2026-06-20', now)).toBe('Next review in 5 days');
    expect(reviewDue('2026-08-01', now)).toMatch(/^Next review on .*1/);
  });
  it('reads a full time stamp by its day', () => {
    expect(reviewDue('2026-06-15T03:00:00', now)).toBe('Review is due today');
    expect(reviewDue('2026-06-14T23:59:00', now)).toBe('Review was due yesterday');
  });
});

describe('dates inside rule texts', () => {
  const day = (iso: string) => fmtDate(iso, { year: 'numeric', month: 'short', day: 'numeric' });
  it('all read the same way', () => {
    expect(readableDates('Rules file dated 2026-10-19; chart (2026-12); revised 2026-11-14')).toBe(
      `Rules file dated ${day('2026-10-19')}; chart (${fmtDate('2026-12-15', { year: 'numeric', month: 'short' })}); revised ${day('2026-11-14')}`);
    expect(day('2026-10-19')).toMatch(/19/); // the day itself, not the day before in a zone west of Greenwich
  });
  it('leaves addresses, titles, years and other numbers alone', () => {
    for (const s of ['https://example.org/2026-10-19/rules-2026-12.pdf?v=2024-08-16', "its title is '2023 Rules - Revised 02/01/24'", 'copyright 2023, ages 2010-15, men -66/-77 kg', 'v2024-08-16b, no 2026-13-40']) expect(readableDates(s)).toBe(s);
  });
});
