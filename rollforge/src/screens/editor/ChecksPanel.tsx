// Checks tab: mechanical validation of the whole timeline plus the live solver result at the playhead.
import type { DemoWarning } from '../../engine/validate';
import { PART_LABEL, partOfWarning, warningCounts } from '../../logic/editorState';
import { Empty, Loader } from '../../ui/kit';
import { ICheck } from '../../ui/icons';
import { fmtT } from './Timeline';
import type { Ed } from './types';

const SEV_LABEL: Record<DemoWarning['severity'], string> = { error: 'Error', warn: 'Warning', info: 'Info' };
const SEV_CLASS: Record<DemoWarning['severity'], string> = { error: 'red', warn: 'draft', info: 'info' };
const KIND_LABEL: Record<DemoWarning['kind'], string> = { reach: 'Reach', ground: 'Mat', timing: 'Timing', structure: 'Structure', overlap: 'Pass-through', snap: 'Jerk', spin: 'Turning', joint: 'Joint', slide: 'Foot slide', grip: 'Grip', through: 'Pass-through', self: 'Own body', poke: 'Fingers', hold: 'Lost contact', order: 'Wrong side', sink: 'Hand', empty: 'Empty grip', back: 'Palm away', hover: 'Hovering', pierce: 'Pass-through' };
const ORDER: Record<DemoWarning['severity'], number> = { error: 0, warn: 1, info: 2 };

export function ChecksPanel({ ed }: { ed: Ed }) {
  const { warnings } = ed;
  const counts = warningCounts(warnings);
  const sorted = [...warnings].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || (a.t ?? 0) - (b.t ?? 0));
  const go = (w: DemoWarning) => {
    if (w.t !== undefined) ed.seekTo(w.t);
    const part = partOfWarning(w.part);
    if (w.who) ed.select(w.who, part ?? undefined);
  };
  const liveIssues = ed.issues.filter((i) => !(ed.demo.solo && i.athlete === 'B'));
  return (
    <div className="ed-pane" data-pane="checks">
      <div className="row between wrap">
        <div className="row" style={{ gap: 6 }} data-readout="check-counts">
          <span className={`tag ${counts.error ? 'red' : ''}`}>{counts.error} error{counts.error === 1 ? '' : 's'}</span>
          <span className={`tag ${counts.warn ? 'draft' : ''}`}>{counts.warn} warning{counts.warn === 1 ? '' : 's'}</span>
        </div>
        <span className="tiny dim" data-readout="check-state">{ed.checking ? 'Checking…' : 'Up to date'}</span>
      </div>

      <section className="ed-group">
        <div className="ed-group-h"><span className="label">At the playhead · {fmtT(ed.time)} s</span></div>
        {liveIssues.length === 0 ? (
          <p className="small muted row" style={{ gap: 6 }} data-readout="live-ok"><ICheck size={16} />Every hand and foot reaches its target.</p>
        ) : (
          <div className="list ed-list" data-region="live-issues">
            {liveIssues.map((i, j) => (
              <button key={j} className="item ed-item" onClick={() => { const p = partOfWarning(i.part); ed.select(i.athlete, p ?? undefined); }}>
                <span className="tag red">{Math.round(i.amount * 100)} cm</span>
                <span className="grow small">{i.athlete} · {i.message}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="ed-group">
        <div className="ed-group-h"><span className="label">Whole timeline</span></div>
        {ed.checking && warnings.length === 0 ? <Loader label="Checking" /> : sorted.length === 0 ? (
          <Empty title="No mechanical problems">Reach, mat contact, timing and structure all pass. This says nothing about whether the technique is taught correctly.</Empty>
        ) : (
          <div className="list ed-list" data-region="warnings">
            {sorted.map((w, i) => {
              const part = partOfWarning(w.part);
              return (
                <button key={i} className="item ed-item ed-warn" data-sev={w.severity} data-kind={w.kind} onClick={() => go(w)}>
                  <span className={`tag ${SEV_CLASS[w.severity]}`}>{SEV_LABEL[w.severity]}</span>
                  <span className="grow">
                    <span className="small">{w.message}</span>
                    <span className="item-s">{KIND_LABEL[w.kind]}{w.who ? ` · athlete ${w.who}` : ''}{part ? ` · ${PART_LABEL[part]}` : ''}{w.t !== undefined ? ` · ${fmtT(w.t)} s` : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <p className="tiny dim">Selecting a warning moves the playhead to it and selects the athlete and part. Open the Pose tab to fix it.</p>
      </section>
    </div>
  );
}
