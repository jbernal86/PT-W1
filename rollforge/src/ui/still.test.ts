import { describe, expect, it } from 'vitest';
import { ALL_DEMOS } from '../demos';
import { isStill } from './still';

describe('isStill', () => {
  it('is true for the position pictures and false for the movements', () => {
    for (const d of ALL_DEMOS) expect(isStill(d), d.id).toBe(d.kind === 'position');
  });
});
