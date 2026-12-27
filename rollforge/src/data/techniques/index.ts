// Technique encyclopedia: registry, lookup and search. Records live in batch files so the library can grow to 1,000+
// without touching this module (add a batch, spread it below).
import type { AdultBelt, Attire, PositionId, Technique, TechniqueCategory } from '../types';
import { ADULT_BELTS } from '../types';
import { TECHNIQUES_1 } from './batch1';
import { TECHNIQUES_2 } from './batch2';

export const TECHNIQUES: Technique[] = [...TECHNIQUES_1, ...TECHNIQUES_2];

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

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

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

/** Structural checks used by the unit tests and the in-app data health panel. */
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
    if (t.reviewStatus === 'instructor-reviewed' && !t.reviewedBy) errs.push(`${t.id}: marked reviewed without a reviewer`);
    for (const s of t.sources ?? []) if (!s.title) errs.push(`${t.id}: source without a title`);
  }
  for (const t of list) {
    for (const ref of [...(t.prerequisites ?? []), ...(t.followUps ?? []), ...(t.counters ?? [])]) {
      if (!ids.has(ref)) errs.push(`${t.id}: unknown reference ${ref}`);
      if (ref === t.id) errs.push(`${t.id}: references itself`);
    }
  }
  return errs;
}
