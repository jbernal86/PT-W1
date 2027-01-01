// Round timer for training. All timing comes from src/logic/timer.ts, which derives everything from
// wall-clock timestamps; this file only pumps `tick`, draws the result and fires sound / vibration / wake lock.
import { useCallback, useEffect, useRef, useState } from 'react';
import { kvGet, kvSet } from '../../data/db';
import {
  createTimer, describeConfig, formatClock, normalizeConfig, packTimer, pause, reset, resume, skip, start, tick, unpackTimer, view,
  type TimerConfig, type TimerCue, type TimerState, type TimerView,
} from '../../logic/timer';
import { IFull, IPause, IPlay, IReplay, IStepF } from '../../ui/icons';
import { Loader, Meter, PageHeader } from '../../ui/kit';
import { Beeper, WakeLock, canVibrate, soundFor, vibrate, type WakeState } from './audio';
import { cameFrom, openSheetEntry } from '../../app/router';
import { IMute, IScreen, ISound, IVibrate, KV } from './shared';

interface Preset {
  id: string;
  title: string;
  sub: string;
  config: TimerConfig;
}
const PREP = 10;
export const TIMER_PRESETS: Preset[] = [
  { id: '5x5', title: '5 × 5:00', sub: '1:00 rest', config: { rounds: 5, workSec: 300, restSec: 60, prepSec: PREP } },
  { id: '6x6', title: '6 × 6:00', sub: '1:00 rest', config: { rounds: 6, workSec: 360, restSec: 60, prepSec: PREP } },
  { id: '10', title: '10:00', sub: 'Single round', config: { rounds: 1, workSec: 600, restSec: 0, prepSec: PREP } },
];
const DEFAULT_CUSTOM: TimerConfig = { rounds: 8, workSec: 180, restSec: 30, prepSec: PREP };

interface TimerPrefs {
  presetId: string;
  custom: TimerConfig;
  sound: boolean;
  vibrate: boolean;
}
const DEFAULT_PREFS: TimerPrefs = { presetId: '5x5', custom: DEFAULT_CUSTOM, sound: true, vibrate: true };

function readPrefs(raw: unknown): TimerPrefs {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<TimerPrefs>;
  const known = p.presetId === 'custom' || TIMER_PRESETS.some((x) => x.id === p.presetId);
  const { warnSec: _warn, ...custom } = normalizeConfig({ ...DEFAULT_CUSTOM, ...(p.custom ?? {}) });
  return {
    presetId: known ? p.presetId! : DEFAULT_PREFS.presetId,
    custom,
    sound: typeof p.sound === 'boolean' ? p.sound : true,
    vibrate: typeof p.vibrate === 'boolean' ? p.vibrate : true,
  };
}
const configOf = (prefs: TimerPrefs): TimerConfig => TIMER_PRESETS.find((p) => p.id === prefs.presetId)?.config ?? prefs.custom;

// A running timer survives leaving the screen, and a reload (Android drops pages in the background). Sound only plays while the
// screen is open.
const KEEP_KEY = 'rollforge:timer';
const readKept = (): TimerState | null => { try { return unpackTimer(localStorage.getItem(KEEP_KEY), Date.now()); } catch { return null; } };
let kept: TimerState | null = readKept();
let stored = '';
/** Written when the clock is started, paused, skipped or cleared, not on every tick. */
function keep(state: TimerState) {
  kept = state.status === 'idle' ? null : state;
  const mark = `${state.status}|${state.baseMs}|${state.anchorMs}`;
  if (mark === stored) return;
  stored = mark;
  try {
    const packed = packTimer(state, Date.now());
    if (packed) localStorage.setItem(KEEP_KEY, packed); else localStorage.removeItem(KEEP_KEY);
  } catch { /* storage refused: the clock still runs */ }
}
const beeper = new Beeper();
if (import.meta.env.DEV) (window as unknown as { __cpBeeper?: Beeper }).__cpBeeper = beeper;

const PHASE_WORD: Record<TimerView['phase'], string> = { idle: 'Ready', prep: 'Prep', work: 'Roll', rest: 'Rest', done: 'Done' };

