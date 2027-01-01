// What the AI coach is given: the log in plain text, built here so the user can read exactly what would be sent.
// Left out on purpose: name, academy, instructor, session notes and tags.
import { CATEGORY_LABEL, DAY_OFF_LABEL, POSITION_LABEL, type DayOff, type Profile, type Session, type Technique } from '../data/types';
import { PROBLEMS } from '../data/problems';
import { CURRICULUM } from '../data/curriculum';
import { attendance, calendar, recordStart } from './attendance';
import { suggestGate } from './youth';

export interface Turn { role: 'user' | 'assistant'; content: string }

const MAX_SESSIONS = 30;
const clip = (s: string, n = 160) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

function sessionLine(s: Session, name: (id: string) => string): string {
  const bits = [`${s.date.slice(0, 10)} ${s.type} ${s.attire} ${s.durationMin}min ${s.rounds} rounds`];
  if (s.intensity) bits.push(`intensity ${s.intensity}/5`);
  if (s.feel) bits.push(`felt ${s.feel}/5`);
  if (s.techniques.length) bits.push('techniques: ' + s.techniques.map((t) => `${name(t.techniqueId)} (${t.outcome}${t.count && t.count > 1 ? ` x${t.count}` : ''})`).join(', '));
  for (const o of ['stuck', 'escaped'] as const) {
    const at = (s.positionOutcomes ?? []).filter((p) => p.outcome === o).map((p) => POSITION_LABEL[p.position]);
    if (at.length) bits.push(`${o === 'stuck' ? 'stuck in' : 'escaped'}: ${at.join(', ')}`);
  }
  const probs = (s.problems ?? []).map((id) => PROBLEMS.find((p) => p.id === id)?.short).filter(Boolean);
  if (probs.length) bits.push('went wrong: ' + probs.join(', '));
  if (s.wins) bits.push('went well: ' + clip(s.wins));
  if (s.struggles) bits.push('struggled: ' + clip(s.struggles));
  if (s.next) bits.push('wants to work on: ' + clip(s.next));
  return '- ' + bits.join('; ');
}

/** The rule book's own words on what is limited, each rule once with the moves it applies to. */
function legalityNotes(techniques: readonly Technique[]): string[] {
  const rules = new Map<string, string[]>();
  for (const t of techniques) {
    for (const l of t.legality ?? []) {
      if (l.ruleset !== 'ibjjf' || !l.verified || !/illegal|prohibited|foul|disqualif/i.test(l.text)) continue;
      const text = l.text.replace(/^IBJJF Rules Book[^:]*:\s*/, '');
      rules.set(text, [...(rules.get(text) ?? []), t.name]);
    }
  }
  return [...rules].map(([text, names]) => `- ${names.join(', ')}: ${text}`);
}

