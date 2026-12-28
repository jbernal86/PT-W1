// Tiny local-time-safe date helpers for the pure logic modules.
//
// Why this exists: sessions store LOCAL ISO strings ("2026-12-27T19:30"), and JavaScript parses a date-only
// string ("2026-12-27") as UTC midnight, which lands on the previous day west of Greenwich. Everything in
// src/logic parses through `parseDate` and does calendar arithmetic on local year/month/day, so a week or a
// "days ago" count never shifts with the time zone or across a daylight-saving change.

export const MS_PER_DAY = 86_400_000;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse an ISO string as the app means it:
 * - "YYYY-MM-DD"            → local midnight of that day (NOT UTC midnight)
 * - "YYYY-MM-DDTHH:mm[:ss]" → local wall-clock time
 * - anything with "Z" or an offset → that exact instant
 * Returns an Invalid Date (check with `isValidDate`) for garbage input rather than throwing.
 */
export function parseDate(value: string | Date): Date {
  if (value instanceof Date) return new Date(value.getTime());
  const s = value.trim();
  const m = DATE_ONLY.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(s.includes('T') ? s : s.replace(' ', 'T'));
}

export function isValidDate(d: Date): boolean {
  return !Number.isNaN(d.getTime());
}

/** Local midnight of the given day. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Local midnight of the Monday that starts the week containing `d` (ISO weeks: Monday–Sunday). */
export function startOfWeek(d: Date): Date {
  const mondayIndex = (d.getDay() + 6) % 7; // Mon = 0 … Sun = 6
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayIndex);
}

/** Add calendar days, keeping the local wall-clock time (safe across daylight-saving changes). */
export function addDays(d: Date, days: number): Date {
  const out = new Date(d.getTime());
  out.setDate(out.getDate() + days);
  return out;
}

/**
 * Whole calendar days from `from` to `to` in local time (positive when `to` is later).
 * 23:59 → 00:01 the next day is 1; two times on the same day are 0. Not affected by 23- or 25-hour days.
 */
export function dayDiff(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / MS_PER_DAY);
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/** Local calendar date as "YYYY-MM-DD". */
export function isoDate(d: Date): string {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A date to read in a sentence: "Dec 21", with the year when it is not the year of `now`. */
export function dayLabel(d: Date, now: Date): string {
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`}`;
}

/** Local date-time as "YYYY-MM-DDTHH:mm:ss" (no zone suffix, so `parseDate` / `new Date` read it back as local). */
export function toLocalIso(d: Date): string {
  return `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** ISO-8601 week number and week-year of the local calendar date. */
export function isoWeek(d: Date): { year: number; week: number } {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const mondayIndex = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - mondayIndex + 3); // the Thursday of this week decides the week-year
  const year = t.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4MondayIndex = (jan4.getUTCDay() + 6) % 7;
  const week = 1 + Math.round(((t.getTime() - jan4.getTime()) / MS_PER_DAY - 3 + jan4MondayIndex) / 7);
  return { year, week };
}

/** e.g. "2026-W52" */
export function isoWeekKey(d: Date): string {
  const { year, week } = isoWeek(d);
  return `${year}-W${pad(week)}`;
}

/**
 * True when `date` falls on one of the last `days` calendar days ending today (today counts as day 1).
 * `isWithinLastDays(x, now, 7)` = today or any of the 6 days before it. Future days are never included.
 */
export function isWithinLastDays(date: Date, now: Date, days: number): boolean {
  if (!isValidDate(date)) return false;
  const ago = dayDiff(date, now);
  return ago >= 0 && ago < days;
}

const EARLIEST = '1950-01-01';
/**
 * Why a typed calendar date cannot be right, as one sentence for the user, or null when it is fine. Catches days that do
 * not exist and slipped years ("0026", "2205"). `what` names the date, e.g. "the belt date".
 */
export function dateProblem(value: string, what: string, { required = true, max, tooLate }: { required?: boolean; /** latest day allowed, "YYYY-MM-DD" */ max?: string; tooLate?: string } = {}): string | null {
  const What = what.charAt(0).toUpperCase() + what.slice(1);
  if (!value) return required ? `Pick ${what}.` : null;
  const d = parseDate(value);
  if (DATE_ONLY.test(value) && value < EARLIEST) return `${What} is in the year ${Number(value.slice(0, 4))}. Check the year.`;
  if (!DATE_ONLY.test(value) || !isValidDate(d) || isoDate(d) !== value) return `${What} is not a real date.`;
  if (max && value > max) return tooLate ?? `${What} is in the future.`;
  return null;
}
