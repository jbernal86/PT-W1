// Storage helpers and the undo history for the game plan screens.
import { useCallback, useMemo, useReducer } from 'react';
import { db, downloadJson, kvGet, localIso, putIfUnchanged, StaleWriteError, uid } from '../../data/db';
import { deletePlan, planViewKey, putBack } from '../../data/remove';
import { offerUndo } from '../../app/undo';
import type { Attire, PlanContext, GameEdge, GameNode, GamePlan, Technique } from '../../data/types';
import { techniqueById } from '../../data/techniques';
import { addToPlan, blankPlan, buildMyGame, buildTemplate, duplicatePlan, parsePlanFile, planToFile, templateById, type LayoutDirection } from '../../logic/gametree';

// ------------------------------------------------------------------------------------------------
// Per-plan view settings (not part of the plan itself: kept in the kv table so they travel in backups)

export interface PlanView {
  collapsed: string[];
  direction: LayoutDirection;
  minimap: boolean;
  /** auto layout mode: the tree is re-tidied after every structural edit until the user drags a node */
  auto: boolean;
}
export const viewKey = planViewKey;
export const DEFAULT_VIEW: PlanView = { collapsed: [], direction: 'TB', minimap: true, auto: true };

export async function loadView(planId: string): Promise<PlanView> {
  const v = await kvGet<Partial<PlanView> | null>(viewKey(planId), null);
  return {
    collapsed: Array.isArray(v?.collapsed) ? v.collapsed.filter((x): x is string => typeof x === 'string') : [],
    direction: v?.direction === 'LR' ? 'LR' : 'TB',
    minimap: v?.minimap !== false,
    // a plan with no saved view (an import, a restore from an older backup) keeps the positions it came with
    auto: v?.auto === true,
  };
}
export const saveView = (planId: string, view: PlanView) => db.kv.put({ key: viewKey(planId), value: view });

// ------------------------------------------------------------------------------------------------
// Plans

export async function createPlan(opts: { name?: string; attire?: Attire; templateId?: string; context?: PlanContext; objective?: string }): Promise<GamePlan> {
  const ctx = { uid, now: localIso() };
  const t = opts.templateId ? templateById(opts.templateId) : undefined;
  const plan = t
    ? { ...buildTemplate(t, { ...ctx, name: opts.name?.trim() || undefined, hasTechnique: (id) => !!techniqueById(id) }), ...(opts.attire ? { attire: opts.attire } : {}) }
    : blankPlan({ ...ctx, name: opts.name, attire: opts.attire });
  if (opts.context && opts.context !== 'general') plan.context = opts.context;
  if (opts.objective?.trim()) plan.objective = opts.objective.trim();
  await db.transaction('rw', db.gamePlans, db.kv, async () => {
    await db.gamePlans.put(plan);
    await saveView(plan.id, DEFAULT_VIEW);
  });
  return plan;
}

/**
 * The editor's autosave. `opened` is the stored row the editor loaded or last wrote: when the stored plan is no longer
 * that one (saved or deleted in another tab) nothing is written and StaleWriteError is thrown, so an editor left open
 * can neither wipe newer steps nor bring a deleted plan back. `next` is null when only the view changed.
 */
export async function saveEditedPlan(opened: GamePlan, next: GamePlan | null, view: PlanView): Promise<void> {
  await db.transaction('rw', db.gamePlans, db.kv, async () => {
    if (next) await putIfUnchanged(db.gamePlans, next, opened);
    else if (!(await db.gamePlans.get(opened.id))) throw new StaleWriteError('deleted');
    await saveView(opened.id, view);
  });
}

/** A new plan from the user's own techniques. */
export async function createMyGame(list: Technique[]): Promise<GamePlan> {
  const plan = buildMyGame(list, { uid, now: localIso() });
  await db.transaction('rw', db.gamePlans, db.kv, async () => {
    await db.gamePlans.put(plan);
    await saveView(plan.id, DEFAULT_VIEW);
  });
  return plan;
}

/** Add techniques to a stored plan without moving what is already there. Returns the plan, or null when it is gone. */
export async function extendPlan(planId: string, list: Technique[]): Promise<GamePlan | null> {
  const direction = (await loadView(planId)).direction;
  return db.transaction('rw', db.gamePlans, async () => {
    const plan = await db.gamePlans.get(planId);
    if (!plan) return null;
    const next = addToPlan(plan, list, { uid, now: localIso(), direction });
    await db.gamePlans.put(next);
    return next;
  });
}

