// The Library's search. A name is searched as it always was (data/techniques). A question in plain words ("how do I
// get out of side control") is answered with records that already exist and links to screens that already exist: the
// "What went wrong" plan, the position explorer or the study plan. Nothing here is written about technique, and when
// the question is not understood the answer is an ordinary search, or nothing.
import { CURRICULUM, stageId } from '../data/curriculum';
import type { Side } from '../data/positionGuide';
import { problemById, type ProblemId } from '../data/problems';
import { TECHNIQUES, isChoke, readTypos, searchTechniques, type TechniqueFilter } from '../data/techniques';
import { ADULT_BELTS, POSITION_LABEL, type PositionId, type Rank, type Technique } from '../data/types';
import { sentenceCase } from '../ui/names';
import { explorePosition } from './positionExplorer';
import { problemsWritten } from './problems';
import { isYouth, suggestGate, YOUTH_NOTE } from './youth';

type MyRank = Pick<Rank, 'system' | 'belt'>;

export interface AnswerLink { to: string; title: string; sub: string }
export interface LibraryResult {
  techniques: Technique[];
  /** a plain sentence about what is listed; absent for an ordinary search */
  note?: string;
  /** screens that answer the question */
  links: AnswerLink[];
  /** what a mistyped query was read as */
  readAs?: string;
  youthNote?: string;
}

interface Answer { note: string; list: Technique[]; links: AnswerLink[] }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/defence/g, 'defense').replace(/[^a-z0-9]+/g, ' ').trim();
const NAMES = new Set(TECHNIQUES.flatMap((t) => [t.name, ...(t.aka ?? [])]).map(plain));

/** words that make it a sentence about your own training rather than a name */
const SENTENCE = /\b(how|what|why|when|where|which|should|can|cant|cannot|do|does|i|im|ive|my|me|someone|somebody|they|them|their|keeps?|getting|get|got|stop|help)\b/;
/** words that carry nothing to search for */
const FILLER = new Set(('a am an and are at away back be been being belt best better bjj can cannot cant do does dont down each for from get gets getting go got have help here ' +
  'how i im in into is it ive jiu jitsu just keep keeps know learn like me more move moves my need new not of off on one or out please should so some someone somebody ' +
  'stop technique techniques that the their them there they this time to too up use want was way ways what when where which while who why will with without would you your').split(' '));

const byIds = (ids: string[]) => ids.flatMap((id) => TECHNIQUES.find((t) => t.id === id) ?? []);
const unique = (list: Technique[]) => [...new Set(list)];
const ofCategory = (...c: Technique['category'][]) => TECHNIQUES.filter((t) => c.includes(t.category));
/** the belt it is usually introduced at, then by name */
const inStudyOrder = (list: Technique[]) => [...list].sort((a, b) => ADULT_BELTS.indexOf(a.level) - ADULT_BELTS.indexOf(b.level) || a.name.localeCompare(b.name));

// ------------------------------------------------------------------------------------------------
// Links to screens

const planLink = (id: ProblemId): AnswerLink => ({ to: `/train/wrong/${id}`, title: `Plan: ${problemById(id)!.title}`, sub: 'What went wrong: what to read, what to drill and what to ask' });
const positionLink = (position: PositionId, side: Side): AnswerLink =>
  ({ to: `/learn/positions/${position}?side=${side}`, title: `${POSITION_LABEL[position]}, ${side}`, sub: 'Positions: what matters first, your options and theirs' });
const BEFORE_CLASS: AnswerLink = { to: '/train/next', title: 'Before class', sub: 'Today’s focus, from your own journal' };
const RULES: AnswerLink = { to: '/compete/rules', title: 'Competition rules', sub: 'Published rules by organizer, with their sources' };
const WENT_WRONG: AnswerLink = { to: '/train/wrong', title: 'What went wrong', sub: 'Pick the problem and get a round to agree with a partner' };
const studyLink = (stage?: string): AnswerLink => ({ to: '/learn/curriculum' + (stage ? `?stage=${stage}` : ''), title: 'Study plan', sub: 'Suggested study goals by belt, and published rules, each labeled' });
/** offered when a search finds nothing */
export const BROWSE_LINKS: AnswerLink[] = [{ to: '/learn/positions', title: 'Positions', sub: 'Start from where you were' }, WENT_WRONG];

