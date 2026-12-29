import { afterEach, describe, expect, it, vi } from 'vitest';
import { headingToFocus, placeName, screenTitle } from './screenTitle';

describe('the document title', () => {
  it('names the screen, then the section, then the app', () => {
    expect(screenTitle('/learn/t/scissor-sweep', 'Scissor sweep')).toBe('Scissor sweep · Moves · ROLLFORGE');
    expect(screenTitle('/learn/t/scissor-sweep')).toBe('Moves · ROLLFORGE');
    expect(screenTitle('/train', 'Journal')).toBe('Journal · ROLLFORGE');
    expect(screenTitle('/nowhere', 'Nothing here')).toBe('Nothing here · ROLLFORGE');
  });
  it('says which tab of Train is open', () => {
    expect(screenTitle('/train/review', 'Journal')).toBe('Review · Journal · ROLLFORGE');
  });
  it('keeps the user’s name out of it', () => {
    expect(screenTitle('/home', 'Alex')).toBe('Home · ROLLFORGE');
    expect(screenTitle('/', 'Alex')).toBe('Home · ROLLFORGE');
  });
});

describe('the name on a back link', () => {
  it('is the name of the page it leads to', () => {
    const names = { '/home': 'Home', '/train': 'Journal', '/train/review': 'Review', '/compete': 'Competition', '/compete/timer': 'Round timer', '/learn': 'Moves', '/learn/t/mount': 'Technique', '/learn/curriculum': 'Study plan', '/game': 'Game plans', '/game/gp-1/play': 'Game plan', '/settings/data': 'Settings' };
    for (const [path, name] of Object.entries(names)) expect(placeName(path), path).toBe(name);
  });
  it('is empty for places a user cannot go back to', () => {
    for (const path of ['', '/', '/welcome', '/welcome/2', '/nowhere']) expect(placeName(path), path).toBe('');
  });
});

describe('focus on a new screen', () => {
  const heading = (shown: boolean) => ({ getClientRects: () => (shown ? [{}] : []) }) as unknown as HTMLElement;
  const body = {} as Element, h1 = heading(true);
  const page = (active: unknown, { sheet = null, headings = [h1] }: { sheet?: unknown; headings?: HTMLElement[] } = {}) =>
    vi.stubGlobal('document', { body, activeElement: active, querySelector: () => sheet, getElementById: () => ({ querySelectorAll: () => headings }) });
  afterEach(() => vi.unstubAllGlobals());
  it('goes to the heading when nothing, or the link that was used, has focus', () => {
    const link = {} as Element;
    page(body); expect(headingToFocus(link)).toBe(h1);
    page(link); expect(headingToFocus(link)).toBe(h1);
  });
  it('never leaves an open sheet, a field that took focus meanwhile, or a row of tabs', () => {
    page(body, { sheet: {} }); expect(headingToFocus(null)).toBeNull();
    page({}); expect(headingToFocus(body)).toBeNull();
    const tab = { getAttribute: () => 'tab' } as unknown as Element;
    page(tab); expect(headingToFocus(tab)).toBeNull();
  });
  it('waits for the new heading while the last screen is still in the page, hidden', () => {
    page(body, { headings: [heading(false)] }); expect(headingToFocus(null)).toBeNull();
    page(body, { headings: [heading(false), h1] }); expect(headingToFocus(null)).toBe(h1);
  });
});
