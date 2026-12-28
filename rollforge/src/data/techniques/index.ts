// Technique encyclopedia: registry, lookup and search. Records live in batch files so the library can grow to 1,000+
// without touching this module (add a batch, spread it below).
import type { AdultBelt, Attire, PositionId, Technique, TechniqueCategory } from '../types';
import { ADULT_BELTS } from '../types';
import { TECHNIQUES_1 } from './batch1';
import { TECHNIQUES_2 } from './batch2';
import { TECHNIQUES_3 } from './batch3';
import { TECHNIQUES_4 } from './batch4';
import { RESEARCH } from './research';
import { isCompleteSource } from './status';

export { contentStatus, isResearchChecked } from './status';
export type { ContentStatus, DemoCheckStatus } from './status';

/** Every record, with what was read for it (research.ts) merged in. */
export const TECHNIQUES: Technique[] = [...TECHNIQUES_1, ...TECHNIQUES_2, ...TECHNIQUES_3, ...TECHNIQUES_4].map((t) => ({
  ...t,
  ...RESEARCH[t.id],
}));

const byId = new Map(TECHNIQUES.map((t) => [t.id, t]));
export const techniqueById = (id: string): Technique | undefined => byId.get(id);
export const techniqueName = (id: string): string => byId.get(id)?.name ?? id;

export interface TechniqueFilter {
  q?: string;
  category?: TechniqueCategory | 'all';
  position?: PositionId | 'all';
  attire?: Attire | 'all';
  level?: AdultBelt | 'all';
  ids?: Set<string>;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/defence/g, 'defense');

// Precomputed search text keeps filtering instant with thousands of records.
const haystack = new Map<string, string>(
  TECHNIQUES.map((t) => [t.id, norm([t.name, ...(t.aka ?? []), t.category, t.position, t.summary, ...t.tags].join(' '))]),
);

export function searchTechniques(f: TechniqueFilter, list: Technique[] = TECHNIQUES): Technique[] {
  const words = f.q ? norm(f.q).split(/\s+/).filter(Boolean) : [];
  const out = list.filter((t) => {
    if (f.ids && !f.ids.has(t.id)) return false;
    if (f.category && f.category !== 'all' && t.category !== f.category) return false;
    if (f.position && f.position !== 'all' && t.position !== f.position) return false;
    if (f.attire && f.attire !== 'all' && t.attire !== 'both' && t.attire !== f.attire) return false;
    if (f.level && f.level !== 'all' && t.level !== f.level) return false;
    if (words.length) {
      const h = haystack.get(t.id) ?? '';
      if (!words.every((w) => h.includes(w))) return false;
    }
    return true;
  });
  if (words.length) {
    // name matches first
    const q = norm(f.q!);
    out.sort((a, b) => Number(norm(b.name).includes(q)) - Number(norm(a.name).includes(q)) || a.name.localeCompare(b.name));
  }
  return out;
}

/** Categories that need an answer from the opponent. Solo movement has no opponent. */
const NEEDS_COUNTERS = (t: Technique): boolean => t.category !== 'movement';

export const isChoke = (t: Technique): boolean =>
  t.category === 'submission' && (t.submissionType === 'blood-choke' || t.submissionType === 'air-choke');

/** One cycle per strongly tangled group is enough to act on, so each record is reported at most once. */
export function prerequisiteCycles(list: Technique[]): string[][] {
  const prereqs = new Map(list.map((t) => [t.id, t.prerequisites ?? []]));
  const done = new Set<string>();
  const cycles: string[][] = [];
  const visit = (id: string, path: string[]): void => {
    const at = path.indexOf(id);
    if (at !== -1) {
      cycles.push([...path.slice(at), id]);
      return;
    }
    if (done.has(id)) return;
    for (const next of prereqs.get(id) ?? []) visit(next, [...path, id]);
    done.add(id);
  };
  for (const t of list) visit(t.id, []);
  return cycles;
}

/** Structural checks used by the unit tests, scripts/check-curriculum.ts and the in-app data health panel. */
export function validateTechniques(list: Technique[] = TECHNIQUES): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const t of list) {
    if (ids.has(t.id)) errs.push(`duplicate id ${t.id}`);
    ids.add(t.id);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id)) errs.push(`${t.id}: id is not kebab-case`);
    if (!ADULT_BELTS.includes(t.level)) errs.push(`${t.id}: bad level`);
    if (t.steps.length < 3) errs.push(`${t.id}: fewer than 3 steps`);
    if (!t.summary || !t.objective) errs.push(`${t.id}: missing summary/objective`);
    if (t.category === 'submission' && (!t.safety?.length || !t.submissionType)) errs.push(`${t.id}: submission without safety notes or type`);
    if (t.category === 'takedown' && !t.safety?.length) errs.push(`${t.id}: takedown without safety notes`);
    if (NEEDS_COUNTERS(t) && !t.counters?.length) errs.push(`${t.id}: no counters listed`);
    const safety = (t.safety ?? []).join(' ');
    if (t.category === 'submission' && !/\btap/i.test(safety)) errs.push(`${t.id}: submission safety notes never mention the tap`);
    if (isChoke(t)) {
      if (!/\b(release|let go|lets go)\b/i.test(safety)) errs.push(`${t.id}: choke without release advice`);
      if (!/goes limp[^.]*:.*breathing/i.test(safety)) errs.push(`${t.id}: choke without advice for a partner who goes limp`);
    }
    if (t.reviewStatus === 'instructor-reviewed' && !t.reviewedBy) errs.push(`${t.id}: marked reviewed without a reviewer`);
    if (t.reviewedBy && t.reviewStatus !== 'instructor-reviewed') errs.push(`${t.id}: names a reviewer but is not marked reviewed`);
    for (const s of t.sources ?? []) if (!s.title) errs.push(`${t.id}: source without a title`);
    if (t.researchChecked !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.researchChecked)) errs.push(`${t.id}: research check without a valid date`);
      if (!t.sources?.length) errs.push(`${t.id}: marked research checked without sources`);
      const incomplete = (t.sources ?? []).filter((s) => !isCompleteSource(s));
      if (incomplete.length) errs.push(`${t.id}: marked research checked with an incomplete source`);
      const hosts = new Set((t.sources ?? []).filter((s) => s.kind !== 'official' || !/rule/i.test(s.title)).map((s) => hostOf(s.url)));
      if (hosts.size < 2 && !(t.sources ?? []).some((s) => s.kind === 'instructor')) {
        errs.push(`${t.id}: marked research checked on one general page only`);
      }
      if (t.needsInstructor) errs.push(`${t.id}: marked research checked and in need of an instructor`);
    }
  }
  for (const t of list) {
    for (const ref of [...(t.prerequisites ?? []), ...(t.followUps ?? []), ...(t.counters ?? [])]) {
      if (!ids.has(ref)) errs.push(`${t.id}: unknown reference ${ref}`);
      if (ref === t.id) errs.push(`${t.id}: references itself`);
    }
    for (const field of ['prerequisites', 'followUps', 'counters'] as const) {
      const refs = t[field] ?? [];
      if (new Set(refs).size !== refs.length) errs.push(`${t.id}: ${field} lists an id twice`);
    }
  }
  for (const cycle of prerequisiteCycles(list)) errs.push(`prerequisite cycle: ${cycle.join(' -> ')}`);
  if (list === TECHNIQUES) for (const id of Object.keys(RESEARCH)) if (!ids.has(id)) errs.push(`research.ts: unknown technique id ${id}`);
  return errs;
}

const hostOf = (url: string | undefined): string => url?.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] ?? '';
