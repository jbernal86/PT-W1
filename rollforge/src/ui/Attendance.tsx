// The days you trained and the days you did not. Tap a day to say why, or to log the session you forgot.
import { useState } from 'react';
import { setDayOff } from '../data/actions';
import { localIso } from '../data/db';
import { DAY_OFF_LABEL, type DayOff, type DayOffReason, type Session } from '../data/types';
import { attendance, calendar, dayKey, recordStart, type Attendance, type Day } from '../logic/attendance';
import { useUI } from '../app/store';
import { fmtDate, Sheet, useSave } from './kit';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const REASONS = Object.keys(DAY_OFF_LABEL) as DayOffReason[];
const MARK: Record<DayOffReason, string> = { rest: 'R', hurt: 'H', sick: 'S', busy: 'B', skipped: 'X' };
const stateText = (d: Day) => (d.state === 'trained' ? 'trained' : d.state === 'blank' || d.state === 'before' ? 'nothing logged' : d.state === 'future' ? '' : DAY_OFF_LABEL[d.state].toLowerCase());

/** "Last trained 3 days ago", in words. */
export function lastTrainedText(a: Attendance): string {
  if (a.lastTrained === null) return 'No session logged yet';
  if (a.lastTrained === 0) return 'You trained today';
  if (a.lastTrained === 1) return 'Last trained yesterday';
  return `Last trained ${a.lastTrained} days ago`;
}

/** The sheet for one day. */
export function DaySheet({ day, onClose }: { day: Day; onClose: () => void }) {
  const openLog = useUI((s) => s.openLog);
  const write = useSave();
  const mark = async (reason: DayOffReason | null) => {
    if (await write(() => setDayOff(day.key, reason), reason ? `Marked: ${DAY_OFF_LABEL[reason]}` : 'Mark cleared')) onClose();
  };
  const log = () => { onClose(); openLog({ date: day.today ? localIso() : `${day.key}T18:00:00` }); };
  const marked = REASONS.includes(day.state as DayOffReason);
  return (
    <Sheet title={day.today ? 'Today' : fmtDate(day.key)} onClose={onClose}>
      <div className="stack">
        {day.state === 'trained' && <p>You logged a session this day.</p>}
        <button className="btn primary block" onClick={log}>{day.state === 'trained' ? 'Log another session' : 'I trained: log it'}</button>
        {day.state !== 'trained' && (
          <div className="stack tight">
            <span className="label">I did not train</span>
            <div className="att-reasons" role="group" aria-label="Why you did not train">
              {REASONS.map((r) => <button key={r} className="btn" aria-pressed={day.state === r} onClick={() => mark(r)}>{DAY_OFF_LABEL[r]}</button>)}
            </div>
            {marked && <button className="btn ghost block" onClick={() => mark(null)}>Clear the mark</button>}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** "Missed a day?": pick which of the last seven days, then say why or log it. */
export function MissedDaySheet({ sessions, daysOff, created, now, onClose }: { sessions: Session[]; daysOff: DayOff[]; created: string; now: Date; onClose: () => void }) {
  const [picked, setPicked] = useState<Day | null>(null);
  const today = dayKey(now);
  const days = calendar(sessions, daysOff, recordStart(sessions, daysOff, created), now, 2).flat().filter((d) => d.key < today).slice(-7).reverse();
  if (picked) return <DaySheet day={days.find((d) => d.key === picked.key) ?? picked} onClose={onClose} />;
  return (
    <Sheet title="Which day?" onClose={onClose}>
      <div className="list">
        {days.map((d, i) => (
          <button key={d.key} type="button" className="item" onClick={() => setPicked(d)}>
            <span className="grow item-t">{i === 0 ? 'Yesterday' : fmtDate(d.key)}</span>
            <span className="item-s">{stateText(d)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** A few weeks as a grid, with the last four counted underneath. */
export function AttendanceCalendar({ sessions, daysOff, created, now, weeks = 5 }: { sessions: Session[]; daysOff: DayOff[]; created: string; now: Date; weeks?: number }) {
  const [open, setOpen] = useState<Day | null>(null);
  const start = recordStart(sessions, daysOff, created);
  const grid = calendar(sessions, daysOff, start, now, weeks);
  const a = attendance(sessions, daysOff, start, now);
  const off = REASONS.filter((r) => a.off[r] > 0);
  return (
    <div className="stack tight att">
      <p className="small"><b>{lastTrainedText(a)}.</b> <span className="muted">Tap any day to fill it in.</span></p>
      <div className="att-grid" role="group" aria-label="Days trained and not trained">
        {DAYS.map((d, i) => <span key={i} className="att-h" aria-hidden="true">{d}</span>)}
        {grid.flat().map((d, i) => (
          <button key={d.key} type="button" className={`att-d ${d.state === 'trained' ? 'on' : REASONS.includes(d.state as DayOffReason) ? 'off' : d.state}${d.today ? ' today' : ''}`}
            disabled={d.state === 'future'} onClick={() => setOpen(d)} aria-label={`${fmtDate(d.key)}${d.state === 'future' ? '' : `, ${stateText(d)}`}`}>
            {(i === 0 || d.day === 1) && <small className="att-m" aria-hidden="true">{fmtDate(d.key, { month: 'short' })}</small>}{' '}
            <span>{d.day}</span>
            {REASONS.includes(d.state as DayOffReason) && <b aria-hidden="true">{MARK[d.state as DayOffReason]}</b>}
          </button>
        ))}
      </div>
      {a.span > 1 && (
        <p className="tiny dim">
          Last {a.span} days: {a.trained} trained{off.map((r) => `, ${a.off[r]} ${DAY_OFF_LABEL[r].toLowerCase()}`).join('')}, {a.blank} with nothing logged.
        </p>
      )}
      <p className="tiny dim">{REASONS.map((r) => `${MARK[r]} ${DAY_OFF_LABEL[r].toLowerCase()}`).join(' · ')}</p>
      {open && <DaySheet day={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
