// The star on a technique: in the header of its page, and of the Lab while its movement is on show.
import { db, useLive } from '../data/db';
import { patchProgress } from '../data/actions';
import { IStar } from './icons';
import { useSave } from './kit';

export function FavoriteButton({ id }: { id: string }) {
  const save = useSave();
  const row = useLive(async () => ({ id, row: await db.progress.get(id) }), [id]);
  const on = row?.id === id && !!row.row?.favourite;
  return (
    <button type="button" className="icon-btn" aria-pressed={on} aria-label={on ? 'Remove from favorites' : 'Add to favorites'} onClick={() => save(() => patchProgress(id, { favourite: !on }))}>
      <IStar style={{ color: on ? 'var(--text)' : undefined, fill: on ? 'currentColor' : 'none' }} />
    </button>
  );
}
