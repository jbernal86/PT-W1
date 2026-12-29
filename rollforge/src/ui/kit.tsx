// Shared UI primitives. Styling lives in src/styles/app.css (design tokens + classes).
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as KeyEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AdultBelt, Proficiency, Rank, YouthBelt } from '../data/types';
import { PROFICIENCY_LABEL } from '../data/types';
import type { ContentStatus } from '../data/techniques/status';
import { StaleWriteError, isStorageError, saveErrorText } from '../data/storage';
import { openSheetEntry } from '../app/router';
import { IBack, IClose, IDown, IWarn } from './icons';

/**
 * Arrow keys, Home and End for a row of tabs or radio buttons: they move focus and choose, as the pattern expects.
 * Pass `choose: false` where choosing writes to the user's record: then the arrows only move, and Space or Enter chooses.
 */
export function arrowKeys(e: KeyEvent<HTMLElement>, role: 'tab' | 'radio', choose = true) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(`[role=${role}]:not([disabled])`)];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const to = all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (at + step! + all.length) % all.length];
  to.focus();
  if (choose) to.click();
}

/**
 * Tabs that swap the panel below them. `id` links each tab to its panel: put `{...tabPanel(id, value)}` on the element that
 * holds the content. Only the chosen tab is in the Tab order; the arrow keys move between them.
 */
