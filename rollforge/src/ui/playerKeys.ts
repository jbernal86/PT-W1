// Which key presses belong to the 3D player. Without a rule it takes Space from the list beside it in the library.

/** the part of an element these rules read, so they run without a DOM in the tests */
export interface KeyTarget {
  tagName: string;
  isContentEditable?: boolean;
  closest(selector: string): unknown;
}

const isTyping = (t: KeyTarget) => /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !!t.isContentEditable;

/**
 * The player answers when focus is inside it. On a screen it owns (a technique page, the lab) it also answers while
 * nothing else has focus: on the page itself, or on the title, where focus lands on a new screen. Beside a list (the
 * library on a laptop) the page belongs to the list, so focus has to be in the player.
 */
export function playerHasKeys(target: KeyTarget | null, player: { contains(t: never): boolean; closest(selector: string): unknown }): boolean {
  if (!target) return false;
  if (isTyping(target)) return false;
  if (player.contains(target as never)) return true;
  if (target.closest('.ph-compact')) return true; // the header of the study layout belongs to the player under it
  if (player.closest('.duo-pane')) return false;
  return /^(HTML|BODY|MAIN|H1)$/.test(target.tagName);
}

export type PlayerKey = 'toggle' | 'next-frame' | 'previous-frame' | 'next-step' | 'previous-step' | 'mirror' | 'loop' | 'close';
const KEYS: Record<string, PlayerKey> = {
  ' ': 'toggle', arrowright: 'next-frame', arrowleft: 'previous-frame', ']': 'next-step', '[': 'previous-step', m: 'mirror', r: 'loop', escape: 'close',
};
/** What a key does in the player. "L" is not here: it opens the log on every screen. */
export function playerKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): PlayerKey | undefined {
  return e.ctrlKey || e.metaKey || e.altKey ? undefined : KEYS[e.key.toLowerCase()];
}
