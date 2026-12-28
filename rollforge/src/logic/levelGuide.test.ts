import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { LEVEL_GUIDE, SECTION_LABEL } from '../data/curriculumGuide';
import { TECHNIQUES } from '../data/techniques';
import { addOwnItem, setItemHidden } from '../data/studyItems';
import { db } from '../data/db';
import { validateBackup, wipeAll, type CheckedBackup } from '../data/backup';
import { exportBackup } from '../data/db';
import type { CurriculumMark, CurriculumSection, TechniqueProgress } from '../data/types';
import { levelView, recommendedStages } from './levelGuide';
import { studyCount } from './studyPlan';
import { barredForYouth, suggestGate } from './youth';

const NOW = new Date(2026, 4, 20, 12);
const SECTIONS: CurriculumSection[] = ['concept', 'positional', 'defensive', 'offensive', 'movement', 'priority'];
const view = (stageId: string, patch: { marks?: CurriculumMark[]; progress?: TechniqueProgress[] } = {}) =>
  levelView(stageId, { curriculum: CURRICULUM, techniques: TECHNIQUES, marks: patch.marks ?? [], progress: patch.progress ?? [], now: NOW })!;
const progress = (techniqueId: string, state: TechniqueProgress['state'], due?: string): TechniqueProgress =>
  ({ techniqueId, state, inGame: false, favourite: false, intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, updatedAt: '2026-05-01T10:00:00', ...(due ? { due } : {}) });
const text = (stageId: string) => JSON.stringify(LEVEL_GUIDE[stageId]);

describe('every level', () => {
  it('has guidance in all six parts', () => {
    expect(Object.keys(LEVEL_GUIDE).sort()).toEqual(CURRICULUM.map((s) => s.id).sort());
    for (const s of CURRICULUM) {
      for (const k of SECTIONS) {
        const list = LEVEL_GUIDE[s.id][k];
        expect(list.length, `${s.id} ${k}`).toBeGreaterThanOrEqual(1);
        for (const line of list) expect(line.length, `${s.id} ${k}: ${line}`).toBeGreaterThan(20);
      }
    }
    expect(Object.keys(SECTION_LABEL).sort()).toEqual([...SECTIONS].sort());
  });

  it('has a suggested milestone', () => {
    for (const s of CURRICULUM) expect(view(s.id).milestones.length, s.id).toBeGreaterThanOrEqual(1);
  });

  it('never ties study to promotion', () => {
    for (const s of CURRICULUM) {
      expect(text(s.id), s.id).not.toMatch(/\b(earns?|qualif\w*|ready for|eligible for|required for|requirements? for)\b[^.]*\b(belt|stripe|promotion)/i);
      expect(view(s.id).disclaimers[0]).toMatch(/decided only by your instructor/);
    }
  });

  it('keeps joint locks and chokes out of the youngest youth levels', () => {
    for (const id of ['youth:white:0', 'youth:grey:0', 'youth:yellow:0']) expect(text(id), id).not.toMatch(/\b(arm ?bar|choke a|leg ?lock|kimura|guillotine|triangle)\b/i);
  });
});

