// Interval (round) timer as a pure state machine.
//
// Nothing here reads a clock or counts ticks. The state stores wall-clock timestamps supplied by the
// caller, and `tick(state, nowMs)` derives the phase, round and remaining time from them. A tab that was
// throttled or a phone that slept for a minute therefore lands on the right second of the right round
// the next time it is asked.
//
// Vocabulary: "active time" is time during which the timer was running (pauses excluded). The whole
// workout is a fixed list of segments laid out on the active-time axis:
//
//   [prep] [round 1] [rest] [round 2] [rest] … [round N]
//
// There is no rest after the last round. Prep and rest segments are left out when their length is 0.

export interface TimerConfig {
  /** number of work rounds, 1–99 */
  rounds: number;
  /** length of one round in seconds, at least 1 */
  workSec: number;
  /** rest between rounds in seconds; 0 = no rest */
  restSec: number;
  /** countdown before the first round in seconds; 0 = start rolling immediately */
  prepSec: number;
  /** the last `warnSec` seconds of every round emit one `countdown` cue per second (default 10) */
  warnSec?: number;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'done';
export type SegmentKind = 'prep' | 'work' | 'rest';
export type TimerPhase = 'idle' | SegmentKind | 'done';

export interface TimerSegment {
  kind: SegmentKind;
  /** for prep: 1 (the round about to start); for rest: the round just finished */
  round: number;
  /** active-time bounds in ms; a segment covers [startMs, endMs) */
  startMs: number;
  endMs: number;
}

export interface TimerState {
  config: Required<TimerConfig>;
  status: TimerStatus;
  /** active ms accumulated up to the last start / resume / skip */
  baseMs: number;
  /** wall-clock ms of the last start / resume / skip while running, otherwise null */
  anchorMs: number | null;
  /** cues at or before this active time have been emitted (-1 = none yet) */
  cuedMs: number;
}

export type TimerCueType =
  | 'prep-start'
  | 'work-start'
  | 'rest-start'
  /** one per second in the closing seconds of a segment; `secondsLeft` says which */
  | 'countdown'
  /** a round ended and another segment follows */
  | 'work-end'
  /** the last round ended */
  | 'done';

export interface TimerCue {
  type: TimerCueType;
  /** segment the cue belongs to ('done' reports the last round) */
  phase: SegmentKind;
  round: number;
  /** seconds left in the segment for `countdown`, otherwise 0 */
  secondsLeft: number;
  /** active time at which the cue was due */
  atMs: number;
  /** how long ago it was due when emitted; large after a throttled tab catches up */
  lateMs: number;
}

export interface TimerView {
  status: TimerStatus;
  phase: TimerPhase;
  /** current round; during prep the round about to start; during rest the round just finished */
  round: number;
  rounds: number;
  /** the round that starts after the current segment, or null when none follows */
  nextRound: number | null;
  /** ms left in the current segment (idle: length of the first segment; done: 0) */
  remainingMs: number;
  /** full length of the current segment */
  phaseMs: number;
  /** active ms since start */
  elapsedMs: number;
  totalMs: number;
  totalRemainingMs: number;
}

export interface TickResult {
  state: TimerState;
  view: TimerView;
  /** cues that became due since the previous tick, oldest first; each cue is emitted exactly once */
  cues: TimerCue[];
}

/** Seconds of closing countdown in prep and rest segments ("3, 2, 1"). */
export const SHORT_COUNTDOWN_SEC = 3;
export const DEFAULT_WARN_SEC = 10;

const int = (v: number, min: number, max: number, fallback: number): number => {
  const n = Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
};

/** Clamp a config to sane whole numbers so the state machine never sees NaN, negatives or zero-length rounds. */
export function normalizeConfig(c: TimerConfig): Required<TimerConfig> {
  return {
    rounds: int(c.rounds, 1, 99, 1),
    workSec: int(c.workSec, 1, 6 * 3600, 300),
    restSec: int(c.restSec, 0, 3600, 0),
    prepSec: int(c.prepSec, 0, 600, 0),
    warnSec: int(c.warnSec ?? DEFAULT_WARN_SEC, 0, 60, DEFAULT_WARN_SEC),
  };
}

export function buildSegments(config: TimerConfig): TimerSegment[] {
  const c = normalizeConfig(config);
  const out: TimerSegment[] = [];
  let t = 0;
  const push = (kind: SegmentKind, round: number, sec: number) => {
    out.push({ kind, round, startMs: t, endMs: t + sec * 1000 });
    t += sec * 1000;
  };
  if (c.prepSec > 0) push('prep', 1, c.prepSec);
  for (let r = 1; r <= c.rounds; r++) {
    push('work', r, c.workSec);
    if (r < c.rounds && c.restSec > 0) push('rest', r, c.restSec);
  }
  return out;
}

/** Whole workout length in ms, prep and rests included. */
export function totalMs(config: TimerConfig): number {
  const c = normalizeConfig(config);
  return (c.prepSec + c.rounds * c.workSec + (c.rounds - 1) * c.restSec) * 1000;
}

export function createTimer(config: TimerConfig): TimerState {
  return { config: normalizeConfig(config), status: 'idle', baseMs: 0, anchorMs: null, cuedMs: -1 };
}

/** Active ms at `nowMs`, clamped to the workout. A clock that runs backwards never subtracts time. */
export function elapsedAt(state: TimerState, nowMs: number): number {
  const total = totalMs(state.config);
  if (state.status === 'done') return total;
  const live = state.status === 'running' && state.anchorMs !== null ? Math.max(0, nowMs - state.anchorMs) : 0;
  return Math.max(0, Math.min(total, state.baseMs + live));
}

/** Begin from the top. Only valid from idle; any other state is returned unchanged (reset first). */
export function start(state: TimerState, nowMs: number): TimerState {
  if (state.status !== 'idle') return state;
  return { ...state, status: 'running', baseMs: 0, anchorMs: nowMs, cuedMs: -1 };
}

export function pause(state: TimerState, nowMs: number): TimerState {
  if (state.status !== 'running') return state;
  return settle({ ...state, status: 'paused', baseMs: elapsedAt(state, nowMs), anchorMs: null });
}

export function resume(state: TimerState, nowMs: number): TimerState {
  if (state.status !== 'paused') return state;
  return { ...state, status: 'running', anchorMs: nowMs };
}

/**
 * Jump to the end of the current segment. The next segment's start cue (or `done`) is emitted by the
 * following tick; the skipped segment's remaining countdown cues are dropped. No-op when idle or done.
 */
export function skip(state: TimerState, nowMs: number): TimerState {
  if (state.status !== 'running' && state.status !== 'paused') return state;
  const elapsed = elapsedAt(state, nowMs);
  const seg = segmentAt(buildSegments(state.config), elapsed);
  if (!seg) return settle({ ...state, baseMs: totalMs(state.config), anchorMs: null });
  return settle({
    ...state,
    baseMs: seg.endMs,
    anchorMs: state.status === 'running' ? nowMs : null,
    // keep the boundary itself un-cued so the bell and the next start still sound
    cuedMs: Math.max(state.cuedMs, seg.endMs - 1),
  });
}

/** Time left on a clock that is taken back after running out, so it can be started again. */
const REOPEN_MS = 1000;
/**
 * Take back whatever stopped the clock. A clock that ran out comes back paused with its last second still to run; one
 * that was stopped by hand carries on if it was running before (`wasRunning`). Otherwise unchanged.
 */
export function reopen(state: TimerState, nowMs: number, wasRunning: boolean): TimerState {
  if (state.status === 'done') {
    const baseMs = Math.max(0, totalMs(state.config) - REOPEN_MS);
    return { ...state, status: 'paused', baseMs, anchorMs: null, cuedMs: baseMs };
  }
  return wasRunning ? resume(state, nowMs) : state;
}

/** Back to idle with the same config. */
export function reset(state: TimerState): TimerState {
  return createTimer(state.config);
}

/** A clock left longer than this belongs to another training session. */
const KEEP_MS = 3 * 60 * 60 * 1000;

/** What to keep on the device so a page the phone threw away comes back mid-round. Nothing for a clock that is not in use. */
export function packTimer(state: TimerState, nowMs: number): string | null {
  return state.status === 'running' || state.status === 'paused' ? JSON.stringify({ state, savedAt: nowMs }) : null;
}

export function unpackTimer(raw: string | null, nowMs: number): TimerState | null {
  if (!raw) return null;
  try {
    const { state, savedAt } = JSON.parse(raw) as { state: TimerState; savedAt: number };
    const clock = state.status === 'running' ? typeof state.anchorMs === 'number' : state.status === 'paused';
    if (!clock || typeof state.baseMs !== 'number' || !state.config || !(nowMs - savedAt < KEEP_MS)) return null;
    const back: TimerState = { ...state, config: normalizeConfig(state.config) };
    const elapsed = elapsedAt(back, nowMs);
    // ran out while away: start clean. Otherwise the bells that passed in the meantime are not rung all at once
    return elapsed >= totalMs(back.config) ? null : { ...back, cuedMs: Math.max(back.cuedMs, elapsed) };
  } catch {
    return null;
  }
}

/** Read-only view at `nowMs`. Does not consume cues. */
export function view(state: TimerState, nowMs: number): TimerView {
  const segments = buildSegments(state.config);
  const total = totalMs(state.config);
  const elapsed = elapsedAt(state, nowMs);
  const rounds = state.config.rounds;
  const finished = state.status === 'done' || elapsed >= total;
  if (finished) {
    return { status: 'done', phase: 'done', round: rounds, rounds, nextRound: null, remainingMs: 0, phaseMs: 0, elapsedMs: total, totalMs: total, totalRemainingMs: 0 };
  }
  const seg = segmentAt(segments, elapsed) ?? segments[0];
  const nextRound = seg.kind === 'prep' ? 1 : seg.round < rounds ? seg.round + 1 : null;
  return {
    status: state.status,
    phase: state.status === 'idle' ? 'idle' : seg.kind,
    round: seg.round,
    rounds,
    nextRound,
    remainingMs: seg.endMs - elapsed,
    phaseMs: seg.endMs - seg.startMs,
    elapsedMs: elapsed,
    totalMs: total,
    totalRemainingMs: total - elapsed,
  };
}

/**
 * Advance to `nowMs`: returns the new state (cue cursor moved, status set to done when the workout is
 * over), the view, and the cues that became due since the previous tick.
 */
export function tick(state: TimerState, nowMs: number): TickResult {
  const total = totalMs(state.config);
  const elapsed = elapsedAt(state, nowMs);
  let next = state;
  if (state.status === 'running' && elapsed >= total) next = { ...state, status: 'done', baseMs: total, anchorMs: null };
  let cues: TimerCue[] = [];
  if (next.status !== 'idle' && elapsed > next.cuedMs) {
    cues = cuesBetween(next.config, next.cuedMs, elapsed).map((c) => ({ ...c, lateMs: elapsed - c.atMs }));
    next = { ...next, cuedMs: elapsed };
  }
  return { state: next, view: view(next, nowMs), cues };
}

/** Every cue of the workout with `afterMs < atMs <= uptoMs`, in time order. Pure; `lateMs` is 0. */
export function cuesBetween(config: TimerConfig, afterMs: number, uptoMs: number): TimerCue[] {
  const c = normalizeConfig(config);
  const segments = buildSegments(c);
  const out: TimerCue[] = [];
  const add = (type: TimerCueType, seg: TimerSegment, atMs: number, secondsLeft = 0) => {
    if (atMs > afterMs && atMs <= uptoMs) out.push({ type, phase: seg.kind, round: seg.round, secondsLeft, atMs, lateMs: 0 });
  };
  segments.forEach((seg, i) => {
    if (seg.startMs > uptoMs) return;
    add(seg.kind === 'prep' ? 'prep-start' : seg.kind === 'work' ? 'work-start' : 'rest-start', seg, seg.startMs);
    const lengthSec = (seg.endMs - seg.startMs) / 1000;
    const window = seg.kind === 'work' ? c.warnSec : SHORT_COUNTDOWN_SEC;
    // never on the same instant as the segment's own start cue
    for (let s = Math.min(window, lengthSec - 1); s >= 1; s--) add('countdown', seg, seg.endMs - s * 1000, s);
    if (seg.kind === 'work') add(i === segments.length - 1 ? 'done' : 'work-end', seg, seg.endMs);
  });
  return out.sort((a, b) => a.atMs - b.atMs || order(a.type) - order(b.type));
}

/** Countdown text for a remaining time: "5:00", "0:07", "1:02:30". Rounds up so 0:00 only shows at the end. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Short human label for a config: "5 × 5:00 / 1:00 rest", "10:00 single". */
export function describeConfig(config: TimerConfig): string {
  const c = normalizeConfig(config);
  if (c.rounds === 1) return `${formatClock(c.workSec * 1000)} single`;
  const rest = c.restSec > 0 ? ` / ${formatClock(c.restSec * 1000)} rest` : ' / no rest';
  return `${c.rounds} × ${formatClock(c.workSec * 1000)}${rest}`;
}

// ------------------------------------------------------------------------------------------------

function segmentAt(segments: TimerSegment[], elapsedMs: number): TimerSegment | undefined {
  return segments.find((s) => elapsedMs >= s.startMs && elapsedMs < s.endMs);
}

/** A skip while paused can land exactly on the end of the workout: that is done, not paused-at-zero. */
function settle(state: TimerState): TimerState {
  return state.baseMs >= totalMs(state.config) ? { ...state, status: 'done', baseMs: totalMs(state.config), anchorMs: null } : state;
}

/** At one instant the end of a segment sorts before the start of the next. */
function order(type: TimerCueType): number {
  return type === 'work-end' || type === 'done' ? 0 : type === 'countdown' ? 1 : 2;
}
