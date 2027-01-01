import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, StaleWriteError, wipeAll } from '../../data/db';
import type { GamePlan } from '../../data/types';
import { DEFAULT_VIEW, saveEditedPlan } from './store';

const T = '2026-06-01T10:00:00';
const plan: GamePlan = { id: 'g1', name: 'Plan', attire: 'both', nodes: [{ id: 'a', kind: 'position', label: 'Closed guard', x: 0, y: 0 }], edges: [], createdAt: T, updatedAt: T };
const withStep = (p: GamePlan, label: string): GamePlan => ({ ...p, nodes: [...p.nodes, { id: label, kind: 'note', label, x: 1, y: 1 }], updatedAt: '2026-06-01T10:00:05' });
const stored = async () => (await db.gamePlans.get('g1'))?.nodes.map((n) => n.label);

beforeEach(async () => { await wipeAll(); await db.gamePlans.put(plan); });

describe('saveEditedPlan: a game plan open in two tabs', () => {
  it('saves one edit after another from the same editor', async () => {
    const first = withStep(plan, 'one');
    await saveEditedPlan(plan, first, DEFAULT_VIEW);
    await saveEditedPlan(first, withStep(first, 'two'), DEFAULT_VIEW);
    expect(await stored()).toEqual(['Closed guard', 'one', 'two']);
  });
  it('refuses to overwrite what another editor saved, even within the same second', async () => {
    await saveEditedPlan(plan, withStep(plan, 'from tab one'), DEFAULT_VIEW);
    await expect(saveEditedPlan(plan, withStep(plan, 'from tab two'), DEFAULT_VIEW)).rejects.toThrow(StaleWriteError);
    expect(await stored()).toEqual(['Closed guard', 'from tab one']);
  });
  it('does not bring back a deleted plan, or its view', async () => {
    await db.gamePlans.delete('g1');
    await expect(saveEditedPlan(plan, withStep(plan, 'late'), DEFAULT_VIEW)).rejects.toThrow(StaleWriteError);
    await expect(saveEditedPlan(plan, null, DEFAULT_VIEW)).rejects.toThrow(StaleWriteError);
    expect(await db.gamePlans.count()).toBe(0);
    expect(await db.kv.count()).toBe(0);
  });
});
