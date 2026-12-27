// Tiny hash router: works offline, from file-like hosts and inside an installed PWA with no server rewrites.
import { useSyncExternalStore } from 'react';

const get = () => (location.hash.replace(/^#/, '') || '/home');
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(subscribe, get);
  const [path, qs = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs) };
}

export function nav(to: string, replace = false) {
  if (replace) location.replace('#' + to);
  else location.hash = to;
}
export const href = (to: string) => '#' + to;
export const back = (fallback: string) => (history.length > 1 ? history.back() : nav(fallback));
