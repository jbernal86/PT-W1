// The journal list, prepared for the screen: searchable text once per session, months, and blocks of rows small enough to
// be drawn only when they are near the screen. Pure.
import { SESSION_LABEL, type Session, type SessionType } from '../data/types';

/** Everything a search looks at, lower-cased once. Build it when the sessions change, not on every key. */
export function searchText(s: Session, techniqueName: (id: string) => string, positionName: (id: string) => string): string {
  return [
    SESSION_LABEL[s.type], s.notes, s.wins, s.struggles, s.next, s.instructor, ...s.tags, ...s.techniques.map((t) => techniqueName(t.techniqueId)),
    ...s.positions.map(positionName), ...(s.positionOutcomes ?? []).map((o) => `${o.outcome === 'stuck' ? 'stuck in' : 'escaped'} ${positionName(o.position)}`),
  ].filter(Boolean).join(' ').toLowerCase();
}

export function filterJournal(sessions: Session[], text: (s: Session) => string, q: string, type: SessionType | 'all'): Session[] {
  const needle = q.trim().toLowerCase();
  if (!needle && type === 'all') return sessions;
  return sessions.filter((s) => (type === 'all' || s.type === type) && (!needle || text(s).includes(needle)));
}

export const BLOCK_ROWS = 20;
export interface JournalBlock { id: string; items: Session[] }
export interface JournalMonth { month: string; count: number; minutes: number; rounds: number; blocks: JournalBlock[] }

/** Group a newest-first list by month, then cut each month into blocks. Order is kept. */
export function journalMonths(list: Session[]): JournalMonth[] {
  const out: JournalMonth[] = [];
  const at = new Map<string, JournalMonth>();
  for (const s of list) {
    const key = s.date.slice(0, 7);
    let m = at.get(key);
    if (!m) { m = { month: key, count: 0, minutes: 0, rounds: 0, blocks: [] }; at.set(key, m); out.push(m); }
    m.count += 1;
    m.minutes += s.durationMin;
    m.rounds += s.rounds;
    let b = m.blocks[m.blocks.length - 1];
    if (!b || b.items.length >= BLOCK_ROWS) { b = { id: s.id, items: [] }; m.blocks.push(b); }
    b.items.push(s);
  }
  return out;
}

/** Rough height of a block before it was ever drawn, so the scroll bar is about right. */
export function estimateBlock(b: JournalBlock): number {
  return b.items.reduce((h, s) => h + 66 + (s.techniques.length ? 20 : 0) + (s.notes ? 24 : 0), 0);
}