// ------------------------------------------------------------------------------------------------
// What the question names

const POSITIONS: [PositionId, RegExp][] = [
  ['back-control', /\b(back control|back mount|rear mount|back take|(?<!flat on )(?<!lying on )(my|the|their|his|her|your) back)\b/],
  ['side-control', /\b(side control|side mount|cross side|sidecontrol)\b/],
  ['knee-on-belly', /\b(knee on (the )?(belly|stomach)|knee ride)\b/],
  ['north-south', /\bnorth south\b/],
  ['mount', /\bmount(ed)?\b/],
  ['turtle', /\bturtled?\b/],
  ['closed-guard', /\b(closed|full) guard\b/],
  ['half-guard', /\bhalf guard\b/],
  ['butterfly-guard', /\bbutterfly\b/],
  ['open-guard', /\bopen guard\b/],
  ['standing', /\b(standing|on (my|the) feet|takedowns?|take ?downs?|taken down|take (someone|somebody|them|him|her|people) down)\b/],
];

/** submissions people name, and the records that defend against each */
const SUBMISSIONS: [RegExp, string, string[]][] = [
  [/\barm ?bar\w*/, 'the armbar', ['armbar-defense-stack', 'armbar-escape-bottom']],
  [/\btriangl\w*/, 'the triangle', ['triangle-defense-posture']],
  [/\bguillotin\w*/, 'the guillotine', ['guillotine-defense']],
  [/\b(rnc|rear naked|mata leao)\b/, 'the rear naked choke', ['rnc-defense']],
  [/\b(kimuras?|americanas?|key ?locks?|shoulder locks?)\b/, 'shoulder locks', ['shoulder-lock-defense']],
  [/\b(leg ?locks?|heel ?hooks?|(ankle|foot) ?locks?|knee ?bars?|toe ?holds?)\b/, 'leg locks', ['straight-ankle-lock-escape', 'leg-entanglement-escape', 'heel-hook-awareness']],
];
const CHOKE_DEFENSES = ['rnc-defense', 'guillotine-defense', 'triangle-defense-posture'];
const CHOKE_WITH_DEFENSE = new Set(['rear-naked-choke', 'guillotine-choke', 'triangle-choke']);

const is = {
  belt: /\b(belts?|stripes?|promot\w*|grading|graded|requirements?|syllabus)\b/,
  drill: /\b(drill\w*|practi[cs]\w*|train(ing)?|work on|improve|get(ting)? better|warm ?ups?)\b/,
  injury: /\b(hurts?|hurting|pain(ful)?|injur\w*|sore|popped|swollen|concussion|passed out)\b/,
  escape: /\b(escap\w*|get(ting)? (out|off|away|free)|out of|off me|stuck|trapped|pinned|held down|under(neath)?|surviv\w*|recover\w* (my )?guard|get(ting)? (my )?guard back|(takes?|taking|took|taken) my back|(someone|somebody|they|he|she) (is |are |gets? )?on my back|(has|have|had|got) my back)\b/,
  stop: /\b(stop\w*|defen\w*|prevent\w*|avoid\w*|protect\w*|counter\w*|not (get|be)\w*|getting|being|got caught|tapped)\b/,
  /** on the receiving end of a submission */
  caught: /\b(tapped|submitted|tapping out|caught in submissions?)\b|\b(stop|prevent|avoid|defen)\w*\b.{0,15}\bsubmi\w+/,
  /** underneath, without saying where */
  under: /\b(out from under|on top of me|pinned|held down|stuck (underneath|on (the )?bottom)|under(neath)? (someone|somebody|them|him|her|people))\b/,
  standUp: /\b(stand(ing)?|get(ting)?) (back )?(up )?(to (my|your) feet)\b|\bstand(ing)? (back )?up\b/,
  keepOut: /\b(stop|prevent|avoid|defen|counter)\w*\b.{0,25}\bpass/,
  swept: /\bswept\b|\b(stop|prevent|avoid|defen|counter|block)\w*\b.{0,25}\bsweep/,
  rules: /\b(legal|illegal|rules?|allowed|banned)\b/,
  smashed: /\b(smash\w*|crush\w*|flatten\w*|squash\w*|heavy|heavier|bigger|larger|big (guy|partner|person|opponent|people|one))/,
  choke: /\b(chok\w+|strang\w+)\b/,
  losingBack: /\b(los\w+|keeps?|holds?|holding|stay\w*|slip\w*)\b.{0,20}\b(back control|the back|their back|his back|her back)\b/,
  takingBack: /\b(tak\w+|get(ting)?( to| on)?) (the|their|his|her|someones) back\b/,
  guardPassed: /\b(get|gets|getting|got|been|being) passed\b|\bget(ting)? (my )?guard back\b|\b(recover\w*|regain\w*) (my |the )?guard\b|\bpass(es|ed|ing)? my\b|\b(my )?guard\b.{0,20}\bpassed\b|\bguard retention\b|\b(keep|retain|recover|losing|lose)\w* (my )?guard\b|\bpass\w* my guard\b/,
  sweep: /\bsweep\w*\b/,
  pass: /\b(pass(ing|es)?|get(ting)? past|open(ing)? (the |their |a )?(closed )?guard|break(ing)? (the |their |a )?(closed )?guard)\b/,
  new: /\b(what (should|do|can) i (learn|study)|what to (learn|study)|where (do|should|can) i (start|begin)|(i am|im) (a )?(new|beginner)|new to (bjj|jiu jitsu))\b/,
  may: /\b(can|may) (i|you|we)\b.*\b(belt|compet\w*|tournament)\b/,
  finish: /\b(submit\w*|submissions?|finish\w*|attack\w*|tap (someone|somebody|them|him|her|people))\b/,
  hold: /\b(keep|hold|maintain|stay)\w*\b/,
  reach: /\b(get|getting|go|move|moving) (to |into )?(the )?(mount|side control|knee on belly)\b/,
};

