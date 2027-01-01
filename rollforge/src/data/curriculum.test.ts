import { describe, expect, it } from 'vitest';
import {
  CURRICULUM, MOVED_ITEMS, OFFICIAL_NOTES, PROMOTION_DISCLAIMER, RETIRED_ITEMS, YOUTH_DISCLAIMER, nextStage, stageFor, stageId, withMovedMarks,
} from './curriculum';
import { GRADUATION } from './rulesets';
import type { CurriculumMark, CurriculumStage, Rank } from './types';

// The source of truth for technique ids. Deliberately not imported from src/data/techniques, so
// this test does not depend on the encyclopedia being complete.
const TECHNIQUE_IDS = new Set([
  'hip-escape', 'bridge-upa-movement', 'technical-stand-up', 'back-breakfall', 'side-breakfall', 'forward-roll', 'sprawl',
  'closed-guard-position', 'half-guard-position', 'side-control-position', 'north-south-position', 'knee-on-belly-position',
  'mount-position', 'back-control-position', 'turtle-position',
  'trap-and-roll-mount-escape', 'elbow-knee-mount-escape', 'side-control-guard-recovery', 'side-control-underhook-escape',
  'back-escape', 'knee-on-belly-escape',
  'posture-in-closed-guard', 'armbar-defense-stack', 'triangle-defense-posture', 'rnc-defense', 'guillotine-defense',
  'guard-recovery-frames', 'knee-shield-half-guard',
  'double-leg-takedown', 'single-leg-takedown', 'osoto-gari', 'o-goshi', 'guard-pull', 'snap-down', 'collar-drag',
  'scissor-sweep', 'hip-bump-sweep', 'flower-sweep', 'butterfly-sweep', 'half-guard-underhook-sweep', 'tripod-sweep',
  'closed-guard-opening-standing', 'knee-slice-pass', 'toreando-pass', 'double-under-pass', 'over-under-pass', 'leg-drag-pass',
  'side-control-to-mount', 'knee-on-belly-from-side-control', 'mount-to-back-take', 'back-take-from-turtle', 'arm-drag-to-back',
  'cross-face-and-underhook', 'seatbelt-control', 'collar-sleeve-grips',
  'rear-naked-choke', 'cross-collar-choke-closed-guard', 'cross-collar-choke-from-mount', 'armbar-from-closed-guard',
  'armbar-from-mount', 'triangle-choke', 'kimura-from-closed-guard', 'kimura-from-side-control', 'americana-from-mount',
  'guillotine-choke', 'arm-triangle-choke', 'ezekiel-choke', 'bow-and-arrow-choke', 'omoplata', 'straight-ankle-lock', 'kneebar',
  // batch 3
  'headlock-escape', 'standing-base-and-grips', 'closed-guard-opening-kneeling', 'open-guard-basics', 'shoulder-lock-defense',
  'turtle-escape', 'americana-from-side-control', 'armbar-escape-bottom', 'north-south-escape', 'double-ankle-sweep', 'half-guard-pass',
  // batch 4
  'de-la-riva-guard', 'spider-guard', 'lasso-guard', 'single-leg-x-guard', 'x-guard-sweep', 'half-guard-back-take',
  'body-lock-pass', 'north-south-choke', 'straight-ankle-lock-escape', 'leg-entanglement-escape', 'toe-hold', 'bicep-slicer',
  'calf-slicer', 'heel-hook-awareness',
  // batch 5
  'ankle-pick', 'body-lock-takedown', 'ouchi-gari', 'duck-under', 'seoi-nage', 'uchi-mata', 'harai-goshi',
  'deashi-harai', 'firemans-carry', 'tomoe-nage', 'sumi-gaeshi', 'front-headlock-position', 'front-headlock-go-behind',
  'front-headlock-escape', 'darce-choke', 'anaconda-choke', 'darce-choke-defense', 'von-flue-choke', 'clock-choke',
  'granby-roll', 'sit-out', 'lumberjack-sweep', 'omoplata-sweep', 'omoplata-defense', 'loop-choke', 'wrist-lock',
  'hitchhiker-escape', 'stack-pass', 'x-pass', 'smash-pass', 'leg-weave-pass', 'backstep-pass', 'hip-switch-pass',
  'headquarters-position', 'deep-half-guard-pass', 'deep-half-guard', 'waiter-sweep', 'half-butterfly-sweep',
  'butterfly-guard-position', 'reverse-de-la-riva-guard', 'x-guard-position', 'de-la-riva-sweep', 'berimbolo',
  'single-leg-x-sweep', 'balloon-sweep', 'k-guard', 'fifty-fifty-guard', 'lapel-guard', 'kesa-gatame',
  'baseball-bat-choke', 'armbar-from-side-control', 'triangle-from-side-control', 'buggy-choke', 'high-mount',
  'technical-mount', 's-mount', 'mounted-triangle', 'body-triangle', 'crucifix', 'crucifix-escape',
  'bow-and-arrow-escape', 'backdoor-escape', 'toe-hold-defense', 'leg-pummeling', 'standing-guillotine-defense',
  'knee-on-belly-collar-choke',
]);