describe('a level', () => {
  it('lists suggested techniques, mistakes from their records, and rules kept apart', () => {
    const v = view('adult:white:2');
    expect(v.techniques.map((t) => t.id)).toContain('scissor-sweep');
    const sweep = TECHNIQUES.find((t) => t.id === 'scissor-sweep')!;
    expect(v.mistakes).toContainEqual({ techniqueId: sweep.id, name: sweep.name, text: sweep.commonMistakes[0] });
    expect(v.official.every((i) => i.origin === 'official' && i.source)).toBe(true);
    expect(v.legality.every((i) => i.origin === 'legality' && i.source)).toBe(true);
    expect(v.techniques.every((t) => t.origin === 'suggested')).toBe(true);
  });

  it('brings back earlier levels, due and shaky things first', () => {
    const v = view('adult:blue:0', { progress: [progress('scissor-sweep', 'reliable', '2026-08-01'), progress('back-escape', 'needs-review'), progress('hip-escape', 'drilling', '2026-05-01')] });
    expect(v.review.slice(0, 2).map((r) => r.id).sort()).toEqual(['back-escape', 'hip-escape']);
    expect(v.review.map((r) => r.id)).not.toContain('scissor-sweep');
    expect(v.review.every((r) => r.fromStageId.startsWith('adult:white:'))).toBe(true);
    expect(v.reviewTotal).toBeGreaterThan(v.review.length);
    expect(view('adult:white:0').review).toEqual([]);
  });

  it('shows what each technique builds on, and where that was introduced', () => {
    const v = view('adult:white:3');
    const rnc = v.buildsOn.find((b) => b.techniqueId === 'rear-naked-choke');
    const prerequisites = TECHNIQUES.find((t) => t.id === 'rear-naked-choke')!.prerequisites!;
    expect(rnc?.prerequisites.map((p) => p.id)).toEqual(prerequisites);
  });

  it('keeps youth review inside the youth levels and inside the youth gate', () => {
    for (const s of CURRICULUM.filter((x) => x.system === 'youth')) {
      const v = view(s.id);
      const gate = suggestGate({ system: 'youth', belt: s.belt }, CURRICULUM);
      expect(v.review.every((r) => r.fromStageId.startsWith('youth:')), s.id).toBe(true);
      for (const x of [...v.review, ...v.buildsOn.flatMap((b) => b.prerequisites)]) {
        const t = TECHNIQUES.find((y) => y.id === x.id)!;
        expect(gate(t) && !barredForYouth(t), `${s.id}: ${x.id}`).toBe(true);
      }
      expect(v.disclaimers).toHaveLength(2);
    }
  });

  it('returns nothing for a level that does not exist', () => {
    expect(levelView('adult:green:0', { curriculum: CURRICULUM, techniques: TECHNIQUES, marks: [], progress: [], now: NOW })).toBeUndefined();
  });
});

describe('an academy making it its own', () => {
  beforeEach(async () => { await wipeAll(); });
  const marks = () => db.curriculumMarks.toArray();

  it('adds items to a part of a level, labelled academy, and keeps them through a backup', async () => {
    await addOwnItem('adult:white:2', { text: '  Our closed guard rule: two grips before any attack.  ', origin: 'academy', section: 'priority' });
    await addOwnItem('adult:white:2', { techniqueId: 'flower-sweep', origin: 'personal' });
    const v = view('adult:white:2', { marks: await marks() });
    expect(v.sections.find((s) => s.key === 'priority')!.own.map((i) => [i.text, i.origin])).toEqual([['Our closed guard rule: two grips before any attack.', 'academy']]);
    expect(v.personal.map((i) => i.techniqueId)).toEqual(['flower-sweep']);
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await wipeAll();
    const checked = validateBackup(file) as CheckedBackup;
    expect([checked.ok, checked.skipped, checked.trimmed]).toEqual([true, [], []]);
    expect(checked.file.data.curriculumMarks).toHaveLength(2);
  });

  it('refuses an item that is empty or both a technique and a text', async () => {
    await expect(addOwnItem('adult:white:2', { text: '  ', origin: 'academy' })).rejects.toThrow();
    await expect(addOwnItem('adult:white:2', { text: 'x', techniqueId: 'flower-sweep', origin: 'academy' })).rejects.toThrow();
  });

  it('can set a suggestion aside and bring it back, and it leaves the count', async () => {
    const stage = CURRICULUM.find((s) => s.id === 'adult:white:2')!;
    const before = studyCount(stage, [], new Map()).total;
    await setItemHidden('adult:white:2', 's3', true);
    let v = view('adult:white:2', { marks: await marks() });
    expect(v.techniques.map((t) => t.id)).not.toContain('scissor-sweep');
    expect(v.hidden.map((i) => i.id)).toEqual(['s3']);
    expect(studyCount(stage, await marks(), new Map()).total).toBe(before - 1);
    await setItemHidden('adult:white:2', 's3', false);
    v = view('adult:white:2', { marks: await marks() });
    expect(v.techniques.map((t) => t.id)).toContain('scissor-sweep');
  });

  it('will not set a rule aside', async () => {
    await expect(setItemHidden('adult:white:2', 'l1', true)).rejects.toThrow();
  });
});

describe('the level a technique is suggested at', () => {
  it('is the first suggested stage, adult and youth apart', () => {
    expect(recommendedStages('scissor-sweep', CURRICULUM)).toEqual({ adult: { stageId: 'adult:white:2', belt: 'white', stripe: 2 }, youth: { stageId: 'youth:yellow:0', belt: 'yellow', stripe: 0 } });
    expect(recommendedStages('kneebar', CURRICULUM)).toEqual({ adult: { stageId: 'adult:brown:2', belt: 'brown', stripe: 2 } });
  });
});