export function TimerScreen() {
  const [prefs, setPrefs] = useState<TimerPrefs | null>(null);
  useEffect(() => {
    let live = true;
    kvGet<unknown>(KV.timer, null).then((raw) => { if (live) setPrefs(readPrefs(raw)); }, () => { if (live) setPrefs(DEFAULT_PREFS); });
    return () => { live = false; };
  }, []);
  if (!prefs) return <div className="page"><Loader label="Loading timer" /></div>;
  return <TimerBody initial={prefs} />;
}

function TimerBody({ initial }: { initial: TimerPrefs }) {
  const [from] = useState(() => cameFrom('/compete/timer', '/compete')); // Train, Home and Competition all open it
  const [prefs, setPrefsState] = useState(initial);
  const prefsRef = useRef(prefs);
  const stateRef = useRef<TimerState>(kept ?? createTimer(configOf(initial)));
  const [v, setV] = useState<TimerView>(() => view(stateRef.current, Date.now()));
  const [full, setFull] = useState(false);
  const [wake, setWake] = useState<WakeState>(WakeLock.supported() ? 'off' : 'unsupported');
  const [armed, setArmed] = useState(false);
  const armedAt = useRef(0);
  const wakeRef = useRef<WakeLock | null>(null);

  const setPrefs = (next: TimerPrefs) => {
    prefsRef.current = next;
    setPrefsState(next);
    void kvSet(KV.timer, next); // a failure is reported by the shell's "Not saved" message
  };

  const onCues = useCallback((cues: TimerCue[]) => {
    const name = soundFor(cues);
    if (!name) return;
    if (prefsRef.current.sound) beeper.beep(name);
    if (prefsRef.current.vibrate) vibrate(name);
  }, []);

  // One pump for everything: derive the view from the clock, emit cues once, re-render only when what is shown changes.
  const pump = useCallback(() => {
    const r = tick(stateRef.current, Date.now());
    stateRef.current = r.state;
    keep(r.state);
    if (r.cues.length) onCues(r.cues);
    setV((prev) => (sameView(prev, r.view) ? prev : r.view));
  }, [onCues]);

  useEffect(() => {
    const id = window.setInterval(pump, 100);
    // a throttled or hidden tab catches up the moment it is looked at again
    document.addEventListener('visibilitychange', pump);
    window.addEventListener('focus', pump);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', pump);
      window.removeEventListener('focus', pump);
    };
  }, [pump]);

  useEffect(() => {
    const w = new WakeLock(setWake);
    wakeRef.current = w;
    return () => { w.dispose(); wakeRef.current = null; };
  }, []);
  useEffect(() => { wakeRef.current?.set(v.status === 'running'); }, [v.status]);

  useEffect(() => {
    if (!full) return;
    // full screen has its own history entry, so the phone's Back leaves full screen and not the timer
    const entry = openSheetEntry(() => setFull(false));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); entry.release(); };
  }, [full]);
  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);

  const act = (fn: (s: TimerState, now: number) => TimerState) => {
    stateRef.current = fn(stateRef.current, Date.now());
    pump();
  };
  const idle = v.status === 'idle';
  const busy = v.status === 'running' || v.status === 'paused';

  function choose(presetId: string, custom = prefs.custom) {
    const next = { ...prefs, presetId, custom };
    setPrefs(next);
    stateRef.current = createTimer(configOf(next));
    pump();
  }
  function onMain() {
    beeper.unlock();
    if (v.status === 'idle') act(start);
    else if (v.status === 'running') act(pause);
    else if (v.status === 'paused') act(resume);
    else act((s) => start(reset(s), Date.now()));
  }
  function onReset() {
    if (v.status === 'running' && !armed) { armedAt.current = Date.now(); setArmed(true); return; }
    // the second tap of a double tap is not an answer to "Sure?"
    if (armed && Date.now() - armedAt.current < 500) return;
    setArmed(false);
    act((s) => reset(s));
  }

  const cfg = stateRef.current.config;
  const secondsLeft = Math.ceil(v.remainingMs / 1000);
  const low = v.status === 'running' && v.phase === 'work' && secondsLeft <= cfg.warnSec;
  const clock = idle ? formatClock(cfg.workSec * 1000) : formatClock(v.remainingMs);
  const progress = v.phase === 'done' ? 1 : idle || v.phaseMs === 0 ? 0 : 1 - v.remainingMs / v.phaseMs;
  const nextLine =
    v.phase === 'idle' ? describeConfig(cfg) + (cfg.prepSec ? ` · ${cfg.prepSec} s prep` : '')
    : v.phase === 'prep' ? 'Next: round 1'
    : v.phase === 'work' ? (v.nextRound ? (cfg.restSec > 0 ? `Next: rest ${formatClock(cfg.restSec * 1000)}` : `Next: round ${v.nextRound}`) : 'Last round')
    : v.phase === 'rest' ? `Next: round ${v.nextRound}`
    : 'Session complete';
  const mainLabel = v.status === 'idle' ? 'Start' : v.status === 'running' ? 'Pause' : v.status === 'paused' ? 'Resume' : 'Go again';

  const display = (
    <div className={`cp-timer${full ? ' cp-full' : ''}`} data-testid="timer" data-status={v.status} data-phase={v.phase}>
      <div className="cp-phase" data-phase={v.phase}>
        <span className="ph" data-testid="timer-phase" aria-live="polite">{PHASE_WORD[v.phase]}{v.status === 'paused' ? ' · paused' : ''}</span>
        <span className="rd" data-testid="timer-round">Round <b>{v.round}</b> / {v.rounds}</span>
      </div>
      <div className="cp-dial">
        <span className={`num cp-count${clock.length > 5 ? ' long' : ''}${low ? ' low' : ''}${v.status === 'paused' ? ' paused' : ''}`} data-testid="timer-count" role="timer" aria-label={`${PHASE_WORD[v.phase]}, ${clock} left`}>{clock}</span>
      </div>
      <div className="stack tight cp-sub-wrap">
        <Meter value={progress} tone={v.phase === 'work' ? 'red' : undefined} />
        <div className="cp-sub">
          <span data-testid="timer-next">{nextLine}</span>
          <span>{v.phase === 'done' ? `${formatClock(v.totalMs)} total` : `${formatClock(v.totalRemainingMs)} left`}</span>
        </div>
      </div>
      <div className="cp-side-ctl">
        <div className="cp-ctl">
          <button className={`btn${armed ? ' danger' : ''}`} onClick={onReset} disabled={idle} data-testid="timer-reset"><IReplay size={20} />{armed ? 'Sure?' : 'Reset'}</button>
          <button className="btn" onClick={() => act(skip)} disabled={!busy} data-testid="timer-skip"><IStepF size={20} />Skip</button>
          <button className={`btn${v.status === 'running' ? '' : ' primary'}`} onClick={onMain} data-testid="timer-main">
            {v.status === 'running' ? <IPause size={20} /> : <IPlay size={20} />}{mainLabel}
          </button>
        </div>
        <div className="cp-opts">
          <button className="icon-btn" aria-pressed={prefs.sound} aria-label={prefs.sound ? 'Sound on. Tap to mute' : 'Sound muted. Tap to unmute'} onClick={() => { beeper.unlock(); setPrefs({ ...prefs, sound: !prefs.sound }); }} data-testid="timer-sound">
            {prefs.sound ? <ISound /> : <IMute />}
          </button>
          {canVibrate() && (
            <button className="icon-btn" aria-pressed={prefs.vibrate} aria-label={prefs.vibrate ? 'Vibration on. Tap to turn off' : 'Vibration off. Tap to turn on'} onClick={() => setPrefs({ ...prefs, vibrate: !prefs.vibrate })} data-testid="timer-vibrate">
              <IVibrate />
            </button>
          )}
          <button className="icon-btn" aria-pressed={full} aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={() => setFull(!full)} data-testid="timer-full"><IFull /></button>
          <span className="tiny dim row" style={{ gap: 6, marginLeft: 6 }} data-testid="timer-wake" data-wake={wake}>
            <IScreen size={16} />
            {wake === 'on' ? 'Screen stays awake' : wake === 'off' ? 'Screen stays awake while running' : 'Screen may sleep'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="page cp-timer-page">
      <PageHeader title="Round timer" back={from} />

      {display}

      <section className="stack">
        <div className="section-h"><h2>Rounds</h2>{!idle && <span className="tiny dim">Reset to change</span>}</div>
        <div className="cp-presets" role="group" aria-label="Presets">
          {TIMER_PRESETS.map((p) => (
            <button key={p.id} className="cp-preset" aria-pressed={prefs.presetId === p.id} disabled={!idle} onClick={() => choose(p.id)} data-testid={`preset-${p.id}`}>
              <b>{p.title}</b><span>{p.sub}</span>
            </button>
          ))}
          <button className="cp-preset" aria-pressed={prefs.presetId === 'custom'} disabled={!idle} onClick={() => choose('custom')} data-testid="preset-custom">
            <b>Custom</b><span>{describeConfig(prefs.custom)}</span>
          </button>
        </div>
        {prefs.presetId === 'custom' && (
          <div className="panel stack" data-testid="custom-config">
            <div className="cp-two">
              <NumStep label="Rounds" value={prefs.custom.rounds} min={1} max={30} step={1} disabled={!idle} format={String} onChange={(rounds) => choose('custom', { ...prefs.custom, rounds })} />
              <NumStep label="Round" value={prefs.custom.workSec} min={5} max={3600} step={30} disabled={!idle} format={secLabel} onChange={(workSec) => choose('custom', { ...prefs.custom, workSec })} />
              <NumStep label="Rest" value={prefs.custom.restSec} min={0} max={600} step={15} disabled={!idle} format={secLabel} onChange={(restSec) => choose('custom', { ...prefs.custom, restSec })} />
              <NumStep label="Prep" value={prefs.custom.prepSec} min={0} max={60} step={5} disabled={!idle} format={secLabel} onChange={(prepSec) => choose('custom', { ...prefs.custom, prepSec })} />
            </div>
          </div>
        )}
      </section>

      <div className="note">
        <div className="stack tight">
          <div><b>Sound needs the ringer on.</b> A phone on silent or with media volume at zero will not beep. Beeps: one long tone to start, a blip for each of the last 10 seconds, two low tones to stop.</div>
          <div>
            {wake === 'unsupported' || wake === 'failed'
              ? <>This browser did not grant a screen wake lock, so the <b>screen may sleep</b> during long rounds. Raise the auto-lock time in your display settings.</>
              : 'The screen is asked to stay awake while the timer runs. Keep this screen open: sound stops if you leave it.'}
          </div>
        </div>
      </div>
    </div>
  );
}

