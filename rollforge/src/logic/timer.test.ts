import { describe, expect, it } from 'vitest';
import { buildSegments, createTimer, cuesBetween, describeConfig, formatClock, normalizeConfig, pause, reopen, reset, resume, skip, start, tick, totalMs, view, type TimerConfig, type TimerCue, type TimerState, elapsedAt, packTimer, unpackTimer } from './timer';

// 3 rounds of 60 s, 20 s rest, 10 s prep: prep 0–10, R1 10–70, rest 70–90, R2 90–150, rest 150–170, R3 170–230.
const CFG: TimerConfig = { rounds: 3, workSec: 60, restSec: 20, prepSec: 10 };
const T0 = 1_700_000_000_000;
const sec = (n: number) => T0 + n * 1000;

/** Tick once per `stepMs` from `fromSec` to `toSec` and collect everything that was emitted. */
function run(state: TimerState, fromSec: number, toSec: number, stepMs = 250): { state: TimerState; cues: TimerCue[] } {
  const cues: TimerCue[] = [];
  let s = state;
  for (let t = sec(fromSec); t <= sec(toSec); t += stepMs) {
    const r = tick(s, t);
    s = r.state;
    cues.push(...r.cues);
  }
  return { state: s, cues };
}
const key = (c: TimerCue) => `${c.type}:${c.phase}:${c.round}:${c.secondsLeft}`;

describe('layout', () => {
  it('lays segments out with no rest after the last round', () => {
    const segs = buildSegments(CFG);
    expect(segs.map((s) => `${s.kind}${s.round}`)).toEqual(['prep1', 'work1', 'rest1', 'work2', 'rest2', 'work3']);
    expect(segs.map((s) => s.startMs / 1000)).toEqual([0, 10, 70, 90, 150, 170]);
    expect(totalMs(CFG)).toBe(230_000);
  });

  it('leaves out zero-length prep and rest', () => {
    const segs = buildSegments({ rounds: 2, workSec: 30, restSec: 0, prepSec: 0 });
    expect(segs.map((s) => s.kind)).toEqual(['work', 'work']);
    expect(totalMs({ rounds: 2, workSec: 30, restSec: 0, prepSec: 0 })).toBe(60_000);
  });

  it('clamps nonsense configs', () => {
    const c = normalizeConfig({ rounds: 0, workSec: Number.NaN, restSec: -5, prepSec: 2.6 });
    expect(c).toEqual({ rounds: 1, workSec: 300, restSec: 0, prepSec: 3, warnSec: 10 });
  });
});

describe('phase transitions', () => {
  it('is idle before start and shows the first segment', () => {
    const v = view(createTimer(CFG), sec(0));
    expect(v).toMatchObject({ status: 'idle', phase: 'idle', round: 1, rounds: 3, remainingMs: 10_000, totalRemainingMs: 230_000 });
  });

  it('moves prep → work → rest → work with the right round numbers', () => {
    const s = start(createTimer(CFG), sec(0));
    expect(view(s, sec(0))).toMatchObject({ phase: 'prep', round: 1, nextRound: 1, remainingMs: 10_000 });
    expect(view(s, sec(9.999))).toMatchObject({ phase: 'prep', round: 1 });
    expect(view(s, sec(10))).toMatchObject({ phase: 'work', round: 1, nextRound: 2, remainingMs: 60_000, phaseMs: 60_000 });
    expect(view(s, sec(69.5))).toMatchObject({ phase: 'work', round: 1, remainingMs: 500 });
    expect(view(s, sec(70))).toMatchObject({ phase: 'rest', round: 1, nextRound: 2, remainingMs: 20_000 });
    expect(view(s, sec(90))).toMatchObject({ phase: 'work', round: 2, nextRound: 3 });
    expect(view(s, sec(150))).toMatchObject({ phase: 'rest', round: 2, nextRound: 3 });
    expect(view(s, sec(170))).toMatchObject({ phase: 'work', round: 3, nextRound: null });
  });

  it('starts straight into round 1 when there is no prep', () => {
    const s = start(createTimer({ ...CFG, prepSec: 0 }), sec(0));
    expect(view(s, sec(0))).toMatchObject({ phase: 'work', round: 1, remainingMs: 60_000 });
  });

  it('ignores start unless idle', () => {
    const s = start(createTimer(CFG), sec(0));
    expect(start(s, sec(30))).toBe(s);
  });
});

