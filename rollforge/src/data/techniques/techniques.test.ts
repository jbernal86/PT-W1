import { describe, expect, it } from 'vitest';
import { TECHNIQUES, contentStatus, isChoke, isResearchChecked, prerequisiteCycles, searchRank, searchTechniques, splitByName, techniqueById, validateTechniques } from './index';
import { CURRICULUM, MOVED_ITEMS, RETIRED_ITEMS } from '../curriculum';
import idLedger from '../idLedger.json';
import type { CurriculumStage, Technique } from '../types';
import { checkCurriculum, emptyStages, ledgerProblems, levelMismatches, prerequisiteOrder, unknownTechniqueIds } from './checks';
import { CHOKE_SAFETY_SOURCES } from './research';
import { isCompleteSource } from './status';
import { LIMP_PARTNER } from './shared';

/** A copy of a real record with some fields changed, for proving that a check really fails. */
const broken = (id: string, change: Partial<Technique>): Technique[] =>
  TECHNIQUES.map((t) => (t.id === id ? { ...t, ...change } : t));

describe('technique encyclopedia', () => {
  it('has at least 50 records and passes every structural check', () => {
    expect(TECHNIQUES.length).toBeGreaterThanOrEqual(50);
    expect(validateTechniques()).toEqual([]);
  });

  it('claims no instructor review and cites no unopened sources', () => {
    for (const t of TECHNIQUES) {
      expect(t.reviewStatus, t.id).toBe('draft');
      expect(t.reviewedBy, t.id).toBeUndefined();
      for (const s of t.sources ?? []) expect(s.title, t.id).toBeTruthy();
    }
  });

  it('gives every submission and takedown partner-safety notes', () => {
    for (const t of TECHNIQUES.filter((x) => x.category === 'submission' || x.category === 'takedown')) expect(t.safety?.length ?? 0, t.id).toBeGreaterThan(0);
  });

  it('searches by name, alias and filters', () => {
    expect(searchTechniques({ q: 'scissor' })[0]?.id).toBe('scissor-sweep');
    expect(searchTechniques({ q: 'mata leao' }).some((t) => t.id === 'rear-naked-choke')).toBe(true);
    expect(searchTechniques({ category: 'submission' }).every((t) => t.category === 'submission')).toBe(true);
    expect(searchTechniques({ position: 'mount', category: 'escape' }).length).toBeGreaterThan(0);
    expect(searchTechniques({ q: 'zzzz-not-a-technique' })).toEqual([]);
    expect(searchTechniques({ attire: 'nogi' }).every((t) => t.attire !== 'gi')).toBe(true);
  });

  it('puts the best name match first, not the first name in the alphabet', () => {
    const top = (q: string, n = 1) => searchTechniques({ q }).slice(0, n).map((t) => t.name);
    for (const t of TECHNIQUES) expect(top(t.name)[0], t.name).toBe(t.name);
    expect(top('mount', 2)).toEqual(['Mount', 'Mount to Back Take']);
    expect(top('side control')[0]).toBe('Side control');
    expect(top('Turtle')[0]).toBe('Turtle');
    expect(top('half guard')[0]).toBe('Half guard');
    expect(top('triangle')[0]).toBe('Triangle Choke'); // "Triangle defense" also starts with it, and comes second
    expect(top('back')[0]).toBe('Back control');
    expect(top('north south')[0]).toBe('North-south');
    expect(top('rear naked')[0]).toBe('Rear Naked Choke');
    expect(top('mount armbar')[0]).toBe('Armbar from Mount');
    expect(top('  MOUNT ')[0]).toBe('Mount');
  });

  it('ranks exact, then starts with, whole word, word start, inside a word, other names, the text', () => {
    const t = (name: string, aka: string[] = []) => ({ ...TECHNIQUES[0], id: `x-${name}`, name, aka }) as Technique;
    const ranks = [t('Arm'), t('Arm Drag'), t('Armbar'), t('Long Arm Drag'), t('Flying Armbar'), t('Forearm Choke'), t('Kimura', ['Arm']), t('Kimura', ['Double arm lock']), t('Kimura')].map((x) => searchRank(x, 'arm'));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(ranks).size).toBe(ranks.length);
  });

  it('lists the records the words name before the ones that only mention them', () => {
    const found = searchTechniques({ q: 'armbar' });
    const { named, mentions } = splitByName(found, 'armbar');
    expect([...named, ...mentions]).toEqual(found);
    expect(named.length).toBeGreaterThan(1);
    expect(mentions.length).toBeGreaterThan(1);
    for (const t of named) expect([t.name, ...(t.aka ?? [])].join(' ').toLowerCase(), t.name).toMatch(/arm ?bar/);
    for (const t of mentions) expect([t.name, ...(t.aka ?? [])].join(' ').toLowerCase(), t.name).not.toContain('armbar');
    expect(splitByName(found, '  ').mentions).toEqual([]);
  });

  it('is referenced correctly by the curriculum', () => {
    for (const stage of CURRICULUM) for (const item of stage.items) if (item.techniqueId) expect(techniqueById(item.techniqueId), `${stage.id} → ${item.techniqueId}`).toBeDefined();
  });
});

