import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES } from '../data/techniques';
import { loadMyGame, saveMyGame } from '../data/myGameStore';
import { exportBackup, importBackup, validateBackup, wipeAll, type CheckedBackup } from '../data/backup';
import type { GameEdge, GameNode, GamePlan, Rank, Session, TechniqueProgress } from '../data/types';
import { emptyMyGame, gameOptions, myGameView, normalizeMyGame, planGaps, plansFor, type MyGame } from './myGame';
import { suggestGate } from './youth';

const NOW = new Date(2026, 4, 20, 12);
const rank: Pick<Rank, 'system' | 'belt'> = { system: 'adult', belt: 'blue' };
const progress = (techniqueId: string, patch: Partial<TechniqueProgress> = {}): TechniqueProgress =>
  ({ techniqueId, state: 'drilling', inGame: false, favourite: false, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, updatedAt: '2026-05-01T10:00:00', ...patch });
const view = (game: Partial<MyGame> = {}, patch: { progress?: TechniqueProgress[]; sessions?: Session[]; rank?: typeof rank } = {}) =>
  myGameView({ game: { ...emptyMyGame(), ...game }, progress: patch.progress ?? [], sessions: patch.sessions ?? [], techniques: TECHNIQUES, curriculum: CURRICULUM, rank: patch.rank ?? rank, now: NOW });
const gap = (v: ReturnType<typeof view>, id: string) => v.gaps.find((g) => g.id === id);
const ids = (l: { id: string }[] | undefined) => (l ?? []).map((x) => x.id);

describe('the stored choices', () => {
  beforeEach(async () => { await wipeAll(); });

  it('keeps only positions and techniques it knows', () => {
    const g = normalizeMyGame({ guard: 'half-guard', startPosition: 'moon', passing: ['knee-slice-pass', 'nope', 7], submissions: 'armbar-from-mount', strongest: ['mount', 'x'], note: 'n', extra: 1 }, TECHNIQUES);
    expect(g).toEqual({ ...emptyMyGame(), guard: 'half-guard', passing: ['knee-slice-pass'], strongest: ['mount'], note: 'n' });
    expect(normalizeMyGame(null, TECHNIQUES)).toEqual(emptyMyGame());
  });

  it('round-trips through the device and survives a backup as an ordinary setting', async () => {
    await saveMyGame({ ...emptyMyGame(), guard: 'closed-guard', submissions: ['triangle-choke'] });
    expect(await loadMyGame(TECHNIQUES)).toMatchObject({ guard: 'closed-guard', submissions: ['triangle-choke'], updatedAt: expect.any(String) });
    const stored = await loadMyGame(TECHNIQUES);
    const checked = validateBackup(JSON.parse(JSON.stringify(await exportBackup()))) as CheckedBackup;
    expect([checked.ok, checked.skipped, checked.trimmed]).toEqual([true, [], []]);
    await wipeAll();
    await importBackup(checked.file, 'replace');
    expect(await loadMyGame(TECHNIQUES)).toEqual(stored);
  });
});

describe('the pickers', () => {
  it('offer positions and techniques by part of the game, gated for youth', () => {
    const o = gameOptions(TECHNIQUES, rank, CURRICULUM);
    expect(o.guards).toContain('half-guard');
    expect(o.guards).not.toContain('mount');
    expect(ids(o.passing)).toContain('knee-slice-pass');
    expect(ids(o.controls)).toContain('cross-face-and-underhook');
    expect(ids(o.escapes)).toContain('elbow-knee-mount-escape');
    expect(ids(o.submissions)).toContain('triangle-choke');
    const youth = { system: 'youth' as const, belt: 'white' as const };
    const gate = suggestGate(youth, CURRICULUM);
    const y = gameOptions(TECHNIQUES, youth, CURRICULUM);
    for (const t of [...y.passing, ...y.controls, ...y.escapes, ...y.submissions]) expect(gate(TECHNIQUES.find((x) => x.id === t.id)!), t.id).toBe(true);
  });
});

describe('reliable and developing', () => {
  it('sorts techniques by what the app has recorded for them', () => {
    const v = view({}, { progress: [progress('scissor-sweep', { state: 'reliable' }), progress('triangle-choke', { state: 'live' }), progress('omoplata', { state: 'introduced', inGame: true }), progress('kneebar', { state: 'unseen' })] });
    expect(ids(v.reliable)).toEqual(['scissor-sweep']);
    expect(ids(v.developing).sort()).toEqual(['omoplata', 'triangle-choke']);
  });
});

