import { describe, expect, it } from 'vitest';
import type { Session } from '../data/types';
import { BLOCK_ROWS, filterJournal, journalMonths, searchText } from './journal';
import { greeting, libraryLine, msToNextHour } from './home';

const s = (id: string, date: string, over: Partial<Session> = {}): Session => ({
  id, date, type: 'class', attire: 'gi', durationMin: 60, rounds: 3, intensity: 3, feel: 3, techniques: [], positions: [], subsFor: 0, subsAgainst: 0, notes: '', tags: [], createdAt: date, updatedAt: date, ...over,
});
const text = (x: Session) => searchText(x, (id) => id, (id) => id);

describe('journal list', () => {
  it('cuts long months into blocks without losing, repeating or reordering a session', () => {
    const list = Array.from({ length: 1000 }, (_, i) => s(`s${i}`, new Date(Date.UTC(2026, 11, 27) - i * 0.4 * 86_400_000).toISOString().slice(0, 19)));
    const months = journalMonths(list);
    expect(months.flatMap((m) => m.blocks.flatMap((b) => b.items.map((x) => x.id)))).toEqual(list.map((x) => x.id));
    for (const m of months) {
      expect(m.count).toBe(m.blocks.reduce((a, b) => a + b.items.length, 0));
      expect(m.minutes).toBe(m.count * 60);
      for (const b of m.blocks) expect(b.items.length).toBeLessThanOrEqual(BLOCK_ROWS);
    }
  });

  it('searches notes, techniques, tags and stuck positions', () => {
    const list = [s('a', '2026-12-01', { notes: 'Worked the Knee slice' }), s('b', '2026-11-01', { tags: ['open mat'] }), s('c', '2026-10-01', { type: 'private', positionOutcomes: [{ position: 'mount', outcome: 'stuck' }] })];
    const ids = (q: string, type: 'all' | 'class' | 'private' = 'all') => filterJournal(list, text, q, type).map((x) => x.id);
    expect(ids('  KNEE ')).toEqual(['a']);
    expect(ids('open mat')).toEqual(['b']);
    expect(ids('stuck in mount')).toEqual(['c']);
    expect(ids('', 'private')).toEqual(['c']);
    expect(filterJournal(list, text, '', 'all')).toBe(list);
  });
});

describe('words on Home', () => {
  it('greets by the clock and knows when that goes out of date', () => {
    expect([3, 8, 13, 20].map((h) => greeting(new Date(2026, 0, 1, h)))).toEqual(['Late session', 'Good morning', 'Good afternoon', 'Good evening']);
    const d = new Date(2026, 0, 1, 11, 58, 30);
    expect(msToNextHour(d)).toBe(90_000);
    expect(greeting(new Date(d.getTime() + msToNextHour(d)))).toBe('Good afternoon');
  });

  it('never claims every technique is in 3D unless it is', () => {
    expect(libraryLine(96, 10)).toBe('Study 96 written techniques, 10 of them in rotating 3D so far');
    expect(libraryLine(96, 0)).not.toMatch(/3D/);
    expect(libraryLine(5, 5)).toMatch(/all 5 techniques in 3D/);
  });
});
