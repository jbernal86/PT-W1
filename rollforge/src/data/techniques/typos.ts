// Small typos in a search. A word is changed only when the library has never seen it, it is not the start of a
// word still being typed, and one known word is very close. Anything else is left exactly as typed.

/** Edits needed to turn `a` into `b`: a letter added, dropped, changed, or two neighbours swapped. */
export function editDistance(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, rows[i - 2][j - 2] + 1);
      rows[i].push(d);
    }
  }
  return rows[a.length][b.length];
}

/** everyday words of a question: never a typo, and never what a typo is read as */
const EVERYDAY = ('about after again also always anyone back been before being better both cannot cant could does doing done dont down each ' +
  'else even every from gets getting gives goes going good have hello help here hold holding holds into just keep keeps know last learn left ' +
  'like lose losing lost make many more most move moves much must myself need never next once only other over please same should some someone ' +
  'somebody something still stop such sure take taken takes taking than that their them then there these they thing this those time tonight ' +
  'very want what when where which while will with work would your yourself best feel time week class roll rolling today hurt pain neck arms legs ' +
  'beginner better submit escape defend prevent avoid recover pinned tapped caught').split(' ');

/**
 * `names`: the words a typo may be read as, with how often each is used. `known`: every other word the library holds.
 * Returns the query unchanged when there is nothing to correct, so an exact search ranks exactly as typed.
 */
export function typoReader(names: Map<string, number>, known: Set<string>, joined: Record<string, string> = {}): (query: string) => string {
  const skip = new Set([...known, ...EVERYDAY]);
  const list = [...names.keys()];
  const has = (w: string) => skip.has(w) || names.has(w);
  // "drills", "triangled", "choking": another form of a known word is not a typo
  const formOfKnown = (w: string) => [/s$/, /es$/, /d$/, /ed$/, /ing$/, /red$/, /ring$/].some((end) => end.test(w) && (has(w.replace(end, '')) || has(w.replace(end, 'e'))));
  const read = (w: string): string => {
    if (joined[w]) return joined[w];
    if (w.length < 4 || /\d/.test(w) || has(w) || formOfKnown(w) || list.some((n) => n.startsWith(w))) return w;
    const max = w.length >= 8 ? 2 : 1;
    let best = w, score = Infinity;
    for (const n of list) {
      // people rarely miss the first letter, and allowing it turns "data" into "mata"
      if (n.length < 4 || n[0] !== w[0] || Math.abs(n.length - w.length) > max) continue;
      const d = editDistance(w, n);
      if (d > max) continue;
      // closer first, then the commoner word
      const s = d * 1e6 - names.get(n)!;
      if (s < score) { best = n; score = s; }
    }
    return best;
  };
  return (query) => {
    let changed = false;
    const out = query.toLowerCase().replace(/[a-z0-9]+/g, (w) => {
      const to = read(w);
      if (to !== w) changed = true;
      return to;
    });
    return changed ? out.trim() : query;
  };
}
