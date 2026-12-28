// The one Back model of the app, on top of the browser's session history. No React and no DOM beyond the small `Win`
// interface, so it runs under a fake window in the tests. `router.ts` holds the instance the app uses.
//
// Rules it keeps:
//   - an open sheet owns exactly one history entry, so Android Back closes the top sheet and nothing else
//   - closing a sheet any other way removes that entry again, so there is never a dead Back step
//   - navigating from inside a sheet first drops the sheet's entry, then navigates from the page underneath
//   - an in-app back link goes to its logical parent: it unwinds to the parent when that is already in the trail, and
//     otherwise takes the current page's place. It never adds an entry and never leaves the app
//
// Every entry carries `{ i, t, s }`: its index, the paths of the pages before it, and how many sheets are open on it.
// Session history can only be moved asynchronously, so anything asked for while a move is under way waits for it.

export interface Win {
  history: { readonly state: unknown; pushState(s: unknown, t: string, url?: string): void; replaceState(s: unknown, t: string, url?: string): void; go(delta: number): void };
  location: { href: string; hash: string; replace(url: string): void };
  addEventListener(type: string, cb: () => void): void;
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(id: never): void;
}

interface EntryState {
  /** position in the session history, counted from the page the app was opened on */
  i: number;
  /** paths (no query) of the pages before this one, oldest first */
  t: string[];
  /** open sheets on this entry; 0 = a page */
  s: number;
  /** 1 when the page's own query was changed while the sheet was open: the entry underneath must take that URL over */
  c?: 1;
}

interface OpenSheet {
  close: () => void;
  /** it has its history entry */
  placed: boolean;
  /** asked to close; not counted again unless it is still there a moment later */
  closing: boolean;
}

export interface SheetHandle {
  /** only the top sheet reacts to Escape and Tab */
  isTop(): boolean;
  /** call when the sheet is gone from the screen, however it was closed */
  release(): void;
}

const MAX_TRAIL = 60;
/** a move that never reports back (an embedded frame that swallows it) must not freeze navigation */
const MOVE_TIMEOUT = 1000;
/** how long a sheet may take to close after Back before it is given a new entry (it refused, for example to ask first) */
const CLOSE_GRACE = 150;

export const pathOf = (to: string) => to.split('?')[0];