/** Submissions (and their defences) that the research lists as restricted in children's divisions. */
const RESTRICTED_FOR_YOUTH = [
  'ezekiel-choke', 'guillotine-choke', 'guillotine-defense', 'omoplata', 'triangle-choke', 'triangle-defense-posture',
  'arm-triangle-choke', 'straight-ankle-lock', 'kneebar', 'toe-hold', 'bicep-slicer', 'calf-slicer', 'heel-hook-awareness',
];

const adult = (belt: Rank['belt'], stripes = 0): Rank => ({ system: 'adult', belt, stripes });
const youth = (belt: Rank['belt'], stripes = 0): Rank => ({ system: 'youth', belt, stripes });

const stagesOf = (system: CurriculumStage['system'], belt?: string): CurriculumStage[] =>
  CURRICULUM.filter((stage) => stage.system === system && (belt === undefined || stage.belt === belt));
const techniqueIdsOf = (stage: CurriculumStage): string[] =>
  stage.items.flatMap((item) => (item.techniqueId ? [item.techniqueId] : []));

describe('curriculum structure', () => {
  it('gives every stage a unique id in the documented format', () => {
    const ids = CURRICULUM.map((stage) => stage.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const stage of CURRICULUM) {
      expect(stage.id).toBe(`${stage.system}:${stage.belt}:${stage.stripe}`);
    }
  });

  it('has five stages per colored adult belt, in stripe order, and one black belt stage', () => {
    for (const belt of ['white', 'blue', 'purple', 'brown']) {
      expect(stagesOf('adult', belt).map((stage) => stage.stripe)).toEqual([0, 1, 2, 3, 4]);
    }
    expect(stagesOf('adult', 'black').map((stage) => stage.id)).toEqual(['adult:black:0']);
  });

  it('has one youth stage per IBJJF belt group', () => {
    expect(stagesOf('youth').map((stage) => stage.id)).toEqual([
      'youth:white:0', 'youth:grey:0', 'youth:yellow:0', 'youth:orange:0', 'youth:green:0',
    ]);
  });

  it('gives every stage a title, a theme and three to five focus points', () => {
    for (const stage of CURRICULUM) {
      expect(stage.title.trim(), stage.id).not.toBe('');
      expect(stage.theme.trim(), stage.id).not.toBe('');
      expect(stage.focus.length, stage.id).toBeGreaterThanOrEqual(3);
      expect(stage.focus.length, stage.id).toBeLessThanOrEqual(5);
    }
  });
});

