import { describe, expect, it } from 'vitest';
import { TECHNIQUES, searchTechniques, techniqueById, validateTechniques } from './index';
import { CURRICULUM } from '../curriculum';

describe('technique encyclopedia', () => {
  it('has at least 50 records and passes every structural check', () => {
    expect(TECHNIQUES.length).toBeGreaterThanOrEqual(50);
    expect(validateTechniques()).toEqual([]);
  });

  it('claims no instructor review and cites no unopened sources', () => {
    for (const t of TECHNIQUES) {
      expect(t.reviewStatus, t.id).toBe('draft');
      expect(t.reviewedBy, t.id).toBeUndefined();
      for (const s of t.sources ?? []) expect(s.title, t.id).toBeTruthy();
    }
  });

  it('gives every submission and takedown partner-safety notes', () => {
    for (const t of TECHNIQUES.filter((x) => x.category === 'submission' || x.category === 'takedown')) expect(t.safety?.length ?? 0, t.id).toBeGreaterThan(0);
  });

  it('searches by name, alias and filters', () => {
    expect(searchTechniques({ q: 'scissor' })[0]?.id).toBe('scissor-sweep');
    expect(searchTechniques({ q: 'mata leao' }).some((t) => t.id === 'rear-naked-choke')).toBe(true);
    expect(searchTechniques({ category: 'submission' }).every((t) => t.category === 'submission')).toBe(true);
    expect(searchTechniques({ position: 'mount', category: 'escape' }).length).toBeGreaterThan(0);
    expect(searchTechniques({ q: 'zzzz-not-a-technique' })).toEqual([]);
    expect(searchTechniques({ attire: 'nogi' }).every((t) => t.attire !== 'gi')).toBe(true);
  });

  it('is referenced correctly by the curriculum', () => {
    for (const stage of CURRICULUM) for (const item of stage.items) if (item.techniqueId) expect(techniqueById(item.techniqueId), `${stage.id} → ${item.techniqueId}`).toBeDefined();
  });
});