export function createAppHistory(win: Win) {
  const read = () => win.location.hash.replace(/^#/, '') || '/home';
  const stored = (): EntryState | null => {
    const s = (win.history.state as { rf?: EntryState } | null)?.rf;
    return s && typeof s.i === 'number' && typeof s.s === 'number' && Array.isArray(s.t) ? s : null;
  };

  const subs = new Set<() => void>();
  const sheets: OpenSheet[] = [];
  const queue: (() => void)[] = [];
  let raw = read();
  let moving: { target: number; then?: () => void; timer: unknown } | null = null;
  let scheduled = false;
  /** the last page change came from Back or Forward, so the page's old scroll position applies */
  let restored = false;

  const write = (kind: 'push' | 'replace', st: EntryState, to?: string) => {
    cur = st;
    const url = to === undefined ? undefined : win.location.href.split('#')[0] + '#' + to;
    try {
      if (kind === 'push') win.history.pushState({ rf: st }, '', url);
      else win.history.replaceState({ rf: st }, '', url);
    } catch {
      // some embedded frames refuse a URL here: change the hash instead; `sync` then stamps the entry
      if (to === undefined) return;
      raw = to;
      if (kind === 'push') win.location.hash = to;
      else win.location.replace('#' + to);
    }
  };

  let cur: EntryState = stored() ?? { i: 0, t: [], s: 0 };
  if (!stored()) write('replace', cur);

  const emit = () => subs.forEach((f) => f());
  const setRaw = (to: string, fromTraversal = false) => {
    if (to === raw) return;
    if (pathOf(to) !== pathOf(raw)) restored = fromTraversal;
    raw = to;
    emit();
  };
  /** write an entry for `to` and show it */
  const show = (kind: 'push' | 'replace', st: EntryState, to: string) => {
    const before = raw;
    write(kind, st, to);
    raw = before;
    setRaw(to);
  };

  const finish = () => {
    if (!moving) return;
    const { then, timer } = moving;
    win.clearTimeout(timer as never);
    moving = null;
    then?.();
    while (!moving && queue.length) queue.shift()!();
    settle();
  };
  const move = (delta: number, then?: () => void) => {
    moving = { target: cur.i + delta, then, timer: win.setTimeout(finish, MOVE_TIMEOUT) };
    win.history.go(delta);
  };

  const askToClose = (list: OpenSheet[]) => {
    for (const s of [...list].reverse()) {
      if (s.closing) continue;
      s.placed = false;
      s.closing = true;
      s.close();
      win.setTimeout(() => { if (sheets.includes(s)) { s.closing = false; settle(); } }, CLOSE_GRACE);
    }
  };

  /** Make the number of sheet entries match the number of open sheets. */
  const settle = () => {
    scheduled = false;
    if (moving) return;
    const open = sheets.filter((s) => !s.closing);
    if (cur.s > open.length) { open.forEach((s) => { s.placed = true; }); move(open.length - cur.s); return; }
    while (cur.s < open.length) write('push', { i: cur.i + 1, t: cur.t, s: cur.s + 1 });
    open.forEach((s) => { s.placed = true; });
  };
  const schedule = () => { if (!scheduled) { scheduled = true; queueMicrotask(settle); } };

  /** The browser moved, or something other than this module changed the hash. */
  const sync = () => {
    const st = stored();
    const url = read();
    if (!st) {
      if (url === raw) { write('replace', cur); return; }
      // a new entry from the address bar or a plain hash change
      askToClose(sheets);
      write('replace', { i: cur.i + 1, t: [...cur.t, pathOf(raw)].slice(-MAX_TRAIL), s: 0 });
      setRaw(url);
      return;
    }
    if (st.i === cur.i && st.s === cur.s && url === raw) return;
    const prev = cur;
    const samePage = st.i - st.s === prev.i - prev.s;
    const placed = sheets.filter((s) => s.placed);
    if (!samePage) askToClose(placed);
    else if (st.s < placed.length) askToClose(placed.slice(st.s));
    if (st.s > sheets.filter((s) => s.placed).length) {
      cur = { ...st, c: undefined }; // an entry left over from a sheet that is no longer open: step off it, show nothing
    } else {
      cur = st;
      if (samePage && prev.c && prev.s > st.s) write('replace', st.s ? { ...st, c: 1 } : st, raw);
      else setRaw(url, true);
    }
    if (moving) { if (cur.i <= moving.target) finish(); } else settle();
  };
  win.addEventListener('popstate', sync);
  win.addEventListener('hashchange', sync);
  // reloaded with a sheet open: the sheet is gone, so its entry goes too
  if (cur.s > 0) schedule();

  const nav = (to: string, replace = false): void => {
    if (moving) { queue.push(() => nav(to, replace)); return; }
    const samePath = pathOf(to) === pathOf(raw);
    if (cur.s > 0) {
      // a page adjusting its own query under an open sheet (the library filters)
      if (replace && samePath) { show('replace', { ...cur, c: 1 }, to); return; }
      askToClose(sheets);
      move(-cur.s, () => nav(to, replace));
      return;
    }
    if (to === raw) return;
    if (!replace) {
      show('push', { i: cur.i + 1, t: [...cur.t, pathOf(raw)].slice(-MAX_TRAIL), s: 0 }, to);
    } else if (!samePath && cur.t[cur.t.length - 1] === pathOf(to)) {
      // replacing with the page just underneath would leave the same page twice: step back to it instead
      move(-1, () => {
        if (pathOf(raw) !== pathOf(to) || (to.includes('?') && raw !== to)) show('replace', cur, to);
      });
    } else {
      show('replace', cur, to);
    }
  };

  const back = (parent: string): void => {
    if (moving) { queue.push(() => back(parent)); return; }
    if (cur.s > 0) { askToClose(sheets); move(-cur.s, () => back(parent)); return; }
    const at = cur.t.lastIndexOf(pathOf(parent));
    if (at < 0) { nav(parent, true); return; }
    move(at - cur.t.length, () => { if (pathOf(raw) !== pathOf(parent)) nav(parent, true); });
  };

  const openSheet = (close: () => void): SheetHandle => {
    const s: OpenSheet = { close, placed: false, closing: false };
    sheets.push(s);
    schedule();
    return {
      isTop: () => sheets.filter((x) => !x.closing).at(-1) === s,
      release: () => {
        const at = sheets.indexOf(s);
        if (at >= 0) sheets.splice(at, 1);
        schedule();
      },
    };
  };

  return {
    nav, back, openSheet,
    current: () => raw,
    /** the nearest page before this one (a path, no query) that is not `under` or inside it; null when the app opened here */
    previous: (under: string = pathOf(raw)) => cur.t.filter((p) => p !== under && !p.startsWith(under + '/')).at(-1) ?? null,
    /** index of the page (not of a sheet on it) and whether Back or Forward brought us here */
    page: () => ({ index: cur.i - cur.s, restored }),
    subscribe: (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb); }; },
  };
}

export type AppHistory = ReturnType<typeof createAppHistory>;
