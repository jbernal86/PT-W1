// Making the study plan your own, or your academy's. Kept apart from actions.ts so that the screens that only log or
// review do not load the curriculum.
import { db, localIso, uid } from './db';
import type { CurriculumItem, CurriculumSection } from './types';
import { CURRICULUM } from './curriculum';

/** Add your own line or technique to a level. Returns the item id. */
export async function addOwnItem(stageId: string, item: { text?: string; techniqueId?: string; origin: 'academy' | 'personal'; section?: CurriculumSection }): Promise<string> {
  const text = item.text?.trim();
  if (!!text === !!item.techniqueId) throw new Error('Give either a text or a technique.');
  const id = `c-${uid()}`;
  const custom: CurriculumItem = { id, origin: item.origin, ...(text ? { text } : { techniqueId: item.techniqueId }), ...(item.section ? { section: item.section } : {}) };
  await db.curriculumMarks.put({ id: `${stageId}:${id}`, stageId, itemId: id, done: false, custom, updatedAt: localIso() });
  return id;
}

/** Set a suggested or added item aside, or bring it back. Federation and competition facts cannot be set aside. */
export async function setItemHidden(stageId: string, itemId: string, hidden: boolean): Promise<void> {
  const builtIn = CURRICULUM.find((s) => s.id === stageId)?.items.find((i) => i.id === itemId);
  if (builtIn && (builtIn.origin === 'official' || builtIn.origin === 'legality')) throw new Error('This is a rule, not a suggestion. It cannot be set aside.');
  await db.transaction('rw', db.curriculumMarks, async () => {
    const key = `${stageId}:${itemId}`;
    const cur = await db.curriculumMarks.get(key);
    if (!builtIn && !cur?.custom) throw new Error('There is no such item.');
    // a mark that only ever hid a built-in item is dropped again, so the automatic tick keeps working
    if (!hidden && cur && !cur.custom && !cur.done) await db.curriculumMarks.delete(key);
    else await db.curriculumMarks.put({ ...(cur ?? { id: key, stageId, itemId, done: false }), hidden, updatedAt: localIso() });
  });
}
