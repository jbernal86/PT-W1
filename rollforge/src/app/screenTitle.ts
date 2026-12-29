// The document title and where keyboard focus goes when the screen changes. Without this a route change is silent: the
// title stays the same and focus is left on the page body, so a screen reader says nothing.
import { useEffect } from 'react';

const SECTION: Record<string, string> = {
  home: 'Home', learn: 'Moves', lab: '3D Lab', train: 'Journal', coach: 'Coach', progress: 'Progress', game: 'Game plans', compete: 'Competition', settings: 'Settings', welcome: 'Set up',
};
const APP = 'ROLLFORGE';

const SUB: Record<string, string> = { '/train/review': 'Review', '/train/quiz': 'Quiz', '/train/notes': 'Notes' };

/** Pages that have a name of their own, beside the section's. The first match counts. */
const PAGES: [RegExp, string][] = [
  [/^\/learn\/t\//, 'Technique'], [/^\/learn\/curriculum/, 'Study plan'], [/^\/learn\/positions\/./, 'Position'], [/^\/learn\/positions/, 'Positions'], [/^\/lab\/editor/, 'Editor'], [/^\/train\/s\//, 'Session'], [/^\/train\/collections\//, 'Collection'],
  [/^\/train\/wrong\/./, 'Problem'], [/^\/train\/wrong/, 'What went wrong'], [/^\/train\/next/, 'Before class'],
  [/^\/progress\/coach/, 'Coach'], [/^\/game\/mine/, 'My game'], [/^\/game\/./, 'Game plan'],
  [/^\/compete\/timer/, 'Round timer'], [/^\/compete\/sim/, 'Simulator'], [/^\/compete\/rules/, 'Rulesets'], [/^\/compete\/t\//, 'Tournament'],
];
/** What a back link to `path` says. Empty for an address that is not a place to go back to (setup, an unknown screen). */
export function placeName(path: string): string {
  if (/^\/?(welcome|$)/.test(path)) return '';
  return SUB[path] ?? PAGES.find(([re]) => re.test(path))?.[1] ?? SECTION[path.split('/')[1]] ?? '';
}

/** "Scissor sweep · Library · ROLLFORGE". The heading is left out while it is not known, or when it only repeats the section. */
export function screenTitle(path: string, heading?: string | null): string {
  const section = SECTION[path.split('/')[1] || 'home'] ?? '';
  // the tabs of Train share one heading: the title says which one is open
  if (SUB[path]) return [SUB[path], section, APP].join(' · ');
  const h = heading?.replace(/\s+/g, ' ').trim() ?? '';
  // Home greets the user by name in its heading: a name does not belong in the browser's history
  const own = section === 'Home' || h.toLowerCase() === section.toLowerCase() ? '' : h;
  return [own, section, APP].filter(Boolean).join(' · ');
}

/** The h1 of the screen being shown. While the next screen loads, React keeps the last one in the page with display: none. */
const shownHeading = (root: ParentNode = document): HTMLElement | null =>
  [...root.querySelectorAll<HTMLElement>('h1')].find((h) => h.getClientRects().length > 0) ?? null;

/** The heading to focus, or null when the user (or an open dialog) already has a place on the screen. */
export function headingToFocus(before: Element | null): HTMLElement | null {
  const main = document.getElementById('main');
  const h1 = main && shownHeading(main);
  if (!h1 || document.querySelector('.sheet')) return null;
  const now = document.activeElement;
  // focus has moved since the route changed (an autofocused field, or the user got there first): leave it alone
  if (now && now !== document.body && now !== before) return null;
  // moving along a row of tabs changes the address too, and the arrow keys have to keep working
  if (now?.getAttribute?.('role') === 'tab') return null;
  return h1;
}

/**
 * On a new path: name the page, and move focus to its h1 without scrolling (App restores the scroll position on Back).
 * The first screen after opening the app keeps the browser's own focus.
 */
let opened = false;
export function useScreenTitle(path: string, ready: boolean) {
  useEffect(() => {
    document.title = screenTitle(path);
    if (!ready) return;
    const first = !opened;
    opened = true;
    const before = document.activeElement;
    const main = document.getElementById('main');
    if (!main) return;
    let focused = first;
    const settle = () => {
      const h1 = shownHeading(main);
      if (!h1) return;
      document.title = screenTitle(path, h1.textContent);
      if (focused) return;
      focused = true;
      const target = headingToFocus(before);
      if (!target) return;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    // screens load on demand and show a placeholder first, so the heading can arrive later than the route
    const seen = new MutationObserver(settle);
    seen.observe(main, { childList: true, subtree: true });
    const raf = requestAnimationFrame(settle);
    return () => { cancelAnimationFrame(raf); seen.disconnect(); };
  }, [path, ready]);
}

/** Skip link: past the tabs and the top bar, to the title of the screen. */
export function skipToContent() {
  const main = document.getElementById('main');
  const target = main && (shownHeading(main) ?? main);
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus();
}
