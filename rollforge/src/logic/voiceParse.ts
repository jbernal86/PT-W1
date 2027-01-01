// Turns a spoken or typed sentence into a PROPOSED journal entry. Pure text rules, runs on the device.
// The result is always shown to the user for review before anything is saved.
//
// How techniques are read: every technique, position and known-but-missing name in the text is found first, then the verbs around
// them ("cues") are read with their subject and any negation. The guiding rule is that a wrong record is worse than a question:
// success needs a plain "I did it" sentence, and anything less clear is returned in `pending` for the user to decide.
import type { PositionId, PositionOutcome, Session, SessionPositionOutcome, SessionTechnique, SessionType, Technique, TechniqueCategory, TechniqueOutcome } from '../data/types';

/** Something the text mentions that the parser will not decide alone. */
export interface PendingTechnique {
  /** stable within one parse, for list keys */
  key: string;
  /** the words as written (normalised) */
  text: string;
  /** library records it could mean. One id means the technique is known and only the outcome is open. */
  candidates: string[];
  /** what happened, or null when the text does not say it clearly */
  outcome: TechniqueOutcome | null;
  count?: number;
}

export interface ParsedLog {
  patch: Partial<Session>;
  /** human-readable list of what was understood, for the review screen */
  understood: string[];
  /** text that matched nothing and stays in the notes */
  leftover: string;
  /** mentions that need the user: which technique, what happened, or both. Never part of `patch`. */
  pending: PendingTechnique[];
  /** technique names that are not in the library. They stay in the notes; shown so nothing is dropped silently. */
  unknown: string[];
}

/** The longest session the form accepts, in minutes. */
export const MAX_SESSION_MIN = 480;
const MIN_SESSION_MIN = 5;
const MAX_ROUNDS = 40;
/** A figure in minutes straight after "rounds" up to this long is the length of one round. */
const MAX_ROUND_MIN = 15;

