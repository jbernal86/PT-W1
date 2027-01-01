// Scoring simulator. The rules engine is src/logic/scoring.ts (createMatch / applyEvent / undo / summary /
// matchRules); the match clock is src/logic/timer.ts with a single round. This file holds no scoring rules
// of its own: every number on the board and every sentence of the result comes from summary().
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, kvGet, kvSet, localIso, saveErrorText, uid } from '../../data/db';
import { href } from '../../app/router';
import { ADULT_BELTS, type AdultBelt } from '../../data/types';
import { VERIFIED_RULESETS, matchDuration, rulesetById, type Ruleset, type ScoringAction } from '../../data/rulesets';
import { applyEvent, createMatch, matchRules, summary, undo, type LogEntry, type MatchEvent, type MatchState, type MatchSummary, type Side } from '../../logic/scoring';
import { createTimer, elapsedAt, formatClock, pause, reopen, reset, resume, start, tick, type TimerState } from '../../logic/timer';
import { IFull, IPause, IPlay, IReplay, ITrash, IUndo } from '../../ui/icons';
import { Chip, Empty, ErrorNote, Field, Loader, Stepper, fmtDate, useToast, PageHeader, readableDates } from '../../ui/kit';
import { AuthorityNote, KV, Provenance, shortName, useLoad } from './shared';

interface SimSetup {
  rulesetId: string;
  /** index into the ruleset's matchDurations, or 'custom' */
  length: number | 'custom';
  customMin: number;
  final: boolean;
  under15: boolean;
}
interface SimSession {
  setup: SimSetup;
  match: MatchState;
  clock: TimerState;
  /** the clock was running when the last event ended the match, so undoing that event sets it going again */
  stoppedByEnd?: boolean;
}
export interface PracticeNote {
  id: string;
  savedAt: string;
  rulesetId: string;
  rulesetName: string;
  verified: boolean;
  durationSec: number;
  me: MatchSummary['me'];
  opp: MatchSummary['opp'];
  winner: Side | null;
  reason: string;
  note: string;
  events: { atSec: number; side: Side | null; label: string; detail: string | null }[];
}

// The match in progress survives leaving the screen and coming back (same page load).
let keptSession: SimSession | null = null;

// ------------------------------------------------------------------------------------------------
// Setup helpers

function durationSecOf(setup: SimSetup, ruleset: Ruleset | undefined): number {
  const fromData = typeof setup.length === 'number' ? ruleset?.matchDurations[setup.length]?.minutes : null;
  return Math.max(1, Math.round((fromData ?? setup.customMin) * 60));
}

function defaultLength(ruleset: Ruleset, belt: AdultBelt): number | 'custom' {
  const preferred = matchDuration(ruleset.id, belt);
  const i = preferred && preferred.minutes !== null ? ruleset.matchDurations.indexOf(preferred) : ruleset.matchDurations.findIndex((d) => d.minutes !== null);
  return i >= 0 ? i : 'custom';
}

function defaultSetup(belt: AdultBelt): SimSetup {
  const ruleset = rulesetById('ibjjf') ?? VERIFIED_RULESETS[0];
  return { rulesetId: ruleset?.id ?? '', length: ruleset ? defaultLength(ruleset, belt) : 'custom', customMin: 5, final: false, under15: false };
}

function readSetup(raw: unknown, belt: AdultBelt): SimSetup {
  const base = defaultSetup(belt);
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<SimSetup>;
  const ruleset = VERIFIED_RULESETS.find((r) => r.id === p.rulesetId);
  if (!ruleset) return base;
  const lengthOk = typeof p.length === 'number' && ruleset.matchDurations[p.length]?.minutes != null;
  return {
    rulesetId: ruleset.id,
    length: lengthOk ? (p.length as number) : p.length === 'custom' ? 'custom' : defaultLength(ruleset, belt),
    customMin: typeof p.customMin === 'number' && p.customMin >= 1 && p.customMin <= 60 ? Math.round(p.customMin) : 5,
    final: p.final === true,
    under15: p.under15 === true,
  };
}