describe('curriculum items', () => {
  it('keeps item ids unique within each stage', () => {
    for (const stage of CURRICULUM) {
      const ids = stage.items.map((item) => item.id);
      expect(new Set(ids).size, stage.id).toBe(ids.length);
    }
  });

  it('references only technique ids that exist', () => {
    for (const stage of CURRICULUM) {
      for (const id of techniqueIdsOf(stage)) {
        expect(TECHNIQUE_IDS.has(id), `${stage.id} references unknown technique "${id}"`).toBe(true);
      }
    }
  });

  it('makes every item either a technique or a text milestone, never both and never neither', () => {
    for (const stage of CURRICULUM) {
      for (const item of stage.items) {
        const hasTechnique = Boolean(item.techniqueId);
        const hasText = Boolean(item.text?.trim());
        expect(hasTechnique !== hasText, `${stage.id}:${item.id}`).toBe(true);
      }
    }
  });

  it('cites a source for every official and legality item, and writes them as text', () => {
    for (const stage of CURRICULUM) {
      for (const item of stage.items) {
        if (item.origin !== 'official' && item.origin !== 'legality') continue;
        expect(item.source?.trim(), `${stage.id}:${item.id}`).toBeTruthy();
        expect(item.text?.trim(), `${stage.id}:${item.id}`).toBeTruthy();
        expect(item.techniqueId, `${stage.id}:${item.id}`).toBeUndefined();
      }
    }
  });

  it('uses only the origins this module owns', () => {
    const origins = new Set(CURRICULUM.flatMap((stage) => stage.items.map((item) => item.origin)));
    expect([...origins].sort()).toEqual(['legality', 'official', 'suggested']);
  });

  it('carries six to nine suggested techniques on each white belt stage, with no repeats across them', () => {
    const seen: string[] = [];
    for (const stage of stagesOf('adult', 'white')) {
      const ids = techniqueIdsOf(stage);
      expect(ids.length, stage.id).toBeGreaterThanOrEqual(6);
      expect(ids.length, stage.id).toBeLessThanOrEqual(9);
      seen.push(...ids);
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBeGreaterThanOrEqual(40);
  });

  it('keeps leg locks that IBJJF bars at white belt out of the white belt stages', () => {
    const white = stagesOf('adult', 'white').flatMap(techniqueIdsOf);
    expect(white).not.toContain('straight-ankle-lock');
    expect(white).not.toContain('kneebar');
    const whiteLegality = stagesOf('adult', 'white').flatMap((stage) => stage.items.filter((item) => item.origin === 'legality'));
    expect(whiteLegality.some((item) => /straight foot lock/i.test(item.text ?? ''))).toBe(true);
  });

  it('uses every technique in the encyclopedia list somewhere in the adult curriculum', () => {
    const used = new Set(stagesOf('adult').flatMap(techniqueIdsOf));
    expect([...TECHNIQUE_IDS].filter((id) => !used.has(id))).toEqual([]);
  });
});

describe('youth stages', () => {
  it('contain no technique the research lists as restricted for children', () => {
    for (const stage of stagesOf('youth')) {
      for (const id of techniqueIdsOf(stage)) {
        expect(RESTRICTED_FOR_YOUTH, `${stage.id} suggests ${id}`).not.toContain(id);
      }
    }
  });

  it('say that the coach decides, cite youth legality, and never show adult time-in-grade minimums', () => {
    expect(YOUTH_DISCLAIMER).toMatch(/coach/i);
    for (const stage of stagesOf('youth')) {
      expect(stage.focus.some((line) => /coach/i.test(line)), stage.id).toBe(true);
      expect(stage.items.some((item) => item.origin === 'legality'), stage.id).toBe(true);
      for (const item of stage.items) {
        expect(item.text ?? '', `${stage.id}:${item.id}`).not.toMatch(/minimum time at (blue|purple|brown) belt/i);
      }
    }
  });
});

describe('official facts agree with the graduation data', () => {
  const officialText = (belt: string): string =>
    stagesOf('adult', belt)[0].items.filter((item) => item.origin === 'official').map((item) => item.text).join(' ');
  const months = (belt: string): number | null | undefined =>
    GRADUATION.adult.find((entry) => entry.belt === belt)?.minTimeMonths;
  const minAge = (belt: string): number | null | undefined => GRADUATION.adult.find((entry) => entry.belt === belt)?.minAge;

  it('states the IBJJF minimum times the data holds', () => {
    expect(months('White')).toBe(0);
    expect(officialText('white')).toMatch(/no minimum time at white belt/i);
    expect(months('Blue')).toBe(24);
    expect(officialText('blue')).toMatch(/blue belt before purple belt: 2 years/);
    expect(months('Purple')).toBe(18);
    expect(officialText('purple')).toMatch(/purple belt before brown belt: 1 year and a half/);
    expect(months('Brown')).toBe(12);
    expect(officialText('brown')).toMatch(/brown belt before black belt: 1 year\b/);
  });

  it('states the IBJJF minimum ages the data holds', () => {
    expect(minAge('Blue')).toBe(16);
    expect(officialText('white')).toMatch(/minimum age for blue belt: 16/);
    expect(minAge('Purple')).toBe(16);
    expect(officialText('blue')).toMatch(/minimum age for purple belt: 16/);
    expect(minAge('Brown')).toBe(18);
    expect(officialText('purple')).toMatch(/minimum age for brown belt: 18/);
    expect(minAge('Black')).toBe(19);
    expect(officialText('brown')).toMatch(/19 for everyone else/);
  });

  it('states the black belt degree waits the data holds', () => {
    const waits = GRADUATION.blackBeltDegrees.slice(0, 7).map((degree) => degree.minYearsAtPrevious);
    expect(waits).toEqual([3, 3, 3, 5, 5, 5, 7]);
    expect(officialText('black')).toMatch(/1st, 2nd and 3rd degree after 3 years each; 4th, 5th and 6th after 5 years each/);
  });

  it('gives every general official note a source', () => {
    expect(new Set(OFFICIAL_NOTES.map((note) => note.id)).size).toBe(OFFICIAL_NOTES.length);
    for (const note of OFFICIAL_NOTES) expect(note.source.trim(), note.id).not.toBe('');
  });
});

describe('promotion wording', () => {
  it('says that only the instructor promotes', () => {
    expect(PROMOTION_DISCLAIMER).toMatch(/only by your instructor/);
    expect(PROMOTION_DISCLAIMER).toMatch(/study guide/);
  });

  it('never tells the reader that an item or stage earns a rank', () => {
    const earnsRank = /\b(earns?|qualif\w*|ready for|eligible for|required for|requirements? for)\b[^.]*\b(belt|stripe|promotion)/i;
    for (const stage of CURRICULUM) {
      const suggested = stage.items.filter((item) => item.origin === 'suggested').map((item) => item.text ?? '');
      for (const line of [stage.title, stage.theme, ...stage.focus, ...suggested]) {
        expect(line, stage.id).not.toMatch(earnsRank);
      }
    }
  });
});

describe('stageId, stageFor and nextStage', () => {
  it('builds ids from belt and stripes held', () => {
    expect(stageId(adult('white', 0))).toBe('adult:white:0');
    expect(stageId(adult('purple', 3))).toBe('adult:purple:3');
    expect(stageId(youth('grey-black', 2))).toBe('youth:grey:0');
  });

  it('finds the stage for a rank', () => {
    expect(stageFor(adult('white', 0))?.id).toBe('adult:white:0');
    expect(stageFor(adult('brown', 4))?.id).toBe('adult:brown:4');
    expect(stageFor(youth('yellow-white'))?.id).toBe('youth:yellow:0');
    expect(stageFor(youth('white'))?.system).toBe('youth');
  });

  it('clamps stripes that are out of range', () => {
    expect(stageFor(adult('blue', 7))?.id).toBe('adult:blue:4');
    expect(stageFor(adult('blue', -1))?.id).toBe('adult:blue:0');
    expect(stageFor(adult('blue', Number.NaN))?.id).toBe('adult:blue:0');
  });

  it('uses the single black belt stage whatever the degree', () => {
    expect(stageFor({ system: 'adult', belt: 'black', stripes: 0, degree: 3 })?.id).toBe('adult:black:0');
    expect(stageFor(adult('black', 4))?.id).toBe('adult:black:0');
  });

  it('returns null for a belt that does not exist in the system', () => {
    expect(stageFor(adult('grey'))).toBeNull();
    expect(stageFor(youth('blue'))).toBeNull();
    expect(nextStage(adult('grey'))).toBeNull();
  });

  it('moves through the stripes and across belts', () => {
    expect(nextStage(adult('white', 0))?.id).toBe('adult:white:1');
    expect(nextStage(adult('white', 4))?.id).toBe('adult:blue:0');
    expect(nextStage(adult('blue', 4))?.id).toBe('adult:purple:0');
    expect(nextStage(adult('purple', 4))?.id).toBe('adult:brown:0');
    expect(nextStage(adult('brown', 4))?.id).toBe('adult:black:0');
  });

  it('ends at black belt and at the youth green group, without crossing systems', () => {
    expect(nextStage(adult('black'))).toBeNull();
    expect(nextStage(youth('white'))?.id).toBe('youth:grey:0');
    expect(nextStage(youth('orange-black'))?.id).toBe('youth:green:0');
    expect(nextStage(youth('green-black'))).toBeNull();
  });
});

describe('youth safety', () => {
  it('has no standing throw, and gates throws to the coach in words', () => {
    const youthIds = stagesOf('youth').flatMap(techniqueIdsOf);
    for (const id of ['osoto-gari', 'o-goshi']) expect(youthIds).not.toContain(id);
    const orange = stagesOf('youth', 'orange')[0];
    expect(orange.items.some((item) => /throws only when your coach/i.test(item.text ?? ''))).toBe(true);
  });

  it('teaches the rear naked choke defense before the choke', () => {
    const ids = stagesOf('youth').flatMap(techniqueIdsOf);
    expect(ids.indexOf('rnc-defense')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('rnc-defense')).toBeLessThan(ids.indexOf('rear-naked-choke'));
  });
});

describe('repeated belt facts', () => {
  it("marks exactly the facts that repeat on every stripe, so a screen can show them once per belt", () => {
    for (const belt of ['white', 'blue', 'purple', 'brown']) {
      const stages = stagesOf('adult', belt);
      const key = (stage: CurriculumStage) => stage.items.filter((item) => item.scope === 'belt').map((item) => `${item.id}|${item.text}`);
      expect(key(stages[0]).length, belt).toBeGreaterThan(0);
      for (const stage of stages) expect(key(stage), stage.id).toEqual(key(stages[0]));
    }
  });
});

describe('moved items', () => {
  const mark = (stage: string, itemId: string, done = true): CurriculumMark => ({
    id: `${stage}:${itemId}`, stageId: stage, itemId, done, updatedAt: '2026-01-01',
  });

  it('retires every moved id', () => {
    for (const from of Object.keys(MOVED_ITEMS)) expect(RETIRED_ITEMS[from], from).toBeTruthy();
  });

  it('carries a tick to the new stage and keeps the old mark', () => {
    const old = mark('adult:white:3', 's2');
    const out = withMovedMarks([old]);
    expect(out).toHaveLength(2);
    expect(out[0]).toBe(old);
    expect(out[1]).toMatchObject({ id: 'adult:blue:0:s10', stageId: 'adult:blue:0', itemId: 's10', done: true });
  });

  it('never overrides a mark the user already has in the new place, and leaves other marks alone', () => {
    const marks = [mark('adult:white:3', 's2'), mark('adult:blue:0', 's10', false), mark('adult:white:0', 's1')];
    expect(withMovedMarks(marks)).toEqual(marks);
    expect(withMovedMarks([])).toEqual([]);
  });
});
