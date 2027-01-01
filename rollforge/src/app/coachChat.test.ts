import { describe, expect, it } from 'vitest';
import { keepChat, keptChat } from './coachChat';
import { forgetAllUndo } from './undo';

describe('coach conversation', () => {
  it('drops a question that has no answer yet', () => {
    keepChat([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }]);
    expect(keptChat().map((t) => t.content)).toEqual(['a', 'b']);
  });
  it('is forgotten when the data is erased or replaced', () => {
    keepChat([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]);
    forgetAllUndo();
    expect(keptChat()).toEqual([]);
  });
});
