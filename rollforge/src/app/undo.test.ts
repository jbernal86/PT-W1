import { expect, it } from 'vitest';
import { UNDO_MS, canUndo, forgetAllUndo, forgetUndo, offerUndo, useUndo } from './undo';

it('offers an undo for ten minutes, one per place, until it is used or the data is erased', () => {
  const d = { text: 'Plan deleted', done: 'Plan restored', putBack: async () => {} };
  offerUndo('plan', d, 1000); offerUndo('demo', d, 1000);
  expect(canUndo(useUndo.getState().plan, 1000 + UNDO_MS)).toBe(true);
  expect(canUndo(useUndo.getState().plan, 1001 + UNDO_MS)).toBe(false);
  forgetUndo('plan');
  expect([canUndo(useUndo.getState().plan, 1000), canUndo(useUndo.getState().demo, 1000)]).toEqual([false, true]);
  forgetAllUndo();
  expect(canUndo(useUndo.getState().demo, 1000)).toBe(false);
});
