// Dense, touch-safe form controls for the editor inspector. Layout classes live in editor.css.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ANCHOR_NAMES, BONES, type V3 } from '../../engine/skeleton';

const fmt = (v: number, decimals: number) => {
  const s = v.toFixed(decimals);
  return decimals > 0 ? s.replace(/\.?0+$/, '') || '0' : s;
};

export interface NumProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** decimals shown in the number box */
  decimals?: number;
  unit?: string;
  disabled?: boolean;
  /** called continuously while the slider moves or the number is typed */
  onChange: (v: number) => void;
  /** called when the gesture ends (pointer up / blur) so the caller can close the undo step */
  onCommit?: () => void;
  /** stable name used by automated checks */
  name?: string;
}

/** Slider + exact number box on one row. */
export function Num({ label, value, min, max, step, decimals = 2, unit, disabled, onChange, onCommit, name }: NumProps) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? fmt(value, decimals);
  return (
    <div className="ed-num" data-num={name}>
      <span className="ed-num-l">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={Math.max(min, Math.min(max, value))} disabled={disabled} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit} onKeyUp={onCommit} onBlur={onCommit}
      />
      <span className="ed-num-box">
        <input
          type="number" inputMode="decimal" step={step} value={shown} disabled={disabled} aria-label={`${label} value`}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(v);
          }}
          onBlur={() => { setText(null); onCommit?.(); }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        />
        {unit && <small>{unit}</small>}
      </span>
    </div>
  );
}

export interface VecProps {
  title?: string;
  value: V3;
  names?: [string, string, string];
  min: number;
  max: number;
  step: number;
  decimals?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (v: V3, axis: number) => void;
  onCommit?: () => void;
  name?: string;
}

export function Vec({ title, value, names = ['X', 'Y', 'Z'], min, max, step, decimals, unit, disabled, onChange, onCommit, name }: VecProps) {
  return (
    <div className="ed-vec">
      {title && <span className="field-l">{title}</span>}
      {names.map((n, i) => (
        <Num key={i} label={n} value={value[i]} min={min} max={max} step={step} decimals={decimals} unit={unit} disabled={disabled} name={name ? `${name}.${i}` : undefined}
          onChange={(v) => { const next: V3 = [value[0], value[1], value[2]]; next[i] = v; onChange(next, i); }} onCommit={onCommit} />
      ))}
    </div>
  );
}

/** Three small number boxes on one line (offsets on step arrows / contacts). */
export function Mini3({ value, onChange, onCommit, step = 0.01, label }: { value: V3; onChange: (v: V3) => void; onCommit?: () => void; step?: number; label: string }) {
  return (
    <div className="ed-mini3" role="group" aria-label={label}>
      {(['x', 'y', 'z'] as const).map((n, i) => (
        <MiniNum key={n} label={`${label} ${n}`} prefix={n} value={value[i]} step={step} onChange={(v) => { const next: V3 = [value[0], value[1], value[2]]; next[i] = v; onChange(next); }} onCommit={onCommit} />
      ))}
    </div>
  );
}

export function MiniNum({ value, onChange, onCommit, step = 0.01, label, prefix, decimals = 3 }: { value: number; onChange: (v: number) => void; onCommit?: () => void; step?: number; label: string; prefix?: string; decimals?: number }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <span className="ed-mini">
      {prefix && <small>{prefix}</small>}
      <input type="number" inputMode="decimal" step={step} value={text ?? fmt(value, decimals)} aria-label={label}
        onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(v); }}
        onBlur={() => { setText(null); onCommit?.(); }} />
    </span>
  );
}

export function Sel<T extends string>({ label, value, options, onChange, disabled, name }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean; name?: string }) {
  return (
    <label className="ed-row" data-sel={name}>
      <span className="ed-num-l">{label}</span>
      <select className="select ed-select" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

const MAIN_BONES = BONES.filter((b) => !/^(finger|thumb)/.test(b));
const FINE_BONES = BONES.filter((b) => /^(finger|thumb)/.test(b));

/**
 * Anchor picker: world, or a named grip / contact point or bone on the athlete's own body or the opponent's.
 * `allowSelf` is false for a root (a body cannot be anchored to itself).
 */
export function AnchorSelect({ label, value, onChange, disabled, allowSelf = true, allowWorld = true, name }: { label: string; value: string | undefined; onChange: (a: string | undefined) => void; disabled?: boolean; allowSelf?: boolean; allowWorld?: boolean; name?: string }) {
  const v = !value || value === 'world' ? 'world' : value;
  const group = (who: 'self' | 'opp', title: string) => (
    <>
      <optgroup label={`${title} — grip and contact points`}>
        {ANCHOR_NAMES.map((n) => <option key={n} value={`${who}:${n}`}>{who}:{n}</option>)}
      </optgroup>
      <optgroup label={`${title} — bones`}>
        {MAIN_BONES.map((n) => <option key={n} value={`${who}:${n}`}>{who}:{n}</option>)}
        {FINE_BONES.map((n) => <option key={n} value={`${who}:${n}`}>{who}:{n}</option>)}
      </optgroup>
    </>
  );
  return (
    <label className="ed-row" data-sel={name}>
      <span className="ed-num-l">{label}</span>
      <select className="select ed-select" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value === 'world' ? undefined : e.target.value)}>
        {allowWorld && <option value="world">world (mat space)</option>}
        {group('opp', 'Opponent')}
        {allowSelf && group('self', 'Own body')}
      </select>
    </label>
  );
}

export function Toggle({ on, onChange, children, disabled, name }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; name?: string }) {
  return <button type="button" className="chip ed-chip" aria-pressed={on} disabled={disabled} data-toggle={name} onClick={() => onChange(!on)}>{children}</button>;
}

export function Group({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="ed-group">
      <div className="ed-group-h"><span className="label">{title}</span>{aside}</div>
      {children}
    </section>
  );
}

/** Text input that keeps its own draft so every keystroke is one coalesced undo step, sealed on blur. */
export function Text({ label, value, onChange, onCommit, placeholder, multiline, name, hint }: { label: string; value: string; onChange: (v: string) => void; onCommit?: () => void; placeholder?: string; multiline?: boolean; name?: string; hint?: string }) {
  return (
    <label className="field ed-field" data-text={name}>
      <span>{label}</span>
      {multiline
        ? <textarea className="textarea ed-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />
        : <input className="input ed-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onCommit} />}
      {hint && <small className="tiny dim">{hint}</small>}
    </label>
  );
}

export function useMedia(query: string): boolean {
  const [m, setM] = useState(() => (typeof matchMedia === 'undefined' ? false : matchMedia(query).matches));
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/** Latest value in a ref (for event handlers that must not go stale). */
export function useLatest<T>(v: T) {
  const r = useRef(v);
  r.current = v;
  return r;
}