/** escapes and defenses for one position, the plan's order first, then the movements it is built on */
function wayOut(position: PositionId, rank: MyRank, plan?: ProblemId): Technique[] {
  const view = explorePosition(position, position === 'closed-guard' ? 'top' : 'bottom', { rank, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: [] });
  // inside a closed guard the way out is to open and pass it; on your feet it is not to be taken down
  const own = position === 'closed-guard' ? [...view.transitions, ...view.defenses]
    : position === 'standing' ? [...view.basics, ...view.defenses]
      : [...view.escapes, ...view.defenses];
  const listed = byIds(own.map((x) => x.id));
  const planned = plan ? byIds(problemById(plan)!.techniques.map((x) => x.id)) : [];
  const movements = byIds(view.basics.map((x) => x.id)).filter((t) => t.category === 'movement');
  const main = unique([...planned.filter((t) => listed.includes(t)), ...listed]).filter((t) => t.category !== 'movement');
  return unique([...main, ...planned.filter((t) => t.category === 'movement' || t.category === 'guard-retention'), ...movements]);
}

/** `sentence`: written as a question, or words that no record holds together */
function answer(s: string, rank: MyRank, sentence: boolean): Answer | null {
  const nothing = (note: string): Answer => ({ note, list: [], links: [] });
  if (sentence && is.injury.test(s)) return nothing('The library has nothing on pain or injury. Tell your coach, and see someone qualified before you train on it.');
  const position = POSITIONS.find(([, re]) => re.test(s))?.[0];
  const sub = SUBMISSIONS.find(([re]) => re.test(s));
  const escape = is.escape.test(s), stop = is.stop.test(s), smashed = is.smashed.test(s), choke = is.choke.test(s);
  const written = problemsWritten(s);
  const at = position ? POSITION_LABEL[position].toLowerCase() : '';

  if (is.belt.test(s) && /\b(tie|tying|tied|knot|wash\w*)\b/.test(s)) return nothing('The library has nothing on looking after or tying a belt.');
  if ((is.rules.test(s) && (sentence || /\bcompetition\b/.test(s))) || (sub && is.may.test(s))) return { note: 'What is legal depends on the organizer, your belt and your age.', list: [], links: [RULES] };
  if (is.belt.test(s) && !/\bgrips?\b/.test(s)) {
    const belt = ADULT_BELTS.find((b) => new RegExp(`\\b${b}\\b`).test(s));
    return {
      note: 'No list of techniques earns a belt: your instructor decides. The study plan has suggested goals and the published age and time rules.',
      list: [], links: [studyLink(belt && stageId({ system: 'adult', belt, stripes: 0 }))],
    };
  }
  if (is.new.test(s) && !position && !sub && !escape && !choke && !is.sweep.test(s) && !is.pass.test(s)) {
    return { note: 'Start with the study plan’s suggested goals for your belt, and ask your coach what the class is working on.', list: [], links: [studyLink(), BROWSE_LINKS[0]] };
  }
  if (is.drill.test(s) && !position && !sub) {
    return {
      note: 'What to drill depends on what happens when you roll. Below are the solo drills, which need no partner.',
      list: inStudyOrder(TECHNIQUES.filter((t) => t.tags.includes('solo-drill'))), links: [BEFORE_CLASS, WENT_WRONG, studyLink()],
    };
  }
  if (written.includes('lost-position-attacking') || /\blos\w+ (the )?position\b/.test(s)) {
    const plan = problemById('lost-position-attacking')!;
    return { note: 'From the plan for losing position while attacking.', list: byIds(plan.techniques.map((x) => x.id)), links: [planLink(plan.id)] };
  }
  if (is.losingBack.test(s) && !escape && sentence) {
    const plan = problemById('losing-back-control')!;
    return { note: 'Keeping their back, from the plan for it.', list: byIds(plan.techniques.map((x) => x.id)), links: [planLink(plan.id), positionLink('back-control', 'top')] };
  }
  if (is.takingBack.test(s) && !stop && !escape) {
    return { note: 'Ways to the back in the library.', list: inStudyOrder(TECHNIQUES.filter((t) => t.endPosition === 'back-control')), links: [positionLink('back-control', 'top')] };
  }

  // chokes and named submissions: the defense when you are on the receiving end
  if (choke && (stop || escape || /\bchoked\b/.test(s)) && !sub) {
    const without = [...new Set(TECHNIQUES.filter((t) => isChoke(t) && !CHOKE_WITH_DEFENSE.has(t.id)).map((t) => sentenceCase(t.name).replace(/ from .*/, '')))];
    return {
      note: `Tap early, then study the defense. There is no separate defense record yet for: ${without.join(', ')}.`,
      list: byIds(CHOKE_DEFENSES), links: [positionLink('back-control', 'bottom')],
    };
  }
  if (sub && (stop || escape)) return { note: `Defending ${sub[1]}. Tap early.`, list: byIds(sub[2]), links: [] };
  if (sub && is.finish.test(s)) {
    const attacks = ofCategory('submission').filter((t) => sub[0].test(plain([t.name, ...(t.aka ?? [])].join(' '))) && (!position || t.position === position));
    if (attacks.length) return { note: 'Attacks by that name. Release at the tap.', list: inStudyOrder(attacks), links: [] };
  }
  if (is.caught.test(s) && !position) {
    const defenses = TECHNIQUES.filter((t) => t.tags.includes('submission-defense') || SUBMISSIONS.some(([, , list]) => list.includes(t.id)));
    return { note: 'Tap early. These are the submission defenses in the library.', list: inStudyOrder(defenses), links: [] };
  }
  if (is.standUp.test(s) && sentence && !position) return { note: 'Getting back to your feet.', list: byIds(['technical-stand-up', 'turtle-escape']), links: [] };

  if (is.swept.test(s)) return { note: 'The library has no record on stopping a sweep. Positions shows what they can do from where you are.', list: [], links: [BROWSE_LINKS[0]] };

  // your guard is being passed
  if ((is.guardPassed.test(s) || is.keepOut.test(s) || written.includes('guard-passed')) && (!position || position.endsWith('guard'))) {
    const plan = problemById('guard-passed')!;
    return { note: 'Keeping your guard, from the plan for it.', list: byIds(plan.techniques.map((x) => x.id)), links: [planLink(plan.id), positionLink('open-guard', 'bottom')] };
  }
  if (is.sweep.test(s) && sentence) {
    const here = position && position.endsWith('guard') ? position : undefined;
    const sweeps = ofCategory('sweep').filter((t) => !here || t.position === here);
    return {
      note: here ? `Sweeps from ${at}.` : position ? `No sweep in the library starts from ${at}. Here are all the sweeps.` : 'Every sweep in the library.',
      list: inStudyOrder(sweeps), links: [planLink('unfinished-sweeps'), ...(here ? [positionLink(here, 'bottom')] : [])],
    };
  }
  if (is.pass.test(s) && (sentence || /\bguard pass(ing|es)?\b|\bpass(ing)? (the )?guard\b/.test(s)) && !escape && !/\bmy guard\b/.test(s)) {
    const here = position && position.endsWith('guard') ? position : undefined;
    // a closed guard is opened before anything is passed
    if (here === 'closed-guard') return { note: 'Getting out of closed guard: posture first, then open it.', list: wayOut(here, rank), links: [positionLink(here, 'top')] };
    const passes = ofCategory('pass').filter((t) => !here || t.position === here);
    return {
      note: here ? `Passing ${at}.` : 'Every guard pass in the library.',
      list: inStudyOrder(passes.length ? passes : ofCategory('pass')), links: here ? [positionLink(here, 'top')] : [positionLink('closed-guard', 'top'), positionLink('open-guard', 'top')],
    };
  }

  if (choke && sentence && !sub) {
    return { note: 'Chokes in the library. Release at the tap.', list: inStudyOrder(TECHNIQUES.filter((t) => isChoke(t) && (!position || t.position === position))), links: position ? [positionLink(position, position === 'closed-guard' ? 'bottom' : 'top')] : [] };
  }

  if (position) {
    if (is.finish.test(s) && !stop && !escape) {
      const side: Side = /guard/.test(position) ? 'bottom' : 'top';
      return { note: `Submissions from ${at}.`, list: inStudyOrder(ofCategory('submission').filter((t) => t.position === position)), links: [positionLink(position, side)] };
    }
    if (is.reach.test(s) && !escape && !stop) {
      return { note: `Ways to ${at} in the library.`, list: inStudyOrder(TECHNIQUES.filter((t) => t.endPosition === position && t.position !== position && t.category !== 'escape')), links: [positionLink(position, 'top')] };
    }
    if (escape || stop || smashed) {
      const side: Side = position === 'closed-guard' ? 'top' : 'bottom';
      const plan: ProblemId | undefined = position === 'mount' ? 'getting-mounted' : position === 'side-control' ? 'stuck-side-control' : undefined;
      const links = [...(plan ? [planLink(plan)] : []), ...(smashed ? [planLink('under-heavier')] : []), positionLink(position, side)];
      // half guard is a fight from both sides, and "getting out" of it can mean either
      if (position === 'half-guard') links.push(positionLink(position, 'top'));
      const note = position === 'closed-guard' ? 'Getting out of closed guard: posture first, then open it.'
        : position === 'standing' ? 'Staying on your feet and falling safely.'
          : `Escapes and defenses from ${at}, for the player on the bottom.`;
      return { note, list: wayOut(position, rank, plan), links };
    }
    if (is.hold.test(s) && sentence) {
      const view = explorePosition(position, 'top', { rank, techniques: TECHNIQUES, curriculum: CURRICULUM, progress: [] });
      return { note: `${POSITION_LABEL[position]}, on top.`, list: byIds([...view.basics, ...view.defenses].map((x) => x.id)).filter((t) => t.position === position), links: [positionLink(position, 'top')] };
    }
    if (position === 'standing' && sentence) {
      return { note: 'Takedowns in the library. Learn them with a coach there.', list: inStudyOrder(ofCategory('takedown')), links: [positionLink('standing', 'top')] };
    }
    if (sentence) {
      return { note: `${POSITION_LABEL[position]}: pick your side for what to do there.`, list: inStudyOrder(TECHNIQUES.filter((t) => t.position === position)), links: [positionLink(position, 'bottom'), positionLink(position, 'top')] };
    }
    return null;
  }

  // "leg locks": a family no single record is called
  if (sub && sentence) {
    const about = TECHNIQUES.filter((t) => sub[0].test(plain([t.name, ...(t.aka ?? []), ...t.tags].join(' '))));
    if (about.length) return { note: 'Records on that in the library. Tap early.', list: inStudyOrder(about), links: [] };
  }
  // underneath, without saying where
  if (smashed || is.under.test(s)) {
    const heavy = problemById('under-heavier')!;
    return { note: 'Being underneath: frames first, then move your own body out.', list: byIds(heavy.techniques.map((x) => x.id)), links: [planLink('under-heavier'), planLink('stuck-side-control')] };
  }
  if (written.includes('no-grips') && sentence) {
    const plan = problemById('no-grips')!;
    return { note: 'From the plan for losing the grip fight.', list: byIds(plan.techniques.map((x) => x.id)), links: [planLink(plan.id)] };
  }
  if (is.finish.test(s) && sentence && !sub) return { note: 'Every submission in the library. Release at the tap.', list: inStudyOrder(ofCategory('submission')), links: [] };
  if ((escape || stop) && sentence && /\b(escap|defen)/.test(s)) {
    return { note: 'Every escape in the library. Pick where you are stuck to narrow it down.', list: inStudyOrder(ofCategory('escape')), links: BROWSE_LINKS };
  }
  return null;
}

