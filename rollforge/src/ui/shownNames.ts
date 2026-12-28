import { TECHNIQUES } from '../data/techniques';
import { sentenceCase } from './names';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let pattern: RegExp | null = null;

/** Coach and quiz sentences quote technique names as they are stored. This shows those names in sentence case like everywhere else. */
export function withShownNames(text: string): string {
  // longest first, so "Guard Pull to Sweep" is not taken for "Guard Pull"
  pattern ??= new RegExp(`(?<![A-Za-z])(?:${TECHNIQUES.map((t) => t.name).filter((n) => n !== sentenceCase(n)).sort((a, b) => b.length - a.length).map(escape).join('|')})(?![A-Za-z])`, 'g');
  return text.replace(pattern, sentenceCase);
}
