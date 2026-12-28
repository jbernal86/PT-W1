import { describe, expect, it } from 'vitest';
import type { CurriculumItem, CurriculumMark, CurriculumStage, Proficiency } from '../data/types';
import { studyCount, studyItemDone } from './studyPlan';

const item = (id: string, over: Partial<CurriculumItem> = {}): CurriculumItem => ({ id, origin: 'suggested', ...over }) as CurriculumItem;
const stage = {
  id: 'adult:blue:2', items: [
    item('a', { techniqueId: 'scissor-sweep' }), item('b', { techniqueId: 'armbar' }), item('c', { text: 'Explain the frames' }),
    item('rule', { origin: 'official' }), item('legal', { origin: 'legality' }),
  ],
} as unknown as CurriculumStage;
const mark = (itemId: string, done: boolean, over: Partial<CurriculumMark> = {}): CurriculumMark => ({ id: `${stage.id}:${itemId}`, stageId: stage.id, itemId, done, updatedAt: '2025-01-01T10:00:00', ...over }) as CurriculumMark;
const states = (o: Record<string, Proficiency>) => new Map(Object.entries(o).map(([k, state]) => [k, { state }]));

describe('study plan count', () => {
  it('counts every item that can be ticked and leaves out rules', () => {
    expect(studyCount(stage, [], new Map())).toEqual({ done: 0, total: 3 });
  });
  it('counts a technique from drilling up, and a hand tick on a written item', () => {
    expect(studyCount(stage, [mark('c', true)], states({ 'scissor-sweep': 'drilling', armbar: 'introduced' }))).toEqual({ done: 2, total: 3 });
  });
  it('lets your own tick win over the technique state, both ways', () => {
    const s = states({ 'scissor-sweep': 'reliable' });
    expect(studyItemDone(stage.id, stage.items[0], [mark('a', false)], s)).toBe(false);
    expect(studyItemDone(stage.id, stage.items[1], [mark('b', true)], s)).toBe(true);
  });
  it('includes items you added to this stage only', () => {
    const own = mark('c-1', true, { custom: item('c-1', { origin: 'academy', text: 'Two mount escapes' }) });
    const elsewhere = { ...own, id: 'adult:blue:3:c-2', stageId: 'adult:blue:3', itemId: 'c-2' };
    expect(studyCount(stage, [own, elsewhere], new Map())).toEqual({ done: 1, total: 4 });
  });
});