describe('missing connections', () => {
  it('says nothing until something is in the game', () => {
    expect(view()).toMatchObject({ empty: true, gaps: [] });
  });

  it('finds a position with no way out', () => {
    const v = view({ submissions: ['triangle-choke'] });
    expect(gap(v, 'escape:mount')?.text).toBe('Nothing in your game gets you out from under mount.');
    expect(ids(gap(v, 'escape:mount')?.suggestions)).toEqual(expect.arrayContaining(['elbow-knee-mount-escape', 'trap-and-roll-mount-escape']));
    expect(gap(view({ escapes: ['elbow-knee-mount-escape'] }), 'escape:mount')).toBeUndefined();
  });

  it('finds a finish that nothing in the game leads to', () => {
    const v = view({ submissions: ['rear-naked-choke'] });
    expect(gap(v, 'unreached:back-control')?.text).toBe('You have something to do from back control, but nothing in your game gets you there.');
    expect(ids(gap(v, 'unreached:back-control')?.suggestions)).toEqual(expect.arrayContaining(['mount-to-back-take', 'back-take-from-turtle']));
    expect(gap(view({ submissions: ['rear-naked-choke'] }, { progress: [progress('mount-to-back-take', { inGame: true })] }), 'unreached:back-control')).toBeUndefined();
  });

  it('finds a technique with nowhere to go next', () => {
    const v = view({}, { progress: [progress('scissor-sweep', { inGame: true })] });
    expect(gap(v, 'next:scissor-sweep')?.text).toBe('After Scissor Sweep your game has no next step.');
    expect(ids(gap(v, 'next:scissor-sweep')?.suggestions)).toContain('mount-position');
    expect(gap(view({}, { progress: [progress('scissor-sweep', { inGame: true }), progress('armbar-from-mount', { inGame: true })] }), 'next:scissor-sweep')).toBeUndefined();
  });

  it('asks the chosen guard for an attack', () => {
    const v = view({ guard: 'half-guard', escapes: ['elbow-knee-mount-escape'] });
    expect(gap(v, 'guard-attack')?.text).toBe('You prefer half guard, but your game has no sweep, back take or submission from it.');
    expect(ids(gap(v, 'guard-attack')?.suggestions)).toContain('half-guard-underhook-sweep');
    expect(gap(view({ guard: 'half-guard' }, { progress: [progress('half-guard-underhook-sweep', { inGame: true })] }), 'guard-attack')).toBeUndefined();
  });

  it('suggests to youth belts only what the youth gate allows', () => {
    const youth = { system: 'youth' as const, belt: 'grey' as const };
    const gate = suggestGate(youth, CURRICULUM);
    const v = view({ submissions: ['rear-naked-choke'], guard: 'closed-guard' }, { rank: youth });
    for (const g of v.gaps) for (const s of g.suggestions) expect(gate(TECHNIQUES.find((t) => t.id === s.id)!), `${g.id}: ${s.id}`).toBe(true);
    expect(v.youthNote).toBeTruthy();
  });
});

describe('strongest and weakest positions', () => {
  const session = (i: number): Session => ({
    id: `s${i}`, date: `2026-05-${10 + i}T19:00:00`, type: 'class', attire: 'gi', durationMin: 60, rounds: 4, intensity: 3, feel: 3, techniques: [], positions: [],
    positionOutcomes: [{ position: 'mount', outcome: 'stuck' }], subsFor: 0, subsAgainst: 0, notes: '', tags: [], createdAt: '2026-05-01T10:00:00', updatedAt: '2026-05-01T10:00:00',
  });
  it('shows your own view beside what the log shows, with the sample', () => {
    const v = view({ strongest: ['closed-guard'] }, { sessions: [1, 2, 3, 4, 5].map(session) });
    expect(v.strongest.yours).toEqual(['closed-guard']);
    expect(v.weakest.log).toEqual([{ position: 'mount', evidence: 'Stuck there 5 times and out 0 times in your 5 sessions in the last 180 days.', n: 5 }]);
    expect(v.logSample).toEqual({ sessions: 5, enough: true, windowDays: 180 });
  });
  it('does not rank from fewer than five sessions', () => {
    const v = view({}, { sessions: [1, 2].map(session) });
    expect([v.weakest.log, v.logSample.enough, v.logSample.sessions]).toEqual([[], false, 2]);
  });
});

describe('game plans', () => {
  const node = (id: string, kind: GameNode['kind'], techniqueId?: string): GameNode => ({ id, kind, label: id, x: 0, y: 0, ...(techniqueId ? { techniqueId } : {}) });
  const edge = (from: string, to: string, kind: GameEdge['kind'] = 'then'): GameEdge => ({ id: `${from}-${to}`, from, to, kind });
  const plan = (patch: Partial<GamePlan>): GamePlan => ({ id: 'g', name: 'P', attire: 'both', nodes: [], edges: [], createdAt: '2026-05-01T10:00:00', updatedAt: '2026-05-01T10:00:00', ...patch });

  it('can be sorted by gi, no-gi and what they are for', () => {
    const plans = [plan({ id: 'a', attire: 'gi' }), plan({ id: 'b', attire: 'nogi', context: 'competition' }), plan({ id: 'c', context: 'open-mat' })];
    expect(ids(plansFor(plans, { attire: 'gi' }))).toEqual(['a', 'c']);
    expect(ids(plansFor(plans, { context: 'competition' }))).toEqual(['b']);
    expect(ids(plansFor(plans, { context: 'general' }))).toEqual(['a']);
  });

  it('lists reactions with no answer, lines that stop, and gi moves in a no-gi plan', () => {
    const gaps = planGaps(plan({
      attire: 'nogi',
      nodes: [node('sweep', 'technique', 'scissor-sweep'), node('posts', 'reaction'), node('bow', 'technique', 'bow-and-arrow-choke'), node('pass', 'technique', 'knee-slice-pass'), node('win', 'goal')],
      edges: [edge('sweep', 'posts', 'if-defended'), edge('sweep', 'bow')],
    }), TECHNIQUES);
    expect(gaps.map((g) => [g.kind, g.nodeId])).toEqual([['unanswered-reaction', 'posts'], ['stops', 'pass'], ['attire', 'bow']]);
  });
});
