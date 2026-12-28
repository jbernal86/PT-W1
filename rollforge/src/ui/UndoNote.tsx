// The note with "Undo" that stands above a list after something was deleted from it.
import { canUndo, forgetUndo, useUndo, type UndoPlace } from '../app/undo';
import { IClose } from './icons';
import { useSave } from './kit';

export function UndoNote({ place }: { place: UndoPlace }) {
  const deleted = useUndo((st) => st[place]);
  const write = useSave();
  if (!canUndo(deleted)) return null;
  return (
    <div className="note" role="status" style={{ alignItems: 'center' }}>
      <div className="grow" style={{ overflowWrap: 'anywhere' }}>{deleted.text}</div>
      <button className="btn sm" onClick={async () => { if (await write(deleted.putBack, deleted.done)) forgetUndo(place); }}>Undo</button>
      <button className="icon-btn" aria-label="Dismiss" onClick={() => forgetUndo(place)}><IClose size={18} /></button>
    </div>
  );
}
