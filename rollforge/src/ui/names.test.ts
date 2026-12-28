import { describe, expect, it } from 'vitest';
import { TECHNIQUES } from '../data/techniques';
import { sentenceCase } from './names';
import { withShownNames } from './shownNames';

describe('technique names on screen', () => {
  it('reads in sentence case and keeps proper names', () => {
    expect(sentenceCase('Scissor Sweep')).toBe('Scissor sweep');
    expect(sentenceCase('Side Control to Mount (Knee Slide)')).toBe('Side control to mount (knee slide)');
    expect(sentenceCase('Kimura from Closed Guard')).toBe('Kimura from closed guard');
    expect(sentenceCase('Half Guard Pass (Cross-face and Knee Slide)')).toBe('Half guard pass (cross-face and knee slide)');
    expect(sentenceCase('De La Riva Guard')).toBe('De La Riva guard');
    expect(sentenceCase('Single Leg X Guard Sweep')).toBe('Single leg X guard sweep');
    expect(sentenceCase('X-Guard Sweep')).toBe('X-guard sweep');
    expect(sentenceCase('Ezekiel Choke')).toBe('Ezekiel choke');
    expect(sentenceCase('Americana and kimura defense')).toBe('Americana and kimura defense');
  });
  it('shows names inside a coach or quiz sentence the same way, and leaves the rest alone', () => {
    const t = TECHNIQUES.find((x) => x.name !== sentenceCase(x.name))!;
    expect(withShownNames(`Add a follow-up to ${t.name}: Your Own Name`)).toBe(`Add a follow-up to ${sentenceCase(t.name)}: Your Own Name`);
    for (const x of TECHNIQUES) expect(withShownNames(x.name)).toBe(sentenceCase(x.name));
  });
  it('changes only the case, for every record in the library', () => {
    for (const t of TECHNIQUES) {
      const shown = sentenceCase(t.name);
      expect(shown.toLowerCase()).toBe(t.name.toLowerCase());
      expect(shown.slice(1).replace(/\b(Kimura|Americana|Ezekiel|De|La|Riva|X)\b/g, '')).not.toMatch(/[A-Z]/);
    }
  });
});
