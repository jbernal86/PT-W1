// Words on Home and the welcome screen that must stay true: the time of day, and what the library really holds. Pure.

export function greeting(d: Date): string {
  const h = d.getHours();
  return h < 5 ? 'Late session' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** How long until the hour changes, which is when a greeting or the marked weekday can go out of date. */
export function msToNextHour(d: Date): number {
  const next = new Date(d);
  next.setHours(d.getHours() + 1, 0, 0, 0);
  return Math.max(1000, next.getTime() - d.getTime());
}

/** One honest sentence about the library, from the real counts. */
/** Written here so the welcome screen need not download every record to count them. A test keeps both figures true. */
export const LIBRARY_COUNTS = { techniques: 96, in3D: 9 };

export function libraryLine(total: number, in3D: number): string {
  if (in3D <= 0) return `Study ${total} written techniques`;
  if (in3D >= total) return `Rotate all ${total} techniques in 3D`;
  return `Study ${total} written techniques, ${in3D} of them in rotating 3D so far`;
}

/**
 * A short list that is not three versions of the same advice: the best one of every kind that has not been shown yet comes
 * first, in the coach's order, and only then more of a kind already shown.
 */
export function varied<T extends { kind: string }>(recs: readonly T[], n: number, shown: readonly string[] = []): T[] {
  const seen = new Set(shown), first: T[] = [], rest: T[] = [];
  for (const r of recs) (seen.has(r.kind) ? rest : first).push((seen.add(r.kind), r));
  return [...first, ...rest].slice(0, n);
}