describe('pause and resume', () => {
  it('keeps the remaining time across a pause of any length', () => {
    let s = start(createTimer(CFG), sec(0));
    s = pause(s, sec(25)); // 15 s into round 1
    expect(s.status).toBe('paused');
    expect(view(s, sec(25))).toMatchObject({ status: 'paused', phase: 'work', round: 1, remainingMs: 45_000 });
    expect(view(s, sec(25 + 3600))).toMatchObject({ phase: 'work', round: 1, remainingMs: 45_000 });
    s = resume(s, sec(25 + 3600));
    expect(view(s, sec(25 + 3600))).toMatchObject({ status: 'running', remainingMs: 45_000 });
    expect(view(s, sec(25 + 3600 + 5))).toMatchObject({ phase: 'work', round: 1, remainingMs: 40_000 });
    // the remaining 40 s of round 1 then end on time
    expect(view(s, sec(25 + 3600 + 45))).toMatchObject({ phase: 'rest', round: 1, remainingMs: 20_000 });
  });

  it('accumulates over several pauses', () => {
    let s = start(createTimer(CFG), sec(0));
    s = pause(s, sec(12));
    s = resume(s, sec(100));
    s = pause(s, sec(104));
    s = resume(s, sec(500));
    expect(view(s, sec(504)).elapsedMs).toBe(20_000);
  });

  it('pause and resume are no-ops in the wrong state', () => {
    const idle = createTimer(CFG);
    expect(pause(idle, sec(1))).toBe(idle);
    expect(resume(idle, sec(1))).toBe(idle);
    const running = start(idle, sec(0));
    expect(resume(running, sec(1))).toBe(running);
  });

  it('emits no cues while paused', () => {
    let s = start(createTimer(CFG), sec(0));
    s = tick(s, sec(5)).state;
    s = pause(s, sec(5));
    const r = run(s, 5, 400);
    expect(r.cues).toEqual([]);
    expect(r.state.status).toBe('paused');
  });

  it('never subtracts time when the clock steps backwards', () => {
    const s = start(createTimer(CFG), sec(100));
    expect(view(s, sec(40)).elapsedMs).toBe(0);
  });
});

describe('throttled tab (large time jump)', () => {
  it('lands in the right round and second after one long gap', () => {
    let s = start(createTimer(CFG), sec(0));
    s = tick(s, sec(1)).state;
    const r = tick(s, sec(112.25)); // 22.25 s into round 2
    expect(r.view).toMatchObject({ status: 'running', phase: 'work', round: 2, remainingMs: 37_750 });
    expect(r.state.status).toBe('running');
  });

  it('reports the cues it slept through once, with how late they are', () => {
    let s = start(createTimer(CFG), sec(0));
    s = tick(s, sec(1)).state;
    const r = tick(s, sec(112));
    const types = r.cues.map((c) => c.type);
    expect(types.filter((t) => t === 'work-start')).toHaveLength(2);
    expect(types.filter((t) => t === 'work-end')).toHaveLength(1);
    expect(types.filter((t) => t === 'rest-start')).toHaveLength(1);
    const lastStart = r.cues.filter((c) => c.type === 'work-start').pop()!;
    expect(lastStart).toMatchObject({ round: 2, atMs: 90_000, lateMs: 22_000 });
    expect(tick(r.state, sec(112)).cues).toEqual([]);
  });

  it('finishes if the gap runs past the end', () => {
    const s = start(createTimer(CFG), sec(0));
    const r = tick(s, sec(100_000));
    expect(r.state.status).toBe('done');
    expect(r.view).toMatchObject({ status: 'done', phase: 'done', remainingMs: 0, totalRemainingMs: 0, round: 3 });
    expect(r.cues.at(-1)).toMatchObject({ type: 'done', round: 3 });
  });
});

describe('completion', () => {
  it('is done exactly at the end of the last round and stays done', () => {
    let s = start(createTimer(CFG), sec(0));
    let r = tick(s, sec(229.9));
    expect(r.view).toMatchObject({ status: 'running', phase: 'work', round: 3 });
    r = tick(r.state, sec(230));
    expect(r.state.status).toBe('done');
    expect(r.view.phase).toBe('done');
    s = r.state;
    expect(tick(s, sec(5000)).view).toMatchObject({ status: 'done', elapsedMs: 230_000 });
    expect(pause(s, sec(5000))).toBe(s);
    expect(skip(s, sec(5000))).toBe(s);
  });

  it('reset returns to idle with the same config', () => {
    const done = tick(start(createTimer(CFG), sec(0)), sec(999)).state;
    const again = reset(done);
    expect(again).toEqual(createTimer(CFG));
    expect(view(start(again, sec(2000)), sec(2000))).toMatchObject({ phase: 'prep', remainingMs: 10_000 });
  });
});