function newSession(setup: SimSetup): SimSession {
  const ruleset = rulesetById(setup.rulesetId);
  const durationSec = durationSecOf(setup, ruleset);
  return {
    setup,
    match: createMatch(setup.rulesetId, { durationSec, final: setup.final, under15: setup.under15 }),
    clock: createTimer({ rounds: 1, workSec: durationSec, restSec: 0, prepSec: 0, warnSec: 0 }),
  };
}

/** Button text for a scoring action: the organiser's wording, trimmed to its first clause when it is a sentence. */
export function shortAction(label: string): string {
  let s = label.replace(/^Negative point:\s*/i, '');
  if (s.length > 34) s = s.split(/,| - | \(/)[0];
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** MatchEvent without its clock value, keeping the union's members apart. */
type EventInput = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, 'atSec'> : never) : never;

// ------------------------------------------------------------------------------------------------

export function SimulatorScreen() {
  const boot = useLoad(async () => {
    const [raw, profile] = await Promise.all([kvGet<unknown>(KV.simSetup, null), db.profile.get('me')]);
    const belt = profile && (ADULT_BELTS as string[]).includes(profile.rank.belt) ? (profile.rank.belt as AdultBelt) : 'white';
    return { setup: readSetup(raw, belt), belt };
    // read once: later changes are written by this screen itself
  }, []);
  const first = useRef<{ setup: SimSetup; belt: AdultBelt } | null>(null);
  if (boot.state === 'ready' && !first.current) first.current = boot.data;

  if (VERIFIED_RULESETS.length === 0) {
    return (
      <div className="page">
        <PageHeader title="Scoring simulator" back={{ label: 'Competition', to: href('/compete') }} />
        <Empty title="No ruleset data">The simulator needs the ruleset file, and it is empty.</Empty>
      </div>
    );
  }
  if (!first.current) {
    if (boot.state === 'error') {
      // settings could not be read; the simulator still works with defaults
      first.current = { setup: defaultSetup('white'), belt: 'white' };
    } else {
      return <div className="page"><Loader label="Loading simulator" /></div>;
    }
  }
  return <SimulatorBody initial={first.current.setup} belt={first.current.belt} />;
}

function SimulatorBody({ initial, belt }: { initial: SimSetup; belt: AdultBelt }) {
  const toast = useToast();
  const ref = useRef<SimSession>(keptSession ?? newSession(initial));
  const [, bump] = useState(0);
  const [shownSec, setShownSec] = useState(0);
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  const [armNew, setArmNew] = useState(false);
  const [note, setNote] = useState('');

  const session = ref.current;
  const { setup, match } = session;
  const ruleset = rulesetById(setup.rulesetId);
  const durationSec = match.options.durationSec ?? durationSecOf(setup, ruleset);

  const commit = useCallback((next: SimSession) => {
    ref.current = next;
    keptSession = next.match.log.length > 0 || next.clock.status !== 'idle' ? next : null;
    bump((n) => n + 1);
  }, []);

  // Clock pump: timestamps in, seconds out. Time running out is logged once, on the tick the clock reports `done`.
  const pump = useCallback(() => {
    const s = ref.current;
    const now = Date.now();
    const r = tick(s.clock, now);
    let next = s;
    if (r.state !== s.clock) next = { ...next, clock: r.state };
    if (r.cues.some((c) => c.type === 'done')) {
      try {
        next = { ...next, match: applyEvent(next.match, { type: 'time', atSec: Math.round(elapsedAt(r.state, now) / 1000) }) };
      } catch (e) {
        setError(e instanceof Error ? e.message : 'The match could not be ended.');
      }
    }
    if (next !== s) {
      ref.current = next;
      keptSession = next;
      if (next.match !== s.match || next.clock.status !== s.clock.status) bump((n) => n + 1);
    }
    setShownSec(Math.floor(elapsedAt(next.clock, now) / 1000));
  }, []);
  useEffect(() => {
    pump();
    const id = window.setInterval(pump, 200);
    document.addEventListener('visibilitychange', pump);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', pump); };
  }, [pump]);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);
  useEffect(() => {
    if (!armNew) return;
    const id = window.setTimeout(() => setArmNew(false), 3000);
    return () => window.clearTimeout(id);
  }, [armNew]);

  const sum = useMemo(() => summary(match), [match]);
  const rules = useMemo(
    () => matchRules(setup.rulesetId, { durationSec, final: setup.final, under15: setup.under15 }),
    [setup.rulesetId, setup.final, setup.under15, durationSec],
  );
  // which options change anything for this ruleset, judged from the engine's own output rather than from rule text
  const options = useMemo(() => {
    const base = matchRules(setup.rulesetId, { durationSec });
    return {
      under15: JSON.stringify(matchRules(setup.rulesetId, { durationSec, under15: true }).penaltyLadder) !== JSON.stringify(base.penaltyLadder),
      final: matchRules(setup.rulesetId, { durationSec, final: true }).negativesFromStart !== base.negativesFromStart,
    };
  }, [setup.rulesetId, durationSec]);

  const started = match.log.length > 0 || session.clock.status !== 'idle';
  const clockStatus = session.clock.status;
  const remainingMs = Math.max(0, durationSec * 1000 - elapsedAt(session.clock, Date.now()));
  const noPoints = rules.pointsStartSec !== null && shownSec < rules.pointsStartSec && !sum.finished;

  function changeSetup(patch: Partial<SimSetup>) {
    let next = { ...setup, ...patch };
    if (patch.rulesetId && patch.rulesetId !== setup.rulesetId) {
      const r = rulesetById(patch.rulesetId);
      next = { ...next, length: r ? defaultLength(r, belt) : 'custom', final: false, under15: false };
    }
    void kvSet(KV.simSetup, next); // a failure is reported by the shell's "Not saved" message
    try {
      commit(newSession(next));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That setup could not be used.');
    }
  }

  function fire(event: EventInput) {
    const s = ref.current;
    const atSec = Math.floor(elapsedAt(s.clock, Date.now()) / 1000);
    try {
      const nextMatch = applyEvent(s.match, { ...event, atSec } as MatchEvent);
      if (nextMatch === s.match) return;
      const ended = nextMatch.log[nextMatch.log.length - 1]?.ends;
      // an ended match stops the clock where it is
      const clock = ended && s.clock.status === 'running' ? pause(s.clock, Date.now()) : s.clock;
      commit({ ...s, match: nextMatch, clock, stoppedByEnd: clock !== s.clock });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That event could not be applied.');
    }
  }

  function onUndo() {
    const s = ref.current;
    const ended = !!s.match.log[s.match.log.length - 1]?.ends;
    // taking back the end of a match takes back what it did to the clock
    const clock = ended ? reopen(s.clock, Date.now(), s.stoppedByEnd === true) : s.clock;
    commit({ ...s, match: undo(s.match), clock, stoppedByEnd: false });
    pump();
  }
  function onClockMain() {
    const s = ref.current;
    const now = Date.now();
    if (sum.finished) return;
    const clock = s.clock.status === 'idle' ? start(s.clock, now) : s.clock.status === 'running' ? pause(s.clock, now) : s.clock.status === 'paused' ? resume(s.clock, now) : s.clock;
    commit({ ...s, clock });
    pump();
  }
  function onClockReset() {
    const s = ref.current;
    commit({ ...s, clock: reset(s.clock) });
    pump();
  }
  function freshMatch() {
    setArmNew(false);
    setNote('');
    commit(newSession(ref.current.setup));
    pump();
  }
  function onNewMatch() {
    if (match.log.length > 0 && !sum.finished && !armNew) { setArmNew(true); return; }
    freshMatch();
  }

  async function savePractice() {
    const row: PracticeNote = {
      id: uid(), savedAt: localIso(), rulesetId: sum.rulesetId, rulesetName: sum.rulesetName, verified: sum.verified, durationSec,
      me: sum.me, opp: sum.opp, winner: sum.winner, reason: sum.reason, note: note.trim(),
      events: sum.timeline.map((e) => ({ atSec: e.atSec, side: 'side' in e.event ? e.event.side : null, label: e.label, detail: e.detail })),
    };
    try {
      const list = await kvGet<PracticeNote[]>(KV.simNotes, []);
      await kvSet(KV.simNotes, [row, ...(Array.isArray(list) ? list : [])].slice(0, 50));
      toast('Saved as a practice note');
      setFull(false);
      freshMatch();
    } catch (e) {
      setError(saveErrorText(e));
    }
  }

  if (!ruleset) {
    return (
      <div className="page">
        <PageHeader title="Scoring simulator" back={{ label: 'Competition', to: href('/compete') }} />
        <ErrorNote>The ruleset “{setup.rulesetId}” is not in the data.</ErrorNote>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => changeSetup({ rulesetId: VERIFIED_RULESETS[0].id })}>Use {shortName(VERIFIED_RULESETS[0].name)}</button>
      </div>
    );
  }

  const lead = sum.finished ? sum.winner : sum.leader;
  const positive = rules.scoring.filter((a) => a.points >= 0);
  const negative = rules.scoring.filter((a) => a.points < 0);
  const lengthLabel = typeof setup.length === 'number' ? ruleset.matchDurations[setup.length]?.division ?? '' : 'Custom length';

  const pad = (side: Side) => (
    <div className={`cp-pad ${side}`} role="group" aria-label={side === 'me' ? 'Score for me' : 'Score for opponent'}>
      <h2 className="cp-pad-h">{side === 'me' ? 'Me' : 'Opponent'}</h2>
      {positive.map((a) => <ActionButton key={a.id} side={side} action={a} disabled={sum.finished} onFire={() => fire({ type: 'score', side, actionId: a.id })} />)}
      {negative.map((a) => <ActionButton key={a.id} side={side} action={a} disabled={sum.finished} onFire={() => fire({ type: 'score', side, actionId: a.id })} />)}
      {rules.advantages && (
        <button className="cp-act minor" disabled={sum.finished} onClick={() => fire({ type: 'advantage', side })} data-testid={`act-${side}-advantage`}>
          <span className="t">Advantage</span><span className="p">Adv</span>
        </button>
      )}
      <button className="cp-act minor" disabled={sum.finished} onClick={() => fire({ type: 'penalty', side })} data-testid={`act-${side}-penalty`}>
        <span className="t">Penalty</span><span className="p">Pen</span><span className="sr-only">against {side === 'me' ? 'me' : 'opponent'}</span>
      </button>
      <button className="cp-act finish" disabled={sum.finished} onClick={() => fire({ type: 'submission', side })} data-testid={`act-${side}-submission`}>
        <span className="t">Submission</span><span className="p">Ends</span><span className="sr-only">the match. {side === 'me' ? 'I submit the opponent' : 'Opponent submits me'}.</span>
      </button>
      <button className="cp-act minor" disabled={sum.finished} onClick={() => fire({ type: 'disqualification', side })} data-testid={`act-${side}-dq`}>
        <span className="t">Disqualified</span><span className="p">Ends</span><span className="sr-only">the match. {side === 'me' ? 'I am' : 'Opponent is'} disqualified.</span>
      </button>
    </div>
  );

  const board = (side: Side) => {
    const t = sum[side];
    return (
      <div className={`cp-side ${side}`} data-lead={lead === side} data-testid={`side-${side}`}>
        <span className="who">{side === 'me' ? 'Me' : 'Opponent'}</span>
        <span className="num cp-pts" data-testid={`score-${side}`} aria-label={`${side === 'me' ? 'My' : 'Opponent'} points: ${t.points}`}>{t.points}</span>
        <div className="cp-minor">
          {rules.advantages && <div><span className="k">ADV</span><span className="num" data-testid={`adv-${side}`}>{t.advantages}</span></div>}
          <div><span className="k">PEN</span><span className="num" data-testid={`pen-${side}`}>{t.penalties}</span></div>
        </div>
      </div>
    );
  };

  return (
    <div className="page wide">
      <PageHeader title="Scoring simulator" back={{ label: 'Competition', to: href('/compete') }} sub="Keep score the way the referee would under a ruleset. Practice only: nothing here goes on your record." />
      {error && <ErrorNote>{error}</ErrorNote>}

      {started ? (
        <div className="row between wrap panel" style={{ padding: '10px 12px' }} data-testid="sim-setup-summary">
          <div style={{ minWidth: 0 }}>
            <div className="cond" style={{ textTransform: 'uppercase' }}>{shortName(ruleset.name)} · {formatClock(durationSec * 1000)}{setup.final ? ' · final' : ''}{setup.under15 ? ' · under-15 penalties' : ''}</div>
            <div className="tiny dim">{lengthLabel}</div>
          </div>
          <button className={`btn sm cp-tap${armNew ? ' danger' : ''}`} onClick={onNewMatch} data-testid="sim-new">{armNew ? 'Clear the score?' : 'New match'}</button>
        </div>
      ) : (
        <section className="panel stack" data-testid="sim-setup">
          <div className="cp-setup">
            <Field label="Ruleset">
              <select className="select" value={setup.rulesetId} onChange={(e) => changeSetup({ rulesetId: e.target.value })} data-testid="sim-ruleset">
                {VERIFIED_RULESETS.map((r) => <option key={r.id} value={r.id}>{shortName(r.name)}</option>)}
              </select>
            </Field>
            <Field label="Match length">
              <select className="select" value={String(setup.length)} onChange={(e) => changeSetup({ length: e.target.value === 'custom' ? 'custom' : Number(e.target.value) })} data-testid="sim-length">
                {ruleset.matchDurations.map((d, i) => d.minutes !== null && (
                  <option key={i} value={i}>{d.minutes} min · {d.division}{/^all/i.test(d.belt) ? '' : ` · ${d.belt}`}</option>
                ))}
                <option value="custom">Custom length</option>
              </select>
              {lengthLabel.length > 30 && typeof setup.length === 'number' && <small className="tiny dim">{lengthLabel}</small>}
            </Field>
          </div>
          {setup.length === 'custom' && (
            <div className="field" style={{ maxWidth: 260 }}>
              <span className="field-l">Minutes</span>
              <Stepper label="Match minutes" value={setup.customMin} onChange={(customMin) => changeSetup({ customMin })} min={1} max={60} unit="MIN" />
              {!ruleset.matchDurations.some((d) => d.minutes !== null) && <small className="tiny dim">The data has no confirmed match length for this ruleset. Set your own.</small>}
            </div>
          )}
          {(options.final || options.under15) && (
            <div className="chips" role="group" aria-label="Options">
              {options.under15 && <Chip on={setup.under15} onClick={() => changeSetup({ under15: !setup.under15 })}>Under-15 penalties</Chip>}
              {options.final && <Chip on={setup.final} onClick={() => changeSetup({ final: !setup.final })}>Final</Chip>}
            </div>
          )}
          {options.under15 && <p className="tiny dim" data-testid="sim-under15-note">Under-15 divisions have their own last penalty steps in this rule book. That is the age of the match division, not the youth belt system, which covers everyone under 16.</p>}
          <Provenance ruleset={ruleset} />
        </section>
      )}

      <div className={`cp-console${full ? ' cp-full' : ''}`} data-testid="sim-console" data-finished={sum.finished}>
        <div className="cp-clockrow">
          <span className={`num time${!sum.finished && clockStatus === 'running' && remainingMs <= 10_000 ? ' low' : ''}`} data-testid="sim-clock" role="timer" aria-label={`Match clock, ${formatClock(remainingMs)} left`}>{formatClock(remainingMs)}</span>
          <button className={`btn cp-clockmain${clockStatus === 'running' || sum.finished || clockStatus === 'done' ? '' : ' primary'}`} onClick={onClockMain} disabled={sum.finished || clockStatus === 'done'} data-testid="sim-clock-main">
            {clockStatus === 'running' ? <><IPause size={18} />Pause</> : <><IPlay size={18} />{clockStatus === 'paused' ? 'Resume' : 'Start'}</>}
          </button>
          <button className="icon-btn" onClick={onClockReset} disabled={clockStatus === 'idle'} aria-label="Reset the clock" style={clockStatus === 'idle' ? { opacity: 0.35 } : undefined} data-testid="sim-clock-reset"><IReplay /></button>
          <span className="grow" />
          <button className="icon-btn" aria-pressed={full} aria-label={full ? 'Leave full screen' : 'Full screen scoreboard'} onClick={() => setFull(!full)} data-testid="sim-full"><IFull /></button>
        </div>

        <div className="cp-board" role="group" aria-label="Scoreboard">{board('me')}{board('opp')}</div>

        <div className="cp-status" data-final={sum.finished} data-testid="sim-status" aria-live="polite">
          <span>
            {noPoints ? `No-points period until ${formatClock((rules.pointsStartSec ?? 0) * 1000)} of match time. ` : ''}
            {match.log.length === 0 ? 'No score yet. Tap an action under Me or Opponent.' : sum.reason}
          </span>
        </div>

        {pad('me')}
        {pad('opp')}

        <div className="cp-end">
          <button className="btn" onClick={onUndo} disabled={match.log.length === 0} data-testid="sim-undo"><IUndo size={18} />Undo</button>
          <button className="btn" onClick={() => fire({ type: 'time' })} disabled={sum.finished} data-testid="sim-end-time">End on time</button>
          {full && sum.finished && <button className="btn primary" onClick={() => setFull(false)} data-testid="sim-review">Review result</button>}
        </div>
      </div>

      <div className="split stack loose">
        <div className="stack loose">
          {sum.finished && (
            <section className="panel tick stack cp-result" data-testid="sim-result">
              <span className="label">Result · practice</span>
              <h2 data-testid="sim-result-head">{sum.winner === 'me' ? 'You win' : sum.winner === 'opp' ? 'Opponent wins' : 'No winner from the modeled rules'}</h2>
              <p data-testid="sim-result-reason">{sum.reason}</p>
              <p className="tiny dim">Final score {sum.me.points}–{sum.opp.points}{rules.advantages ? ` · advantages ${sum.me.advantages}–${sum.opp.advantages}` : ''} · penalties {sum.me.penalties}–{sum.opp.penalties}</p>
              <Field label="Practice note (optional)">
                <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you were working on, what you learned about the scoring." data-testid="sim-note" />
              </Field>
              <div className="row wrap">
                <button className="btn primary" onClick={savePractice} data-testid="sim-save">Save as practice note</button>
                <button className="btn ghost" onClick={() => { freshMatch(); toast('Simulation discarded'); }} data-testid="sim-discard">Discard</button>
              </div>
              <p className="tiny dim">A practice note is kept apart from real matches and never counts in your competition record.</p>
            </section>
          )}
          <section className="stack">
            <div className="section-h"><h2>Timeline</h2><span className="tiny dim">{match.log.length} {match.log.length === 1 ? 'event' : 'events'}</span></div>
            {match.log.length === 0 ? (
              <p className="muted small">Nothing scored yet. Tap an action under Me or Opponent. The clock is optional: without it every event is logged at 0:00.</p>
            ) : (
              <ol className="cp-tl panel" style={{ padding: '4px 12px' }} data-testid="sim-timeline">
                {[...match.log].reverse().map((e) => <TimelineRow key={e.seq} entry={e} />)}
              </ol>
            )}
          </section>
        </div>

        <div className="stack">
          {sum.caveat && (
            <div className="note warn" data-testid="sim-caveat">
              <div className="prose"><b>Not fully modeled.</b> {sum.caveats.length > 1 ? <ul style={{ marginTop: 6 }}>{sum.caveats.map((c, i) => <li key={i}>{readableDates(c)}</li>)}</ul> : readableDates(sum.caveat)}</div>
            </div>
          )}
          <div className="note">
            <div><b>Penalties in this ruleset.</b> {sum.penaltyNote}{rules.penaltyLadder ? '' : ' The simulator only counts them.'}</div>
          </div>
          {started && <Provenance ruleset={ruleset} />}
          <AuthorityNote />
        </div>
      </div>

      <PracticeNotes onError={setError} />
      <a className="linkish" style={{ alignSelf: 'flex-start', minHeight: 44, display: 'inline-flex', alignItems: 'center' }} href={href(`/compete/rules/${ruleset.id}`)}>Read the {shortName(ruleset.name)} rules</a>
    </div>
  );
}

