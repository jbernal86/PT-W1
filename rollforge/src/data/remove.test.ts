import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POSITION_DEMOS } from '../demos';
import { TABLES, db } from './db';
import { checklistKey, deleteDemo, deletePlan, deleteTournament, planViewKey, putBack } from './remove';

const T = '2026-06-15T18:30:00';
const everything = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db.table(t).toArray()])));
beforeEach(async () => {
  await Promise.all(TABLES.map((t) => db.table(t).clear()));
  await db.tournaments.bulkPut(['t1', 't2'].map((id) => ({ id, name: id, date: '2026-07-01', rulesetId: 'ibjjf', attire: 'gi' as const, status: 'planned' as const, gamePlanId: 'g1', notes: 'bring tape', createdAt: T }) as never));
  await db.matches.bulkPut([['m1', 't1'], ['m2', 't1'], ['m3', 't2'], ['m4', undefined]].map(([id, tournamentId]) => ({ id, tournamentId, date: T, result: 'win', method: 'points', pointsFor: 2, pointsAgainst: 0, createdAt: T }) as never));
  await db.gamePlans.bulkPut(['g1', 'g2'].map((id) => ({ id, name: id, attire: 'both', nodes: [], edges: [], createdAt: T, updatedAt: T }) as never));
  await db.customDemos.put({ id: 'c1', demo: structuredClone(POSITION_DEMOS[0]), updatedAt: T });
  await db.kv.bulkPut([{ key: checklistKey('t1'), value: { items: [{ id: 'd0', text: 'Pack', done: true }] } }, { key: checklistKey('t2'), value: { items: [] } }, { key: planViewKey('g1'), value: { collapsed: ['n1'] } }]);
});

describe('delete and undo', () => {
  it('takes a tournament with its matches and checklist, and puts all of it back', async () => {
    const before = await everything();
    const removed = await deleteTournament('t1');
    expect((await db.tournaments.toArray()).map((t) => t.id)).toEqual(['t2']);
    expect((await db.matches.toArray()).map((m) => m.id)).toEqual(['m3', 'm4']);
    expect(await db.kv.get(checklistKey('t1'))).toBeUndefined();
    expect(await db.kv.get(checklistKey('t2'))).toBeTruthy();
    await putBack(removed);
    expect(await everything()).toEqual(before);
  });
  it('does the same for a game plan with its view, and for a demo', async () => {
    const before = await everything();
    const plan = await deletePlan('g1'), demo = await deleteDemo('c1');
    expect([await db.gamePlans.count(), await db.customDemos.count(), await db.kv.get(planViewKey('g1'))]).toEqual([1, 0, undefined]);
    await putBack(plan); await putBack(demo);
    expect(await everything()).toEqual(before);
  });
  it('keeps a row that is already there again, and can run twice', async () => {
    const removed = await deleteTournament('t1');
    await db.matches.put({ ...(removed[1].rows[0] as never as object), notes: 'newer' } as never);
    await putBack(removed); await putBack(removed);
    expect(await db.matches.get('m1')).toMatchObject({ notes: 'newer' });
    expect(await db.matches.count()).toBe(4);
  });
  it('changes nothing when one part fails, both ways', async () => {
    const before = await everything();
    const fail = vi.spyOn(db.kv, 'where').mockImplementation(() => { throw new Error('disk'); });
    vi.spyOn(db, 'table').mockImplementation(((name: string) => (name === 'kv' ? db.kv : (db as never as Record<string, unknown>)[name])) as never);
    await expect(deleteTournament('t1')).rejects.toThrow();
    vi.restoreAllMocks(); fail.mockRestore();
    expect(await everything()).toEqual(before);
    const removed = await deleteTournament('t1'), after = await everything();
    vi.spyOn(db.kv, 'bulkPut').mockImplementation(() => { throw new Error('disk'); });
    vi.spyOn(db, 'table').mockImplementation(((name: string) => (name === 'kv' ? db.kv : (db as never as Record<string, unknown>)[name])) as never);
    await expect(putBack(removed)).rejects.toThrow();
    vi.restoreAllMocks();
    expect(await everything()).toEqual(after);
  });
});
