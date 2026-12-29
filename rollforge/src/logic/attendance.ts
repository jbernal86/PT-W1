// Training and not training, day by day. A day with no session and no mark is "nothing logged": the app never decides
// that it was skipped. Days are local YYYY-MM-DD.
import type { DayOff, DayOffReason, Session } from '../data/types';

export type DayState = 'trained' | DayOffReason | 'blank' | 'future' | 'before';
export interface Day { key: string; day: number; state: DayState; today: boolean }
export interface Attendance {
  /** whole days since the last logged session; null when none is logged */
  lastTrained: number | null;
  /** days counted: up to 28, ending today, not reaching back before the record starts */
  span: number;
  trained: number;
  off: Record<DayOffReason, number>;
  /** past days in the span with nothing on them (today is not counted: it is not over) */
  blank: number;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** `n` calendar days before `d` (noon, so a clock change never moves the day). */
const back = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, 12);
const fromKey = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)), 12);
export const daysBetween = (from: string, to: string) => Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 86400000);

/** The first day the record says anything about: the profile's start, or an earlier session or mark. */
export function recordStart(sessions: Session[], daysOff: DayOff[], profileCreated: string): string {
  let first = profileCreated.slice(0, 10);
  for (const s of sessions) if (s.date.slice(0, 10) < first) first = s.date.slice(0, 10);
  for (const d of daysOff) if (d.id < first) first = d.id;
  return first;
}

function lookup(sessions: Session[], daysOff: DayOff[]) {
  const trained = new Set(sessions.map((s) => s.date.slice(0, 10)));
  const off = new Map(daysOff.map((d) => [d.id, d.reason]));
  return (key: string): DayState => (trained.has(key) ? 'trained' : off.get(key) ?? 'blank');
}

/** Monday-first weeks, oldest first, the last one holding today. */
export function calendar(sessions: Session[], daysOff: DayOff[], start: string, now: Date, weeks = 5): Day[][] {
  const state = lookup(sessions, daysOff);
  const today = dayKey(now);
  const sinceMonday = (now.getDay() + 6) % 7;
  const out: Day[][] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    out.push(Array.from({ length: 7 }, (_, i) => {
      const d = back(now, w * 7 + sinceMonday - i);
      const key = dayKey(d);
      let s: DayState = key > today ? 'future' : state(key);
      if (s === 'blank' && key < start) s = 'before';
      return { key, day: d.getDate(), state: s, today: key === today };
    }));
  }
  return out;
}

export function attendance(sessions: Session[], daysOff: DayOff[], start: string, now: Date): Attendance {
  const state = lookup(sessions, daysOff);
  const today = dayKey(now);
  const span = Math.max(1, Math.min(28, daysBetween(start, today) + 1));
  const off: Record<DayOffReason, number> = { rest: 0, hurt: 0, sick: 0, busy: 0, skipped: 0 };
  let trained = 0, blank = 0;
  for (let n = 0; n < span; n++) {
    const s = state(dayKey(back(now, n)));
    if (s === 'trained') trained++;
    else if (s === 'blank') { if (n > 0) blank++; }
    else if (s !== 'future' && s !== 'before') off[s]++;
  }
  let last: string | null = null;
  for (const s of sessions) { const k = s.date.slice(0, 10); if (k <= today && (!last || k > last)) last = k; }
  return { lastTrained: last ? daysBetween(last, today) : null, span, trained, off, blank };
}
