// Notes, questions and bookmarks: what to bring back before the next relevant session, and how sessions link up.
// The app does not know when you will train again, so "before the next session" means: whenever this is read.
import type { PositionId, Session, StudyNote, Technique } from '../data/types';
import { problemById } from '../data/problems';
import { POSITION_LABEL } from '../data/types';
import { sortedSessions, isMatSession } from './analytics';
import { dayDiff, parseDate } from './dates';

/** An open note that matches nothing is shown anyway once it is this old. */
export const STALE_AFTER_DAYS = 14;

/** What you expect to train next, when you know. */
export interface NextSession { planId?: string; techniqueIds?: string[]; positions?: PositionId[]; problemIds?: string[] }
export interface Resurfaced { note: StudyNote; reasons: string[]; due: boolean }

interface Context { techniques: Map<string, string>; positions: Map<PositionId, string>; problems: Map<string, string>; plans: Map<string, string> }

function contextOf(sessions: Session[], techniques: Map<string, Technique>, next?: NextSession): Context {
  const c: Context = { techniques: new Map(), positions: new Map(), problems: new Map(), plans: new Map() };
  const put = <K,>(m: Map<K, string>, k: K, why: string) => { if (!m.has(k)) m.set(k, why); };
  // what you said comes first, so its wording wins over what the journal suggests
  next?.techniqueIds?.forEach((id) => put(c.techniques, id, 'on the list for this session'));
  next?.positions?.forEach((p) => put(c.positions, p, `about ${POSITION_LABEL[p].toLowerCase()}, which you plan to work on`));
  next?.problemIds?.forEach((p) => put(c.problems, p, 'about a problem you plan to work on'));
  if (next?.planId) put(c.plans, next.planId, 'part of the game plan you picked');

  const last = sortedSessions(sessions).filter(isMatSession).at(-1);
  if (last) {
    last.nextTechniqueIds?.forEach((id) => put(c.techniques, id, 'you meant to work on it next'));
    last.techniques.forEach((t) => put(c.techniques, t.techniqueId, 'you worked on it last time'));
    last.positionOutcomes?.filter((o) => o.outcome === 'stuck').forEach((o) => put(c.positions, o.position, `about ${POSITION_LABEL[o.position].toLowerCase()}, where you got stuck last time`));
    last.positions.forEach((p) => put(c.positions, p, `about ${POSITION_LABEL[p].toLowerCase()}, which came up last time`));
    last.problems?.forEach((p) => put(c.problems, p, 'about a problem you picked last time'));
    if (last.planId) put(c.plans, last.planId, 'part of the game plan you used last time');
  }
  // a position is relevant when a technique in the context starts there
  for (const [id] of c.techniques) {
    const t = techniques.get(id);
    if (t) put(c.positions, t.position, `about ${POSITION_LABEL[t.position].toLowerCase()}, where ${t.name} starts`);
  }
  return c;
}

/**
 * Open notes worth reading now: those whose date has arrived, those about what you just trained or plan to train,
 * those linked to nothing, and those that have waited a long time. `waiting` counts the open notes held back.
 */
export function resurface(input: { notes: StudyNote[]; sessions: Session[]; techniques: Technique[]; now: Date; next?: NextSession }): { items: Resurfaced[]; waiting: number } {
  const byId = new Map(input.techniques.map((t) => [t.id, t]));
  const c = contextOf(input.sessions, byId, input.next);
  const open = input.notes.filter((n) => n.status === 'open');
  const found: (Resurfaced & { score: number })[] = [];

  for (const note of open) {
    const due = !!note.due && parseDate(note.due).getTime() <= input.now.getTime();
    if (note.due && !due) continue; // dated for later: it waits
    const linked = !!(note.techniqueId || note.position || note.problemId || note.planId);
    const reasons: string[] = [];
    let score = 0;
    const match = (why: string | undefined, weight: number) => { if (why) { reasons.push(why); score = Math.max(score, weight); } };
    if (note.techniqueId) match(c.techniques.get(note.techniqueId), 4);
    if (note.planId) match(c.plans.get(note.planId), 3);
    if (note.problemId) match(c.problems.get(note.problemId), 3);
    const at = note.position ? c.positions.get(note.position) : undefined;
    match(at, at?.includes('where you got stuck') ? 5 : 3);
    if (!score && note.techniqueId) { const t = byId.get(note.techniqueId); if (t) match(c.positions.get(t.position), 2); }
    const age = dayDiff(parseDate(note.createdAt), input.now);
    if (due) { reasons.unshift('the date you set has arrived'); score += 10; }
    else if (!linked) reasons.push('not tied to one technique or position');
    else if (!score && age >= STALE_AFTER_DAYS) reasons.push(`open for ${age} days`);
    if (reasons.length) found.push({ note, reasons, due, score });
  }
  const kind = { question: 0, bookmark: 1, note: 2 } as const;
  found.sort((a, b) => b.score - a.score || kind[a.note.kind] - kind[b.note.kind] || b.note.createdAt.localeCompare(a.note.createdAt) || a.note.id.localeCompare(b.note.id));
  return { items: found.map(({ note, reasons, due }) => ({ note, reasons, due })), waiting: open.length - found.length };
}

