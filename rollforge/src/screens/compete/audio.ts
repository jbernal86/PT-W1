// Device feedback for the round timer and match clock: Web Audio beeps, vibration, Screen Wake Lock.
// Every call feature-detects and fails quietly; the timer itself never depends on any of this.
import type { TimerCue } from '../../logic/timer';

type Tone = { freq: number; ms: number; gapMs?: number };

const PATTERNS: Record<'start' | 'tick' | 'tickHigh' | 'end' | 'done' | 'ready', Tone[]> = {
  // one long high tone: go
  start: [{ freq: 1175, ms: 700 }],
  // short blips through the closing seconds, higher for the last three
  tick: [{ freq: 784, ms: 90 }],
  tickHigh: [{ freq: 988, ms: 110 }],
  // two low tones: stop
  end: [{ freq: 523, ms: 420, gapMs: 120 }, { freq: 523, ms: 620 }],
  // three low tones: finished
  done: [{ freq: 523, ms: 380, gapMs: 110 }, { freq: 523, ms: 380, gapMs: 110 }, { freq: 392, ms: 900 }],
  // soft blip when the prep countdown begins
  ready: [{ freq: 659, ms: 140 }],
};
export type BeepName = keyof typeof PATTERNS;

const VIBRATION: Record<BeepName, number | number[]> = {
  start: 500, tick: 40, tickHigh: 60, end: [300, 120, 400], done: [300, 120, 300, 120, 600], ready: 80,
};

type AudioCtor = typeof AudioContext;

export class Beeper {
  private ctx: AudioContext | null = null;
  /** number of beeps requested since creation; lets tests and the UI confirm cues reached the speaker path */
  played: BeepName[] = [];

  static supported(): boolean {
    return typeof window !== 'undefined' && (('AudioContext' in window) || ('webkitAudioContext' in window));
  }

  /** Must be called from a user gesture (the Start button) so the browser allows sound. */
  unlock(): void {
    if (!Beeper.supported()) return;
    try {
      const Ctor: AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext: AudioCtor }).webkitAudioContext;
      this.ctx ??= new Ctor();
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  beep(name: BeepName): void {
    this.played.push(name);
    if (this.played.length > 200) this.played.splice(0, 100);
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      let t = ctx.currentTime + 0.01;
      for (const tone of PATTERNS[name]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = tone.freq;
        const end = t + tone.ms / 1000;
        // short ramps so the tone does not click
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.28, t + 0.012);
        gain.gain.setValueAtTime(0.28, Math.max(t + 0.013, end - 0.03));
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(end + 0.02);
        t = end + (tone.gapMs ?? 0) / 1000;
      }
    } catch {
      /* audio is best effort */
    }
  }

  close(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

export const canVibrate = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export function vibrate(name: BeepName): void {
  try {
    if (canVibrate()) navigator.vibrate(VIBRATION[name]);
  } catch {
    /* best effort */
  }
}

/** Cues older than this were slept through (throttled tab, locked phone); sounding them late would mislead. */
export const STALE_CUE_MS = 1500;

/**
 * The one sound for a batch of cues from a single tick, or null. A boundary (end of round, start of
 * round) wins over a countdown blip that fell in the same tick.
 */
export function soundFor(cues: TimerCue[]): BeepName | null {
  const fresh = cues.filter((c) => c.lateMs <= STALE_CUE_MS);
  const has = (t: TimerCue['type']) => fresh.some((c) => c.type === t);
  if (has('done')) return 'done';
  if (has('work-start')) return 'start';
  if (has('work-end')) return 'end';
  if (has('prep-start')) return 'ready';
  const tick = [...fresh].reverse().find((c) => c.type === 'countdown');
  if (tick) return tick.secondsLeft <= 3 ? 'tickHigh' : 'tick';
  return null;
}

// ------------------------------------------------------------------------------------------------
// Screen Wake Lock

export type WakeState = 'off' | 'on' | 'unsupported' | 'failed';

interface Sentinel {
  release: () => Promise<void>;
  addEventListener: (type: 'release', cb: () => void) => void;
}

/** Keeps the screen awake while `want` is true. Re-requests after the tab becomes visible again (the lock is dropped when hidden). */
export class WakeLock {
  private sentinel: Sentinel | null = null;
  private want = false;
  private onChange: (s: WakeState) => void;
  private onVisible = () => { if (this.want && document.visibilityState === 'visible' && !this.sentinel) void this.acquire(); };

  constructor(onChange: (s: WakeState) => void) {
    this.onChange = onChange;
    document.addEventListener('visibilitychange', this.onVisible);
  }

  static supported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  set(want: boolean): void {
    this.want = want;
    if (want) void this.acquire();
    else this.release();
  }

  private async acquire(): Promise<void> {
    if (!WakeLock.supported()) { this.onChange('unsupported'); return; }
    if (this.sentinel) return;
    try {
      const lock = (navigator as unknown as { wakeLock: { request: (type: 'screen') => Promise<Sentinel> } }).wakeLock;
      const s = await lock.request('screen');
      if (!this.want) { void s.release().catch(() => undefined); return; }
      this.sentinel = s;
      s.addEventListener('release', () => {
        if (this.sentinel === s) this.sentinel = null;
        if (this.want && document.visibilityState === 'visible') this.onChange('failed');
      });
      this.onChange('on');
    } catch {
      this.onChange('failed');
    }
  }

  private release(): void {
    const s = this.sentinel;
    this.sentinel = null;
    void s?.release().catch(() => undefined);
    this.onChange(WakeLock.supported() ? 'off' : 'unsupported');
  }

  dispose(): void {
    this.want = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    const s = this.sentinel;
    this.sentinel = null;
    void s?.release().catch(() => undefined);
  }
}