describe('skip', () => {
  it('jumps to the next segment and keeps running', () => {
    let s = start(createTimer(CFG), sec(0));
    s = skip(s, sec(3)); // out of prep
    expect(view(s, sec(3))).toMatchObject({ status: 'running', phase: 'work', round: 1, remainingMs: 60_000 });
    s = skip(s, sec(20)); // out of round 1
    expect(view(s, sec(20))).toMatchObject({ phase: 'rest', round: 1, remainingMs: 20_000 });
    expect(view(s, sec(41))).toMatchObject({ phase: 'work', round: 2, remainingMs: 59_000 });
  });

  it('emits the boundary cues but not the skipped countdown', () => {
    let s = start(createTimer(CFG), sec(0));
    s = tick(s, sec(15)).state;
    s = skip(s, sec(15));
    const r = tick(s, sec(15.1));
    expect(r.cues.map(key)).toEqual(['work-end:work:1:0', 'rest-start:rest:1:0']);
  });

  it('works while paused and stays paused', () => {
    let s = pause(start(createTimer(CFG), sec(0)), sec(4));
    s = skip(s, sec(50));
    expect(view(s, sec(999))).toMatchObject({ status: 'paused', phase: 'work', round: 1, remainingMs: 60_000 });
  });

  it('skipping the last round finishes the workout', () => {
    let s = start(createTimer({ rounds: 1, workSec: 60, restSec: 0, prepSec: 0 }), sec(0));
    s = skip(s, sec(5));
    expect(s.status).toBe('done');
    expect(tick(s, sec(5)).cues.map((c) => c.type)).toEqual(['done']);
  });

  it('is a no-op when idle', () => {
    const idle = createTimer(CFG);
    expect(skip(idle, sec(1))).toBe(idle);
  });
});

describe('cues', () => {
  it('emits every cue exactly once over a whole workout, whatever the tick rate', () => {
    const expected = cuesBetween(CFG, -1, totalMs(CFG)).map(key);
    // 1 prep-start + 3 short countdown, 3 × (work-start + 10 countdown + end), 2 × (rest-start + 3 countdown)
    expect(expected).toHaveLength(4 + 3 * 12 + 2 * 4);
    for (const stepMs of [16, 100, 250, 1000, 1700, 7300]) {
      const r = run(start(createTimer(CFG), sec(0)), 0, 240, stepMs);
      const got = r.cues.map(key);
      expect(got, `step ${stepMs}`).toEqual(expected);
      expect(new Set(got).size).toBe(got.length);
      expect(r.state.status).toBe('done');
    }
  });

  it('orders the cues of round 1 correctly', () => {
    const r = run(start(createTimer(CFG), sec(0)), 0, 70.5);
    expect(r.cues.map(key)).toEqual([
      'prep-start:prep:1:0', 'countdown:prep:1:3', 'countdown:prep:1:2', 'countdown:prep:1:1',
      'work-start:work:1:0',
      ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => `countdown:work:1:${n}`),
      'work-end:work:1:0', 'rest-start:rest:1:0',
    ]);
  });

  it('times the countdown cues on whole seconds before the bell', () => {
    const cues = cuesBetween(CFG, -1, 70_000).filter((c) => c.type === 'countdown' && c.phase === 'work');
    expect(cues.map((c) => c.atMs)).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69].map((s) => s * 1000));
  });

  it('does not repeat a cue when ticked twice at the same instant', () => {
    const s = start(createTimer(CFG), sec(0));
    const a = tick(s, sec(0));
    expect(a.cues.map((c) => c.type)).toEqual(['prep-start']);
    expect(tick(a.state, sec(0)).cues).toEqual([]);
    expect(tick(a.state, sec(0.5)).cues).toEqual([]);
  });

  it('does not repeat cues across pause and resume', () => {
    let s = start(createTimer(CFG), sec(0));
    let r = tick(s, sec(8.2)); // prep-start, 3, 2
    expect(r.cues.map(key)).toEqual(['prep-start:prep:1:0', 'countdown:prep:1:3', 'countdown:prep:1:2']);
    s = pause(r.state, sec(8.2));
    s = resume(s, sec(60));
    r = tick(s, sec(60));
    expect(r.cues).toEqual([]);
    r = tick(r.state, sec(62)); // active 10.2 s
    expect(r.cues.map(key)).toEqual(['countdown:prep:1:1', 'work-start:work:1:0']);
  });

  it('ends a single round with done, not work-end', () => {
    const cfg = { rounds: 1, workSec: 5, restSec: 30, prepSec: 0, warnSec: 10 };
    expect(cuesBetween(cfg, -1, 5000).map(key)).toEqual([
      'work-start:work:1:0', 'countdown:work:1:4', 'countdown:work:1:3', 'countdown:work:1:2', 'countdown:work:1:1', 'done:work:1:0',
    ]);
  });

  it('respects warnSec 0', () => {
    const cues = cuesBetween({ ...CFG, warnSec: 0 }, -1, totalMs(CFG));
    expect(cues.filter((c) => c.type === 'countdown' && c.phase === 'work')).toEqual([]);
  });
});

