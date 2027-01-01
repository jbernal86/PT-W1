// What was deleted last in each place, so it can be put back for a while. Lives in memory only: a reload forgets it.
import { create } from 'zustand';
import { forgetChat } from './coachChat';

export type UndoPlace = 'session' | 'tournament' | 'plan' | 'demo' | 'note' | 'collection';
export interface Deleted {
  /** "Session deleted: class, Mon, Dec 28." */
  text: string;
  /** toast once it is back */
  done: string;
  putBack: () => Promise<unknown>;
  at: number;
}
/** How long "Undo" is offered. */
export const UNDO_MS = 10 * 60_000;

export const useUndo = create<Record<UndoPlace, Deleted | null>>(() => ({ session: null, tournament: null, plan: null, demo: null, note: null, collection: null }));
export const offerUndo = (place: UndoPlace, d: Omit<Deleted, 'at'>, now = Date.now()) => useUndo.setState({ [place]: { ...d, at: now } });
export const forgetUndo = (place: UndoPlace) => useUndo.setState({ [place]: null });
/** After erasing or replacing all data, nothing from before may come back. */
export const forgetAllUndo = () => {
  forgetChat(); // answers about the old log must not be shown or sent again
  useUndo.setState({ session: null, tournament: null, plan: null, demo: null, note: null, collection: null });
};
export const canUndo = (d: Deleted | null, now = Date.now()): d is Deleted => !!d && now - d.at <= UNDO_MS;
