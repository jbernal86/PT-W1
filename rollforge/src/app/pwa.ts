// Service worker registration + install prompt. Production builds only; the dev server never registers a worker.
import { useEffect, useState } from 'react';
import { IS_ARTIFACT } from './env';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let installEvent: InstallEvent | null = null;
let updater: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();
const state = { canInstall: false, updateReady: false, offlineReady: false };
const emit = () => listeners.forEach((l) => l());

export function initPwa() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent; state.canInstall = true; emit(); });
  window.addEventListener('appinstalled', () => { installEvent = null; state.canInstall = false; emit(); });
  if (import.meta.env.PROD && !IS_ARTIFACT && 'serviceWorker' in navigator) {
    import('virtual:pwa-register').then(({ registerSW }) => {
      updater = registerSW({
        onNeedRefresh() { state.updateReady = true; emit(); },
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
export const applyUpdate = () => updater?.(true);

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
