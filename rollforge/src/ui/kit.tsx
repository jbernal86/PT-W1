// Shared UI primitives. Styling lives in src/styles/app.css (design tokens + classes).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AdultBelt, Proficiency, Rank, ReviewStatus, YouthBelt } from '../data/types';
import { PROFICIENCY_LABEL } from '../data/types';
import { IClose, IWarn } from './icons';

// ------------------------------------------------------------------------------------------------
// Belt graphic

const BELT_VAR: Record<string, string> = {
  white: 'var(--belt-white)', blue: 'var(--belt-blue)', purple: 'var(--belt-purple)', brown: 'var(--belt-brown)', black: 'var(--belt-black)',
  grey: 'var(--belt-grey)', yellow: 'var(--belt-yellow)', orange: 'var(--belt-orange)', green: 'var(--belt-green)',
};
export function beltParts(belt: AdultBelt | YouthBelt): { base: string; mid: string | null } {
  const [b, m] = belt.split('-');
  return { base: BELT_VAR[b] ?? BELT_VAR.white, mid: m === 'white' ? '#f2f2ee' : m === 'black' ? '#17181b' : null };
}
export const beltName = (r: Rank) => r.belt.replace('-', ' / ');
export function rankLabel(r: Rank): string {
  const s = r.belt === 'black' ? (r.degree ? `${r.degree}° ` : '') : '';
  const stripes = r.belt === 'black' ? '' : r.stripes ? ` · ${r.stripes} stripe${r.stripes > 1 ? 's' : ''}` : '';
  return `${s}${beltName(r)} belt${stripes}`;
}

export function Belt({ rank, small, style }: { rank: Rank; small?: boolean; style?: React.CSSProperties }) {
  const { base, mid } = beltParts(rank.belt);
  const n = Math.max(0, Math.min(rank.belt === 'black' ? rank.degree ?? 0 : rank.stripes, 6));
  return (
    <div className={`belt${small ? ' sm' : ''}${rank.belt === 'black' ? ' black' : ''}`} style={{ background: base, ...style }} role="img" aria-label={rankLabel(rank)}>
      {mid && <div className="mid" style={{ background: mid }} />}
      <div className="bar">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Controls

export function Seg<T extends string>({ value, onChange, options, small, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; small?: boolean; label?: string }) {
  return (
    <div className={`seg${small ? ' sm' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1, unit, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} onClick={() => set(value - step)}>−</button>
      <output>{value}{unit && <small>{unit}</small>}</output>
      <button type="button" aria-label={`Increase ${label}`} onClick={() => set(value + step)}>+</button>
    </div>
  );
}

export function Dots({ value, onChange, max = 5, label, from = 1 }: { value: number; onChange: (v: number) => void; max?: number; label: string; from?: number }) {
  return (
    <div className="dots" role="group" aria-label={label}>
      {Array.from({ length: max - from + 1 }, (_, i) => i + from).map((n) => (
        <button key={n} type="button" aria-pressed={n === value} onClick={() => onChange(n)}>{n}</button>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children, red }: { on?: boolean; onClick?: () => void; children: ReactNode; red?: boolean }) {
  return <button type="button" className={`chip${red ? ' red' : ''}`} aria-pressed={!!on} onClick={onClick}>{children}</button>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="tiny dim">{hint}</small>}
    </label>
  );
}

export function Meter({ value, tone }: { value: number; tone?: 'red' | 'ok' }) {
  return <div className={`meter${tone ? ' ' + tone : ''}`}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>;
}

export function Pip({ state }: { state: Proficiency }) {
  return <i className={`pip p-${state}`} title={PROFICIENCY_LABEL[state]} aria-label={PROFICIENCY_LABEL[state]} />;
}

export function ReviewTag({ status }: { status: ReviewStatus }) {
  return status === 'instructor-reviewed'
    ? <span className="tag ok">Instructor reviewed</span>
    : <span className="tag draft" title="Written by the development team. Not yet checked by a qualified instructor.">Draft</span>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ticks" style={{ width: 64 }} />
      <h3>{title}</h3>
      {children && <p className="muted small">{children}</p>}
      {action}
    </div>
  );
}

export function Loader({ label = 'Loading' }: { label?: string }) {
  return <div className="loader" role="status"><i /><span className="label">{label}</span></div>;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="note red" role="alert"><IWarn size={18} /><div>{children}</div></div>;
}

// ------------------------------------------------------------------------------------------------
// Sheet (modal)

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="sheet-h">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><IClose /></button>
        </div>
        <div className="sheet-b">{children}</div>
        {footer && <div className="sheet-f">{footer}</div>}
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------------------------
// Toast

const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  );
}

export function Confirm({ title, body, confirm, onConfirm, onClose, danger }: { title: string; body: ReactNode; confirm: string; onConfirm: () => void; onClose: () => void; danger?: boolean }) {
  return (
    <Sheet title={title} onClose={onClose} footer={<><button className="btn ghost grow" onClick={onClose}>Cancel</button><button className={`btn grow ${danger ? 'danger' : 'primary'}`} onClick={() => { onConfirm(); onClose(); }}>{confirm}</button></>}>
      <div className="muted">{body}</div>
    </Sheet>
  );
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(undefined, opts);
export function relDay(iso: string, now = new Date()): string {
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((b - a) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff < 0 && diff > -7) return `${-diff} days ago`;
  if (diff > 0 && diff < 14) return `In ${diff} days`;
  return fmtDate(iso);
}
