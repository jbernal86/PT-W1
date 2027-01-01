import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { defaultProfile } from '../data/db';
import type { CurriculumMark, Profile } from '../data/types';
import { recommend } from '../logic/coach';
import { coachInputOf } from './useCoach';

const NOW = new Date(2026, 11, 27, 18, 0, 0);
const profile: Profile = { ...defaultProfile(), rank: { system: 'adult', belt: 'blue', stripes: 2 }, onboarded: true };
const empty = { sessions: [], progress: [], reviews: [], marks: [], tournaments: [], daysOff: [] };
const mark = (key: string): CurriculumMark => {
  const cut = key.lastIndexOf(':');
  return { id: key, stageId: key.slice(0, cut), itemId: key.slice(cut + 1), done: true, updatedAt: '2026-01-01T00:00:00' };
};

describe('coachInputOf', () => {
  it('knows nothing until every table has been read, so missing data is never treated as an empty journal', () => {
    for (const k of Object.keys(empty)) expect(coachInputOf(profile, { ...empty, [k]: undefined }), k).toBeNull();
    expect(coachInputOf(undefined, empty)).toBeNull();
    expect(coachInputOf(profile, empty)?.sessions).toEqual([]);
  });

  it('counts a tick stored under an old key: the coach does not ask for that study item again', () => {
    const stage = CURRICULUM.find((s) => s.id === 'adult:blue:2')!;
    const moved = stage.items.find((i) => i.id === 's6')!;
    expect(moved.techniqueId).toBe('knee-shield-half-guard');
    // everything else in the stage is done, so the moved item is the one left
    const rest = stage.items.filter((i) => i.id !== 's6').map((i) => mark(`${stage.id}:${i.id}`));
    const asks = (marks: CurriculumMark[]) => recommend(coachInputOf(profile, { ...empty, marks })!, NOW).some((r) => r.techniqueIds?.includes('knee-shield-half-guard'));
    expect(asks(rest)).toBe(true);
    expect(asks([...rest, mark('adult:white:2:s8')])).toBe(false);
  });
});