function ActionButton({ side, action, disabled, onFire }: { side: Side; action: ScoringAction; disabled: boolean; onFire: () => void }) {
  const who = side === 'me' ? 'me' : 'opponent';
  return (
    <button className="cp-act" disabled={disabled} onClick={onFire} title={action.action} data-testid={`act-${side}-${action.id}`} aria-label={`${shortAction(action.action)} ${signed(action.points)} for ${who}. ${action.action}`}>
      <span className="t">{shortAction(action.action)}</span>
      <span className="p">{signed(action.points)}</span>
    </button>
  );
}

function deltaText(e: LogEntry): string {
  const out: string[] = [];
  for (const side of ['me', 'opp'] as const) {
    const d = e.delta[side];
    const who = side === 'me' ? 'Me' : 'Opp';
    if (d.points) out.push(`${who} ${signed(d.points)}`);
    if (d.advantages) out.push(`${who} adv`);
  }
  return out.join(' · ');
}

function TimelineRow({ entry: e }: { entry: LogEntry }) {
  const side: Side | null = 'side' in e.event ? e.event.side : null;
  return (
    <li>
      <span className="at">{formatClock(e.atSec * 1000)}</span>
      <span className={`sd ${side ?? ''}`}>{side === 'me' ? 'ME' : side === 'opp' ? 'OPP' : '—'}</span>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{e.label}{e.detail && <span className="item-s" style={{ display: 'block' }}>{e.detail}</span>}</span>
      <span className="dl">{e.ends ? <span className="tag red">Ends</span> : deltaText(e)}</span>
    </li>
  );
}