export function Tabs<T extends string>({ id, value, onChange, options, label, small, className }: { id: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; data?: string }[]; label: string; small?: boolean; className?: string }) {
  return (
    <div className={`seg${small ? ' sm' : ''}${className ? ' ' + className : ''}`} role="tablist" aria-label={label} onKeyDown={(e) => arrowKeys(e, 'tab')}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" id={`${id}-tab-${o.value}`} aria-controls={o.value === value ? `${id}-panel` : undefined} aria-selected={o.value === value}
          tabIndex={o.value === value ? 0 : -1} data-tab={o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
export const tabPanel = (id: string, value: string) => ({ role: 'tabpanel', id: `${id}-panel`, 'aria-labelledby': `${id}-tab-${value}` }) as const;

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
/** From the 7th degree the federation's belt is no longer black: red and black, red and white, then red (docs/research, A.2). */
const HIGH_BELT: Record<number, string> = { 7: 'red / black', 8: 'red / white', 9: 'red', 10: 'red' };
export const MAX_DEGREE = 10;
export const beltName = (r: Rank) => (r.belt === 'black' && HIGH_BELT[r.degree ?? 0]) || r.belt.replace('-', ' / ');
export function rankLabel(r: Rank): string {
  const s = r.belt === 'black' ? (r.degree ? `${r.degree}° ` : '') : '';
  const stripes = r.belt === 'black' ? '' : r.stripes ? ` · ${r.stripes} stripe${r.stripes > 1 ? 's' : ''}` : '';
  return `${s}${beltName(r)} belt${stripes}`;
}

export function Belt({ rank, small, style }: { rank: Rank; small?: boolean; style?: React.CSSProperties }) {
  const { base, mid } = beltParts(rank.belt);
  const n = Math.max(0, Math.min(rank.belt === 'black' ? rank.degree ?? 0 : rank.stripes, MAX_DEGREE));
  const high = rank.belt === 'black' && n >= 7;
  return (
    <div className={`belt${small ? ' sm' : ''}${rank.belt === 'black' ? ' black' : ''}`} style={{ background: high ? (n >= 9 ? 'var(--belt-red)' : n === 8 ? BELT_VAR.white : BELT_VAR.black) : base, ...style }} role="img" aria-label={rankLabel(rank)}>
      {high && n < 9 && <div className="blocks">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>}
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
  return <i className={`pip p-${state}`} role="img" title={PROFICIENCY_LABEL[state]} aria-label={PROFICIENCY_LABEL[state]} />;
}

const STATUS_TAG: Record<ContentStatus['tone'], string> = { ok: 'ok', info: 'info', warn: 'draft', red: 'red' };
/** The content state of a record, from `contentStatus()`. Only a named instructor's review ever reads as verified. */
export function ReviewTag({ status }: { status: ContentStatus }) {
  return <span className={`tag ${STATUS_TAG[status.tone]}`} title={status.explanation}>{status.label}</span>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children && <div className="empty-b muted small">{children}</div>}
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
export function PageHeader({ title, sub, eyebrow, back, actions, top, level = 1, compact, pick }: {
  title: ReactNode; sub?: ReactNode; eyebrow?: ReactNode;
  /** back link to the logical parent: `to` is an href (use href('/x')); it never adds a history step. Or pass onClick. */
  back?: { label: string; to?: string; onClick?: () => void };
  /** controls on the right of the title */
  actions?: ReactNode;
  /** controls on the right of the back link (for example a favourite toggle) */
  top?: ReactNode;
  /** 2 when the header names a pane beside a list: the page keeps one h1 */
  level?: 1 | 2;
  /** one row for a study screen: Back as an arrow, the title, the actions */
  compact?: boolean;
  /** compact only: the title is also a button that chooses something else to show */
  pick?: { label: string; onClick: () => void };
}) {
  const H = `h${level}` as const;
  if (compact) {
    const name = back ? `Back to ${back.label}` : '';
    return (
      <header className="ph-compact">
        {back && (back.to
          ? <a className="icon-btn" href={back.to} data-back aria-label={name} title={name}><IBack /></a>
          : <button type="button" className="icon-btn" aria-label={name} title={name} onClick={back.onClick}><IBack /></button>)}
        {pick ? (
          <>
            <H className="sr-only">{title}</H>
            <button type="button" className="ph-pick" aria-haspopup="dialog" aria-label={pick.label} onClick={pick.onClick}>
              <span className="ph-c-title lab-name">{title}</span>
              <IDown size={18} />
            </button>
          </>
        ) : <H className="ph-c-title">{title}</H>}
        {actions && <div className="ph-c-actions">{actions}</div>}
      </header>
    );
  }
  const backEl = back && (back.to
    ? <a className="ph-back" href={back.to} data-back><IBack size={16} />{back.label}</a>
    : <button type="button" className="ph-back" onClick={back.onClick}><IBack size={16} />{back.label}</button>);
  return (
    <header className="ph-wrap">
      {top ? <div className="ph-top">{backEl ?? <span />}<div className="row" style={{ gap: 4 }}>{top}</div></div> : backEl}
      <div className="ph">
        <div className="ph-main">
          {eyebrow && <span className="label ph-eyebrow">{eyebrow}</span>}
          <H className="ph-title">{title}</H>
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
export function Collapsible({ title, meta, defaultOpen = false, children, id, level = 2, onToggle }: { title: ReactNode; meta?: ReactNode; defaultOpen?: boolean; children: ReactNode; id?: string; level?: 2 | 3; onToggle?: (open: boolean) => void }) {
  const H = `h${level}` as const;
  const [open, setOpen] = useState(defaultOpen);
  // `defaultOpen` often depends on data that arrives after the first drawing: open then too, unless the user has decided
  const decided = useRef(false);
  useEffect(() => { if (defaultOpen && !decided.current) setOpen(true); }, [defaultOpen]);
  return (
    <details className="fold" id={id} open={open} onToggle={(e) => { const now = e.currentTarget.open; if (now !== open) { decided.current = true; setOpen(now); onToggle?.(now); } }}>
      <summary><H className="fold-t">{title}</H>{meta !== undefined && <span className="fold-m">{meta}</span>}<IDown className="fold-chev" size={18} /></summary>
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

/** Shown at the top of a form that opened with typing left over from last time (`note` from useDraftState). */
export function DraftNote({ note, onDiscard }: { note: 'restored' | 'stale' | null; onDiscard: () => void }) {
  if (!note) return null;
  return (
    <div className={`note${note === 'stale' ? ' warn' : ''}`} role="status" style={{ alignItems: 'center' }}>
      <div className="grow">{note === 'stale'
        ? 'This is what you had typed. The saved version has changed since then, and saving replaces it.'
        : 'This is what you had typed. It is not saved yet.'}</div>
      <button type="button" className="btn sm ghost" onClick={onDiscard}>Start again</button>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Sheet (modal)

/** Sent when a sheet has gone, so that a message it left at the top of the screen can move to its place above the tabs. */
const SHEET_CLOSED = 'rf:sheet-closed';
const TYPED = 'textarea, input:not([type=search], [type=checkbox], [type=radio], [type=range], [type=file], [aria-label^="Search"], [role=combobox])';

/**
 * A dialog. It owns one history entry while it is open, so Android Back closes it (the top one only) and leaves the page
 * as it was; closing it any other way removes the entry again.
 *
 * Typing is not lost by a stray tap: when the sheet has a primary button in its footer (so there is something to save)
 * and the user has typed, a tap outside, Escape or Back asks first. Pass `keepsTyping` when the sheet stores its own
 * draft (see app/drafts.ts) and can simply close. The Close and Cancel buttons always close.
 */
export function Sheet({ title, onClose, children, footer, keepsTyping }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; keepsTyping?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // keep the latest onClose without re-running the effect: re-running would pull focus back to the sheet on every render
  const close = useRef(onClose);
  close.current = onClose;
  const typed = useRef(false);
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(false);
  askingRef.current = asking;
  const keeps = useRef(keepsTyping);
  keeps.current = keepsTyping;
  /** closing that the user may not have meant: a tap outside, Escape, Back */
  const leave = useCallback(() => {
    const unsaved = typed.current && !keeps.current && !!ref.current?.querySelector('.sheet-f .btn.primary');
    if (unsaved && !askingRef.current) setAsking(true); else close.current();
  }, []);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const entry = openSheetEntry(leave);
    const onKey = (e: KeyboardEvent) => {
      if (!entry.isTop()) return;
      if (e.key === 'Escape') { if (!e.defaultPrevented) leave(); return; }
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
    return () => { window.removeEventListener('keydown', onKey); entry.release(); prev?.focus?.(); window.setTimeout(() => window.dispatchEvent(new Event(SHEET_CLOSED))); };
  }, [leave]);
  return (
    <>
      <div className="scrim" onClick={leave} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}
        onInput={(e) => { if ((e.target as Element).matches(TYPED)) typed.current = true; }}>
        <div className="sheet-h">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><IClose /></button>
        </div>
        <div className="sheet-b">{children}</div>
        {asking && (
          <div className="note warn sheet-ask" role="alert">
            <div className="grow">What you typed is not saved.</div>
            <button type="button" className="btn sm ghost" onClick={onClose}>Discard</button>
            <button type="button" className="btn sm" onClick={() => setAsking(false)}>Keep editing</button>
          </div>
        )}
        {footer && <div className="sheet-f">{footer}</div>}
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------------------------
// Toast

/** `error` toasts stay longer, wrap, and are announced at once. */
type ShowToast = (msg: string, opts?: { error?: boolean }) => void;
const ToastCtx = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastCtx);

/**
 * Run a write and tell the truth about it. Shows `done` only after the write finished, or a "Not saved" message with the
 * reason when it failed. Resolves to whether it was saved, so the caller can keep the form open when it was not.
 *
 *   const save = useSave();
 *   if (await save(() => db.sessions.put(row), 'Session saved')) close();
 */
export function useSave(): (write: () => unknown, done?: string) => Promise<boolean> {
  const toast = useToast();
  return useCallback(async (write, done) => {
    try {
      await write();
      if (done) toast(done);
      return true;
    } catch (e) {
      // a save stopped because the record changed elsewhere is the guard working, not a fault
      if (!(e instanceof StaleWriteError)) console.error('[save]', e);
      toast(saveErrorText(e), { error: true });
      return false;
    }
  }, [toast]);
}
/** Where toasts dock inside the app shell: a strip between the content and the bottom nav. Rendered once by App. */
export function ToastSlot() {
  return <div id="toast-slot" className="toast-dock" />;
}
/** The strip above the nav when the shell is there. With a sheet open that strip is behind the scrim, so null: float at the top. */
const dock = () => (document.querySelector('.sheet') ? null : document.getElementById('toast-slot'));
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; slot: HTMLElement | null; error: boolean } | null>(null);
  const timer = useRef<number>(0);
  const pending = useRef<number>(0);
  const show = useCallback<ShowToast>((m, { error = false } = {}) => {
    window.clearTimeout(pending.current);
    // Placement is decided a moment later, because a toast is often fired by the same tap that closes a sheet.
    pending.current = window.setTimeout(() => {
      setToast({ msg: m, slot: dock(), error });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), error ? 8000 : 2600);
    }, 60);
  }, []);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(pending.current); }, []);
  // the sheet a message was shown over has closed: at the top it would now cover the top bar, so it moves down to the dock
  useEffect(() => {
    const redock = () => setToast((t) => (t ? { ...t, slot: dock() } : t));
    window.addEventListener(SHEET_CLOSED, redock);
    return () => window.removeEventListener(SHEET_CLOSED, redock);
  }, []);
  // The net under every write that nobody waited for: a failed one still says so instead of vanishing.
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => { if (isStorageError(e.reason)) { e.preventDefault(); console.error('[save]', e.reason); show(saveErrorText(e.reason), { error: true }); } };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [show]);
  const err = toast?.error ? ' error' : '';
  // a strip that already shows these words (the one after logging) is the message: it is still announced, not stacked
  const shown = !!toast && !toast.error && [...document.querySelectorAll<HTMLElement>('[data-says]')].some((e) => e.dataset.says === toast.msg);
  const visual = toast && !shown && (toast.slot && toast.slot.isConnected
    ? createPortal(<div className={`toast docked${err}`} aria-hidden="true">{toast.msg}</div>, toast.slot)
    : <div className={`toast top${err}`} aria-hidden="true">{toast.msg}</div>);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {visual}
      {/* the live region is always mounted so that screen readers announce each message */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{toast && !toast.error ? toast.msg : ''}</div>
      <div className="sr-only" role="alert" aria-atomic="true">{toast?.error ? toast.msg : ''}</div>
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
/** Dates written "2026-10-19" or "2026-12" inside a sentence, in the form the rest of the app uses. Addresses stay as they are. */
export const readableDates = (text: string): string =>
  text.replace(/https?:\/\/\S+|(?<![\w/.-])(\d{4}-(?:0[1-9]|1[0-2]))(-(?:0[1-9]|[12]\d|3[01]))?(?![\w/-])/g, (all, month?: string, day?: string) =>
    !month ? all : day ? fmtDate(all, { year: 'numeric', month: 'short', day: 'numeric' }) : fmtDate(month + '-15', { year: 'numeric', month: 'short' }));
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
/** When a review comes up, or came up. A past date is never called the next one. */
export function reviewDue(iso: string, now = new Date()): string {
  const day = relDay(iso, now);
  const past = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const said = /^(Today|Tomorrow|Yesterday|In )/.test(day) ? day.toLowerCase() : / ago$/.test(day) ? day : `on ${day}`;
  if (past) return `Review was due ${said}`;
  return day === 'Today' ? 'Review is due today' : `Next review ${said}`;
}
