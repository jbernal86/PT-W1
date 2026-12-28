// What people really write after class, and what may be recorded from it. The expectations were written from the meaning of the
// sentence, not from the parser. Notation, one entry per thing mentioned:
//   triangle-choke=hit          decided: goes into the proposal
//   triangle-choke=hit x2       with a count
//   ?armbar=got-caught          the word fits several records: the user picks which one
//   ?Scissor Sweep=?            the technique is known, what happened is not: the user picks
//   ~heel hook                  not in the library: shown, stays in the notes
//   #mount=stuck                what happened with a position
import { describe, expect, it } from 'vitest';
import { TECHNIQUES } from '../data/techniques';
import type { Technique } from '../data/types';
import { parseLog } from './voiceParse';

// The library grows; these sentences must keep meaning the same thing, so names added later do not change this table.
const IDS = ('hip-escape technical-stand-up sprawl closed-guard-position half-guard-position side-control-position mount-position back-control-position turtle-position trap-and-roll-mount-escape elbow-knee-mount-escape '
  + 'side-control-guard-recovery side-control-underhook-escape back-escape armbar-defense-stack triangle-defense-posture rnc-defense guillotine-defense knee-shield-half-guard double-leg-takedown single-leg-takedown osoto-gari guard-pull '
  + 'collar-drag scissor-sweep hip-bump-sweep flower-sweep butterfly-sweep half-guard-underhook-sweep tripod-sweep knee-slice-pass toreando-pass double-under-pass over-under-pass leg-drag-pass mount-to-back-take back-take-from-turtle '
  + 'arm-drag-to-back rear-naked-choke cross-collar-choke-closed-guard cross-collar-choke-from-mount armbar-from-closed-guard armbar-from-mount triangle-choke kimura-from-closed-guard kimura-from-side-control americana-from-mount '
  + 'guillotine-choke arm-triangle-choke ezekiel-choke bow-and-arrow-choke omoplata straight-ankle-lock').split(' ');
const LIB = IDS.map((id) => TECHNIQUES.find((t) => t.id === id)).filter((t): t is Technique => !!t);

function read(text: string): string[] {
  const r = parseLog(text, LIB);
  const n = (c?: number) => (c && c > 1 ? ` x${c}` : '');
  return [
    ...(r.patch.techniques ?? []).map((t) => `${t.techniqueId}=${t.outcome}${n(t.count)}`),
    ...r.pending.map((p) => `?${p.text}=${p.outcome ?? '?'}${n(p.count)}`),
    ...r.unknown.map((u) => `~${u}`),
    ...(r.patch.positionOutcomes ?? []).map((p) => `#${p.position}=${p.outcome}${n(p.count)}`),
  ].sort();
}

