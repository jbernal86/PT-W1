// Tiny hash router: works offline, from file-like hosts and inside an installed PWA with no server rewrites.
// The Back behaviour (sheets, back links, no duplicate steps) lives in history.ts.
import { useSyncExternalStore } from 'react';
import { placeName } from './screenTitle';
import { createAppHistory, type AppHistory, type SheetHandle, type Win } from './history';

const app: AppHistory | null = typeof window === 'undefined' ? null : createAppHistory(window as unknown as Win);

// In-app links go through the same model as nav(). `<a href={href('/x')} data-back>` is a back link: it goes to its
// logical parent without adding a history step.
if (app) {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href]');
    const to = a?.getAttribute('href') ?? '';
    if (!a || !to.startsWith('#/') || a.hasAttribute('download') || (a.getAttribute('target') ?? '_self') !== '_self') return;
    e.preventDefault();
    if (a.hasAttribute('data-back')) app.back(to.slice(1));
    else app.nav(to.slice(1));
  });
}

const subscribe = (cb: () => void) => app?.subscribe(cb) ?? (() => {});
const get = () => app?.current() ?? '/home';

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(subscribe, get, get);
  const [path, qs = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs) };
}

/** Go to a screen. `replace` takes the current screen's place, so Back does not return to it. */
export function nav(to: string, replace = false) { app?.nav(to, replace); }
export const href = (to: string) => '#' + to;
/** Go to the logical parent: unwinds to it if it is in the trail, otherwise takes the current screen's place. */
export const back = (parent: string) => app?.back(parent);
/**
 * The back link of a screen that several others open: to where the user came from, by its name, or to `fallback` when
 * the app opened here. `under` is the screen's own path; pages inside it do not count as somewhere else.
 */
export function cameFrom(under: string, fallback: string): { label: string; to: string } {
  const to = [app?.previous(under), fallback].find((p) => p && placeName(p))!;
  return { label: placeName(to), to: href(to) };
}
/** Index of the current screen in the session history, and whether Back or Forward brought us to it. */
export const pageEntry = () => app?.page() ?? { index: 0, restored: false };
/** Give a dialog its own history entry. `close` is called when Android Back should close it. Used by Sheet in ui/kit. */
export const openSheetEntry = (close: () => void): SheetHandle => app?.openSheet(close) ?? { isTop: () => true, release: () => {} };
/** decodeURIComponent that survives a damaged link. */
export function safeDecode(s: string): string { try { return decodeURIComponent(s); } catch { return s; } }
