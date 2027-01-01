import { describe, expect, it } from 'vitest';
import { EXPLORER_POSITIONS, HOLD_COACHES } from '../data/positionGuide';
import { CURRICULUM } from '../data/curriculum';
import { TECHNIQUES } from '../data/techniques';
import { ALL_DEMOS, POSITION_DEMOS } from '../demos';
import type { PositionId, Rank } from '../data/types';
import { explorerPositions, explorePosition, resultOf, type PositionView, type Side } from './positionExplorer';
import { suggestGate } from './youth';

const adult: Pick<Rank, 'system' | 'belt'> = { system: 'adult', belt: 'white' };
const view = (p: PositionId, side: Side, rank = adult) => explorePosition(p, side, { rank, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: [] });
const ids = (list: { id: string }[]) => list.map((x) => x.id);
const byId = (id: string) => TECHNIQUES.find((t) => t.id === id)!;
const everyItem = (v: PositionView) => [
  ...v.transitions, ...v.threats, ...v.defenses, ...v.answers, ...v.escapes, ...v.sweeps, ...v.submissions, ...v.improvements, ...v.basics, ...v.related,
  ...v.reactions.flatMap((r) => [r, ...r.counters]), ...v.followUps.flatMap((f) => [f, ...f.next]),
];
const ALL_VIEWS = (rank = adult) => explorerPositions(rank).flatMap((p) => (['top', 'bottom'] as const).map((s) => view(p.id, s, rank)));

describe('the positions', () => {
  it('has every position the brief lists, each from top and bottom, with priorities', () => {
    const listed = explorerPositions(adult).map((p) => p.id);
    for (const p of ['standing', 'closed-guard', 'half-guard', 'open-guard', 'butterfly-guard', 'side-control', 'mount', 'back-control', 'turtle', 'north-south'] as const) {
      expect(listed, p).toContain(p);
    }
    for (const p of EXPLORER_POSITIONS) {
      for (const side of ['top', 'bottom'] as const) {
        const v = view(p.id, side);
        expect(v.priorities.length, `${p.id} ${side}`).toBeGreaterThanOrEqual(3);
        expect(v.sideLabel, `${p.id} ${side}`).toBeTruthy();
        expect(everyItem(v).length, `${p.id} ${side}`).toBeGreaterThan(0);
      }
    }
  });

  it('can reach every technique in the library from some view', () => {
    const seen = new Set(ALL_VIEWS().flatMap((v) => ids([...v.transitions, ...v.defenses, ...v.escapes, ...v.sweeps, ...v.submissions, ...v.basics])));
    expect(TECHNIQUES.filter((t) => !seen.has(t.id)).map((t) => t.id)).toEqual([]);
  });

  it('only names techniques and demos that exist', () => {
    const known = new Set(TECHNIQUES.map((t) => t.id));
    const demos = new Set(ALL_DEMOS.map((d) => d.id));
    for (const v of ALL_VIEWS()) {
      for (const x of everyItem(v)) expect(known.has(x.id), x.id).toBe(true);
      for (const d of v.demoIds) expect(demos.has(d), d).toBe(true);
    }
  });
});

