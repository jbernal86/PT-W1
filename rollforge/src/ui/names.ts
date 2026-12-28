// Technique names are written in two styles in the records ("Scissor Sweep", "Collar drag"). On screen they all read in
// sentence case. Only the display changes: ids, search and the stored records keep the names as they are.

/** Words that keep their capital anywhere in a name: people, places and the letter grips. */
const PROPER = new Set(['kimura', 'americana', 'ezekiel', 'de', 'la', 'riva', 'x']);

/** "Side Control to Mount (Knee Slide)" → "Side control to mount (knee slide)". For library records, not for names the user typed. */
export function sentenceCase(name: string): string {
  let first = true;
  return name.replace(/[A-Za-z]+/g, (word) => {
    const keep = first || PROPER.has(word.toLowerCase());
    first = false;
    return keep ? word : word.toLowerCase();
  });
}