/** Delete a plan and offer to put it back. */
export async function removePlan(planId: string, name: string): Promise<void> {
  const removed = await deletePlan(planId);
  offerUndo('plan', { text: `Plan deleted: ${name}.`, done: 'Plan restored', putBack: () => putBack(removed) });
}

export async function copyPlan(planId: string): Promise<GamePlan | null> {
  const plan = await db.gamePlans.get(planId);
  if (!plan) return null;
  const copy = duplicatePlan(plan, { uid, now: localIso() });
  const view = await kvGet<PlanView | null>(viewKey(planId), null);
  await db.gamePlans.put(copy);
  if (view) await db.kv.put({ key: viewKey(copy.id), value: view });
  return copy;
}

export const renamePlan = (planId: string, name: string) => db.gamePlans.update(planId, { name: name.trim() || 'Untitled plan', updatedAt: localIso() });
/** What a plan is for: its name, attire, occasion and, for a training objective, the objective in words. */
export const describePlan = (planId: string, d: { name: string; attire: Attire; context: PlanContext; objective: string }) =>
  db.gamePlans.update(planId, { name: d.name.trim() || 'Untitled plan', attire: d.attire, context: d.context, objective: d.objective.trim(), updatedAt: localIso() });

const fileSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'plan';
export function exportPlan(plan: GamePlan): Promise<boolean> {
  return downloadJson(`rollforge-game-plan-${fileSlug(plan.name)}.json`, planToFile(plan, new Date().toISOString()));
}

export async function importPlan(file: File): Promise<{ ok: true; plan: GamePlan; fixes: number } | { ok: false; error: string }> {
  if (file.size > 5_000_000) return { ok: false, error: 'That file is too large to be a game plan.' };
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { return { ok: false, error: 'That file is not valid JSON.' }; }
  const res = parsePlanFile(data, { uid, now: localIso() });
  if (!res.ok) return res;
  await db.gamePlans.put(res.plan);
  return res;
}

// ------------------------------------------------------------------------------------------------
// Editor document + undo history

/** Everything the editor can undo. `collapsed` rides along so "expand and tidy" is one step. */
export interface Doc {
  name: string;
  description: string;
  attire: Attire;
  nodes: GameNode[];
  edges: GameEdge[];
  collapsed: string[];
  auto: boolean;
}

export const docOf = (plan: GamePlan, view: PlanView): Doc => {
  const ids = new Set(plan.nodes.map((n) => n.id));
  return { name: plan.name, description: plan.description ?? '', attire: plan.attire, nodes: plan.nodes, edges: plan.edges, collapsed: view.collapsed.filter((c) => ids.has(c)), auto: view.auto };
};

export const HISTORY_LIMIT = 100;
/** edits with the same key inside this window are merged into one undo step (typing in a field) */
const COALESCE_MS = 1200;

interface Hist<T> { past: T[]; present: T; future: T[]; key: string | null; at: number; rev: number }
type Act<T> =
  | { type: 'set'; next: T | ((cur: T) => T); key?: string; at: number }
  | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; doc: T };

function reducer<T>(h: Hist<T>, a: Act<T>): Hist<T> {
  switch (a.type) {
    case 'set': {
      const next = typeof a.next === 'function' ? (a.next as (c: T) => T)(h.present) : a.next;
      if (next === h.present) return h;
      if (a.key && a.key === h.key && a.at - h.at < COALESCE_MS && h.past.length) return { ...h, present: next, future: [], at: a.at, rev: h.rev + 1 };
      const past = h.past.length >= HISTORY_LIMIT ? [...h.past.slice(1), h.present] : [...h.past, h.present];
      return { past, present: next, future: [], key: a.key ?? null, at: a.at, rev: h.rev + 1 };
    }
    case 'undo':
      if (!h.past.length) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], key: null, at: 0, rev: h.rev + 1 };
    case 'redo':
      if (!h.future.length) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), key: null, at: 0, rev: h.rev + 1 };
    case 'reset':
      return { past: [], present: a.doc, future: [], key: null, at: 0, rev: 0 };
  }
}

export function useHistory<T>(initial: T) {
  const [h, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [], key: null, at: 0, rev: 0 });
  const set = useCallback((next: T | ((cur: T) => T), key?: string) => dispatch({ type: 'set', next, key, at: Date.now() }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback((doc: T) => dispatch({ type: 'reset', doc }), []);
  return useMemo(
    () => ({ doc: h.present, rev: h.rev, canUndo: h.past.length > 0, canRedo: h.future.length > 0, undoDepth: h.past.length, set, undo, redo, reset }),
    [h, set, undo, redo, reset],
  );
}