const TABLE: Record<string, [string, string][]> = {
  'the sentences from the audit': [
    ['90 minutes no-gi, 5 rounds, drilled knee slice pass, got caught in a triangle.', 'knee-slice-pass=drilled; triangle-choke=got-caught'],
    ['I got smashed under side control and tapped to an armbar.', '#side-control=stuck; ?armbar=got-caught'],
    ['Got stuck in mount all night.', '#mount=stuck'],
    ['Tapped to an armbar twice and a kimura.', '?armbar=got-caught x2; ?kimura=got-caught'],
    ['Could not hit the scissor sweep at all.', 'scissor-sweep=attempted'],
    ['My partner hit a scissor sweep on me.', 'scissor-sweep=got-caught'],
    ['Got my guard passed with the knee slice pass.', 'knee-slice-pass=got-caught'],
    ['Failed the triangle choke three times.', 'triangle-choke=attempted x3'],
    ['He got the rear naked choke on me.', 'rear-naked-choke=got-caught'],
    ['Tapped to a triangle.', 'triangle-choke=got-caught'],
    ['Hit a triangle on a blue belt.', 'triangle-choke=hit'],
    ['Escaped mount with the elbow escape.', '#mount=escaped; elbow-knee-mount-escape=hit'],
    ['Worked half guard, got flattened every time.', '#half-guard=stuck; half-guard-position=drilled'],
    ['Got caught in a guillotine.', 'guillotine-choke=got-caught'],
    ['Trained at my gym, worked on armbar from mount', 'armbar-from-mount=drilled'],
    ['Tapped to a heel hook', '~heel hook'],
    ['Got passed over and over, stuck under side control.', '#side-control=stuck'],
  ],
  'plain success': [
    ['Hit the scissor sweep twice.', 'scissor-sweep=hit x2'],
    ['I landed a guillotine in the last round', 'guillotine-choke=hit'],
    ['Finally got the hip bump sweep!', 'hip-bump-sweep=hit'],
    ['Submitted a purple belt with a bow and arrow choke.', 'bow-and-arrow-choke=hit'],
    ['Tapped him with an ezekiel', 'ezekiel-choke=hit'],
    ['Caught two white belts with the omoplata', 'omoplata=hit'],
    ['Caught him in a rear naked choke.', 'rear-naked-choke=hit'],
    ['Passed with the toreando.', 'toreando-pass=hit'],
    ['Passed his guard with a knee cut', 'knee-slice-pass=hit'],
    ['Got him to tap with an arm triangle.', 'arm-triangle-choke=hit'],
    ['He tapped to my triangle.', 'triangle-choke=hit'],
    ['Knee slice worked twice', 'knee-slice-pass=hit x2'],
    ['Went for the triangle and got it.', 'triangle-choke=hit'],
    ['Drilled the triangle choke, hit it live later', 'triangle-choke=hit'],
    ['Hit a clean double leg and a collar drag', 'collar-drag=hit; double-leg-takedown=hit'],
    ['Shot a single and finished it', 'single-leg-takedown=hit'],
    ['Won by rear naked choke', 'rear-naked-choke=hit'],
    ['Swept him with a flower sweep, then hit the armbar from mount.', 'armbar-from-mount=hit; flower-sweep=hit'],
    ['Triangled a blue belt.', 'triangle-choke=hit'],
    ['Hit an armbar.', '?armbar=hit'],
    ['Got a kimura from side control', 'kimura-from-side-control=hit'],
    ['Finished the armbar from the mount', 'armbar-from-mount=hit'],
  ],
  'did not work': [
    ['Tried the omoplata but he escaped.', 'omoplata=attempted'],
    ["Couldn't finish the triangle.", 'triangle-choke=attempted'],
    ["couldnt get the knee slice to work", 'knee-slice-pass=attempted'],
    ['Almost got the guillotine.', 'guillotine-choke=attempted'],
    ['Nearly finished a rear naked choke', 'rear-naked-choke=attempted'],
    ['Never got the hip bump sweep', 'hip-bump-sweep=attempted'],
    ['My triangle kept getting stuffed', 'triangle-choke=attempted'],
    ['Scissor sweep failed every time.', 'scissor-sweep=attempted'],
    ['The knee slice did not work', 'knee-slice-pass=attempted'],
    ['Went for an armbar from closed guard and missed', 'armbar-from-closed-guard=attempted'],
    ['Attempted a guillotine twice', 'guillotine-choke=attempted x2'],
    ['He defended my triangle', 'triangle-choke=attempted'],
    ['She blocked the scissor sweep', 'scissor-sweep=attempted'],
    ['Lost the triangle again', 'triangle-choke=attempted'],
    ['Failed to hit the toreando pass', 'toreando-pass=attempted'],
    ['Was unable to finish the omoplata', 'omoplata=attempted'],
    ['No luck with the flower sweep', 'flower-sweep=attempted'],
    ['Hit a triangle but he escaped', 'triangle-choke=attempted'],
    ['Came close with a bow and arrow', 'bow-and-arrow-choke=attempted'],
    ['Struggled to finish the guillotine', 'guillotine-choke=attempted'],
  ],
  'it happened to me': [
    ['I tapped to a kimura from side control', 'kimura-from-side-control=got-caught'],
    ['Got tapped with a guillotine', 'guillotine-choke=got-caught'],
    ['Caught by an armbar again', '?armbar=got-caught'],
    ['She caught me in a triangle', 'triangle-choke=got-caught'],
    ['A purple belt hit an omoplata on me', 'omoplata=got-caught'],
    ['Mike tapped me with an ezekiel', 'ezekiel-choke=got-caught'],
    ['Got swept with a butterfly sweep', 'butterfly-sweep=got-caught'],
    ['He passed my guard with a leg drag', 'leg-drag-pass=got-caught'],
    ['Submitted by bow and arrow', 'bow-and-arrow-choke=got-caught'],
    ['Got armbarred twice', '?armbar=got-caught x2'],
    ['He triangled me', 'triangle-choke=got-caught'],
    ['Had to tap to an ankle lock', 'straight-ankle-lock=got-caught'],
    ['Lost to a rear naked choke', 'rear-naked-choke=got-caught'],
    ['Kept getting caught in the guillotine', 'guillotine-choke=got-caught'],
    ['Walked into a triangle', 'triangle-choke=got-caught'],
    ['Tapped twice to the rear naked choke.', 'rear-naked-choke=got-caught x2'],
    ['The guillotine got me again', 'guillotine-choke=got-caught'],
    ['My partner swept me with the scissor sweep', 'scissor-sweep=got-caught'],
    ['Stuck in a triangle for a minute', 'triangle-choke=got-caught'],
    ['He went for a triangle and I tapped', 'triangle-choke=got-caught'],
    ['Got scissor swept twice', 'scissor-sweep=got-caught x2'],
    ['Got knee sliced', 'knee-slice-pass=got-caught'],
    ['He took my back and finished the rear naked choke', 'rear-naked-choke=got-caught'],
    ['Rolled with Sam, he hit two triangles', 'triangle-choke=got-caught x2'],
  ],
  'defended or escaped': [
    ['Defended the rear naked choke', 'rear-naked-choke=defended'],
    ['Got out of a triangle', 'triangle-choke=defended'],
    ['Survived a guillotine', 'guillotine-choke=defended'],
    ['Got caught in a triangle but escaped', 'triangle-choke=defended'],
    ['He almost caught me with an omoplata', 'omoplata=defended'],
    ['Almost got caught in a guillotine', 'guillotine-choke=defended'],
    ['Escaped from side control', '#side-control=escaped'],
    ['Got out of mount three times', '#mount=escaped x3'],
    ['Escaped side control with the underhook escape', '#side-control=escaped; side-control-underhook-escape=hit'],
    ['He went for a guillotine and I defended', 'guillotine-choke=defended'],
    ['Stuffed a double leg takedown', 'double-leg-takedown=defended'],
  ],
  'stuck in positions': [
    ['Could not get out of side control', '#side-control=stuck'],
    ["Couldn't escape mount", '#mount=stuck'],
    ['Spent the whole round under side control', '#side-control=stuck'],
    ['Pinned in mount and side control', '#mount=stuck; #side-control=stuck'],
    ['Flattened out in half guard', '#half-guard=stuck'],
    ['She held me in side control all round', '#side-control=stuck'],
    ['Stuck in mount but escaped once', '#mount=escaped; #mount=stuck'],
    ['Trapped on the bottom of side control again', '#side-control=stuck'],
    ['Got mounted a lot and could not get out', '#mount=stuck'],
    ['Got stuck under knee on belly', '#knee-on-belly=stuck'],
    ['Had him stuck in mount', ''],
    ["Didn't get stuck in side control today", ''],
  ],
  'practice and class': [
    ['Drilled hip bump sweep and scissor sweep.', 'hip-bump-sweep=drilled; scissor-sweep=drilled'],
    ['We learned the toreando pass today', 'toreando-pass=learned'],
    ['Coach showed us the arm drag', 'arm-drag-to-back=learned'],
    ['Worked on finishing the triangle', 'triangle-choke=drilled'],
    ['Repped the technical stand-up', 'technical-stand-up=drilled'],
    ['Drilled knee slice, toreando and leg drag', 'knee-slice-pass=drilled; leg-drag-pass=drilled; toreando-pass=drilled'],
    ['Drilled armbars', '?armbar=drilled'],
    ['Drilled closed guard armbars', 'armbar-from-closed-guard=drilled'],
    ['Practiced osoto gari', 'osoto-gari=drilled'],
    ['Learned how to finish the bow and arrow', 'bow-and-arrow-choke=learned'],
  ],
  'plans, questions and things that are not evidence': [
    ['Need to work on my triangle', '?Triangle Choke=?'],
    ['Next time hit the scissor sweep', '?Scissor Sweep=?'],
    ['I want to learn the omoplata', '?Omoplata=?'],
    ['Should have gone for the guillotine', '?Guillotine Choke=?'],
    ['How do I finish the triangle?', '?Triangle Choke=?'],
    ['No triangles today', '?Triangle Choke=?'],
    ["Didn't drill the scissor sweep", '?Scissor Sweep=?'],
    ['Picked up the kids and made dinner', ''],
    ['Got back to training after a long break, my back hurts', ''],
    ['Rolled every single round', ''],
  ],
  'unclear, so the user decides': [
    ['Triangle choke and scissor sweep today', '?Scissor Sweep=?; ?Triangle Choke=?'],
    ['Got a better feel for the triangle', '?Triangle Choke=?'],
    ['Struggled with the omoplata', '?Omoplata=?'],
    ['Mike hit a scissor sweep', '?Scissor Sweep=?'],
    ['He tried a guillotine', '?Guillotine Choke=?'],
    ['Hit a triangle, later got caught in a triangle', '?Triangle Choke=?'],
    ['Hit an americana', '?americana=hit'],
    ['Someone hit the flower sweep and it was cool', '?Flower Sweep=?'],
    ['Saw a guy hit an omoplata', '?Omoplata=?'],
    ['I let him get the triangle', '?Triangle Choke=?'],
    ['Landed zero triangles', '?Triangle Choke=?'],
    ['Tapped three times, all armbars', '?armbar=?'],
    ['Collar choke from closed guard worked', 'cross-collar-choke-closed-guard=hit'],
  ],
  'slang, spelling and names we do not have': [
    ['got the rnc', 'rear-naked-choke=hit'],
    ['tapped to a guilotine', 'guillotine-choke=got-caught'],
    ['hit a traingle', 'triangle-choke=hit'],
    ['caught in a kimora', '?kimura=got-caught'],
    ['drilled arm bars', '?armbar=drilled'],
    ['got subbed by an omaplata', 'omoplata=got-caught'],
    ['Drilled de la riva sweeps and berimbolo', '~berimbolo; ~de la riva sweep'],
    ['Tapped to a buggy choke', '~buggy choke'],
    ['Hit an americana from side control', '~americana from side control'],
    ['Watched a video by an American coach', ''],
  ],
  'several things in one entry': [
    ['Drilled the scissor sweep, could not hit it live, and got caught in a rear naked choke.', 'rear-naked-choke=got-caught; scissor-sweep=attempted'],
    ['Hit the scissor sweep, got stuck in side control, tapped to a kimura', '#side-control=stuck; ?kimura=got-caught; scissor-sweep=hit'],
    ['Went for a triangle but got my guard passed with a knee slice', 'knee-slice-pass=got-caught; triangle-choke=attempted'],
    ['He swept me with a hip bump sweep and I hit a triangle', 'hip-bump-sweep=got-caught; triangle-choke=hit'],
    ['Wanted to hit the omoplata but got caught in a guillotine', '?Omoplata=?; guillotine-choke=got-caught'],
    ['Learned the collar drag. Hit a double leg takedown. Tapped to an arm triangle.', 'arm-triangle-choke=got-caught; collar-drag=learned; double-leg-takedown=hit'],
    ['Escaped mount twice, but stuck in side control and tapped to an ezekiel', '#mount=escaped x2; #side-control=stuck; ezekiel-choke=got-caught'],
    ['Drilled toreando\nHit knee slice pass\nGot caught in triangle', 'knee-slice-pass=hit; toreando-pass=drilled; triangle-choke=got-caught'],
  ],
};

describe('parseLog on real sentences', () => {
  it('has a table of at least 80 different sentences over the whole reference library', () => {
    expect(LIB.length).toBe(IDS.length);
    const all = Object.values(TABLE).flat().map(([s]) => s);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(80);
  });

  for (const [group, rows] of Object.entries(TABLE)) {
    describe(group, () => {
      it.each(rows)('%s', (sentence, expected) => {
        expect(read(sentence)).toEqual(expected ? expected.split('; ').sort() : []);
      });
    });
  }
});
