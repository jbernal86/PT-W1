import { describe, expect, it } from 'vitest';
import { playerHasKeys, playerKey, type KeyTarget } from './playerKeys';

const el = (tagName: string, more: Partial<KeyTarget> = {}): KeyTarget => ({ tagName, closest: () => null, ...more });
const inside = el('BUTTON');
const player = (pane: boolean) => ({ contains: (t: unknown) => t === inside, closest: () => (pane ? {} : null) });

describe('keys of the 3D player', () => {
  it('answers when focus is inside it, on every screen', () => {
    expect(playerHasKeys(inside, player(false))).toBe(true);
    expect(playerHasKeys(inside, player(true))).toBe(true);
  });
  it('leaves the list beside it alone: Space on a row, or on the page, scrolls', () => {
    for (const tag of ['BUTTON', 'A', 'BODY', 'H1']) expect(playerHasKeys(el(tag), player(true)), tag).toBe(false);
  });
  it('answers on its own screen while nothing else has focus, and not from another control', () => {
    for (const tag of ['BODY', 'MAIN', 'H1']) expect(playerHasKeys(el(tag), player(false)), tag).toBe(true);
    for (const tag of ['BUTTON', 'A', 'SUMMARY']) expect(playerHasKeys(el(tag), player(false)), tag).toBe(false);
  });
  it('answers from the header of the study layout, which is its own', () => {
    expect(playerHasKeys(el('BUTTON', { closest: (s) => (s === '.ph-compact' ? {} : null) }), player(false))).toBe(true);
  });
  it('never takes keys from a field', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) expect(playerHasKeys(el(tag), player(false)), tag).toBe(false);
    expect(playerHasKeys(el('DIV', { isContentEditable: true }), player(false))).toBe(false);
  });
  it('leaves L to the log, and browser shortcuts to the browser', () => {
    const press = (key: string, more = {}) => playerKey({ key, ctrlKey: false, metaKey: false, altKey: false, ...more });
    expect(press('l')).toBeUndefined();
    expect(press('L')).toBeUndefined();
    expect(press('r')).toBe('loop');
    expect(press('r', { metaKey: true })).toBeUndefined();
    expect(press(' ')).toBe('toggle');
    expect(press('ArrowRight', { altKey: true })).toBeUndefined();
  });
});
