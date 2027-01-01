import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GRADUATION, RULESETS, RULES_ACCESSED_ON, VERIFIED_RULESETS, matchMinutes, rulesetAccessedOn, rulesetById, rulesetVerificationLabel } from '../data/rulesets';
import bundled from '../data/rulesets.json';
import { applyEvent, createMatch, matchRules, parsePenaltyLadder, summary, undo } from './scoring';
import type { MatchEvent, MatchOptions, MatchState, Side } from './scoring';

const score = (side: Side, actionId: string, atSec = 0): MatchEvent => ({ type: 'score', side, actionId, atSec });
const advantage = (side: Side, atSec = 0): MatchEvent => ({ type: 'advantage', side, atSec });
const penalty = (side: Side, atSec = 0): MatchEvent => ({ type: 'penalty', side, atSec });
const time = (atSec: number): MatchEvent => ({ type: 'time', atSec });

const play = (rulesetId: string, events: MatchEvent[], opts?: MatchOptions): MatchState =>
  events.reduce(applyEvent, createMatch(rulesetId, opts));

const pointsFor = (rulesetId: string, actionId: string): number | undefined =>
  rulesetById(rulesetId)?.scoring.find((action) => action.id === actionId)?.points;

describe('ruleset data', () => {
  it('is an unmodified copy of the research file', () => {
    const research = resolve(process.cwd(), 'docs/research/rulesets.json');
    if (!existsSync(research)) return;
    expect(bundled, 'src/data/rulesets.json is stale: copy docs/research/rulesets.json over it').toEqual(
      JSON.parse(readFileSync(research, 'utf8')),
    );
  });

  it('keeps a verified flag, a source and an edition on every ruleset', () => {
    expect(RULES_ACCESSED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Set(RULESETS.map((r) => r.id)).size).toBe(RULESETS.length);
    for (const ruleset of RULESETS) {
      expect(typeof ruleset.verified, ruleset.id).toBe('boolean');
      expect(ruleset.sourceUrl, ruleset.id).toMatch(/^https:\/\//);
      expect(ruleset.edition.trim(), ruleset.id).not.toBe('');
    }
    expect(RULESETS.filter((r) => !r.verified).map((r) => r.id).sort()).toEqual(['naga-gi', 'naga-nogi', 'sub-only-ebi']);
    expect(VERIFIED_RULESETS.map((r) => r.id)).toEqual(['ibjjf', 'adcc', 'grappling-industries', 'agf', 'jjwl', 'sjjif']);
    expect(GRADUATION.sourceUrl).toMatch(/^https:\/\/ibjjf\.com\//);
  });

  it('uses only the attire and sex values the types declare', () => {
    for (const weightClass of RULESETS.flatMap((r) => r.weightClasses)) {
      expect(['gi', 'nogi']).toContain(weightClass.attire);
      expect(['male', 'female']).toContain(weightClass.sex);
    }
  });

  it('labels verified and unverified rulesets differently', () => {
    expect(rulesetVerificationLabel(rulesetById('ibjjf')!)).toBe(`Verified against official source on ${RULES_ACCESSED_ON}`);
    expect(rulesetVerificationLabel(rulesetById('sjjif')!)).toBe(`Verified against official source on ${rulesetAccessedOn(rulesetById('sjjif')!)}`);
    expect(rulesetVerificationLabel(rulesetById('naga-gi')!)).not.toMatch(/verified/i);
    expect(rulesetVerificationLabel(rulesetById('naga-gi')!)).toMatch(/Check the organizer/);
  });

  it('looks up match lengths by belt and division', () => {
    expect(matchMinutes('ibjjf', 'white')).toBe(5);
    expect(matchMinutes('ibjjf', 'black')).toBe(10);
    expect(matchMinutes('ibjjf', 'purple', 'Master 1')).toBe(6);
    expect(matchMinutes('ibjjf', 'brown', 'master 8')).toBe(4);
    expect(matchMinutes('ibjjf', 'blue', 'juvenile')).toBe(5);
    expect(matchMinutes('jjwl', 'black')).toBe(6);
    expect(matchMinutes('jjwl', 'black', 'no-gi')).toBe(5);
    expect(matchMinutes('naga-gi', 'brown')).toBe(6);
    expect(matchMinutes('adcc', 'blue')).toBe(6);
    expect(matchMinutes('sub-only-ebi', 'blue', 'regulation')).toBeNull();
    expect(matchMinutes('ibjjf', 'blue', 'no such division')).toBeNull();
    expect(matchMinutes('nope', 'blue')).toBeNull();
  });
});

describe('IBJJF points', () => {
  it.each([
    ['takedown', 2],
    ['sweep', 2],
    ['knee-on-belly', 2],
    ['guard-pass', 3],
    ['mount', 4],
    ['back-control', 4],
  ])('%s scores %i, as in the data', (actionId, points) => {
    expect(pointsFor('ibjjf', actionId)).toBe(points);
    const result = summary(play('ibjjf', [score('me', actionId, 30)]));
    expect(result.me.points).toBe(points);
    expect(result.opp.points).toBe(0);
  });

  it('adds points across a sequence and names the leader', () => {
    const result = summary(play('ibjjf', [score('me', 'guard-pass', 40), score('me', 'mount', 55), score('opp', 'sweep', 90)]));
    expect(result.me.points).toBe(7);
    expect(result.opp.points).toBe(2);
    expect(result.leader).toBe('me');
    expect(result.winner).toBeNull();
    expect(result.finished).toBe(false);
    expect(result.decidedBy).toBe('points');
    expect(result.reason).toBe('You lead on points, 7–2.');
    expect(result.caveat).toBeNull();
    expect(result.verified).toBe(true);
  });

  it('awards the win on points at time', () => {
    const result = summary(play('ibjjf', [score('opp', 'takedown', 20), time(300)]));
    expect(result.finished).toBe(true);
    expect(result.endedBy).toBe('time');
    expect(result.winner).toBe('opp');
    expect(result.reason).toBe('Your opponent wins on points, 2–0.');
  });

  it('rejects a scoring action the ruleset does not have', () => {
    expect(() => play('ibjjf', [score('me', 'takedown-clean')])).toThrow(RangeError);
    expect(() => createMatch('nope')).toThrow(RangeError);
    expect(() => play('ibjjf', [score('me', 'sweep', -1)])).toThrow(RangeError);
  });
});

describe('IBJJF tie-breaks', () => {
  const levelOnPoints = [score('me', 'sweep', 30), score('opp', 'takedown', 60)];

  it('breaks a tie on points by advantages', () => {
    const result = summary(play('ibjjf', [...levelOnPoints, advantage('opp', 100), time(300)]));
    expect(result.me.points).toBe(result.opp.points);
    expect(result.winner).toBe('opp');
    expect(result.decidedBy).toBe('advantages');
    expect(result.reason).toBe('Level on points (2–2). Your opponent wins on advantages, 1–0.');
  });

  it('breaks a tie on points and advantages by fewer penalties', () => {
    const result = summary(play('ibjjf', [...levelOnPoints, advantage('me', 90), advantage('opp', 100), penalty('opp', 200), time(300)]));
    expect(result.me).toEqual({ points: 2, advantages: 1, penalties: 0 });
    expect(result.opp).toEqual({ points: 2, advantages: 1, penalties: 1 });
    expect(result.winner).toBe('me');
    expect(result.decidedBy).toBe('penalties');
    expect(result.reason).toBe('Level on points (2–2) and advantages (1–1). You win with fewer penalties, 0 against 1.');
  });

  it('puts advantages ahead of penalties', () => {
    const result = summary(play('ibjjf', [...levelOnPoints, advantage('me', 90), penalty('me', 200), time(300)]));
    expect(result.winner).toBe('me');
    expect(result.decidedBy).toBe('advantages');
  });

  it('leaves a complete tie to the referee', () => {
    const live = summary(play('ibjjf', levelOnPoints));
    expect(live.leader).toBeNull();
    expect(live.reason).toMatch(/As it stands, the referee would decide\.$/);

    const final = summary(play('ibjjf', [...levelOnPoints, time(300)]));
    expect(final.winner).toBeNull();
    expect(final.decidedBy).toBe('referee-decision');
    expect(final.reason).toBe('Level on points (2–2), advantages (0–0) and penalties (0–0). The referee decides.');
  });
});

describe('penalty ladders', () => {
  it('reads the IBJJF ladder out of the data', () => {
    expect(parsePenaltyLadder(rulesetById('ibjjf')!.penalties.description)).toEqual([
      { kind: 'mark' },
      { kind: 'advantage' },
      { kind: 'points', points: 2 },
      { kind: 'disqualification' },
    ]);
  });

  it('reads a ladder with a shared step, and refuses text it does not fully understand', () => {
    expect(parsePenaltyLadder(rulesetById('jjwl')!.penalties.description)).toEqual([
      { kind: 'mark' },
      { kind: 'mark' },
      { kind: 'points', points: 2 },
      { kind: 'disqualification' },
    ]);
    expect(parsePenaltyLadder(rulesetById('adcc')!.penalties.description)).toBeNull();
    expect(parsePenaltyLadder('1st = warning; 3rd = disqualification.')).toBeNull();
    expect(parsePenaltyLadder('1st = warning; 2nd = a stern look; 3rd = disqualification.')).toBeNull();
    expect(parsePenaltyLadder('1st = warning; 2nd = 2 points to the opponent.')).toBeNull();
  });

  it('applies the IBJJF ladder: mark, advantage, two points, disqualification', () => {
    const first = play('ibjjf', [penalty('me', 10)]);
    expect(summary(first).opp).toEqual({ points: 0, advantages: 0, penalties: 0 });

    const second = applyEvent(first, penalty('me', 20));
    expect(summary(second).opp.advantages).toBe(1);

    const third = applyEvent(second, penalty('me', 30));
    expect(summary(third).opp).toEqual({ points: 2, advantages: 1, penalties: 0 });
    expect(summary(third).finished).toBe(false);

    const fourth = summary(applyEvent(third, penalty('me', 40)));
    expect(fourth.me.penalties).toBe(4);
    expect(fourth.finished).toBe(true);
    expect(fourth.endedBy).toBe('disqualification');
    expect(fourth.winner).toBe('opp');
    expect(fourth.reason).toBe('Your opponent wins: you were disqualified on the 4th penalty.');
    expect(fourth.timeline.map((entry) => entry.detail)).toEqual([
      'Penalty marked',
      'Advantage to your opponent',
      '2 points to your opponent',
      'Disqualification',
    ]);
  });

  it('counts each side on its own ladder', () => {
    const result = summary(play('ibjjf', [penalty('me', 10), penalty('opp', 10), penalty('opp', 50)]));
    expect(result.me).toEqual({ points: 0, advantages: 1, penalties: 1 });
    expect(result.opp).toEqual({ points: 0, advantages: 0, penalties: 2 });
  });

  it('uses the under-15 ladder from the data when asked', () => {
    expect(matchRules('ibjjf', { under15: true }).penaltyLadder).toEqual([
      { kind: 'mark' },
      { kind: 'advantage' },
      { kind: 'points', points: 2 },
      { kind: 'points', points: 2 },
      { kind: 'points', points: 2 },
      { kind: 'disqualification' },
    ]);
    const five = play('ibjjf', Array.from({ length: 5 }, (_, i) => penalty('opp', i * 10)), { under15: true });
    expect(summary(five).finished).toBe(false);
    expect(summary(five).me).toEqual({ points: 6, advantages: 1, penalties: 0 });
    expect(summary(applyEvent(five, penalty('opp', 60))).winner).toBe('me');
  });

  it('ends the match on an outright disqualification', () => {
    const result = summary(play('ibjjf', [score('opp', 'mount', 30), { type: 'disqualification', side: 'opp', atSec: 45 }]));
    expect(result.winner).toBe('me');
    expect(result.decidedBy).toBe('disqualification');
    expect(result.reason).toBe('You win: your opponent was disqualified.');
  });
});

describe('submission', () => {
  it('ends the match and beats any score', () => {
    const state = play('ibjjf', [
      score('opp', 'takedown', 15),
      score('opp', 'guard-pass', 40),
      { type: 'submission', side: 'me', atSec: 192, technique: 'armbar' },
    ]);
    const result = summary(state);
    expect(result.finished).toBe(true);
    expect(result.endedBy).toBe('submission');
    expect(result.winner).toBe('me');
    expect(result.decidedBy).toBe('submission');
    expect(result.reason).toBe('You win by submission (armbar) at 3:12.');
    expect(result.opp.points).toBe(5);
  });

  it('ignores events after the end', () => {
    const state = play('ibjjf', [{ type: 'submission', side: 'opp', atSec: 60 }]);
    expect(applyEvent(state, score('me', 'mount', 70))).toBe(state);
    expect(applyEvent(state, time(300))).toBe(state);
    expect(summary(state).me.points).toBe(0);
  });
});

describe('event log and undo', () => {
  it('keeps a timeline with clock times and labels', () => {
    const { timeline } = summary(play('ibjjf', [score('me', 'takedown', 12), advantage('opp', 80), penalty('opp', 95), time(300)]));
    expect(timeline.map(({ seq, atSec, label, ends }) => ({ seq, atSec, label, ends }))).toEqual([
      { seq: 1, atSec: 12, label: 'Takedown', ends: null },
      { seq: 2, atSec: 80, label: 'Advantage', ends: null },
      { seq: 3, atSec: 95, label: 'Penalty (1st)', ends: null },
      { seq: 4, atSec: 300, label: 'Time', ends: 'time' },
    ]);
    expect(timeline[0].delta.me.points).toBe(2);
  });

  it('does not mutate the state it is given', () => {
    const before = play('ibjjf', [score('me', 'sweep', 10)]);
    const snapshot = structuredClone(before);
    applyEvent(before, score('opp', 'mount', 20));
    expect(before).toEqual(snapshot);
  });

  it('undo restores the previous state', () => {
    const before = play('ibjjf', [score('me', 'sweep', 10), penalty('opp', 20)]);
    const after = applyEvent(before, score('opp', 'back-control', 30));
    expect(summary(after).opp.points).toBe(4);
    expect(undo(after)).toEqual(before);
    expect(summary(undo(after))).toEqual(summary(before));
  });

  it('undo re-opens a finished match and undoes penalty consequences', () => {
    const three = play('ibjjf', [penalty('me', 10), penalty('me', 20), penalty('me', 30)]);
    const disqualified = applyEvent(three, penalty('me', 40));
    expect(summary(disqualified).finished).toBe(true);
    expect(undo(disqualified)).toEqual(three);
    expect(summary(undo(undo(disqualified))).opp).toEqual({ points: 0, advantages: 1, penalties: 0 });
  });

  it('undo on an empty match is a no-op', () => {
    const empty = createMatch('ibjjf');
    expect(undo(empty)).toBe(empty);
  });
});

describe('rulesets without full detail', () => {
  it('gives an unverified ruleset a caveat and decides on points only', () => {
    const state = play('naga-gi', [score('me', 'sweep', 30), score('opp', 'takedown', 60), advantage('me', 90), penalty('opp', 100), time(240)]);
    const result = summary(state);
    expect(result.verified).toBe(false);
    expect(result.caveat).toMatch(/could not be confirmed/);
    expect(result.caveat).toMatch(/counts points only/);
    expect(result.caveat).toMatch(/Check the organizer's rules/);
    expect(result.me).toEqual({ points: 2, advantages: 1, penalties: 0 });
    expect(result.opp).toEqual({ points: 2, advantages: 0, penalties: 1 });
    expect(result.winner).toBeNull();
    expect(result.decidedBy).toBe('undecided');
    expect(result.reason).toBe('Level on points (2–2). Tie-breaks are not modeled for this ruleset.');
    expect(result.penaltyNote).toBe(rulesetById('naga-gi')!.penalties.description);
  });

  it('does not apply an unverified penalty ladder, however clearly it is written', () => {
    const state = play('naga-nogi', Array.from({ length: 6 }, (_, i) => penalty('me', i * 10)));
    const result = summary(state);
    expect(result.me.penalties).toBe(6);
    expect(result.opp.points).toBe(0);
    expect(result.finished).toBe(false);
    expect(matchRules('naga-nogi').penaltyLadder).toBeNull();
  });

  it('still decides an unverified ruleset on points', () => {
    expect(summary(play('naga-gi', [score('me', 'mount', 30), time(300)])).winner).toBe('me');
  });

  it('scores SJJIF penalties against the athlete and leaves a tie to sudden death', () => {
    const result = summary(play('sjjif', [score('me', 'guard-pass', 30), score('me', 'penalty', 50), score('opp', 'sweep', 60), time(300)]));
    expect(result.verified).toBe(true);
    expect(result.me.points).toBe(2);
    expect(result.winner).toBeNull();
    expect(result.decidedBy).toBe('undecided');
    expect(result.reason).toMatch(/sudden death overtime/);
    expect(result.caveat).not.toMatch(/judges/);
    expect(summary(play('sjjif', [score('me', 'mount', 30), time(300)])).winner).toBe('me');
  });

  it('accepts advantages only where the ruleset has them', () => {
    expect(() => play('grappling-industries', [advantage('me', 10)])).toThrow(RangeError);
    expect(matchRules('ibjjf').advantages).toBe(true);
    expect(matchRules('adcc').advantages).toBe(false);
  });

  it('treats the sub-only template as submission or nothing', () => {
    const state = play('sub-only-ebi', [time(600)]);
    const result = summary(state);
    expect(result.winner).toBeNull();
    expect(result.caveat).toMatch(/no scoring actions/);
    expect(result.reason).toMatch(/^No submission\./);
    expect(summary(play('sub-only-ebi', [{ type: 'submission', side: 'me', atSec: 200 }])).winner).toBe('me');
  });
});

describe('other verified rulesets', () => {
  it('Grappling Industries: warning, two points, disqualification; then fewer penalties', () => {
    expect(matchRules('grappling-industries').penaltyLadder).toEqual([
      { kind: 'mark' },
      { kind: 'points', points: 2 },
      { kind: 'disqualification' },
    ]);
    const result = summary(play('grappling-industries', [score('me', 'sweep', 30), score('opp', 'takedown', 50), penalty('opp', 80), time(300)]));
    expect(result.winner).toBe('me');
    expect(result.decidedBy).toBe('penalties');
    expect(result.caveat).toBeNull();
  });

  it('AGF: fewest penalties, then highest single score, then last to score', () => {
    const bySingleScore = summary(play('agf', [score('me', 'mount', 30), score('opp', 'takedown', 50), score('opp', 'reversal', 90), time(300)]));
    expect(bySingleScore.me.points).toBe(bySingleScore.opp.points);
    expect(bySingleScore.winner).toBe('me');
    expect(bySingleScore.decidedBy).toBe('highest-single-score');

    const byLastScore = summary(play('agf', [score('me', 'takedown', 30), score('opp', 'reversal', 90), time(300)]));
    expect(byLastScore.winner).toBe('opp');
    expect(byLastScore.decidedBy).toBe('last-to-score');

    const scoreless = summary(play('agf', [time(300)]));
    expect(scoreless.winner).toBeNull();
    expect(scoreless.reason).toMatch(/no further tie-break/);
  });

  it('JJWL: last to score, but the referee decides a scoreless match or a tie made by penalties', () => {
    const lastScorer = summary(play('jjwl', [score('me', 'sweep', 30), score('opp', 'takedown', 90), time(300)]));
    expect(lastScorer.winner).toBe('opp');
    expect(lastScorer.decidedBy).toBe('last-to-score');

    expect(summary(play('jjwl', [time(300)])).decidedBy).toBe('referee-decision');

    const madeByPenalties = summary(play('jjwl', [score('opp', 'sweep', 30), penalty('opp', 40), penalty('opp', 50), penalty('opp', 60), time(300)]));
    expect(madeByPenalties.me.points).toBe(2);
    expect(madeByPenalties.opp.points).toBe(2);
    expect(madeByPenalties.winner).toBeNull();
    expect(madeByPenalties.decidedBy).toBe('referee-decision');
  });
});

describe('ADCC, as far as the data goes', () => {
  it('scores negative points against the athlete who commits the foul', () => {
    expect(pointsFor('adcc', 'negative-guard-pull')).toBe(-1);
    const result = summary(play('adcc', [score('me', 'negative-guard-pull', 10), score('opp', 'takedown-clean', 40)]));
    expect(result.me.points).toBe(-1);
    expect(result.opp.points).toBe(4);
    expect(result.caveat).toMatch(/No match length was given/);
  });

  it('ignores scores in the first half of regulation when the match length is known', () => {
    const state = play('adcc', [score('me', 'guard-pass', 100), score('me', 'negative-passivity', 120), score('opp', 'sweep', 200)], { durationSec: 360 });
    const result = summary(state);
    expect(result.me.points).toBe(0);
    expect(result.opp.points).toBe(2);
    expect(result.timeline[0].detail).toBe('Not counted: no-points period until 3:00');
    expect(result.timeline[2].detail).toBeNull();
    expect(matchRules('adcc', { durationSec: 360 }).pointsStartSec).toBe(180);
  });

  it('counts negative points from the start in a final', () => {
    const result = summary(play('adcc', [score('me', 'negative-guard-pull', 20), score('me', 'mount', 30)], { durationSec: 1200, final: true }));
    expect(result.me.points).toBe(-1);
  });

  it('counts penalties without consequences and leaves a level score to overtime and the judges', () => {
    const result = summary(play('adcc', [penalty('me', 10), penalty('me', 20), penalty('me', 30), penalty('me', 40), time(360)], { durationSec: 360 }));
    expect(result.me.penalties).toBe(4);
    expect(result.endedBy).toBe('time');
    expect(result.winner).toBeNull();
    expect(result.decidedBy).toBe('judges-decision');
    expect(result.reason).toMatch(/overtime/);
    expect(result.caveat).toMatch(/penalties are counted without consequences/);
    expect(result.caveat).toMatch(/Overtime is not modeled/);
    expect(result.caveat).toMatch(/no-chaining rule is not enforced/);
  });
});