describe('what each side sees', () => {
  it('closed guard from the bottom: sweeps, submissions, and what the top player can do', () => {
    const v = view('closed-guard', 'bottom');
    expect(ids(v.sweeps)).toEqual(expect.arrayContaining(['scissor-sweep', 'hip-bump-sweep', 'flower-sweep']));
    expect(ids(v.submissions)).toEqual(expect.arrayContaining(['armbar-from-closed-guard', 'triangle-choke']));
    expect(ids(v.threats)).toEqual(expect.arrayContaining(['closed-guard-opening-standing']));
    expect(ids(v.sweeps)).not.toContain('closed-guard-opening-standing');
    expect(v.demoIds).toContain('pos-closed-guard');
    // the scissor sweep demo was taken out of the app (demos/index.ts): the technique stays listed, with no 3D
    expect(v.demoIds).not.toContain('tech-scissor-sweep');
  });

  it('mount from the bottom: escapes, threats and where each escape leads', () => {
    const v = view('mount', 'bottom');
    expect(ids(v.escapes)).toEqual(expect.arrayContaining(['elbow-knee-mount-escape', 'trap-and-roll-mount-escape']));
    expect(ids(v.threats)).toEqual(expect.arrayContaining(['americana-from-mount', 'mount-to-back-take']));
    expect(ids(v.submissions)).toEqual([]);
    const reaction = v.reactions.find((r) => r.id === 'trap-and-roll-mount-escape')!;
    expect(reaction.reactions).toEqual(byId('trap-and-roll-mount-escape').commonReactions);
    expect(ids(reaction.counters)).toEqual(byId('trap-and-roll-mount-escape').counters);
    expect(ids(v.followUps.find((f) => f.id === 'elbow-knee-mount-escape')!.next)).toEqual(byId('elbow-knee-mount-escape').followUps);
  });

  it('standing: takedowns are yours when attacking and threats when defending', () => {
    expect(ids(view('standing', 'top').transitions)).toContain('double-leg-takedown');
    expect(ids(view('standing', 'bottom').threats)).toContain('double-leg-takedown');
    expect(ids(view('standing', 'bottom').defenses)).not.toContain('double-leg-takedown');
    expect(ids(view('standing', 'bottom').basics)).toContain('sprawl');
  });

  it('offers the counters the records list against what the other side does there', () => {
    const v = view('butterfly-guard', 'top');
    expect(ids(v.answers)).toEqual(expect.arrayContaining(byId('butterfly-sweep').counters!));
  });

  it('groups the open guards', () => {
    expect(ids(view('open-guard', 'bottom').sweeps)).toEqual(expect.arrayContaining(['tripod-sweep', 'single-leg-x-guard']));
  });

  it('carries the user’s state for each technique', () => {
    const v = explorePosition('mount', 'bottom', { rank: adult, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: [
      { techniqueId: 'elbow-knee-mount-escape', state: 'drilling', inGame: true, favourite: false, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, updatedAt: '2026-05-01T10:00:00' },
    ] });
    expect(v.escapes.find((t) => t.id === 'elbow-knee-mount-escape')).toMatchObject({ state: 'drilling', inGame: true });
    expect(v.escapes.find((t) => t.id === 'trap-and-roll-mount-escape')).toMatchObject({ state: 'unseen', inGame: false });
  });
});

describe('where techniques lead', () => {
  it.each([
    ['trap-and-roll-mount-escape', 'closed-guard', 'top'],
    ['elbow-knee-mount-escape', 'closed-guard', 'bottom'],
    ['armbar-escape-bottom', 'closed-guard', 'top'],
    ['back-escape', 'half-guard', 'either'],
    ['scissor-sweep', 'mount', 'top'],
    ['knee-slice-pass', 'side-control', 'top'],
    ['guard-pull', 'closed-guard', 'bottom'],
    ['single-leg-x-guard', 'standing', 'top'],
    ['side-control-underhook-escape', 'turtle', 'bottom'],
    ['guillotine-defense', 'side-control', 'top'],
  ])('%s leads to %s, %s', (id, position, side) => expect(resultOf(byId(id))).toMatchObject({ position, side }));

  it('says nothing for techniques that do not change position', () => {
    for (const id of ['rnc-defense', 'seatbelt-control', 'armbar-from-mount', 'hip-escape', 'mount-position']) expect(resultOf(byId(id)), id).toBeNull();
  });

  it('gives every change of position a side, and a position to open where there is one', () => {
    for (const t of TECHNIQUES) {
      const to = resultOf(t);
      if (!to) continue;
      expect(['top', 'bottom', 'either'], t.id).toContain(to.side);
      if (to.position !== 'front-headlock') expect(to.explore, t.id).toBeTruthy();
    }
  });
});