/** Bookmarks in one demonstration, in playing order. */
export function bookmarksFor(notes: StudyNote[], demoId: string): StudyNote[] {
  return notes.filter((n) => n.moment?.demoId === demoId).sort((a, b) => a.moment!.step - b.moment!.step || (a.moment!.time ?? 0) - (b.moment!.time ?? 0));
}

type Link = Pick<StudyNote, 'techniqueId' | 'position' | 'planId' | 'sessionId' | 'problemId' | 'nodeId'>;
/** Notes that carry every link given, newest first. */
export function notesFor(notes: StudyNote[], link: Link): StudyNote[] {
  const keys = (Object.keys(link) as (keyof Link)[]).filter((k) => link[k]);
  if (!keys.length) return [];
  return notes.filter((n) => keys.every((k) => n[k] === link[k])).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

export function instructorQuestions(notes: StudyNote[]): { open: StudyNote[]; answered: StudyNote[] } {
  const q = notes.filter((n) => n.kind === 'question');
  return {
    open: q.filter((n) => n.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    answered: q.filter((n) => n.status === 'done').sort((a, b) => (b.resolvedAt ?? b.updatedAt).localeCompare(a.resolvedAt ?? a.updatedAt)),
  };
}

/** Earlier sessions this one could carry on from: same technique, problem, plan or position. Newest first. */
export function previousSessions(session: Session, sessions: Session[], techniques: Technique[], limit = 3): { session: Session; shared: string[] }[] {
  const name = new Map(techniques.map((t) => [t.id, t.name]));
  const mine = new Set([...session.techniques.map((t) => t.techniqueId), ...(session.nextTechniqueIds ?? [])]);
  return sortedSessions(sessions)
    .filter((s) => s.id !== session.id && s.date <= session.date)
    .reverse()
    .flatMap((s) => {
      const shared = [
        ...[...new Set([...s.techniques.map((t) => t.techniqueId), ...(s.nextTechniqueIds ?? [])])].filter((id) => mine.has(id)).map((id) => name.get(id) ?? id),
        ...(s.problems ?? []).filter((p) => session.problems?.includes(p)).map((p) => problemById(p)?.short ?? p),
        ...(session.planId && s.planId === session.planId ? ['the same game plan'] : []),
        ...s.positions.filter((p) => session.positions.includes(p)).map((p) => POSITION_LABEL[p]),
      ];
      return shared.length ? [{ session: s, shared }] : [];
    })
    .slice(0, limit);
}

const NEXT = /\b(next (?:time|class|session|week)|tomorrow|(?:want|need|have) to (?:work|focus) on)\b/i;

/** The sentences of typed or dictated notes that are clearly about next time. Offered to the user, never saved by itself. */
export function nextFocusFromText(notes: string, techniques: Technique[]): { text: string; techniqueIds: string[] } | null {
  const sentences = notes.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => NEXT.test(s));
  if (!sentences.length) return null;
  const text = sentences.join(' ');
  const low = text.toLowerCase();
  const names = techniques.flatMap((t) => [t.name, ...(t.aka ?? [])].map((n) => ({ id: t.id, n: n.toLowerCase() }))).filter((x) => x.n.length >= 4).sort((a, b) => b.n.length - a.n.length);
  const ids: string[] = [];
  let rest = low;
  for (const { id, n } of names) {
    if (!rest.includes(n)) continue;
    rest = rest.split(n).join(' '); // a longer name is not also counted as a shorter one inside it
    if (!ids.includes(id)) ids.push(id);
  }
  return { text, techniqueIds: ids };
}