/** A sentence the router did not understand: search the words that mean something, then names alone. */
function byWords(f: TechniqueFilter, s: string): Pick<LibraryResult, 'techniques' | 'note'> {
  const words = s.split(' ').filter((w) => !FILLER.has(w));
  if (!words.length) return { techniques: searchTechniques(f) };
  const q = words.join(' ');
  const found = searchTechniques({ ...f, q });
  if (found.length) return { techniques: found, note: q === s ? undefined : `Matches for “${q}”.` };
  // a few words like a name that match nothing are a name the library does not have
  if (!SENTENCE.test(s)) return { techniques: [] };
  // nothing holds all of them: the records named after the most of them
  const named = searchTechniques({ ...f, q: undefined }).map((t) => {
    const name = ` ${plain([t.name, ...(t.aka ?? [])].join(' '))}`;
    const hit = words.filter((w) => w.length > 2 && name.includes(` ${w}`));
    return { t, hit };
  }).filter((x) => x.hit.length);
  const most = Math.max(0, ...named.map((x) => x.hit.length));
  const best = named.filter((x) => x.hit.length === most);
  if (!best.length) return { techniques: [] };
  return { techniques: best.map((x) => x.t), note: `Nothing matches all of that. By name, for “${[...new Set(best.flatMap((x) => x.hit))].join(' ')}”:` };
}