describe('youth belts', () => {
  it('never shows a youth belt anything the youth gate refuses, from either side', () => {
    for (const belt of ['white', 'grey', 'yellow', 'orange', 'green'] as const) {
      const rank = { system: 'youth' as const, belt };
      const gate = suggestGate(rank, CURRICULUM);
      expect(explorerPositions(rank).map((p) => p.id)).not.toContain('leg-entanglement');
      for (const v of ALL_VIEWS(rank)) {
        for (const x of everyItem(v)) expect(gate(byId(x.id)), `${belt} ${v.position} ${v.side}: ${x.id}`).toBe(true);
        for (const d of v.demoIds) {
          const shown = ALL_DEMOS.find((x) => x.id === d)!.techniqueId;
          if (shown) expect(gate(byId(shown)), `${belt} demo ${d}`).toBe(true);
        }
        expect(v.youthNote).toBeTruthy();
      }
    }
  });
});

describe('the 3D view offered for each side', () => {
  const everySide = () => ALL_VIEWS().map((v) => ({ v, at: `${v.position} ${v.side}` }));
  /** holds whose cue coaches the player on top only */
  const TOP_HOLDS = ['pos-side-control', 'pos-mount', 'pos-back-control'];

  it('knows whom the words on every position hold are for', () => {
    for (const d of POSITION_DEMOS) expect(HOLD_COACHES[d.id]?.length, d.id).toBeGreaterThan(0);
  });

  it('never gives the bottom player the top player’s coaching as the answer', () => {
    for (const { v, at } of everySide()) {
      if (!v.main3d) continue;
      const demo = ALL_DEMOS.find((d) => d.id === v.main3d!.demoId)!;
      if (HOLD_COACHES[demo.id]) expect(HOLD_COACHES[demo.id], at).toContain(v.side);
      if (v.side === 'bottom') expect(TOP_HOLDS, at).not.toContain(demo.id);
      // and neither is the written record it opens
      if (v.main3d.to.startsWith('/learn/t/')) {
        const role = byId(v.main3d.to.split('/')[3]).role;
        const other = v.side === 'top' ? ['bottom', 'defending-back'] : ['top', 'attacking-back'];
        expect(other, at).not.toContain(role);
      }
    }
  });

  it('offers the bottom player’s own movement, names it, or offers nothing', () => {
    expect(view('side-control', 'bottom').main3d).toEqual({ demoId: 'tech-hip-escape', to: '/learn/t/hip-escape', label: 'Hip escape (shrimp) in 3D' });
    expect(view('mount', 'bottom').main3d).toEqual({ demoId: 'tech-mount-escape', to: '/learn/t/elbow-knee-mount-escape', label: 'Elbow-knee mount escape in 3D' });
    expect(view('back-control', 'bottom').main3d).toBeUndefined();
    expect(view('side-control', 'top').main3d).toEqual({ demoId: 'pos-side-control', to: '/learn/t/side-control-position', label: 'See it in 3D' });
    expect(view('closed-guard', 'bottom').main3d?.to).toBe('/learn/t/closed-guard-position');
    // the hold speaks to both, the written record to the guard player: the top player gets the hold alone
    expect(view('closed-guard', 'top').main3d).toEqual({ demoId: 'pos-closed-guard', to: '/lab/d/pos-closed-guard', label: 'See both players in 3D' });
  });

  it('lists every demonstration, your own first, and says when a hold is coached for the other player', () => {
    for (const { v, at } of everySide()) {
      expect(v.demos.map((d) => d.id).sort(), at).toEqual([...v.demoIds].sort());
      for (const d of v.demos) {
        const theirs = !!HOLD_COACHES[d.id] && !HOLD_COACHES[d.id].includes(v.side);
        expect(!!d.note && /for the (top|bottom) player/.test(d.note), `${at} ${d.id}`).toBe(theirs);
        if (theirs) expect(d.to, `${at} ${d.id}`).toBe(`/lab/d/${d.id}`);
      }
      const theirs = v.demos.map((d) => !!HOLD_COACHES[d.id] && !HOLD_COACHES[d.id].includes(v.side));
      expect(theirs, at).toEqual([...theirs].sort((a, b) => Number(a) - Number(b)));
    }
  });
});