const NUM_WORDS: Record<string, number> = {
  zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30,
  forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90,
};
const NUM = String.raw`(\d+(?:\.\d+)?|${Object.keys(NUM_WORDS).sort((x, y) => y.length - x.length).join('|')})`;
const toNum = (s: string): number => (s in NUM_WORDS ? NUM_WORDS[s] : Number(s));

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/defence/g, 'defense');
const norm = (s: string) => fold(s).replace(/[^a-z0-9.\s'-]/g, ' ').replace(/\s+/g, ' ').trim();

const TYPE_WORDS: [RegExp, SessionType][] = [
  [/\bopen mat\b/, 'open-mat'],
  [/\bcompeted\b|(?<!\b(?:for|next|upcoming|before|until|my first|a) )\b(?:competition|tournament)\b(?! (?:pace|class|team|training|prep|is|next|in))/, 'competition'],
  [/\bprivate( lesson)?\b/, 'private'], [/\bseminar\b/, 'seminar'], [/\bclass\b/, 'class'],
  [/\b(drilling|drill session|drilled only)\b/, 'drilling'], [/\b(solo|by myself|at home)\b/, 'solo'],
  [/\b(lifting|lifted|weights|conditioning|strength (?:and|training|work|session)|s c session|gym (?:session|workout)|hit the gym)\b/, 'conditioning'],
];

// ------------------------------------------------------------------------------------------------
// Names

/** Normal form for names and for the event text: one spelling, no hyphens, contractions opened up. */
function canon(s: string): string {
  return fold(s)
    .replace(/\b(can)(?:not|'?t)\b/g, '$1 not')
    .replace(/\bwon'?t\b/g, 'will not')
    .replace(/\b(could|did|does|do|would|should|was|were|is|are|has|have|had)n'?t\b/g, '$1 not')
    .replace(/\b(i|we|they|he|she|you)'(?:ve|m|re|d|ll|s)\b/g, '$1')
    .replace(/'d\b/g, 'ed').replace(/'s\b/g, 's')
    .replace(/\bdefens(e|es|ive)\b/g, 'defenc$1')
    .replace(/\barm[ -]bar/g, 'armbar').replace(/\bknee bar/g, 'kneebar').replace(/\bjiu[ -]jitsu\b/g, 'bjj')
    .replace(/[-/]/g, ' ').replace(/'/g, '');
}

/** Words worth correcting when misspelt. Only distinctive ones: an ordinary English word must never turn into a technique. */
const SPELL = ['armbar', 'kimura', 'triangle', 'guillotine', 'omoplata', 'americana', 'ezekiel', 'scissor', 'toreando', 'butterfly', 'kneebar', 'turtle', 'takedown', 'underhook', 'control'];
const SPELL_KEEP = new Set(['american', 'americans', 'controls', 'controlled', 'scissors', 'ezequiel', 'torreando', 'toreada']);

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function respell(word: string): string {
  if (word.length < 5 || SPELL_KEEP.has(word)) return word;
  const [stem, tail] = word.endsWith('s') ? [word.slice(0, -1), 's'] : [word, ''];
  if (SPELL.some((v) => v === stem || (word.startsWith(v) && word.length <= v.length + 3))) return word;
  for (const v of SPELL) if (stem[0] === v[0] && editDistance(stem, v) <= (v.length >= 8 ? 2 : 1)) return v + tail;
  return word;
}

const POSITION_WORDS: [string, PositionId][] = [
  ['closed guard', 'closed-guard'], ['full guard', 'closed-guard'], ['open guard', 'open-guard'],
  ['half guard', 'half-guard'], ['bottom half', 'half-guard'], ['top half', 'half-guard'], ['deep half', 'half-guard'],
  ['butterfly guard', 'butterfly-guard'], ['de la riva guard', 'de-la-riva'], ['de la riva', 'de-la-riva'], ['dlr', 'de-la-riva'], ['spider guard', 'spider-lasso'], ['lasso guard', 'spider-lasso'], ['lasso', 'spider-lasso'],
  ['x guard', 'x-guard-slx'], ['single leg x', 'x-guard-slx'], ['slx', 'x-guard-slx'], ['seated guard', 'seated-guard'],
  ['side control', 'side-control'], ['side mount', 'side-control'], ['cross side', 'side-control'], ['cem quilos', 'side-control'], ['north south', 'north-south'],
  ['knee on belly', 'knee-on-belly'], ['knee on stomach', 'knee-on-belly'], ['knee ride', 'knee-on-belly'], ['knee mount', 'knee-on-belly'], ['kob', 'knee-on-belly'],
  ['mount', 'mount'], ['full mount', 'mount'], ['back control', 'back-control'], ['back mount', 'back-control'], ['rear mount', 'back-control'],
  ['the turtle', 'turtle'], ['turtle', 'turtle'], ['turtle position', 'turtle'], ['front headlock', 'front-headlock'], ['leg entanglement', 'leg-entanglement'], ['ashi garami', 'leg-entanglement'],
];
/** Names that are too close to ordinary words to be matched on their own. */
const SKIP_KEYS = new Set(['single', 'double', 'arm lock', 'the back', 'harness', 'butterfly', 'standing']);

/** Everyday names that no record lists. Ids missing from the library are ignored. */
const EXTRA_NAMES: Record<string, string[]> = {
  'rear naked': ['rear-naked-choke'], rnc: ['rear-naked-choke'], 'bow and arrow': ['bow-and-arrow-choke'], 'arm triangle': ['arm-triangle-choke'], 'head and arm': ['arm-triangle-choke'],
  'ankle lock': ['straight-ankle-lock'], 'foot lock': ['straight-ankle-lock'], footlock: ['straight-ankle-lock'], 'knee slide': ['knee-slice-pass'], 'knee slice': ['knee-slice-pass'], 'knee cut pass': ['knee-slice-pass'],
  bullfighter: ['toreando-pass'], 'half guard sweep': ['half-guard-underhook-sweep'], 'elbow knee escape': ['elbow-knee-mount-escape'],
  armlock: ['armbar-from-closed-guard', 'armbar-from-mount'], 'arm lock': ['armbar-from-closed-guard', 'armbar-from-mount'],
  'collar choke': ['cross-collar-choke-closed-guard', 'cross-collar-choke-from-mount'], 'cross choke': ['cross-collar-choke-closed-guard', 'cross-collar-choke-from-mount'],
  'mount escape': ['trap-and-roll-mount-escape', 'elbow-knee-mount-escape'], 'side control escape': ['side-control-guard-recovery', 'side-control-underhook-escape'],
  'armbar escape': ['armbar-defense-stack'], 'triangle escape': ['triangle-defense-posture'], 'rnc escape': ['rnc-defense'], 'rear naked choke escape': ['rnc-defense'],
  'back take': ['back-take-from-turtle', 'mount-to-back-take', 'arm-drag-to-back'],
  // spoken forms that the record's own name does not give
  'd arce': ['darce-choke'], wristlock: ['wrist-lock'], 'fireman carry': ['firemans-carry'], 'k guard': ['k-guard'], 'fifty fifty': ['fifty-fifty-guard'],
};
/** An everyday name that says less than the one record behind it: ask, even though there is only one candidate. */
const VAGUE = new Set(['armbar escape', 'triangle escape', 'rnc escape', 'rear naked choke escape', 'half guard sweep']);

/** Real techniques this library has no record of (yet). */
const NOT_IN_LIBRARY = [
  'heel hook', 'toe hold', 'wrist lock', 'wristlock', 'calf slicer', 'bicep slicer', 'biceps slicer', 'darce', 'd arce', 'anaconda', 'north south choke', 'baseball bat choke', 'baseball choke', 'loop choke', 'clock choke',
  'paper cutter', 'lapel choke', 'buggy choke', 'von flue choke', 'berimbolo', 'worm guard', 'rubber guard', 'gogoplata', 'twister', 'truck', 'crucifix', 'body lock pass', 'body triangle', 'long step', 'smash pass', 'x pass',
  'ankle pick', 'arm drag takedown', 'uchi mata', 'seoi nage', 'tomoe nage', 'sumi gaeshi', 'fireman carry', 'firemans carry', 'balloon sweep', 'lumberjack sweep', 'john wayne sweep', 'de la riva sweep', 'x guard sweep', 'old school',
  'k guard', 'granby roll', 'granby', 'imanari', 'aoki lock', 'z lock', 'estima lock', 'inside sankaku', 'fifty fifty', 'tarikoplata', 'mir lock',
];
const TECH_NOUN = 'choke|sweep|pass|takedown|throw|escape|lock|slicer|crank|trip|guard|defense';
const GENERIC_BEFORE = new Set((
  'a an the my his her their our your some any one two three few couple of more many several every each no and or but to i we he she they it on in at with from for by got get hit hits land landed did do not '
  + 'drilled worked work working good great nice bad new first last that this those these same another other all both also just then when guard mount back side standing big slick clean submission basic different various '
  + 'play played playing passed pass open pulled pull pulling recover recovered into his'
).split(' '));

type MentionKind = 'technique' | 'position' | 'unknown';
interface Mention { kind: MentionKind; text: string; ids: string[]; vague?: boolean; position?: PositionId }
interface Lexicon { entries: { key: string; m: Mention }[]; byId: Map<string, Technique>; positionRecord: Map<PositionId, string> }

const lexicons = new WeakMap<Technique[], Lexicon>();
function lexiconFor(techniques: Technique[]): Lexicon {
  const cached = lexicons.get(techniques);
  if (cached) return cached;
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const names = new Map<string, Set<string>>();
  const add = (raw: string, id: string) => {
    const key = canon(raw.replace(/\(.*?\)/g, ' ')).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (key.length < 3 || SKIP_KEYS.has(key)) return;
    if (!names.has(key)) names.set(key, new Set());
    names.get(key)!.add(id);
  };
  const positionRecord = new Map<PositionId, string>();
  for (const t of techniques) {
    if (t.category === 'position') { if (!positionRecord.has(t.position)) positionRecord.set(t.position, t.id); continue; }
    for (const n of [t.name, ...(t.aka ?? [])]) add(n, t.id);
    // "Armbar from Mount" is also just "armbar"; "Toreando Pass" is also "toreando"
    const plain = t.name.replace(/\(.*?\)/g, ' ').trim();
    const stem = plain.replace(/ from .*$/i, '');
    if (stem !== plain) add(stem, t.id);
    if (!/^(half|closed|open|side|back) /i.test(stem)) add(stem.replace(/ (choke|sweep|pass|takedown)$/i, ''), t.id);
  }
  for (const [key, ids] of Object.entries(EXTRA_NAMES)) {
    const known = ids.filter((id) => byId.has(id));
    if (known.length) names.set(key, new Set([...(names.get(key) ?? []), ...known]));
  }
  const entries: Lexicon['entries'] = [];
  for (const [key, ids] of names) {
    if (POSITION_WORDS.some(([w]) => w === key)) continue; // "knee ride" is the position first
    const list = [...ids];
    // a name that says less than its only record ("americana" for "Americana from Mount") is a question, not an answer
    const only = list.length === 1 ? byId.get(list[0])! : null;
    const narrower = !!only && / from /i.test(only.name) && !/ from /.test(key) && canon(only.name).startsWith(key + ' from ');
    entries.push({ key, m: { kind: 'technique', text: key, ids: list, ...(VAGUE.has(key) || narrower ? { vague: true } : {}) } });
  }
  for (const [key, position] of POSITION_WORDS) entries.push({ key, m: { kind: 'position', text: key, ids: [], position } });
  const have = new Set(entries.map((e) => e.key));
  for (const key of NOT_IN_LIBRARY) if (!have.has(key)) entries.push({ key, m: { kind: 'unknown', text: key, ids: [] } });
  entries.sort((a, b) => b.key.length - a.key.length || a.key.localeCompare(b.key));
  const lex = { entries, byId, positionRecord };
  lexicons.set(techniques, lex);
  return lex;
}

/** Positions a "from ..." phrase can mean, for narrowing "armbar from guard". */
const FROM_POSITION: [RegExp, PositionId[]][] = [
  [/^closed guard|^full guard/, ['closed-guard']], [/^half guard/, ['half-guard']], [/^guard|^open guard/, ['closed-guard', 'open-guard']],
  [/^(full )?mount/, ['mount']], [/^side( control| mount)?/, ['side-control']], [/^north south/, ['north-south']], [/^(the )?back/, ['back-control']], [/^turtle/, ['turtle']], [/^knee on belly/, ['knee-on-belly']],
];

/** Replace every name with a marker " @n ", so that verbs can be read without tripping over names such as "trap and roll". */
function markMentions(text: string, lex: Lexicon): { text: string; mentions: Mention[] } {
  const mentions: Mention[] = [];
  const mark = (m: Mention) => ` @${mentions.push(m) - 1} `;
  let out = ` ${text} `;
  for (const { key, m } of lex.entries) {
    if (!out.includes(key)) continue;
    out = out.replace(new RegExp(String.raw`(?<![a-z0-9@])${key}(?:s|es)?(?![a-z0-9])`, 'g'), () => mark({ ...m }));
  }
  // "a single", "shot a double": only as the object of a shot, so "every single round" is left alone
  out = out.replace(/(?<=\b(?:hit|shot|for|finished|landed|with|a|the) )(single|double)(?=\s*(?:$|[|,]|and\b|but\b|on\b|to\b|twice\b))/g, (w) => {
    const id = `${w}-leg-takedown`;
    return lex.byId.has(id) ? mark({ kind: 'technique', text: w, ids: [id] }) : w;
  });
  // someone's back is a position, unless it is the one that hurts
  out = out.replace(/(?<=\b(?:took|take|takes|taking|taken|got|get|getting|gave up|giving up|lost|attack|attacking|held|holding|from|escaped|escape|escaping|to|had|have|in|defending) )(?:the|my|his|her|their|a) back(?! (?:hurts?|is|was|felt|pain|sore|injury|foot|seat|door|half|of))\b/g,
    () => mark({ kind: 'position', text: 'back', ids: [], position: 'back-control' }));
  // "<something> choke" that no name covered
  out = out.replace(new RegExp(String.raw`\b([a-z]{3,}) (${TECH_NOUN})(?:s|es)?\b`, 'g'), (whole, first: string, noun: string) =>
    (GENERIC_BEFORE.has(first) ? whole : mark({ kind: 'unknown', text: `${first} ${noun}`, ids: [] })));
  // "closed guard armbars": the position is an adjective here, the same as "armbars from closed guard"
  out = out.replace(/@(\d+)\s+@(\d+)/g, (whole, a: string, b: string) => (mentions[Number(a)].kind === 'position' && mentions[Number(b)].kind === 'technique' && mentions[Number(b)].ids.length > 1 ? `@${b} from @${a}` : whole));
  // "got scissor swept", "was arm triangle choked"
  out = out.replace(new RegExp(String.raw`\b${BE}\s+(?:\w+\s+)?@(\d+)\s+(?:swept|passed|choked|tapped|submitted|subbed|thrown)\b`, 'g'), 'got caught in @$1');
  // "armbar from guard": use the position to pick the record, or admit there is none
  out = out.replace(/@(\d+)\s+(?:from|in)\s+(?:(@\d+)|(guard|side|back|the back)\b)/g, (whole, n: string, posMark: string | undefined, word: string | undefined) => {
    const m = mentions[Number(n)];
    if (m.kind !== 'technique' || (m.ids.length === 1 && !m.vague)) return whole;
    const pos = posMark ? mentions[Number(posMark.slice(1))] : null;
    if (posMark && pos?.kind !== 'position') return whole;
    const allowed = pos ? [pos.position!] : FROM_POSITION.find(([re]) => re.test(word!))?.[1] ?? [];
    const ids = m.ids.filter((id) => allowed.includes(lex.byId.get(id)!.position));
    m.text = `${m.text} from ${pos?.text ?? word}`;
    m.vague = false;
    m.ids = ids;
    if (!ids.length) m.kind = 'unknown';
    return `@${n} `;
  });
  return { text: out.replace(/\s+/g, ' '), mentions };
}

// ------------------------------------------------------------------------------------------------
// Cues

type Kind =
  | 'none'           // says it did not happen, is only planned, or cannot be told
  | 'do' | 'attempt' | 'fail' | 'worked'
  | 'against' | 'near-against' | 'against-me' | 'fended-me' | 'tap'
  | 'stuck' | 'held-me' | 'defend' | 'cannot-defend' | 'struggle'
  | 'drill' | 'learn' | 'intent';

const ADV = String.raw`(?:(?:really|quite|even|ever|just|finally|actually|totally|always|constantly|repeatedly|still|also|again|seem to|manage to|managed to|get to|able to|consistently|either|once|ultimately|eventually|properly|fully|completely)\s)*`;
const DID = String.raw`hit|hits|landed|got|gets|finished|submitted|subbed|swept|caught|pulled off|completed|executed|secured|locked up|locked in|locked|sank|sunk|nailed|threw|scored|choked`;
const DO_BASE = String.raw`hit|land|get|finish|submit|sub|sweep|pass|catch|pull off|complete|execute|secure|lock up|lock in|lock|sink|nail|throw|score|find|do|apply|make|use|take|hold|keep|close|set up|tap|work|connect|lands?|worked|click|happen|there|choke|pull`;
const DOING = String.raw`hitting|landing|getting|finishing|submitting|sweeping|passing|catching|completing|locking|nailing|throwing|choking|tapping|having|sinking`;
const NOT = String.raw`(?:(?:could|can|did|would|do|does|was|were|is|am|are|have|has|had|will) not|never|unable to|not able to|not)`;
const BE = String.raw`(?:got|get|gets|getting|gotten|was|were|been|being)`;
const HURT = String.raw`caught|tapped out|tapped|submitted|subbed|swept|passed|choked out|choked|finished|thrown|taken down|beaten|beat|nailed|hit|dropped|stacked|dominated`;
const ME_VERB = String.raw`(?:${DID}|passed|tapped|hits|catches|beat|beats|took|takes|nails|sweeps|passes|submits|taps|stacked|${DOING}|catch|submit|finish|hit|sub)`;
const HOLD_ME = String.raw`(?:had|has|put|mounted|held|kept|keeps|pinned|trapped|smashed|crushed|flattened|holding|keeping|pinning|smashing)`;
const PEOPLE = String.raw`(?:him|her|them|someone|somebody|everyone|people|(?:my|his|the|a|an|one|two|three|four|another|some|this|that|\d+)\s(?:\w+\s){0,2}?(?:partners?|opponents?|belts?|guys?|girls?|dudes?|kids?|people|person|friend|buddy|teammates?|wrestlers?|woman|man|women|men))`;
const COUNT = String.raw`(?:once|twice|(?:\w+)\stimes|x\s?\d+|\d+\s?x)`;

/** "nobody", as who did it or who it was done to: the sentence says the thing did not happen. */
const NOBODY = String.raw`(?:nobody|no one|no body|none of (?:them|em|the (?:guys|girls)|my partners))`;

const CUES: [Kind, RegExp][] = ([
  ['none', String.raw`${NOBODY} ${ADV}(?:(?:could|can|was able to|managed to|got to|did|does|has|had) ${ADV})?(?:(?:got|get) ${ADV})?(?:${ME_VERB}|${DO_BASE}|escaped?|defended?|stopped|got out(?: of)?)(?: out)?(?: me(?: out)?)?`],
  ['none', String.raw`(?:${ME_VERB}|got|get)(?: out)? ${NOBODY}`],
  ['intent', String.raw`(?:want(?:ed)? to|wanna|needs?(?: to| more)?|(?<!i )have to|has to|gotta|should|would (?:have|like|love)|(?:am|is|are|was) going to|gonna|plan(?:ning)? (?:to|on)|hop(?:e|ing) to|wish|next (?:time|class|week|session)|goal|if i|if he|if she|remember to|must|ask(?:ed)? (?:coach|about)|questions? about|tomorrow|how to (?:stop|avoid))`],
  // someone failed to do it to me
  ['fended-me', String.raw`(?:${NOT}|almost|nearly|tried to|trying to|failed to|unable to) ${ADV}(?:${ME_VERB}|get|sweep|pass|tap|take|choke|sub) me\b`],
  ['cannot-defend', String.raw`(?:${NOT}|failed to|unable to|struggled to|struggling to|hard to|almost|nearly) ${ADV}(?:escaped?|defended?|stop|get out of|get out|got out of|get away from|shake|break|survive|block|counter|prevent|avoid|deal with|handle|recover(?: guard)?(?: from)?|get off)(?: (?:from|out of))?`],
  ['cannot-defend', String.raw`(?:no (?:answer|escape|way out)|nothing) (?:for|to|from|of)`],
  ['none', String.raw`(?:did |do |was )?not (?:just|only) \w+`],
  ['none', String.raw`${NOT} ${ADV}(?:get |getting |got )?${ADV}(?:stuck|trapped|pinned|flattened|smashed)(?: (?:in|under))?`],
  ['none', String.raw`${NOT} ${ADV}(?:(?:get|getting|got|been) ${ADV}(?:${HURT})|tap(?:ped)?(?= to| from| out)|caught)(?: (?:in|by|with|to|from))?`],
  ['near-against', String.raw`(?:almost|nearly|about to|close to) ${ADV}(?:(?:got|get|was|getting|being) ${ADV}(?:${HURT})|(?:tap(?:ped|ping)?)(?= (?:to|from|out))|caught(?= (?:in|by|with)))(?: (?:in|by|with|to|from))?`],
  ['fail', String.raw`(?:${NOT}|failed to|failing to|struggled to|struggling to|no (?:luck|success) (?:with|on)|without|almost|nearly|close to|so close (?:to|on)|came close (?:to|with|on)) ${ADV}(?:(?:${DO_BASE}|${DID}|passed|tapped|${DOING}|working)(?: (?:him|her|them)(?: (?:with|in|to))?)?\b)?(?: it\b| that\b)?`],
  ['none', String.raw`${NOT} ${ADV}[a-z]+`],
  ['none', String.raw`no(?= (?:more )?@)|instead of|rather than`],
  ['against-me', String.raw`${ME_VERB} me\b(?! to)`],
  ['held-me', String.raw`${HOLD_ME} me\b`],
  ['fail', String.raw`(?:kept |keep |keeps )?${BE} ${ADV}(?:stuffed|defended|blocked|countered|shut down|denied|stopped|reversed|thwarted)`],
  ['stuck', String.raw`(?:(?:kept|keep) )?(?:${BE} |am )?${ADV}(?:stuck|trapped|pinned|flattened out|flattened|squashed|buried|held down)(?: ${COUNT}| again| all \w+)*(?: (?:in|under|underneath|beneath|inside|by|from|at|on))?(?: (?:the )?bottom(?: of| in)?)?`],
  ['stuck', String.raw`(?:${BE} ${ADV}(?:smashed|crushed|mauled|destroyed)|(?:smashed|crushed)(?= (?:in|under|from)))(?: (?:in|under|underneath|from|by))?(?: (?:the )?bottom(?: of| in)?)?`],
  ['stuck', String.raw`(?:spent|lived|stayed|was|were) (?:\w+ ){0,6}?(?:under|underneath|(?:on|at) (?:the )?bottom (?:of|in))|(?:kept|keep) (?:ending up|landing|finding myself|winding up) (?:in|under|underneath|on (?:the )?bottom (?:of|in))`],
  ['against', String.raw`(?:had |having |kept |keep |keeps )?(?:my (?:guard|back|legs?|arm|neck) )?${BE} ${ADV}(?:my (?:guard|back|legs?|arm|neck) )?${ADV}(?:${HURT})(?: ${COUNT}| again| repeatedly)?(?: (?:in|by|with|to|from|via|on))?`],
  ['against', String.raw`(?:had to )?tap(?:ped|ping)?(?: out)?(?: ${COUNT}| again| early| quickly| fast)?(?: \w+)? (?:to|from|because of|due to|on)(?= )`],
  ['against', String.raw`caught (?=(?:\w+ )?(?:in|by|with|under)\b)(?!${PEOPLE})(?:\w+ )?(?:in|by|with|under)|(?:submitted|swept|passed|finished|beaten|choked(?: out)?|thrown) by|lost (?:to|by|via)|(?:fell|fall|falling) (?:for|into|to|victim to)|walked into|ran into|ate|gave up|give up|giving up|succumbed to|gave away`],
  ['defend', String.raw`(?:defend(?:ed|ing|s)?|escap(?:e|es|ed|ing)|surviv(?:ed|ing)|block(?:ed|ing)|stuffed|stuffing|stopped|shut down|stopping|avoided|avoiding|countered|(?:got|get|getting|slipped|worked|wriggled|fought|popped|rolled|bridged|shrimped|squirmed|made it|broke) (?:my way )?(?:out of|out from|free (?:of|from)|out)|fought off|fighting off|shook off|got off|re ?guarded|reguarded|recovered(?: (?:my )?(?:full |closed |half )?guard)?|got (?:my )?guard back)(?: from| out of| under)?`],
  ['learn', String.raw`(?:learn(?:ed|t|ing)?(?: how to| about)?|(?:was |were |got )?(?:taught|shown|introduced to)(?: how to)?|(?:showed|teaches|teaching|shows|showing|taught|demonstrated|demoed|explained|introduced)(?: (?:us|me))?(?: how to)?|covered|watched|studied|studying|(?:lesson|class|seminar|video|details?|instruction) (?:on|about)|technique of the day(?: was)?|new technique)`],
  ['drill', String.raw`(?:drill(?:ed|ing|s)?(?: on)?|repp?ed|reps(?: of| on| for)?|repetitions(?: of)?|work(?:ed|ing)? (?:on|through)|working|practi[cs](?:ed|ing|e)|went over|going over|ran through|focus(?:ed|sing|ing)? (?:on|was)|focus|warm(?:ed)? up with|reviewed|reviewing|refin(?:ed|ing)|polished|polishing|positionals?(?: sparring)?(?: from| in)?|played with|worked(?= (?:my |the |some |a |a lot of |his |more |mostly )?@))`],
  ['do', String.raw`(?:(?:got|forced|earned|scored|had|took) (?:a|the|one|two|three|another|my first|some|\d+) (?:taps?|subs?|submissions?|finish|finishes|wins?|sweeps?)|(?:made|forced|got) ${PEOPLE} (?:to )?tap|won|beat ${PEOPLE})(?: ${COUNT})?(?: (?:with|from|by|via|to|off|on|using))?`],
  ['do', String.raw`(?:tapped(?: out)?|tap) (?:out )?${PEOPLE}(?: out)?(?: ${COUNT})?(?: (?:with|from|by|via|to|in|using))?`],
  ['attempt', String.raw`(?:tried|trying|try|attempted|attempting|attempts?|went for|go(?:ing|es)? for|goes for|went after|shot(?: for| in for| in on)?|shooting(?: for)?|set up|setting up|hunt(?:ed|ing)(?: for)?|fish(?:ed|ing) for|look(?:ed|ing) for|threw up|chas(?:ed|ing)|messed (?:up|with|around with)|experimented with|played around with)(?: (?:to|a|the|an))?(?: ${ADV}(?:${DO_BASE})\b)?(?! up)`],
  ['fail', String.raw`(?:failed|fails|failing|fell apart|no luck|missed|missing|botched|blew|fumbled|lost|slipped off|was close|got close|came close|so close)(?: (?:it|that|on|with))?`],
  ['struggle', String.raw`(?:struggl(?:ed|ing|e)|trouble|problems?|hard time|difficulty|suck(?:ed)? at|bad at|weak)(?: (?:with|in|from|under|against|at|on))?`],
  ['do', String.raw`(?:${DID}|caught|passed(?= (?:with|using|via|him|her|them|his|her|their|the|my|@))|(?:kept|started|was|been|am|keep|be) (?:${DOING})|managed(?= (?:a|an|the|one|two|\d|@))|(?:able|managed) to (?:${DO_BASE})|took(?= (?:his|her|their|the)? ?@))(?: ${PEOPLE}(?: ${COUNT})?(?: (?:with|in|by|via|from|using|to|on))?)?`],
  ['tap', String.raw`tap(?:s|ped)(?: out)?`],
  ['worked', String.raw`(?:is |was |were |are |been |kept )?(?:worked|working|works|landed|clicked)`],
] as [Kind, string][]).map(([k, src]) => [k, new RegExp(String.raw`(?<![a-z0-9@])(?:${src})(?![a-z0-9])`, 'g')]);

interface Cue { kind: Kind; at: number; end: number; text: string }

function findCues(s: string): Cue[] {
  const out: Cue[] = [];
  let pos = 0;
  while (pos < s.length) {
    let best: Cue | null = null;
    for (const [kind, re] of CUES) {
      re.lastIndex = pos;
      const m = re.exec(s);
      if (m && m[0].length && (!best || m.index < best.at)) best = { kind, at: m.index, end: m.index + m[0].length, text: m[0] };
    }
    if (!best) break;
    out.push(best);
    pos = best.end;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// Who did it

/** 'other' is a third person who may have done it to someone else: "a guy hit an omoplata". */
type Who = 'me' | 'them' | 'other' | 'unclear';
const THEM_NP = String.raw`(?:(?:my|his|the|a|an|one|another|some|this|that|big|bigger) )?(?:\w+ )?(?:partner|opponent|(?:white|blue|purple|brown|black|grey|yellow|orange|green) ?belt|guy|girl|dude|kid|teammate|wrestler|buddy|friend|training partner|coach|professor|prof|instructor|teacher|sensei|man|woman|somebody|someone|everyone|everybody)s?`;
const SUBJECT = new RegExp(String.raw`(?<![a-z0-9@])(i|we|he|she|they|who)(?![a-z0-9])|(?:^|(?<=[,|] ?|\b(?:and|but|then|while|when|because|so|where|before|after|once|until|though|although|as|today|tonight) ))\s*(${THEM_NP})(?![a-z0-9])`, 'g');

const isThem = (w: Who) => w === 'them' || w === 'other';

/** The person an active verb at `at` belongs to. Journals drop "I", so an opponent only carries over an "and" or "but", not a comma. */
function subjectAt(s: string, at: number): Who {
  const before = s.slice(0, at);
  let who: Who = 'me';
  let end = 0;
  SUBJECT.lastIndex = 0;
  for (let m = SUBJECT.exec(before); m; m = SUBJECT.exec(before)) {
    who = m[1] === 'i' || m[1] === 'we' ? 'me' : m[1] || /partner|opponent|belt|teammate|buddy|friend/.test(m[2]) ? 'them' : 'other';
    end = m.index + m[0].length;
  }
  if ((who === 'them' || who === 'other') && before.slice(end).includes(',')) return 'unclear';
  return who;
}

/** Words that may stand right before a dropped "I" ("then hit a triangle"). Anything else could be a person's name. */
const BEFORE_I = new Set((
  'i we and then but also finally actually just even managed to able today tonight yesterday again eventually once twice so still later after class mat rounds round rolling live sparring rolls minutes hours gi nogi training trained '
  + 'was kept did have had really first almost always once never where when while until times end night morning me@ drilling practice now or both only instantly well'
).split(' '));
const subjectIsNamed = (s: string, at: number): boolean => {
  const before = s.slice(0, at).trimEnd();
  if (!before || /[,|]$/.test(before)) return false;
  const last = before.split(/\s+/).pop()!;
  return !(BEFORE_I.has(last) || last.startsWith('@') || /^\d+$/.test(last) || last.endsWith('ly'));
};

/** Words allowed between "hit" and the technique for the sentence to count as a plain success. */
const PLAIN = new RegExp(String.raw`^(?:\s|(?:a|an|the|my|his|her|their|one|two|three|four|five|six|another|some|few|couple|several|multiple|of|nice|good|clean|slick|sweet|sick|beautiful|perfect|smooth|solid|quick|first|same|again|finally|and|with|in|by|via|from|using|on|to|off|both|also|really|very|late|early|twice|once|times|time|x|plus|then|flying|mounted|deep|tight|standing|guard|\d+|@\d+|${PEOPLE})(?![a-z0-9]))*$`);

// ------------------------------------------------------------------------------------------------
// Events

interface Event { m: Mention; outcome: TechniqueOutcome | null; count: number; by: Who }
interface PosEvent { position: PositionId; outcome: PositionOutcome; count: number }

const ATTACKS: TechniqueCategory[] = ['submission', 'sweep', 'pass', 'takedown', 'transition', 'control'];

function decide(kind: Kind, who: Who, attack: boolean, o: { plain: boolean; using: boolean; mine: boolean; onMe: boolean; named: boolean; teaching: boolean }): TechniqueOutcome | null {
  if (kind === 'drill') return 'drilled';
  if (kind === 'learn') return o.teaching ? null : 'learned';
  if (kind === 'none' || kind === 'intent' || kind === 'struggle' || kind === 'tap') return null;
  if (kind === 'against-me' || kind === 'held-me') return attack ? 'got-caught' : null;
  if (kind === 'fended-me') return attack ? 'defended' : null;
  if (o.onMe) return !attack ? null : kind === 'fail' ? 'defended' : kind === 'do' || kind === 'worked' || kind === 'against' ? 'got-caught' : null;
  if (who === 'them' || who === 'other') {
    if (!attack || (who === 'other' && (kind === 'do' || kind === 'worked'))) return null;
    switch (kind) {
      case 'do': case 'worked': return o.mine ? null : 'got-caught';
      case 'fail': return o.mine ? null : 'defended';
      case 'defend': return 'attempted';
      case 'against': case 'cannot-defend': return o.mine ? 'hit' : null;
      case 'near-against': return o.mine ? 'attempted' : null;
      default: return null;
    }
  }
  switch (kind) {
    case 'against': case 'stuck': return attack ? 'got-caught' : null;
    case 'near-against': return attack ? 'defended' : null;
    case 'do': return who === 'me' && o.plain && !o.named ? 'hit' : null;
    case 'worked': return who === 'me' ? 'hit' : null;
    case 'attempt': case 'fail': return who === 'me' && !o.named ? 'attempted' : null;
    case 'defend': return who !== 'me' ? null : o.using || !attack ? 'hit' : 'defended';
    case 'cannot-defend': return o.using || !attack ? 'attempted' : 'got-caught';
    default: return null;
  }
}

function countIn(s: string): number {
  const m = s.match(/^\s*(?:(?:on|against) \w+ )?(?:(once|twice)|(\w+) times|x ?(\d+)|(\d+) ?x)(?![a-z0-9])/);
  if (!m) return 1;
  if (m[1]) return m[1] === 'twice' ? 2 : 1;
  const n = toNum(m[2] ?? m[3] ?? m[4]);
  return Number.isInteger(n) && n >= 1 && n <= 50 ? n : 1;
}

const FORM_SEP = '|';

function readEvents(text: string, mentions: Mention[], lex: Lexicon): { events: Event[]; positions: PosEvent[]; touched: PositionId[]; taps: number } {
  const events: Event[] = [];
  const positions: PosEvent[] = [];
  const touched: PositionId[] = [];
  let taps = 0;
  let last: { event?: Event; position?: PositionId; stuck?: boolean } | null = null;

  for (const raw of text.split(FORM_SEP)) {
    const question = raw.includes('?');
    const s = raw.replace(/\?/g, ' ').replace(/\s+/g, ' ');
    const cues: Cue[] = [];
    for (const c of findCues(s)) {
      const prev = cues[cues.length - 1];
      const gap = prev ? s.slice(prev.end, c.at) : '';
      const sameClause = !!prev && !/[,@]|\bbut\b/.test(gap);
      // "worked on escaping mount", "need to drill the armbar": the first verb says what kind of statement this is
      if (sameClause && (prev.kind === 'intent' || ((prev.kind === 'drill' || prev.kind === 'learn') && gap.trim().split(/\s+/).filter(Boolean).length <= 2 && /^\w+ing\b|^(?:hit|finish|escape|defend|land|set up)\b/.test(c.text)))) continue;
      if (/\b(?:him|her|them|partner|opponent)\s*$/.test(s.slice(0, c.at)) && c.kind === 'stuck') { cues.push({ ...c, kind: 'none' }); continue; }
      cues.push(c);
    }
    const marks = [...s.matchAll(/@(\d+)/g)].map((m) => ({ at: m.index, end: m.index + m[0].length, m: mentions[Number(m[1])] }));
    const isTech = (m: Mention) => m.kind !== 'position';
    const attackOf = (m: Mention) => (m.ids.length ? m.ids.every((id) => ATTACKS.includes(lex.byId.get(id)!.category)) : !/escape|defense|guard$/.test(m.text));

    // which cue governs each mention: the nearest one before it, unless a comma starts a clause that is more than a list
    const governor = new Map<number, Cue | null>();
    marks.forEach((k, i) => {
      const c = [...cues].reverse().find((x) => x.end <= k.at) ?? null;
      const between = c ? s.slice(c.end, k.at) : '';
      const comma = between.lastIndexOf(',');
      const broken = comma >= 0 && !PLAIN.test(between.slice(comma + 1));
      const but = /\bbut\b/.test(between);
      const intentOver = c?.kind === 'intent' && comma >= 0;
      governor.set(i, c && !broken && !but && !intentOver ? c : null);
    });
    const owned = new Set([...governor.values()]);

    const items: ({ at: number; mark: number } | { at: number; cue: Cue })[] = [
      ...marks.map((k, i) => ({ at: k.at, mark: i })), ...cues.map((cue) => ({ at: cue.at, cue })),
    ].sort((a, b) => a.at - b.at);

    for (const it of items) {
      if ('mark' in it) {
        const k = marks[it.mark];
        const cue = governor.get(it.mark) ?? null;
        const nextStop = Math.min(...[...marks.map((x) => x.at), ...cues.map((x) => x.at), s.length].filter((x) => x >= k.end));
        const after = s.slice(k.end, nextStop);
        const wordBefore = (s.slice(0, k.at).match(/(\w+)\s*(?:(?:a|an|the|my|his|her|their|full|top|bottom)\s+)*$/) ?? [])[1] ?? '';
        const countBefore = s.slice(cue?.end ?? 0, k.at).match(new RegExp(String.raw`(?:^|\s)(\d+|two|three|four|five|six)\s*$`));
        const cueCount = cue ? cue.text.match(/\b(twice|(\w+) times)\b/) : null;
        let count = Math.max(countIn(after), countBefore ? toNum(countBefore[1]) : 1, cueCount ? countIn(' ' + cueCount[0]) : 1);

        if (k.m.kind === 'position') {
          const p = k.m.position!;
          if (cue?.kind !== 'intent' && !question) touched.push(p);
          last = { position: p };
          if (!cue || question) continue;
          const first = !/@/.test(s.slice(cue.end, k.at));
          const aside = ['from', 'to', 'into', 'with', 'while', 'for'].includes(wordBefore) && !first;
          const travel = ['to', 'into'].includes(wordBefore);
          if (aside || (travel && cue.kind !== 'stuck' && !/\bto$/.test(cue.text))) continue;
          const who = subjectAt(s, cue.at);
          const mine = !isThem(who);
          const caughtIn = cue.kind === 'against' && /\b(?:caught|held)\b.* (?:in|under)$/.test(cue.text);
          if ((cue.kind === 'stuck' && mine) || cue.kind === 'held-me' || (cue.kind === 'cannot-defend' && mine) || (cue.kind === 'struggle' && mine && /(?:in|under|from|with)$/.test(cue.text)) || (caughtIn && mine)) {
            positions.push({ position: p, outcome: 'stuck', count });
            last = { position: p, stuck: true };
          } else if (cue.kind === 'defend' && who === 'me') {
            positions.push({ position: p, outcome: 'escaped', count });
          } else if ((cue.kind === 'drill' || cue.kind === 'learn') && first && lex.positionRecord.has(p)) {
            events.push({ m: { ...k.m, ids: [lex.positionRecord.get(p)!] }, outcome: cue.kind === 'drill' ? 'drilled' : 'learned', count: 1, by: 'me' });
          }
          continue;
        }

        const attack = attackOf(k.m);
        const onMe = /^\s*(?:\w+\s){0,2}?(?:on|against) me\b/.test(after) || /^\s*(?:\w+\s){0,2}?(?:on|against) me\b/.test(s.slice(k.end));
        let outcome: TechniqueOutcome | null = null;
        let by: Who = 'me';
        if (cue) {
          by = cue.kind === 'against-me' || cue.kind === 'held-me' || cue.kind === 'fended-me' || onMe ? 'them' : subjectAt(s, cue.at);
          const between = s.slice(cue.end, k.at);
          outcome = decide(cue.kind, by, attack, {
            plain: PLAIN.test(between), using: /^(?:with|using|via|by)$/.test(wordBefore), mine: /\bmy\s*(?:\w+\s+)?$/.test(s.slice(0, k.at)), onMe,
            named: by === 'me' && subjectIsNamed(s, cue.at), teaching: by === 'me' && /^(?:taught|teach|show|demo|explain)/.test(cue.text) && /\bi\s*$/.test(s.slice(0, cue.at)),
          });
          // "got the back with an arm drag" after a comma list keeps its verb; words we cannot read in between do not
          if (outcome && outcome !== 'got-caught' && outcome !== 'hit' && between.trim().split(/\s+/).length > 9) outcome = null;
        } else {
          // the verb can come after the name: "the triangle kept failing", "knee slice worked twice", "a kimura got me"
          const c = cues.find((x) => x.at >= k.end);
          const gap = c ? s.slice(k.end, c.at) : '';
          if (c && !/[,@]/.test(gap) && !/\b(?:i|he|she|they|we|but|and|then)\b/.test(gap) && gap.trim().split(/\s+/).filter(Boolean).length <= 3) {
            if (c.kind === 'worked') { outcome = 'hit'; count = Math.max(count, countIn(s.slice(c.end))); }
            else if (c.kind === 'fail' || (c.kind === 'attempt' && /^attempts?/.test(c.text))) outcome = 'attempted';
            else if (c.kind === 'against-me' && attack) { outcome = 'got-caught'; by = 'them'; }
            else if (c.kind === 'fended-me' && attack) { outcome = 'defended'; by = 'them'; }
          }
          if (onMe && attack) { outcome = 'got-caught'; by = 'them'; }
        }
        if (/^\s*attempts?\b/.test(s.slice(k.end)) && outcome === 'hit') outcome = 'attempted';
        if (question) outcome = null;
        const event: Event = { m: k.m, outcome, count, by };
        events.push(event);
        last = { event };
        continue;
      }

      // a verb with no name of its own says something about the last thing mentioned: "went for an armbar but he escaped"
      const { cue } = it;
      const who = subjectAt(s, cue.at);
      if (owned.has(cue)) {
        // "tapped from pressure in side control": a tap, with no technique to hang it on
        if (cue.kind === 'against' && /\btap/.test(cue.text) && !isThem(who) && !marks.some((k, i) => governor.get(i) === cue && k.m.kind !== 'position')) taps += 1;
        continue;
      }
      if ((cue.kind === 'against' && /tap|submitted|subbed|choked|caught/.test(cue.text) && !isThem(who)) || (cue.kind === 'against-me' && /tap|submit|sub/.test(cue.text)) || (cue.kind === 'tap' && who === 'me')) {
        const m = cue.text.match(/\b(once|twice|\w+ times)\b/);
        const n = Math.max(m ? countIn(' ' + m[0]) : 1, countIn(s.slice(cue.end)));
        const e = last?.event;
        if (e && isThem(e.by) && (e.outcome === null || e.outcome === 'defended')) e.outcome = 'got-caught';
        else if (e?.outcome !== 'got-caught' || !s.includes('@')) taps += n;
        continue;
      }
      if (!last) continue;
      const pronoun = /\b(?:it|that)$/.test(cue.text) || /^\s*(?:it|that)\b/.test(s.slice(cue.end));
      const e = last.event;
      const sameSentence = marks.some((k) => k.end <= cue.at);
      if (!sameSentence && !pronoun) continue;
      if (last.position) {
        if (cue.kind === 'stuck' && !isThem(who) && !last.stuck) { positions.push({ position: last.position, outcome: 'stuck', count: countIn(s.slice(cue.end)) }); last.stuck = true; }
        else if (cue.kind === 'cannot-defend' && !isThem(who) && !last.stuck) { positions.push({ position: last.position, outcome: 'stuck', count: 1 }); last.stuck = true; }
        else if (cue.kind === 'defend' && !isThem(who)) positions.push({ position: last.position, outcome: 'escaped', count: countIn(s.slice(cue.end)) });
        continue;
      }
      if (!e || question) continue;
      const submission = e.m.ids.length ? e.m.ids.every((id) => lex.byId.get(id)!.category === 'submission') : true;
      if (isThem(e.by)) {
        if (cue.kind === 'defend' && !isThem(who)) e.outcome = 'defended';
        else if (cue.kind === 'fail' && who !== 'me' && e.outcome === null) e.outcome = 'defended';
        else if (cue.kind === 'cannot-defend' && !isThem(who) && e.outcome === null) e.outcome = 'got-caught';
      } else {
        const undone = cue.kind === 'fail' || (cue.kind === 'defend' && isThem(who));
        if (undone && (e.outcome === null || (pronoun && e.outcome !== 'got-caught') || (e.outcome === 'hit' && submission))) e.outcome = 'attempted';
        else if (cue.kind === 'defend' && who === 'me' && e.outcome === 'got-caught') e.outcome = 'defended';
        else if (cue.kind === 'do' && pronoun && who === 'me' && !subjectIsNamed(s, cue.at) && e.outcome !== 'got-caught') e.outcome = 'hit';
        else if (((cue.kind === 'tap' && isThem(who)) || (cue.kind === 'do' && /tap|sub|finish/.test(cue.text) && who === 'me')) && submission && (e.outcome === 'attempted' || e.outcome === null)) e.outcome = 'hit';
      }
    }
  }
  return { events, positions, touched, taps };
}

const LIVE: TechniqueOutcome[] = ['hit', 'attempted', 'got-caught', 'defended'];

/** One technique has one outcome in a session. Practice gives way to what happened live; a real contradiction goes back to the user. */
function settle(outcomes: (TechniqueOutcome | null)[]): TechniqueOutcome | null {
  const set = new Set(outcomes.filter((o): o is TechniqueOutcome => o !== null));
  const live = LIVE.filter((o) => set.has(o));
  if (live.length === 0) return set.has('drilled') ? 'drilled' : set.has('learned') ? 'learned' : null;
  const forMe = set.has('hit') ? 'hit' : set.has('attempted') ? 'attempted' : null;
  const againstMe = set.has('got-caught') ? 'got-caught' : set.has('defended') ? 'defended' : null;
  return forMe && againstMe ? null : forMe ?? againstMe;
}

/** Words for events: spelling fixed, "armbarred me" opened up into verb + name, sentences split on "|". */
function eventText(input: string): string {
  let t = canon(input).replace(/(\d)\.(\d)/g, '$1 $2').replace(/&/g, ' and ').replace(/\+/g, ' and ')
    .replace(/[.!;\n\r()]+/g, ` ${FORM_SEP} `).replace(/\?+/g, ` ? ${FORM_SEP} `).replace(/:/g, ' ').replace(/[^a-z0-9\s|,?]/g, ' ');
  t = t.split(/(\s+|,)/).map((w) => (/^[a-z]+$/.test(w) ? respell(w) : w)).join('');
  const verbed = String.raw`(armbar|triangle|kimura|guillotine|omoplata|americana)(?:red|ed|d)`;
  t = t.replace(new RegExp(String.raw`\b(got|get|getting|was|were|been|being) (again |also )?${verbed}\b`, 'g'), 'got caught in $3')
    .replace(new RegExp(String.raw`\b${verbed} me\b`, 'g'), 'caught me with $1')
    .replace(new RegExp(String.raw`\b${verbed}\b`, 'g'), 'hit $1 on');
  t = t.replace(/\b(knee slice|knee cut|leg drag|arm drag|collar drag|double leg|single leg)(?:ged|d)\b/g, '$1 passed').replace(new RegExp(String.raw`\b(?:kept |keep )?${BE} mounted\b`, 'g'), 'was in mount');
  return t.replace(/\bfrom (?:(?:the|my|his|her|their|top|full|bottom) )+(?=(?:mount|side|closed|half|open|guard|turtle|knee on|north)\b)/g, 'from ')
    .replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
}

// ------------------------------------------------------------------------------------------------

export function parseLog(input: string, techniques: Technique[], now: Date = new Date()): ParsedLog {
  const text = ' ' + norm(input) + ' ';
  const patch: Partial<Session> = {};
  const understood: string[] = [];
  let leftover = text;
  const eat = (m: RegExpMatchArray | null) => { if (m) leftover = leftover.replace(m[0], ' '); };

  // duration
  let m: RegExpMatchArray | null = text.match(/\bhalf an hour\b/);
  let mins: number | null = null;
  if (m) { mins = 30; eat(m); }
  else if ((m = text.match(new RegExp(String.raw`(?<!\b(?:${NUM}|half|half an) )\bhour and a half\b`)))) { mins = 90; eat(m); }
  else if ((m = text.match(new RegExp(String.raw`(?<![\d.])\b${NUM}\s*(?:and a half\s*)?(hours?|hrs?|h)(?:\b|(?=\d))`)))) {
    mins = toNum(m[1]) * 60;
    const rest = text.slice((m.index ?? 0) + m[0].length);
    if (/and a half/.test(m[0]) || /^\s*and a half\b/.test(rest)) mins += 30;
    const extra = rest.match(new RegExp(String.raw`^\s*(?:and\s*)?${NUM}\s*(?:minutes?|mins?)`)) ?? (/h$/.test(m[2]) ? rest.match(/^(\d\d)\b/) : null);
    if (extra) mins += toNum(extra[1]);
    eat(m);
  }
  else {
    // "5 rounds of 5 minutes", "5x5 min", "5 minutes each": the length of a round, not of the session
    const found = [...text.matchAll(new RegExp(String.raw`(?<![\d.])\b${NUM}\s*(?:minutes?|mins?)\b(?![\s-]*(?:rounds?|rest|rolls?|each)\b)`, 'g'))]
      .find((x) => {
        const before = text.slice(0, x.index);
        return !/\d\s*x\s*$/.test(before) && !(toNum(x[1]) <= MAX_ROUND_MIN && /\b(?:rounds?|rolls?)(?: (?:of|at|each|for|x))?\s+$/.test(before));
      });
    if (found) { m = found; mins = toNum(found[1]); eat(found); }
  }
  // outside what the form accepts is a slip of the finger, not a session: leave the field alone
  if (mins !== null && mins >= MIN_SESSION_MIN && mins <= MAX_SESSION_MIN) { patch.durationMin = Math.round(mins); understood.push(`${patch.durationMin} minutes`); }

  // rounds
  m = text.match(/\b(\d+)\s*x\s*\d+\s*(?:minutes?|mins?|m)\b/) ?? text.match(new RegExp(String.raw`(?<![\d.])\b${NUM}\s*(?:(?:${NUM}[\s-]*(?:minute|min)\s+)|(?:(?!(?:minutes?|mins?|hours?|hrs?)\b)[a-z][a-z'-]*\s+)){0,2}?(?:rounds?|rolls?)\b`));
  if (m && !/^an?$/.test(m[1]) && toNum(m[1]) <= MAX_ROUNDS) { patch.rounds = Math.round(toNum(m[1])); understood.push(`${patch.rounds} rounds`); eat(m); }

  // attire
  if (/\b(no gi|nogi|no-gi)\b/.test(text)) { patch.attire = 'nogi'; understood.push('No-gi'); }
  else if (/\bgi\b/.test(text)) { patch.attire = 'gi'; understood.push('Gi'); }

  // type
  for (const [re, t] of TYPE_WORDS) {
    if (!re.test(text) || (t === 'drilling' && (patch.rounds ?? 0) > 0)) continue;
    patch.type = t; understood.push(t.replace('-', ' ')); break;
  }

  // intensity / feel
  if (/\b(light|easy|flow(ed| roll(ing|ed)?)?|chill)\b/.test(text)) patch.intensity = 2;
  if (/\b(hard|tough|intense|brutal|war|wars|exhausting|smashed)\b/.test(text)) patch.intensity = 4;
  if (/\b(hardest|all out|max effort|competition pace)\b/.test(text)) patch.intensity = 5;
  if (patch.intensity) understood.push(`Intensity ${patch.intensity}/5`);
  if (/(?<!\bnot )\b(felt (great|good|sharp|strong)|great session|good session)\b/.test(text)) patch.feel = 4;
  if (/\b(felt (bad|tired|slow|off|terrible|gassed)|rough session|bad session|(did not|didn't) feel (good|great))\b/.test(text)) patch.feel = 2;
  if (patch.feel) understood.push(`Felt ${patch.feel}/5`);

  // when
  if (/\b(yesterday|last night)\b/.test(text)) { const d = new Date(now); d.setDate(d.getDate() - 1); patch.date = isoLocal(d); understood.push('Yesterday'); }

  // submissions for (an explicit count)
  m = text.match(new RegExp(String.raw`\b(?:got|hit|landed)\s${NUM}\s(?:subs?|submissions?|taps?)\b`));
  if (m) patch.subsFor = toNum(m[1]);

  // techniques and positions
  const lex = lexiconFor(techniques);
  const marked = markMentions(eventText(input), lex);
  const read = readEvents(marked.text, marked.mentions, lex);
  const pending: PendingTechnique[] = [];
  const unknown: string[] = [];
  const ask = (text: string, candidates: string[], outcome: TechniqueOutcome | null, count: number) => {
    const same = pending.find((x) => x.text === text && x.outcome === outcome);
    if (same) { if (count > 1 || same.count) same.count = Math.max(same.count ?? 1, count); return; }
    pending.push({ key: `${pending.length}:${text}`, text, candidates, outcome, ...(count > 1 && outcome && LIVE.includes(outcome) ? { count } : {}) });
  };

  const sure = new Map<string, Event[]>();
  const vague = new Map<string, Event[]>();
  for (const e of read.events) {
    if (e.m.kind === 'unknown') { if (!unknown.includes(e.m.text)) unknown.push(e.m.text); continue; }
    const into = e.m.ids.length === 1 && !e.m.vague ? sure : vague;
    const key = into === sure ? e.m.ids[0] : e.m.text;
    into.set(key, [...(into.get(key) ?? []), e]);
  }
  const done: SessionTechnique[] = [];
  const total = (es: Event[], o: TechniqueOutcome | null) => es.filter((e) => e.outcome === o).reduce((n, e) => n + e.count, 0);
  for (const [id, es] of sure) {
    const outcome = settle(es.map((e) => e.outcome));
    if (!outcome) { ask(lex.byId.get(id)!.name, [id], null, 1); continue; }
    const n = LIVE.includes(outcome) ? total(es, outcome) : 1;
    done.push({ techniqueId: id, outcome, ...(n > 1 ? { count: n } : {}) });
  }
  for (const [word, es] of vague) {
    // each thing that happened is its own question: "tapped to an armbar, then hit one" is two different armbars
    const outcomes = [...new Set(es.map((e) => e.outcome))].filter((o, _, all) => o !== null || all.length === 1);
    for (const o of outcomes) ask(word, es[0].m.ids, o, total(es, o));
  }
  if (done.length) {
    patch.techniques = done;
    for (const d of done) understood.push(`${lex.byId.get(d.techniqueId)!.name}: ${d.outcome.replace('-', ' ')}`);
  }

  if (read.positions.length) {
    const merged: SessionPositionOutcome[] = [];
    for (const p of read.positions) {
      const same = merged.find((x) => x.position === p.position && x.outcome === p.outcome);
      if (same) same.count = (same.count ?? 1) + p.count;
      else merged.push({ position: p.position, outcome: p.outcome, ...(p.count > 1 ? { count: p.count } : {}) });
    }
    patch.positionOutcomes = merged;
    for (const p of merged) understood.push(`${p.position.replace(/-/g, ' ')}: ${p.outcome}`);
  }
  if (read.touched.length) patch.positions = [...new Set(read.touched)];

  // submissions against: only submissions count, a sweep or a pass "caught" is not a tap
  const caught = read.events.filter((e) => e.outcome === 'got-caught' && (e.m.kind === 'unknown' ? /choke|lock|hook|hold|slicer|darce|anaconda/.test(e.m.text) : e.m.ids.every((id) => lex.byId.get(id)!.category === 'submission')))
    .reduce((n, e) => n + e.count, 0);
  const against = Math.max(caught, read.taps);
  if (against > 0) { patch.subsAgainst = Math.min(50, against); understood.push(`${patch.subsAgainst} submissions against`); }
  if (patch.subsFor !== undefined) understood.push(`${patch.subsFor} submissions for`);

  for (const x of marked.mentions) leftover = leftover.replace(x.text, ' ');
  return { patch, understood, leftover: leftover.replace(/\s+/g, ' ').trim(), pending, unknown };
}

function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

/**
 * Whole sentences of the notes that gave nothing on their own, as written. Shown to the user next to the proposal, so a
 * sentence the rules cannot read ("Swept twice.") is never dropped without a word.
 */
export function unusedSentences(input: string, techniques: Technique[], now: Date = new Date()): string[] {
  return input
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((x) => x.trim())
    .filter((x) => /[a-z]{2}/i.test(x))
    .slice(0, 60)
    .filter((x) => { const p = parseLog(x, techniques, now); return Object.keys(p.patch).length === 0 && p.pending.length === 0 && p.unknown.length === 0; });
}
