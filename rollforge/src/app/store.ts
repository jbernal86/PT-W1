// Ephemeral UI state (not persisted). Persistent data lives in IndexedDB (src/data/db.ts).
import { create } from 'zustand';
import type { Session } from '../data/types';

interface UIState {
  logOpen: boolean;
  logDraft: Partial<Session> | null;
  /** id of a session being edited in the log sheet, if any */
  logEditId: string | null;
  openLog: (draft?: Partial<Session>, editId?: string) => void;
  closeLog: () => void;
}

export const useUI = create<UIState>((set) => ({
  logOpen: false,
  logDraft: null,
  logEditId: null,
  openLog: (draft, editId) => set({ logOpen: true, logDraft: draft ?? null, logEditId: editId ?? null }),
  closeLog: () => set({ logOpen: false, logDraft: null, logEditId: null }),
}));
