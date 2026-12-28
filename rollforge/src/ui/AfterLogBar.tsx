// After logging: one quiet line above the tabs, with the after-class screen and "What went wrong" a tap away. It says
// "Session logged" itself (`data-says`), so no toast is stacked on it to say the same.
// It goes when either is opened, when another screen is visited, or with the cross. Nothing has to be answered.
import { useEffect, useRef } from 'react';
import { href, useRoute } from '../app/router';
import { useUI } from '../app/store';
import { ICheck, IClose } from './icons';
import '../styles/study.css';

export function AfterLogBar() {
  const id = useUI((s) => s.afterLog);
  const logOpen = useUI((s) => s.logOpen);
  const { path } = useRoute();
  const at = useRef<string | null>(null);
  useEffect(() => {
    if (!id) { at.current = null; return; }
    if (logOpen) return;
    if (at.current === null) at.current = path;
    else if (at.current !== path) useUI.setState({ afterLog: null });
  }, [id, path, logOpen]);
  if (!id || logOpen) return null;
  return (
    <div className="st-after" role="group" aria-label="After class">
      <span className="st-after-ok label" title="Session logged" data-says="Session logged"><ICheck size={20} /><span>Logged</span></span>
      <a className="btn sm" href={href(`/train/s/${id}`)}>Add a note</a>
      <a className="btn sm quiet" href={href('/train/wrong')}>What went wrong</a>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => useUI.setState({ afterLog: null })}><IClose size={18} /></button>
    </div>
  );
}
