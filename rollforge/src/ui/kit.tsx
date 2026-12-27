// Shared UI primitives. Styling lives in src/styles/app.css (design tokens + classes).
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AdultBelt, Proficiency, Rank, ReviewStatus, YouthBelt } from '../data/types';
import { PROFICIENCY_LABEL } from '../data/types';
import { IBack, IClose, IDown, IWarn } from './icons';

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

/** Placeholder for a whole screen while its code or data arrives: a title bar and a few rows, in the page's own rhythm. */
export function PageSkeleton({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="page skel-page" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="skel" style={{ height: 28, width: '46%' }} />
      <div className="skel" style={{ height: 44 }} />
      <div className="stack tight">{Array.from({ length: rows }, (_, i) => <div key={i} className="skel" style={{ height: 52, opacity: 1 - i * 0.14 }} />)}</div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Page structure

/**
 * Compact page header. On a phone: an optional back link, the title (one line where it fits, two at most), an optional
 * one-line sub and an optional action on the right. Use it instead of a hand-rolled h1 so every screen starts the same way.
 */
export function PageHeader({ title, sub, eyebrow, back, actions, top }: {
  title: ReactNode; sub?: ReactNode; eyebrow?: ReactNode;
  /** back link: `to` is an href (use href('/x')), or pass onClick */
  back?: { label: string; to?: string; onClick?: () => void };
  /** controls on the right of the title */
  actions?: ReactNode;
  /** controls on the right of the back link (for example a favourite toggle) */
  top?: ReactNode;
}) {
  const backEl = back && (back.to
    ? <a className="ph-back" href={back.to}><IBack size={16} />{back.label}</a>
    : <button type="button" className="ph-back" onClick={back.onClick}><IBack size={16} />{back.label}</button>);
  return (
    <header className="ph-wrap">
      {top ? <div className="ph-top">{backEl ?? <span />}<div className="row" style={{ gap: 4 }}>{top}</div></div> : backEl}
      <div className="ph">
        <div className="ph-main">
          {eyebrow && <span className="label ph-eyebrow">{eyebrow}</span>}
          <h1 className="ph-title">{title}</h1>
          {sub && <p className="ph-sub">{sub}</p>}
        </div>
        {actions && <div className="ph-actions">{actions}</div>}
      </div>
    </header>
  );
}

/** A titled block: section heading with an optional count and an optional link or control on the right. */
export function Section({ title, count, action, children, tight, label }: { title: ReactNode; count?: ReactNode; action?: ReactNode; children: ReactNode; tight?: boolean; label?: string }) {
  return (
    <section className={`stack${tight ? ' tight' : ''}`} aria-label={label}>
      <div className="section-h"><h2>{title}{count !== undefined && <span className="count"> {count}</span>}</h2>{action}</div>
      {children}
    </section>
  );
}

/** Collapsible section (native details/summary, so it works with a keyboard and a screen reader). Wrap a run of them in `.folds`. */
export function Collapsible({ title, meta, defaultOpen = false, children, id }: { title: ReactNode; meta?: ReactNode; defaultOpen?: boolean; children: ReactNode; id?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className="fold" id={id} open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary><span className="fold-t">{title}</span>{meta !== undefined && <span className="fold-m">{meta}</span>}<IDown className="fold-chev" size={18} /></summary>
      <div className="fold-b">{children}</div>
    </details>
  );
}

/** Action row that stays at the bottom of the screen (above the nav) while the page scrolls. Put it last inside `.page.has-actionbar`. */
export function ActionBar({ children, label = 'Actions' }: { children: ReactNode; label?: string }) {
  return <div className="actionbar" role="group" aria-label={label}>{children}</div>;
}

/** True while the media query matches, e.g. useMedia('(min-width: 960px)'). */
export function useMedia(query: string): boolean {
  const sub = useCallback((cb: () => void) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); }, [query]);
  return useSyncExternalStore(sub, () => window.matchMedia(query).matches, () => false);
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="note red" role="alert"><IWarn size={18} /><div>{children}</div></div>;
}

// ------------------------------------------------------------------------------------------------
// Sheet (modal)

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // keep the latest onClose without re-running the effect: re-running would pull focus back to the sheet on every render
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      // keep keyboard focus inside the dialog
      const f = ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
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
/** Where toasts dock inside the app shell: a strip between the content and the bottom nav. Rendered once by App. */
export function ToastSlot() {
  return <div id="toast-slot" className="toast-dock" />;
}
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; slot: HTMLElement | null } | null>(null);
  const timer = useRef<number>(0);
  const pending = useRef<number>(0);
  const show = useCallback((m: string) => {
    window.clearTimeout(pending.current);
    // Placement is decided a moment later, because a toast is often fired by the same tap that closes a sheet.
    pending.current = window.setTimeout(() => {
      // Dock above the nav when the shell is there. With a sheet still open the dock is behind the scrim, so float at the top.
      const slot = document.querySelector('.sheet') ? null : document.getElementById('toast-slot');
      setToast({ msg: m, slot });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), 2600);
    }, 60);
  }, []);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(pending.current); }, []);
  const visual = toast && (toast.slot && toast.slot.isConnected
    ? createPortal(<div className="toast docked" aria-hidden="true">{toast.msg}</div>, toast.slot)
    : <div className="toast top" aria-hidden="true">{toast.msg}</div>);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {visual}
      {/* the live region is always mounted so that screen readers announce each message */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{toast?.msg ?? ''}</div>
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
