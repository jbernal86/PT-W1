// Deleting something with everything that belongs to it, and putting it back exactly as it was. Each is one transaction:
// all of it or nothing.
import { db } from './db';
import type { TABLES } from './db';

type TableName = (typeof TABLES)[number];
/** The rows that were taken out, by table. */
export type Removed = { table: TableName; rows: object[] }[];

/** Rows to take out: by id, or by the value of an index. */
type Pick = { table: TableName; ids: string[] } | { table: TableName; where: string; equals: string };

async function takeOut(picks: Pick[]): Promise<Removed> {
  return db.transaction('rw', picks.map((p) => db.table(p.table)), async () => {
    const out: Removed = [];
    for (const p of picks) {
      const found = 'ids' in p ? db.table(p.table).where(':id').anyOf(p.ids) : db.table(p.table).where(p.where).equals(p.equals);
      out.push({ table: p.table, rows: await found.toArray() });
      await found.delete();
    }
    return out;
  });
}

/** Put the rows back. One that is there again (from a backup, or another tab) is newer and stays as it is. */
export async function putBack(removed: Removed): Promise<void> {
  const some = removed.filter((r) => r.rows.length > 0);
  if (!some.length) return;
  await db.transaction('rw', some.map((r) => db.table(r.table)), async () => {
    for (const { table, rows } of some) {
      const t = db.table(table), key = t.schema.primKey.keyPath as string;
      const there = await t.bulkGet(rows.map((r) => (r as Record<string, string>)[key]));
      await t.bulkPut(rows.filter((_, i) => there[i] === undefined));
    }
  });
}

/** The key of a tournament's checklist in the kv table. */
export const checklistKey = (tournamentId: string) => `compete.checklist.${tournamentId}`;
/** The key of how a game plan was last shown. */
export const planViewKey = (planId: string) => `gameplan-view:${planId}`;

export const deleteTournament = (id: string) => takeOut([
  { table: 'tournaments', ids: [id] }, { table: 'matches', where: 'tournamentId', equals: id }, { table: 'kv', ids: [checklistKey(id)] },
]);
export const deletePlan = (id: string) => takeOut([{ table: 'gamePlans', ids: [id] }, { table: 'kv', ids: [planViewKey(id)] }]);
export const deleteDemo = (id: string) => takeOut([{ table: 'customDemos', ids: [id] }]);