export function coachBrief(input: { profile: Profile; sessions: Session[]; daysOff: DayOff[]; techniques: readonly Technique[]; with3d: ReadonlySet<string>; now: Date; focus?: { title: string; why: string } }): string {
  const { profile, sessions, daysOff, techniques, with3d, now } = input;
  const byId = new Map(techniques.map((t) => [t.id, t.name]));
  const name = (id: string) => byId.get(id) ?? 'a technique not in the library';
  const newest = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  const start = recordStart(sessions, daysOff, profile.createdAt);
  const a = attendance(sessions, daysOff, start, now);
  const weeks = calendar(sessions, daysOff, start, now, 8).filter((w) => w.some((d) => d.state !== 'before' && d.state !== 'future'));
  const r = profile.rank;

  const out = [
    `TODAY: ${calendar(sessions, daysOff, start, now, 1)[0].find((d) => d.today)!.key}`,
    `ATHLETE: ${r.system} ${r.belt} belt, ${r.stripes} stripes (as entered by the athlete). Target ${profile.weeklyTarget} sessions a week. ${profile.competes ? 'Competes.' : 'Does not say they compete.'} Gear: ${profile.attire}.`,
    profile.goals.length ? `GOALS: ${profile.goals.map((g) => clip(g, 80)).join('; ')}` : 'GOALS: none entered',
    `RECORD STARTS: ${start}. ${a.lastTrained === null ? 'No session logged yet.' : `Last session ${a.lastTrained} days ago.`}`,
    '',
    'WEEK BY WEEK (Monday to Sunday). "nothing logged" means unknown, not skipped:',
    ...weeks.map((w) => {
      const days = w.filter((d) => d.state !== 'before' && d.state !== 'future');
      const trained = days.filter((d) => d.state === 'trained').length;
      const off = days.filter((d) => d.state !== 'trained' && d.state !== 'blank').map((d) => `${d.key.slice(5)} ${DAY_OFF_LABEL[d.state as keyof typeof DAY_OFF_LABEL].toLowerCase()}`);
      const blank = days.filter((d) => d.state === 'blank' && !d.today).length;
      return `- week of ${w[0].key}: ${trained} trained${off.length ? `; did not train: ${off.join(', ')}` : ''}; ${blank} days with nothing logged`;
    }),
    '',
    `SESSIONS (newest first, ${Math.min(newest.length, MAX_SESSIONS)} of ${newest.length}):`,
    ...(newest.length ? newest.slice(0, MAX_SESSIONS).map((s) => sessionLine(s, name)) : ['- none']),
    '',
    'MOVES IN THE APP (* has a 3D demonstration):',
  ];
  const groups = new Map<string, string[]>();
  // The coach can only suggest what it is given, so a youth belt gets the same list the rest of the app suggests from.
  for (const t of techniques.filter(suggestGate(r, CURRICULUM))) {
    const key = POSITION_LABEL[t.position];
    groups.set(key, [...(groups.get(key) ?? []), `${t.name}${with3d.has(t.id) ? '*' : ''} (${CATEGORY_LABEL[t.category].toLowerCase()})`]);
  }
  for (const [pos, list] of groups) out.push(`- ${pos}: ${list.join(', ')}`);
  const notes = legalityNotes(techniques.filter(suggestGate(r, CURRICULUM)));
  if (notes.length) out.push('', 'IBJJF NOTES (current rule book, in force from 1 January 2027):', ...notes);
  if (input.focus) out.push('', `THE APP'S FOCUS FOR TODAY: ${input.focus.title}. ${input.focus.why}`);
  return out.join('\n');
}

export const COACH_RULES = `You are the coach inside a Brazilian Jiu-Jitsu training app, talking to the athlete whose log is below.
- Use only what the log says. When it is too thin to say something, say so and name what to log.
- A day with nothing logged is unknown. Never call it a skipped day.
- Name moves exactly as the app lists them. If a useful move is not listed, say it is not in the app.
- Tell them to check technique advice with their instructor.
- If the athlete is on a youth belt, talk only about positions, escapes, defenses and what their instructor teaches. Never coach a submission, slam, neck lock or leg lock.
- Never explain how to finish a heel hook, neck crank or slam.
- Judge competition legality only from the IBJJF NOTES below. If a move is limited for their belt or age, say so. Where there is no note, do not state that it is legal. Tell them to check the event rules.
- Stay consistent with the app's focus for today unless the log gives a clear reason, and say the reason.
- Never say or suggest whether they are ready for, or close to, a stripe or belt.
- No medical advice. If they marked hurt or sick, do not tell them to train through it; suggest they get it checked.
- If they describe a knock to the head, being choked unconscious, neck pain with numbness or weakness, or a joint that popped or swelled, tell them to stop training and see a doctor today. Worsening headache, repeated vomiting, a seizure or passing out is an emergency.
- Be direct, warm and short: under 220 words unless they ask for more. Plain text only, no markdown. End with what to do next session.`;

export const OVERALL_ASK = 'Coach me on the whole picture: how consistent I have been, what keeps going wrong, what is working, and the two or three things to focus on next.';

/** The first turn carries the rules and the log; Claude keeps nothing between calls. */
export function coachInput(brief: string, turns: Turn[]): Turn[] {
  return turns.map((t, i) => (i === 0 ? { role: t.role, content: `${COACH_RULES}\n\nTHE LOG:\n${brief}\n\nTHE ATHLETE ASKS: ${t.content}` } : t));
}
