// Turns a spoken or typed sentence into a PROPOSED journal entry. Pure text rules, runs on the device.
// The result is always shown to the user for review before anything is saved.
import type { Session, SessionTechnique, SessionType, Technique, TechniqueOutcome } from '../data/types';

export interface ParsedLog {
  patch: Partial<Session>;
  /** human-readable list of what was understood, for the review screen */
  understood: string[];
  /** text that matched nothing and stays in the notes */
  leftover: string;
}

const NUM_WORDS: Record<string, number> = {
  zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30,
  forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90,
};
const NUM = String.raw`(\d+(?:\.\d+)?|${Object.keys(NUM_WORDS).join('|')})`;
const toNum = (s: string): number => (s in NUM_WORDS ? NUM_WORDS[s] : Number(s));

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.\s'-]/g, ' ').replace(/\s+/g, ' ').trim();

const TYPE_WORDS: [RegExp, SessionType][] = [
  [/\bopen mat\b/, 'open-mat'], [/\bcompetition|tournament|competed\b/, 'competition'], [/\bprivate( lesson)?\b/, 'private'], [/\bseminar\b/, 'seminar'],
  [/\b(drilling|drill session|drilled only)\b/, 'drilling'], [/\b(solo|by myself|at home)\b/, 'solo'], [/\b(lifting|conditioning|strength|s&c|gym)\b/, 'conditioning'], [/\bclass\b/, 'class'],
];

const OUTCOME_CUES: [RegExp, TechniqueOutcome][] = [
  [/\b(got caught|caught (in|with|by)|tapped to|got tapped|got submitted|submitted by|got swept|got passed)\b/, 'got-caught'],
  [/\b(defended|escaped|survived)\b/, 'defended'],
  [/\b(hit|landed|finished|got|tapped (him|her|them|someone|a|my)|submitted|swept|passed|caught (him|her|them|someone|a|my))\b/, 'hit'],
  [/\b(tried|attempted|went for|almost|nearly)\b/, 'attempted'],
  [/\b(drilled|repped|reps of|worked on|practi[cs]ed)\b/, 'drilled'],
  [/\b(learned|learnt|was taught|we covered|covered|showed|shown|new technique)\b/, 'learned'],
];

/** Find the outcome cue closest before position `at` within the same clause. */
function outcomeBefore(text: string, at: number): TechniqueOutcome | null {
  const clauseStart = Math.max(text.lastIndexOf('.', at), text.lastIndexOf(',', at), text.lastIndexOf(' and then ', at), text.lastIndexOf(' but ', at), text.lastIndexOf(';', at), 0);
  const clause = text.slice(clauseStart, at);
  let best: { i: number; o: TechniqueOutcome } | null = null;
  for (const [re, o] of OUTCOME_CUES) {
    const g = new RegExp(re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(clause))) if (!best || m.index > best.i) best = { i: m.index, o };
  }
  return best?.o ?? null;
}