describe('technique checks catch real mistakes', () => {
  it('finds a prerequisite cycle', () => {
    expect(prerequisiteCycles(TECHNIQUES)).toEqual([]);
    const list = broken('back-control-position', { prerequisites: ['seatbelt-control'] });
    expect(validateTechniques(list).some((e) => /prerequisite cycle: .*seatbelt-control/.test(e))).toBe(true);
  });

  it('finds missing counters and missing takedown or submission safety', () => {
    expect(validateTechniques(broken('kneebar', { counters: [] }))).toContain('kneebar: no counters listed');
    expect(validateTechniques(broken('osoto-gari', { safety: [] }))).toContain('osoto-gari: takedown without safety notes');
    expect(validateTechniques(broken('kneebar', { safety: ['Be careful.'] }))).toContain('kneebar: submission safety notes never mention the tap');
  });

  it('finds a choke without release or limp-partner advice', () => {
    const errs = validateTechniques(broken('triangle-choke', { safety: ['Tap early.'] }));
    expect(errs).toContain('triangle-choke: choke without release advice');
    expect(errs).toContain('triangle-choke: choke without advice for a partner who goes limp');
  });

  it('finds an unknown reference', () => {
    expect(validateTechniques(broken('kneebar', { followUps: ['no-such-move'] }))).toContain('kneebar: unknown reference no-such-move');
  });

  it('refuses "research checked" without complete, sufficient sources', () => {
    const good = techniqueById('scissor-sweep')!;
    expect(validateTechniques(broken('sprawl', { researchChecked: '2026-12-27', sources: [] }))).toContain('sprawl: marked research checked without sources');
    expect(validateTechniques(broken('sprawl', { researchChecked: '2026-12-27', sources: [{ title: 'A page' }] }))).toContain('sprawl: marked research checked with an incomplete source');
    expect(validateTechniques(broken('sprawl', { researchChecked: '2026-12-27', sources: [good.sources![0]] }))).toContain('sprawl: marked research checked on one general page only');
    expect(validateTechniques(broken('sprawl', { researchChecked: 'yes', sources: good.sources }))).toContain('sprawl: research check without a valid date');
  });
});

describe('content status', () => {
  const base = { reviewStatus: 'draft' as const };
  const sources = [
    { title: 'A', url: 'https://a.example/x', kind: 'secondary' as const, accessed: '2026-12-27', supports: 'steps' },
    { title: 'B', url: 'https://b.example/y', kind: 'instructor' as const, accessed: '2026-12-27', supports: 'steps' },
  ];

  it('uses the five user-facing labels', () => {
    expect(contentStatus(base).label).toBe('Draft');
    expect(contentStatus({ ...base, sources, researchChecked: '2026-12-27' }).label).toBe('Research checked');
    expect(contentStatus(base, 'checked').label).toBe('Animation checked');
    expect(contentStatus({ ...base, needsInstructor: 'Sources disagree.' }).label).toBe('Instructor review required');
    expect(contentStatus({ reviewStatus: 'instructor-reviewed', reviewedBy: 'A. Coach' }).label).toBe('Instructor verified');
  });

  it('keeps a flagged doubt above a good animation, and says whether the text was checked', () => {
    expect(contentStatus({ ...base, needsInstructor: 'Sources disagree.' }, 'checked').label).toBe('Instructor review required');
    expect(contentStatus(base, 'checked').explanation).not.toMatch(/compared/);
    expect(contentStatus({ ...base, sources, researchChecked: '2026-12-27' }, 'checked').explanation).toMatch(/compared with the sources/);
  });

  it('stays a draft with a date but no complete sources, with a draft demo, or with no named reviewer', () => {
    expect(contentStatus({ ...base, researchChecked: '2026-12-27' }).label).toBe('Draft');
    expect(contentStatus({ ...base, researchChecked: '2026-12-27', sources: [{ title: 'A' }] }).label).toBe('Draft');
    expect(contentStatus(base, 'draft').label).toBe('Draft');
    expect(contentStatus({ reviewStatus: 'instructor-reviewed' }).label).toBe('Draft');
  });

  it('never shows "Instructor verified" today, and claims no review in its wording', () => {
    for (const t of TECHNIQUES) {
      const status = contentStatus(t);
      expect(status.label, t.id).not.toBe('Instructor verified');
      expect(status.explanation, t.id).not.toMatch(/instructor|review|verified|draft/i);
    }
  });

  it('has a source for every record and none left waiting on an unsettled point', () => {
    for (const t of TECHNIQUES) {
      expect(t.sources?.length ?? 0, t.id).toBeGreaterThan(0);
      expect(t.needsInstructor, t.id).toBeUndefined();
    }
  });

  it('gives every listed source a kind, date, address and what it supports', () => {
    for (const t of TECHNIQUES) {
      for (const s of t.sources ?? []) expect(isCompleteSource(s), `${t.id}: ${s.title}`).toBe(true);
      if (t.researchChecked) expect(isResearchChecked(t), t.id).toBe(true);
    }
    for (const s of CHOKE_SAFETY_SOURCES) expect(isCompleteSource(s)).toBe(true);
  });
});