function sameView(a: TimerView, b: TimerView): boolean {
  return a.status === b.status && a.phase === b.phase && a.round === b.round && a.rounds === b.rounds && a.totalMs === b.totalMs
    && Math.ceil(a.remainingMs / 1000) === Math.ceil(b.remainingMs / 1000) && a.phaseMs === b.phaseMs;
}

const secLabel = (sec: number): string => (sec === 0 ? 'Off' : formatClock(sec * 1000));

/** Stepper with a formatted read-out (the kit's Stepper prints raw numbers). The first step up from an odd value snaps to the grid. */
function NumStep({ label, value, min, max, step, format, onChange, disabled }: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void; disabled?: boolean }) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const down = clamp(value % step === 0 ? value - step : Math.floor(value / step) * step);
  const up = clamp(Math.floor(value / step) * step + step);
  return (
    <div className="field">
      <span className="field-l">{label}</span>
      <div className="stepper" role="group" aria-label={label} style={disabled ? { opacity: 0.5 } : undefined}>
        <button type="button" aria-label={`Decrease ${label}`} disabled={disabled || value <= min} onClick={() => onChange(down)}>−</button>
        <output data-testid={`step-${label.toLowerCase()}`}>{format(value)}</output>
        <button type="button" aria-label={`Increase ${label}`} disabled={disabled || value >= max} onClick={() => onChange(up)}>+</button>
      </div>
    </div>
  );
}