describe('formatting', () => {
  it('rounds the clock up so zero only shows at the end', () => {
    expect(formatClock(300_000)).toBe('5:00');
    expect(formatClock(299_999)).toBe('5:00');
    expect(formatClock(299_000)).toBe('4:59');
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-50)).toBe('0:00');
    expect(formatClock(3_750_000)).toBe('1:02:30');
  });

  it('describes configs the way the presets are labeled', () => {
    expect(describeConfig({ rounds: 5, workSec: 300, restSec: 60, prepSec: 10 })).toBe('5 × 5:00 / 1:00 rest');
    expect(describeConfig({ rounds: 6, workSec: 360, restSec: 0, prepSec: 0 })).toBe('6 × 6:00 / no rest');
    expect(describeConfig({ rounds: 1, workSec: 600, restSec: 0, prepSec: 0 })).toBe('10:00 single');
  });
});

describe('reopen', () => {
  it('brings a clock that ran out back, paused, with a second to run', () => {
    const { state } = run(start(createTimer(CFG), sec(0)), 0, 240);
    expect(state.status).toBe('done');
    const back = reopen(state, sec(300), true);
    expect(back.status).toBe('paused');
    expect(view(back, sec(300)).status).toBe('paused');
    const again = run(resume(back, sec(300)), 300, 302);
    expect(again.state.status).toBe('done'); // and it can finish again
  });
  it('sets a clock stopped by the end of a match going again only if it was running', () => {
    const stopped = pause(start(createTimer(CFG), sec(0)), sec(30));
    expect(reopen(stopped, sec(40), true).status).toBe('running');
    expect(view(reopen(stopped, sec(40), true), sec(40))).toMatchObject({ phase: view(stopped, sec(40)).phase, remainingMs: view(stopped, sec(40)).remainingMs });
    expect(reopen(stopped, sec(40), false)).toBe(stopped);
  });
});

describe('a clock that survives a reload', () => {
  const cfg = { rounds: 2, workSec: 60, restSec: 30, prepSec: 0 };
  const running = start(createTimer(cfg), 1000);

  it('comes back where it would be, without ringing the bells it missed', () => {
    const back = unpackTimer(packTimer(running, 1000), 71_000)!;
    expect(elapsedAt(back, 71_000)).toBe(70_000);
    expect(tick(back, 71_000).cues).toEqual([]);
  });

  it('comes back paused where it was paused', () => {
    const back = unpackTimer(packTimer(pause(running, 11_000), 11_000), 500_000)!;
    expect(back.status).toBe('paused');
    expect(elapsedAt(back, 500_000)).toBe(10_000);
  });

  it('is dropped when it ran out, is hours old, was never started or is unreadable', () => {
    expect(unpackTimer(packTimer(running, 1000), 200_000)).toBeNull();
    expect(unpackTimer(packTimer(pause(running, 11_000), 11_000), 4 * 3_600_000)).toBeNull();
    expect(packTimer(createTimer(cfg), 1000)).toBeNull();
    expect(unpackTimer('{"state":', 1000)).toBeNull();
    expect(unpackTimer('{"state":{"status":"running"},"savedAt":1000}', 1000)).toBeNull();
  });
});
