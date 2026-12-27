// Service worker registration + install prompt. Production builds only; the dev server never registers a worker.
import { useEffect, useState } from 'react';
import { IS_ARTIFACT } from './env';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let installEvent: InstallEvent | null = null;
let updater: ((reload?: boolean) => Promise<void>) | null = null;
/** this tab asked for the update, so this tab reloads as soon as the new version has taken over */
let accepted = false;
const listeners = new Set<() => void>();
const state = { canInstall: false, updateReady: false, offlineReady: false, reloadNeeded: false };
const emit = () => listeners.forEach((l) => l());

export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent; state.canInstall = true; emit(); });
  window.addEventListener('appinstalled', () => { installEvent = null; state.canInstall = false; emit(); });
  if (import.meta.env.PROD && !IS_ARTIFACT && 'serviceWorker' in navigator) {
    import('virtual:pwa-register').then(({ registerSW }) => {
      updater = registerSW({
        onNeedRefresh() { state.updateReady = true; emit(); },
        // The new version takes over every open tab at once. Only the tab where it was accepted reloads by itself:
        // another tab may hold a half-written log or a running timer, so it says so and waits.
        onNeedReload() { if (accepted) location.reload(); else { state.updateReady = false; state.reloadNeeded = true; emit(); } },
        onOfflineReady() { state.offlineReady = true; emit(); },
      });
    }).catch(() => { /* offline support is unavailable; the app still runs */ });
  }
}

export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

export async function promptInstall(): Promise<boolean> {
  if (!installEvent) return false;
  await installEvent.prompt();
  const { outcome } = await installEvent.userChoice;
  installEvent = null; state.canInstall = false; emit();
  return outcome === 'accepted';
}
export const applyUpdate = () => { accepted = true; return updater?.(true); };

/** A code file that is no longer there: the usual sign that a newer version replaced the one this tab is running. */
export const isChunkError = (e: unknown) => /dynamically imported module|importing a module script failed|error loading dynamically|unable to preload css|failed to load module script/i.test(e instanceof Error ? e.message : String(e));
const RELOADED = 'rollforge:reloaded-at';
/** Reload once to pick up the new version. Not again within a minute, so a real outage cannot cause a loop. */
export function reloadForNewVersion(): void {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 60_000) return;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch { return; }
  location.reload();
}

export function usePwa() {
  const [, tick] = useState(0);
  useEffect(() => { const l = () => tick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return { ...state, standalone: isStandalone() };
}

export function useOnline(): boolean {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return on;
}
