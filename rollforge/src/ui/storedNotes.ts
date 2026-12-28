import { db, useLive } from '../data/db';
import type { StudyNote } from '../data/types';

/** undefined while still being read, so that "no notes" is only said once it is true */
export const useStoredNotes = (): StudyNote[] | undefined => useLive(() => db.notes.toArray(), []);
