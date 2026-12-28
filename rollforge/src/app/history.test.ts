// The Back model against a fake window whose session history moves asynchronously, like a browser's.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppHistory, type AppHistory, type Win } from './history';

interface Entry { url: string; state: unknown }
class FakeWindow {
  entries: Entry[];
  at = 0;
  left = false;
  private listeners: Record<string, (() => void)[]> = {};
  constructor(hash = '#/home', entries?: Entry[], at?: number) {
    this.entries = entries ?? [{ url: 'http://x/' + hash, state: null }];
    this.at = at ?? this.entries.length - 1;
  }
  fire(type: string) { (this.listeners[type] ?? []).forEach((f) => f()); }
  addEventListener = (type: string, cb: () => void) => { (this.listeners[type] ??= []).push(cb); };
  setTimeout = (cb: () => void, ms: number) => setTimeout(cb, ms);
  clearTimeout = (id: never) => clearTimeout(id);
  private put(state: unknown, url: string | undefined, push: boolean) {
    const e = { url: url ?? this.entries[this.at].url, state: structuredClone(state) };
    if (push) { this.entries = [...this.entries.slice(0, this.at + 1), e]; this.at++; } else this.entries[this.at] = e;
  }
  history = ((w: FakeWindow) => ({
    get state() { return w.entries[w.at].state; },
    pushState: (s: unknown, _t: string, url?: string) => w.put(s, url, true),
    replaceState: (s: unknown, _t: string, url?: string) => w.put(s, url, false),
    go: (d: number) => {
      setTimeout(() => {
        const to = w.at + d;
        if (to < 0) { w.left = true; return; }
        if (to >= w.entries.length || d === 0) return;
        const hash = w.location.hash;
        w.at = to;
        w.fire('popstate');
        if (w.location.hash !== hash) w.fire('hashchange');
      }, 2);
    },
  }))(this);
  private change(hash: string, push: boolean) {
    this.put(null, 'http://x/#' + hash.replace(/^#/, ''), push);
    setTimeout(() => { this.fire('popstate'); this.fire('hashchange'); }, 0);
  }
  location = ((w: FakeWindow) => ({
    get href() { return w.entries[w.at].url; },
    get hash() { const u = w.entries[w.at].url; return u.includes('#') ? '#' + u.split('#')[1] : ''; },
    set hash(v: string) { w.change(v, true); },
    replace: (v: string) => w.change(v, false),
  }))(this);
  urls() { return this.entries.map((e) => e.url.split('#')[1] ?? ''); }
}

const wait = (ms = 12) => new Promise((r) => setTimeout(r, ms));
let w: FakeWindow;
let h: AppHistory;
const start = (win = new FakeWindow()) => { w = win; h = createAppHistory(win as unknown as Win); };
/** a sheet component: closing it releases it, as React's unmount does */
function sheet() {
  const s = { open: true, handle: null as ReturnType<AppHistory['openSheet']> | null, close() { if (s.open) { s.open = false; s.handle!.release(); } } };
  s.handle = h.openSheet(s.close);
  return s;
}
const androidBack = async () => { w.history.go(-1); await wait(); };
const behind = () => w.urls().slice(0, w.at + 1);

beforeEach(() => start());

describe('sheets', () => {
  it('adds exactly one entry and Back closes only the sheet', async () => {
    h.nav('/learn');
    const s = sheet();
    await wait();
    expect(w.entries).toHaveLength(3);
    await androidBack();
    expect(s.open).toBe(false);
    expect(h.current()).toBe('/learn');
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('closing with a button leaves no dead Back step', async () => {
    h.nav('/learn');
    const s = sheet();
    await wait();
    s.close();
    await wait();
    expect(w.at).toBe(1);
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('nested sheets close one at a time, top first', async () => {
    const a = sheet(); await wait();
    const b = sheet(); await wait();
    expect(b.handle!.isTop()).toBe(true);
    expect(a.handle!.isTop()).toBe(false);
    await androidBack();
    expect([a.open, b.open]).toEqual([true, false]);
    expect(a.handle!.isTop()).toBe(true);
    await androidBack();
    expect(a.open).toBe(false);
    expect(w.at).toBe(0);
    expect(w.left).toBe(false);
  });

  it('one sheet replacing another keeps a single entry', async () => {
    const a = sheet(); await wait();
    a.close();
    const b = sheet();
    await wait();
    expect(w.at).toBe(1);
    await androidBack();
    expect(b.open).toBe(false);
    expect(w.at).toBe(0);
  });

  it('a sheet opened while the last one is still being removed gets its own entry', async () => {
    const a = sheet(); await wait();
    a.close();
    await Promise.resolve();
    const b = sheet();
    await wait(30);
    expect(b.open).toBe(true);
    expect(w.at).toBe(1);
    await androidBack();
    expect(b.open).toBe(false);
  });

  it('Forward does not land on a closed sheet', async () => {
    const s = sheet(); await wait();
    await androidBack();
    expect(s.open).toBe(false);
    w.history.go(1);
    await wait(20);
    expect(w.at).toBe(0);
    expect(h.current()).toBe('/home');
  });

  it('a reload with sheets open removes their entries', async () => {
    h.nav('/learn');
    sheet(); await wait(); sheet(); await wait();
    expect(w.at).toBe(3);
    start(new FakeWindow('', w.entries, w.at));
    await wait(20);
    expect(w.at).toBe(1);
    expect(h.current()).toBe('/learn');
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('closes and then navigates without a dead step, in either order', async () => {
    h.nav('/lab');
    let s = sheet(); await wait();
    s.close(); h.nav('/lab/d/a');
    await wait(20);
    expect(behind()).toEqual(['/home', '/lab', '/lab/d/a']);
    s = sheet(); await wait();
    h.nav('/lab/d/b'); s.close();
    await wait(20);
    expect(behind()).toEqual(['/home', '/lab', '/lab/d/a', '/lab/d/b']);
    await androidBack();
    expect(h.current()).toBe('/lab/d/a');
  });

  it('navigating out of nested sheets closes all of them', async () => {
    const a = sheet(); await wait();
    const b = sheet(); await wait();
    h.nav('/game/x');
    await wait(20);
    expect([a.open, b.open]).toEqual([false, false]);
    expect(behind()).toEqual(['/home', '/game/x']);
  });

  it('keeps a query the page changed under the open sheet, however the sheet closes', async () => {
    h.nav('/learn');
    const s = sheet(); await wait();
    h.nav('/learn?cat=sweep', true);
    expect(s.open).toBe(true);
    expect(h.current()).toBe('/learn?cat=sweep');
    await androidBack();
    expect(s.open).toBe(false);
    expect(h.current()).toBe('/learn?cat=sweep');
    expect(w.urls()[w.at]).toBe('/learn?cat=sweep');
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('gives a sheet that refuses to close a new entry', async () => {
    let asked = 0;
    h.openSheet(() => { asked++; });
    await wait();
    await androidBack();
    await wait(200);
    expect(asked).toBe(1);
    expect(w.at).toBe(1);
    await androidBack();
    expect(asked).toBe(2);
    expect(w.left).toBe(false);
  });

  it('a hash typed in the address bar closes the sheet, and Back skips its old entry', async () => {
    const s = sheet(); await wait();
    w.location.hash = '#/train';
    await wait();
    expect(s.open).toBe(false);
    expect(h.current()).toBe('/train');
    await androidBack(); await wait();
    expect(h.current()).toBe('/home');
    expect(w.at).toBe(0);
  });
});

describe('back links', () => {
  it('unwinds to the parent when it is in the trail', async () => {
    h.nav('/learn?q=arm'); h.nav('/learn/t/a'); h.nav('/learn/t/b');
    h.back('/learn');
    await wait();
    expect(h.current()).toBe('/learn?q=arm');
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it("takes the page's place when the parent was never visited, and never leaves the app", async () => {
    start(new FakeWindow('#/compete/timer'));
    h.back('/compete');
    await wait();
    expect(h.current()).toBe('/compete');
    expect(w.entries).toHaveLength(1);
    expect(w.left).toBe(false);
  });

  it('does not pile up history over repeated trips', async () => {
    h.nav('/compete');
    for (let n = 0; n < 5; n++) { h.nav('/compete/timer'); h.back('/compete'); await wait(); }
    expect(w.at).toBe(1);
  });

  it('knows which page a screen was opened from, whatever sheet is open and after a reload', async () => {
    expect(h.previous()).toBeNull();
    h.nav('/train/review'); h.nav('/compete/timer?x=1');
    expect(h.previous()).toBe('/train/review');
    sheet(); await wait();
    expect(h.previous()).toBe('/train/review');
    start(new FakeWindow('', w.entries, w.at)); await wait();
    expect(h.previous()).toBe('/train/review');
    h.back(h.previous()!); await wait();
    expect(h.current()).toBe('/train/review');
    expect(behind()).toEqual(['/home', '/train/review']);
  });

  it('does not count the pages inside a section as the page it was opened from', () => {
    h.nav('/progress'); h.nav('/settings'); h.nav('/settings/data'); h.nav('/settings');
    expect(h.previous('/settings')).toBe('/progress');
  });

  it('works after a reload', async () => {
    h.nav('/settings'); h.nav('/settings/data');
    start(new FakeWindow('', w.entries, w.at));
    h.back('/settings');
    await wait();
    expect(w.at).toBe(1);
  });

  it('closes an open sheet first', async () => {
    h.nav('/learn'); h.nav('/learn/t/a');
    const s = sheet(); await wait();
    h.back('/learn');
    await wait(20);
    expect(s.open).toBe(false);
    expect(h.current()).toBe('/learn');
    expect(w.at).toBe(1);
  });
});

describe('replace', () => {
  it('does not leave the same page twice (deleting a session from its own page)', async () => {
    h.nav('/train'); h.nav('/train/s/1');
    const s = sheet(); await wait();
    s.close();
    await wait();
    h.nav('/train', true);
    await wait();
    expect(h.current()).toBe('/train');
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('a link to the current page adds nothing', () => {
    h.nav('/home');
    expect(w.entries).toHaveLength(1);
  });

  it('runs navigations asked for during a move, in order', async () => {
    h.nav('/a'); h.nav('/b');
    h.back('/a'); h.nav('/c'); h.nav('/d');
    await wait(20);
    expect(w.urls()).toEqual(['/home', '/a', '/c', '/d']);
  });

  it('falls back to the hash when the frame refuses a URL', async () => {
    const push = w.history.pushState;
    w.history.pushState = (s, t, url) => { if (url) throw new Error('SecurityError'); push(s, t); };
    h.nav('/learn');
    await wait();
    expect(h.current()).toBe('/learn');
    expect(w.entries).toHaveLength(2);
    await androidBack();
    expect(h.current()).toBe('/home');
  });

  it('reports whether Back brought us to the page', async () => {
    h.nav('/learn');
    expect(h.page()).toEqual({ index: 1, restored: false });
    await androidBack();
    expect(h.page()).toEqual({ index: 0, restored: true });
  });
});
