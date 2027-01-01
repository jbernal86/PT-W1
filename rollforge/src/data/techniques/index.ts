// Technique encyclopedia: registry, lookup and search. Records live in batch files so the library can grow to 1,000+
// without touching this module (add a batch, spread it below).
import type { AdultBelt, Attire, PositionId, Technique, TechniqueCategory } from '../types';
import { ADULT_BELTS } from '../types';
import { TECHNIQUES_1 } from './batch1';
import { TECHNIQUES_2 } from './batch2';
import { TECHNIQUES_3 } from './batch3';
import { TECHNIQUES_4 } from './batch4';
import { TECHNIQUES_5 } from './batch5';
import { RESEARCH } from './research';
import { isCompleteSource } from './status';
import { typoReader } from './typos';

export { contentStatus, isResearchChecked } from './status';
export type { ContentStatus, DemoCheckStatus } from './status';

/** Every record, with what was read for it (research.ts) merged in. */
export const TECHNIQUES: Technique[] = [...TECHNIQUES_1, ...TECHNIQUES_2, ...TECHNIQUES_3, ...TECHNIQUES_4, ...TECHNIQUES_5].map(
  (t) => ({ ...t, ...RESEARCH[t.id] }),
);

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

/** Words only, so "Hip escape (shrimp)" and "North-south" compare as they are said. */
const plain = (s: string) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
const names = new Map(TECHNIQUES.map((t) => [t.id, { name: plain(t.name), aka: (t.aka ?? []).map(plain) }]));

/** How well one text answers the query: 0 exact, 1 starts with it, 2 whole words, 3 a word starts with it, 4 contains it, 5 no. */
const fit = (text: string, q: string): number =>
  text === q ? 0
  : text.startsWith(q) ? (text[q.length] === ' ' ? 1 : 1.5)
  : ` ${text} `.includes(` ${q} `) ? 2
  : ` ${text}`.includes(` ${q}`) ? 3
  : text.includes(q) ? 4 : 5;

/** The name counts before another name for it, and both before a mention in the text. Lower is better. */
export function searchRank(t: Technique, query: string): number {
  const q = plain(query);
  const n = names.get(t.id) ?? { name: plain(t.name), aka: (t.aka ?? []).map(plain) };
  const byName = fit(n.name, q);
  if (byName < 5) return byName;
  if (q.split(' ').every((w) => n.name.includes(w))) return 5; // "mount armbar": all the words, in another order
  return 6 + Math.min(5, ...n.aka.map((a) => fit(a, q)));
}

// the words a typo may be read as come from names, other names and tags; summaries only say which words are real
const wordsOf = (s: string) => plain(s).split(' ').filter(Boolean);
const nameWords = new Map<string, number>();
for (const t of TECHNIQUES) for (const w of wordsOf([t.name, ...(t.aka ?? []), t.category, t.position, ...t.tags].join(' '))) nameWords.set(w, (nameWords.get(w) ?? 0) + 1);
// words people type about training that no record is named after
for (const w of ['mounted', 'choked', 'passed', 'passing', 'smashed', 'crushed', 'stuck', 'heavier', 'bigger', 'drill', 'practice', 'belt', 'stripe', 'requirements', 'submissions', 'takedowns', 'sweeps', 'escapes']) {
  if (!nameWords.has(w)) nameWords.set(w, 0);
}
/** "side controll" → "side control". The text comes back untouched when there is nothing to correct. */
export const readTypos = typoReader(nameWords, new Set([...haystack.values()].flatMap(wordsOf)), {
  sidecontrol: 'side control', halfguard: 'half guard', closedguard: 'closed guard', openguard: 'open guard', backcontrol: 'back control', northsouth: 'north south',
});

/** The rank of a record that only mentions the words: neither its name nor another name for it holds them. */
const MENTION_RANK = 11;

/** Search results split for the screen: records the words name, then the ones that only mention them. Order is kept. */
export function splitByName(list: Technique[], query: string): { named: Technique[]; mentions: Technique[] } {
  const q = readTypos(query);
  const mentions = plain(q) ? list.filter((t) => searchRank(t, q) >= MENTION_RANK) : [];
  return { named: list.filter((t) => !mentions.includes(t)), mentions };
}

/** The one search behind the library, the log sheet and every technique picker: filters, then the best match first. */
export function searchTechniques(f: TechniqueFilter, list: Technique[] = TECHNIQUES): Technique[] {
  const q = f.q ? readTypos(f.q) : '';
  const words = q ? norm(q).split(/\s+/).filter(Boolean) : [];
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
    const rank = new Map(out.map((t) => [t.id, searchRank(t, q)]));
    // equal matches: the position itself before what is done from it, then by name
    out.sort((a, b) => rank.get(a.id)! - rank.get(b.id)! || Number(b.category === 'position') - Number(a.category === 'position') || a.name.localeCompare(b.name));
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