describe('safety content', () => {
  it('gives every choke the same advice for a partner who goes limp', () => {
    const chokes = TECHNIQUES.filter(isChoke);
    expect(chokes.length).toBeGreaterThanOrEqual(9);
    for (const t of chokes) expect(t.safety, t.id).toContain(LIMP_PARTNER);
    expect(LIMP_PARTNER).toMatch(/not breathing normally[^.]*start CPR/);
  });

  it('puts breakfalls first and head-injury advice on osoto gari', () => {
    const text = techniqueById('osoto-gari')!.safety!.join(' ');
    expect(text).toMatch(/breakfalls first/i);
    expect(text).toMatch(/knock to the head/i);
    expect(techniqueById('osoto-gari')!.sources?.some((s) => /Murayama/.test(s.title))).toBe(true);
  });

  it('gives no finishing steps for the heel hook', () => {
    const t = techniqueById('heel-hook-awareness')!;
    expect(t.category).toBe('defense');
    expect(t.steps.join(' ')).toMatch(/tap at once/i);
  });

  it('warns about fingers in the cuff wherever the text grips a sleeve or trouser leg in open guard or passing', () => {
    for (const id of ['collar-sleeve-grips', 'scissor-sweep', 'toreando-pass', 'leg-drag-pass', 'spider-guard', 'lasso-guard', 'de-la-riva-guard']) {
      expect(techniqueById(id)!.legality?.some((n) => /fingers inside the opening/.test(n.text)), id).toBe(true);
    }
  });
});

describe('curriculum checks', () => {
  it('pass on the shipped curriculum', () => {
    for (const section of checkCurriculum(CURRICULUM, TECHNIQUES, idLedger, RETIRED_ITEMS, MOVED_ITEMS)) expect(section.problems, section.name).toEqual([]);
  });

  const edit = (id: string, change: (stage: CurriculumStage) => CurriculumStage): CurriculumStage[] =>
    CURRICULUM.map((stage) => (stage.id === id ? change(stage) : stage));

  it('find a prerequisite taught later in the same stage or in a later stage', () => {
    const reversed = edit('adult:white:3', (stage) => ({ ...stage, items: [...stage.items].reverse() }));
    expect(prerequisiteOrder(reversed, TECHNIQUES).some((e) => /adult:white:3: rear-naked-choke needs seatbelt-control, which comes later/.test(e))).toBe(true);
    const late = broken('hip-escape', { prerequisites: ['omoplata'] });
    expect(prerequisiteOrder(CURRICULUM, late)).toContain('adult:white:0: hip-escape needs omoplata, which comes later (adult:purple:1)');
    expect(prerequisiteOrder(CURRICULUM, late)).toContain('youth:white:0: hip-escape needs omoplata, which the youth path never teaches');
  });

  it('find a wrong belt label, an empty stage and an unknown id', () => {
    expect(levelMismatches(CURRICULUM, broken('omoplata', { level: 'white' }))).toEqual(['omoplata: level is white but its adult stage is purple']);
    const empty = edit('adult:purple:0', (stage) => ({ ...stage, items: stage.items.filter((item) => !item.techniqueId) }));
    expect(emptyStages(empty)).toEqual(['adult:purple:0: no technique in this stage']);
    const unknown = edit('adult:purple:0', (stage) => ({ ...stage, items: [{ id: 'x1', techniqueId: 'nope', origin: 'suggested' }] }));
    expect(unknownTechniqueIds(unknown, TECHNIQUES)).toEqual(['adult:purple:0: unknown technique id nope']);
  });

  it('find a removed, renamed, reused or unrecorded id', () => {
    const problems = (stages: CurriculumStage[], list = TECHNIQUES, retired = RETIRED_ITEMS) => ledgerProblems(stages, list, idLedger, retired, MOVED_ITEMS);
    const removed = edit('adult:white:0', (stage) => ({ ...stage, items: stage.items.filter((item) => item.id !== 's1') }));
    expect(problems(removed)).toContain('curriculum item removed without being retired: adult:white:0:s1');
    const reused = edit('adult:white:0', (stage) => ({ ...stage, items: stage.items.map((item) => (item.id === 's1' ? { ...item, techniqueId: 'sprawl' } : item)) }));
    expect(problems(reused)).toContain('curriculum item id reused: adult:white:0:s1 was back-breakfall, now sprawl');
    const revived = edit('adult:white:3', (stage) => ({ ...stage, items: [...stage.items, { id: 's2', techniqueId: 'sprawl', origin: 'suggested' }] }));
    expect(problems(revived)).toContain('retired curriculum item id used again: adult:white:3:s2');
    const added = edit('adult:white:0', (stage) => ({ ...stage, items: [...stage.items, { id: 'z9', techniqueId: 'sprawl', origin: 'suggested' }] }));
    expect(problems(added)).toContain('curriculum item not in src/data/idLedger.json: adult:white:0:z9');
    expect(problems(CURRICULUM, TECHNIQUES.filter((t) => t.id !== 'sprawl'))).toContain('technique id removed: sprawl');
  });
});
