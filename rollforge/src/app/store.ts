// Ephemeral UI state (not persisted). Persistent data lives in IndexedDB (src/data/db.ts).
import { useLayoutEffect } from 'react';
import { create } from 'zustand';
import type { Session } from '../data/types';

interface UIState {
  logOpen: boolean;
  logDraft: Partial<Session> | null;
  /** id of a session being edited in the log sheet, if any */
  logEditId: string | null;
  openLog: (draft?: Partial<Session>, editId?: string) => void;
  /** the session just logged: the shell offers the after-class screen for it until it is opened or put away */
  afterLog: string | null;
  closeLog: () => void;
  /** how many screens on show ask for immersive study: the app's top bar and tabs step aside while it is above zero */
  immersive: number;
}

export const useUI = create<UIState>((set) => ({
  logOpen: false,
  logDraft: null,
  logEditId: null,
  afterLog: null,
  immersive: 0,
  openLog: (draft, editId) => set({ logOpen: true, logDraft: draft ?? null, logEditId: editId ?? null }),
  closeLog: () => set({ logOpen: false, logDraft: null, logEditId: null }),
}));

/** Ask for immersive study while `on`. The screen that asks must show its own way back. */
export function useImmersive(on: boolean) {
  useLayoutEffect(() => {
    if (!on) return;
    useUI.setState((s) => ({ immersive: s.immersive + 1 }));
    return () => useUI.setState((s) => ({ immersive: s.immersive - 1 }));
  }, [on]);
}