function PracticeNotes({ onError }: { onError: (m: string) => void }) {
  const notes = useLoad(async () => {
    const list = await kvGet<PracticeNote[]>(KV.simNotes, []);
    return Array.isArray(list) ? list : [];
  }, []);
  if (notes.state !== 'ready' || notes.data.length === 0) return null;
  const remove = (id: string) =>
    kvSet(KV.simNotes, notes.data.filter((n) => n.id !== id)).catch((e: unknown) => onError(saveErrorText(e)));
  return (
    <section className="stack" data-testid="sim-notes">
      <div className="section-h"><h2>Practice notes</h2><span className="tiny dim">Not part of your record</span></div>
      <div className="list">
        {notes.data.map((n) => (
          <div className="item" key={n.id} data-testid="sim-note-item">
            <div className="grow">
              <div className="item-t">{n.me.points}–{n.opp.points} · {shortName(n.rulesetName)} <span className="tag" style={{ marginLeft: 6 }}>Practice</span></div>
              <div className="item-s">{fmtDate(n.savedAt, { day: 'numeric', month: 'short', year: 'numeric' })} · {n.reason}</div>
              {n.note && <div className="item-s" style={{ color: 'var(--text-2)', overflowWrap: 'anywhere' }}>{n.note}</div>}
            </div>
            <button className="icon-btn" aria-label="Delete practice note" onClick={() => remove(n.id)}><ITrash size={20} /></button>
          </div>
        ))}
      </div>
    </section>
  );
}
