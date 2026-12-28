// Three faults a release review found: ratings nobody gave were saved and averaged, a restore did not mention notes,
// and a focus written in the user's own words was given an unrelated technique as its main button.
import { describe, expect, it } from 'vitest';
import { blankSession } from '../data/actions';
import { TABLES } from '../data/db';
import { DATA_ROWS } from '../ui/RestoreBackup';
import { intensityTrend, feelTrend } from './analytics';
import { techniqueToOpen } from './training';

const session = (day: number, patch: { intensity?: number; feel?: number }) => ({ ...blankSession(), id: `s${day}`, date: `2026-05-0${day}T10:00:00`, ...patch });

describe('ratings', () => {
  it('are not filled in for the user', () => {
    expect([blankSession().intensity, blankSession().feel]).toEqual([0, 0]);
  });

  it('are left out of averages until given', () => {
    const list = [session(1, { intensity: 4, feel: 2 }), session(2, {}), session(3, {})];
    expect(intensityTrend(list)).toMatchObject({ n: 1, mean: 4 });
    expect(feelTrend(list)).toMatchObject({ n: 1, mean: 2 });
  });
});

describe('restore preview', () => {
  it('lists every kind of record a backup replaces', () => {
    const shown = DATA_ROWS.map(([t]) => t as string);
    for (const table of TABLES.filter((t) => t !== 'profile' && t !== 'kv')) expect(shown).toContain(table);
  });
});

describe('a focus with no technique of its own', () => {
  it('gets no technique button', () => {
    expect(techniqueToOpen({ techniques: [] })).toBeUndefined();
  });
});