export function parseLog(input: string, techniques: Technique[]): ParsedLog {
  const text = ' ' + norm(input) + ' ';
  const patch: Partial<Session> = {};
  const understood: string[] = [];
  let leftover = text;
  const eat = (m: RegExpMatchArray | null) => { if (m) leftover = leftover.replace(m[0], ' '); };

  // duration
  let m: RegExpMatchArray | null = text.match(/\bhalf an hour\b/);
  if (m) { patch.durationMin = 30; eat(m); }
  else if ((m = text.match(new RegExp(String.raw`\b${NUM}\s*(?:and a half\s*)?(hours?|hrs?|h)\b`)))) {
    let mins = toNum(m[1]) * 60;
    const rest = text.slice((m.index ?? 0) + m[0].length);
    if (/and a half/.test(m[0]) || /^\s*and a half\b/.test(rest)) mins += 30;
    const extra = text.slice((m.index ?? 0) + m[0].length).match(new RegExp(String.raw`^\s*(?:and\s*)?${NUM}\s*(?:minutes?|mins?)`));
    if (extra) mins += toNum(extra[1]);
    patch.durationMin = Math.round(mins);
    eat(m);
  }
  else if ((m = text.match(new RegExp(String.raw`\b${NUM}\s*(?:minutes?|mins?)\b(?!\s*(?:rounds?|rest))`)))) {
    // "5 minute rounds" is round length, not session length
    const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 8);
    if (!/^\s*rounds?/.test(after)) { patch.durationMin = Math.round(toNum(m[1])); eat(m); }
  }
  if (patch.durationMin) understood.push(`${patch.durationMin} minutes`);

  // rounds
  m = text.match(new RegExp(String.raw`\b${NUM}\s*(?:\w+\s){0,2}?(?:rounds?|rolls?)\b`));
  if (m && toNum(m[1]) <= 30) { patch.rounds = toNum(m[1]); understood.push(`${patch.rounds} rounds`); eat(m); }

  // attire
  if (/\b(no gi|nogi|no-gi)\b/.test(text)) { patch.attire = 'nogi'; understood.push('No-gi'); }
  else if (/\bgi\b/.test(text)) { patch.attire = 'gi'; understood.push('Gi'); }

  // type
  for (const [re, t] of TYPE_WORDS) if (re.test(text)) { patch.type = t; understood.push(t.replace('-', ' ')); break; }

  // intensity / feel
  if (/\b(light|easy|flow(ed| roll(ing|ed)?)?|chill)\b/.test(text)) patch.intensity = 2;
  if (/\b(hard|tough|intense|brutal|war|wars|exhausting|smashed)\b/.test(text)) patch.intensity = 4;
  if (/\b(hardest|all out|max effort|competition pace)\b/.test(text)) patch.intensity = 5;
  if (patch.intensity) understood.push(`Intensity ${patch.intensity}/5`);
  if (/\b(felt (great|good|sharp|strong)|great session|good session)\b/.test(text)) patch.feel = 4;
  if (/\b(felt (bad|tired|slow|off|terrible|gassed)|rough session|bad session)\b/.test(text)) patch.feel = 2;
  if (patch.feel) understood.push(`Felt ${patch.feel}/5`);

  // when
  if (/\byesterday\b/.test(text)) { const d = new Date(); d.setDate(d.getDate() - 1); patch.date = isoLocal(d); understood.push('Yesterday'); }

  // submissions for / against (counts)
  m = text.match(new RegExp(String.raw`\b(?:got|hit|landed)\s${NUM}\s(?:subs?|submissions?|taps?)\b`));
  if (m) { patch.subsFor = toNum(m[1]); understood.push(`${patch.subsFor} submissions for`); }
  m = text.match(new RegExp(String.raw`\b(?:tapped|got tapped|got submitted|got caught)\s${NUM}\s(?:times?|x)\b`));
  if (m) { patch.subsAgainst = toNum(m[1]); understood.push(`${patch.subsAgainst} submissions against`); }

  // techniques: longest name / alias first so "armbar from mount" wins over "mount"
  const names: { id: string; key: string }[] = [];
  for (const t of techniques) {
    for (const n of [t.name, ...(t.aka ?? [])]) {
      const key = norm(n.replace(/\(.*?\)/g, ''));
      if (key.length >= 4) names.push({ id: t.id, key });
    }
  }
  names.sort((a, b) => b.key.length - a.key.length);
  const found = new Map<string, SessionTechnique>();
  let scan = text;
  for (const { id, key } of names) {
    const idx = scan.indexOf(' ' + key);
    if (idx < 0) continue;
    const end = idx + 1 + key.length;
    if (/[a-z0-9]/.test(scan[end] ?? ' ') && scan[end] !== 's') continue; // whole word (allow plural)
    const outcome = outcomeBefore(text, idx + 1) ?? 'drilled';
    if (!found.has(id)) found.set(id, { techniqueId: id, outcome });
    scan = scan.slice(0, idx + 1) + ' '.repeat(key.length) + scan.slice(end);
    leftover = leftover.replace(key, ' ');
  }
  if (found.size) {
    patch.techniques = [...found.values()];
    const byId = new Map(techniques.map((t) => [t.id, t.name]));
    for (const f of found.values()) understood.push(`${byId.get(f.techniqueId)} — ${f.outcome.replace('-', ' ')}`);
    const got = patch.techniques.filter((x) => x.outcome === 'got-caught').length;
    if (got && patch.subsAgainst === undefined) patch.subsAgainst = got;
  }

  return { patch, understood, leftover: leftover.replace(/\s+/g, ' ').trim() };
}

function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}