/** What the Library shows for its search box and filters. */
export function librarySearch(f: TechniqueFilter, rank: MyRank): LibraryResult {
  const typed = f.q?.trim() ?? '';
  if (!typed) return { techniques: searchTechniques({ ...f, q: undefined }), links: [] };
  const read = readTypos(typed);
  const readAs = read === typed ? undefined : read;
  const s = plain(read);
  const plainSearch = (): LibraryResult => ({ techniques: searchTechniques(f), links: [], readAs });
  if (NAMES.has(s)) return plainSearch();

  const strict = searchTechniques(f);
  const asks = SENTENCE.test(s);
  const sentence = asks || searchTechniques({ q: read }).length === 0;
  const found = answer(s, rank, sentence);
  // a record's name still being typed ranks exactly as a name; what is understood so far only adds its links
  if (strict.length && [...NAMES].some((n) => n.startsWith(s))) return { techniques: strict, links: found?.links ?? [], readAs };
  if (found) {
    // a few words that already find the answer ("mount escape") keep their ranking and only gain the links
    if (!asks && found.list.length && found.list.slice(0, 2).every((t) => strict.includes(t))) return { techniques: strict, links: found.links, readAs };
    // the app is pointing, so a youth belt is pointed only at what it may suggest
    const gate = suggestGate(rank, CURRICULUM);
    const list = found.list.filter(gate);
    const links = isYouth(rank) ? found.links.filter((l) => !l.to.includes('leg-entanglement')) : found.links;
    return {
      techniques: searchTechniques({ ...f, q: undefined }, list), note: found.note, links, readAs,
      ...(isYouth(rank) && list.length < found.list.length ? { youthNote: YOUTH_NOTE } : {}),
    };
  }
  if (!asks && strict.length) return { techniques: strict, links: [], readAs };
  return { ...byWords(f, s), links: [], readAs };
}
