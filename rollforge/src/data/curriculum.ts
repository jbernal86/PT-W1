// ROLLFORGE's default curriculum: a study guide, one stage per belt and stripe.
//
// Three kinds of item, and the difference matters:
//   official  — a fact read from an IBJJF document in docs/research (time in grade, minimum age).
//               Information only. Nothing in the app treats it as a requirement.
//   legality  — a competition-legality fact for that level, from the IBJJF Rules Book.
//   suggested — ROLLFORGE's own milestone, a synthesis of public curricula (research section E.5).
//               No federation or academy requires it.
//
// Item ids are stored in the user's CurriculumMark records, so they are written out by hand:
// add new ids, never renumber or reuse old ones. An item that leaves a stage is listed in RETIRED_ITEMS; if its technique
// moved to another stage, MOVED_ITEMS and withMovedMarks() carry the user's tick across. src/data/idLedger.json lists every
// id ever published, and scripts/check-curriculum.ts fails when one disappears without being retired.
//
// Order matters: a technique never comes before its prerequisites, and a record's `level` is the belt of its adult stage.
// scripts/check-curriculum.ts checks both.
import type { AdultBelt, CurriculumItem, CurriculumMark, CurriculumStage, Rank, YouthBelt } from './types';

export const PROMOTION_DISCLAIMER =
  'Belt and stripe promotions are decided only by your instructor. This curriculum is a study guide: ' +
  'completing it does not earn, or entitle you to, any belt or stripe.';

/** Shown with every youth stage. */
export const YOUTH_DISCLAIMER =
  "Competition rules for children are strict and differ between organizers, and many academies are stricter " +
  "still in class. What a child learns, and when, is the coach's decision.";

// ------------------------------------------------------------------------------------------------
// Sources

const GRADUATION_DOC = 'IBJJF General System of Graduation v3.4 (Nov 2026)';
/** v7.0 was published in November 2026 and replaced v6.1 on 1 January 2027. */
const RULES_BOOK = 'IBJJF Rules Book v7.0 (Nov 2026; in force from 1 Jan 2027)';
const ILLEGAL_TABLE = `${RULES_BOOK}, art. 6.2.3 N, illegal-moves table p. 29`;

interface Fact {
  text: string;
  source: string;
}

// ------------------------------------------------------------------------------------------------
// Official facts (IBJJF graduation system)

const STRIPES_AT_PROFESSORS_DISCRETION: Fact = {
  text:
    "IBJJF does not regulate stripes below black belt: white to brown belts are divided into 4 degrees, and adopting " +
    "that degree system is at each professor's discretion. IBJJF sets no time or test per stripe.",
  source: `${GRADUATION_DOC}, art. 4.1.2–4.1.3`,
};
const TIME_COUNTS_FROM_REGISTRATION: Fact = {
  text:
    "IBJJF counts time at a belt from the day the belt is registered with IBJJF. The pace from white to black belt " +
    "is at the professor's discretion; IBJJF only recognizes a graduation that meets its minimum times.",
  source: `${GRADUATION_DOC}, art. 3.2.1–3.2.2`,
};
const NO_MINIMUM_AT_WHITE: Fact = {
  text: 'IBJJF sets no minimum time at white belt.',
  source: `${GRADUATION_DOC}, art. 3.1`,
};
const MIN_AGE_BLUE: Fact = {
  text: 'IBJJF minimum age for blue belt: 16, counted by calendar year (current year minus birth year).',
  source: `${GRADUATION_DOC}, art. 2.1.2, 2.2.1`,
};
const TIME_AT_BLUE: Fact = {
  text:
    'IBJJF minimum time at blue belt before purple belt: 2 years for adults (18+). Exceptions: 1 year if previously ' +
    'registered as a grey, yellow or orange belt; none if previously a green belt, a juvenile blue belt or the Adult ' +
    'Blue Belt World Champion. No minimum for juveniles (16–17).',
  source: `${GRADUATION_DOC}, art. 3.1`,
};
const MIN_AGE_PURPLE: Fact = {
  text: 'IBJJF minimum age for purple belt: 16.',
  source: `${GRADUATION_DOC}, art. 2.1.2`,
};
const TIME_AT_PURPLE: Fact = {
  text:
    'IBJJF minimum time at purple belt before brown belt: 1 year and a half for adults (18+). Exceptions: 1 year if ' +
    'previously a juvenile blue belt; none if previously an orange or green belt and a juvenile blue belt, a ' +
    'juvenile purple belt, or the Adult Purple Belt World Champion.',
  source: `${GRADUATION_DOC}, art. 3.1`,
};
const MIN_AGE_BROWN: Fact = {
  text: 'IBJJF minimum age for brown belt: 18. Brown belt exists only in the Adult and Master divisions.',
  source: `${GRADUATION_DOC}, art. 2.1.2`,
};
const TIME_AT_BROWN: Fact = {
  text: 'IBJJF minimum time at brown belt before black belt: 1 year. None for the Adult Brown Belt World Champion.',
  source: `${GRADUATION_DOC}, art. 3.1`,
};
const MIN_AGE_BLACK: Fact = {
  text:
    "IBJJF minimum age for black belt: the document prints '18 years old or older' with a footnote limiting 18 to " +
    'athletes who won the Adult World Champion title at brown belt. That reads as 19 for everyone else — an ' +
    'inference from the footnote, not a number IBJJF prints.',
  source: `${GRADUATION_DOC}, art. 2.1.2`,
};
const BLACK_BELT_SIGNATURE: Fact = {
  text: 'An IBJJF black belt promotion must be signed by a black belt who holds at least 2 IBJJF-certified degrees.',
  source: `${GRADUATION_DOC}, art. 6.2`,
};
const BLACK_BELT_CERTIFICATE: Fact = {
  text:
    'An IBJJF black belt certificate or degree also requires current IBJJF membership, no provisional graduation, a ' +
    'First Aid or CPR certificate, and an IBJJF referee/rules course certificate from the previous 12 months.',
  source: `${GRADUATION_DOC}, art. 5.1`,
};
const BLACK_BELT_DEGREES: Fact = {
  text:
    'IBJJF black belt degrees: 1st, 2nd and 3rd degree after 3 years each; 4th, 5th and 6th after 5 years each; 7th ' +
    'degree (red and black belt) 7 years after the 6th, which is 31 years as a black belt; 8th (red and white belt) 7 ' +
    'years later, 38 in total; 9th (red belt) 10 years later, 48 in total. The 10th degree was given only to the ' +
    'pioneers: Carlos, Oswaldo, George, Gastão and Helio.',
  source: `${GRADUATION_DOC}, art. 4.1.5`,
};
const BLACK_BELT_DEGREES_REGULATED: Fact = {
  text: 'IBJJF only recognizes black belt degrees that follow its own degree system.',
  source: `${GRADUATION_DOC}, art. 4.1.4`,
};

const NO_MINIMUM_AT_YOUTH_BELTS: Fact = {
  text: 'IBJJF sets no minimum time at any youth belt (ages 4–15).',
  source: `${GRADUATION_DOC}, art. 3.1.1`,
};
const youthAgeRange = (group: string, variants: string, ages: string): Fact => ({
  text: `IBJJF age range for the ${group} belt group (${variants}): ${ages}.`,
  source: `${GRADUATION_DOC}, art. 2.1.1`,
});
const YOUTH_WHITE_ANY_AGE: Fact = {
  text: 'IBJJF lists white belt for any age. The youth belt system covers ages 4–15.',
  source: `${GRADUATION_DOC}, art. 1.1, 2.1.1`,
};
const YOUTH_TO_ADULT_AT_16: Fact = {
  text:
    'IBJJF moves athletes to the adult belts in the year they turn 16: a white belt may stay white; grey, yellow and ' +
    "orange belts become blue; green belts become blue or purple at the professor's decision.",
  source: `${GRADUATION_DOC}, art. 2.2.3`,
};

// ------------------------------------------------------------------------------------------------
// Legality facts (IBJJF competition rules)

const ILLEGAL_IN_EVERY_DIVISION: Fact = {
  text:
    'IBJJF: slams, spinal locks without a choke (neck cranks), scissor takedowns and bending fingers backwards are ' +
    'illegal in every division.',
  source: ILLEGAL_TABLE,
};
const WHITE_CLOSED_GUARD_COMPRESSION: Fact = {
  text:
    'IBJJF: for white belts, a lock inside the closed guard that compresses the kidneys or ribs with the legs is ' +
    'illegal (severe foul: disqualification).',
  source: ILLEGAL_TABLE,
};
const WHITE_STRAIGHT_FOOT_LOCK: Fact = {
  text:
    'IBJJF: from 1 January 2027 the straight foot lock is illegal for white belts in Adult to Master 8 divisions, ' +
    'and for ages 16–17 at any belt. Under Rules Book v6.1, in force until 31 December 2026, it was barred only up ' +
    'to age 15.',
  source: `${ILLEGAL_TABLE}; IBJJF Rule Changes 2027`,
};
const WHITE_ILLEGAL_SUBMISSIONS: Fact = {
  text:
    'IBJJF: wrist locks, bicep and calf slicers, knee bars, toe holds, heel hooks, knee-twisting locks and knee ' +
    'reaping are illegal for white belts. Applying a hold that is prohibited in your division is a severe foul ' +
    '(disqualification).',
  source: `${ILLEGAL_TABLE}; art. 7.1`,
};
const WHITE_JUMPING_GUARD: Fact = {
  text:
    'IBJJF: jumping closed guard on a standing opponent (including flying triangles and flying armbars) is a severe ' +
    'foul — disqualification — for white belts in every age division from 1 January 2027. Under v6.1 it was a ' +
    'serious foul.',
  source: `${RULES_BOOK}, art. 6.2.3 M; IBJJF Rule Changes 2027`,
};
const WHITE_SINGLE_LEG_HEAD_OUTSIDE: Fact = {
  text:
    "IBJJF: for white belts, a single-leg takedown with the attacker's head outside the opponent's body is " +
    'prohibited but not penalized — the referee stops the match and restarts it standing.',
  source: `${ILLEGAL_TABLE}; art. 1.3.10`,
};
const GUARD_PULL_NEEDS_A_GRIP: Fact = {
  text: 'IBJJF: pulling guard or sitting down without a grip is a serious foul (penalty).',
  source: `${RULES_BOOK}, art. 6.2.2 A`,
};
const FINGERS_IN_CUFF: Fact = {
  text:
    "IBJJF: putting your fingers inside the opening of the opponent's sleeve or trouser leg is a serious foul " +
    '(penalty), even during a sweep. Hold the cloth from the outside.',
  source: `${RULES_BOOK}, art. 6.2.2 H`,
};
const BLUE_PURPLE_FOOT_LOCK: Fact = {
  text:
    'IBJJF: the straight foot lock is not barred for blue and purple belts in Adult to Master 8 divisions, and from ' +
    '1 January 2027 turning toward the foot that is not under attack is legal for them too. Ages 16–17 may not ' +
    'foot lock at any belt.',
  source: `${ILLEGAL_TABLE}; IBJJF Rule Changes 2027`,
};
const BLUE_PURPLE_ILLEGAL_LEG_ATTACKS: Fact = {
  text:
    'IBJJF: bicep slicers, calf slicers, knee bars, toe holds, heel hooks, knee-twisting locks and knee reaping are ' +
    'illegal for blue and purple belts (severe foul: disqualification).',
  source: ILLEGAL_TABLE,
};
const BROWN_BLACK_LEG_LOCKS: Fact = {
  text:
    'IBJJF: knee bars, toe holds, bicep slicers and calf slicers are barred up to purple belt and are not barred for ' +
    'brown and black belts in Adult to Master 8 divisions.',
  source: ILLEGAL_TABLE,
};
const BROWN_BLACK_HEEL_HOOKS: Fact = {
  text:
    'IBJJF: heel hooks, knee-twisting locks, knee reaping and toe holds with outward pressure stay illegal for brown ' +
    'and black belts, except in Adult No-Gi divisions, where they have been valid since 1 January 2021. The ' +
    'exception does not cover Master divisions or any gi division.',
  source: `${ILLEGAL_TABLE}; IBJJF New Rules Updates (2021)`,
};

const YOUTH_4_TO_12_ILLEGAL: Fact = {
  text:
    'IBJJF, ages 4–12: every entry in the illegal-moves table is barred, including submissions that stretch the legs ' +
    'apart, chokes with a spinal lock, the Ezequiel choke, the frontal guillotine, the omoplata, the triangle while ' +
    'pulling the head, the arm triangle, the straight foot lock, wrist locks and all leg locks.',
  source: ILLEGAL_TABLE,
};
const YOUTH_13_TO_15_ILLEGAL: Fact = {
  text:
    'IBJJF, ages 13–15: barred techniques include chokes with a spinal lock, the Ezequiel choke, the frontal ' +
    'guillotine, the omoplata, the triangle while pulling the head, the arm triangle, the straight foot lock, wrist ' +
    'locks and all leg locks.',
  source: ILLEGAL_TABLE,
};
const YOUTH_JUMPING_GUARD: Fact = {
  text:
    'IBJJF: jumping closed guard on a standing opponent is a severe foul — disqualification — in every age division ' +
    'up to and including Teen 3 (age 15), at any belt, from 1 January 2027.',
  source: `${RULES_BOOK}, art. 6.2.3 M`,
};
const YOUTH_SINGLE_LEG_HEAD_OUTSIDE: Fact = {
  text:
    "IBJJF: in youth and juvenile divisions, a single-leg takedown with the attacker's head outside the opponent's " +
    'body is prohibited but not penalized — the referee stops the match and restarts it standing.',
  source: `${ILLEGAL_TABLE}; art. 1.3.10`,
};

// ------------------------------------------------------------------------------------------------
// Builders

const technique = (id: string, techniqueId: string): CurriculumItem => ({ id, techniqueId, origin: 'suggested' });
const milestone = (id: string, text: string): CurriculumItem => ({ id, text, origin: 'suggested' });
const official = (id: string, fact: Fact): CurriculumItem => ({ id, origin: 'official', ...fact });
const legality = (id: string, fact: Fact): CurriculumItem => ({ id, origin: 'legality', ...fact });

type StageContent = Pick<CurriculumStage, 'title' | 'theme' | 'focus' | 'items'>;

const adultStage = (belt: AdultBelt, stripe: number, content: StageContent): CurriculumStage => ({
  id: `adult:${belt}:${stripe}`,
  system: 'adult',
  belt,
  stripe,
  ...content,
});

type YouthGroup = 'white' | 'grey' | 'yellow' | 'orange' | 'green';

const youthStage = (group: YouthGroup, content: StageContent): CurriculumStage => ({
  id: `youth:${group}:0`,
  system: 'youth',
  belt: group satisfies YouthBelt,
  stripe: 0,
  ...content,
});

// The same belt-level facts sit on every stripe of a belt, with the same ids, so the reader sees
// them whichever stage is open. `scope: 'belt'` marks them, so a screen can show them once per belt.
const perBelt = (items: CurriculumItem[]): CurriculumItem[] => items.map((item) => ({ ...item, scope: 'belt' }));
const whiteBeltFacts = (): CurriculumItem[] => perBelt([
  official('o1', NO_MINIMUM_AT_WHITE),
  official('o2', MIN_AGE_BLUE),
  official('o3', STRIPES_AT_PROFESSORS_DISCRETION),
]);
const blueBeltFacts = (): CurriculumItem[] => perBelt([
  legality('l1', BLUE_PURPLE_FOOT_LOCK),
  legality('l2', BLUE_PURPLE_ILLEGAL_LEG_ATTACKS),
  official('o1', TIME_AT_BLUE),
  official('o2', MIN_AGE_PURPLE),
  official('o3', TIME_COUNTS_FROM_REGISTRATION),
  official('o4', STRIPES_AT_PROFESSORS_DISCRETION),
]);
const purpleBeltFacts = (): CurriculumItem[] => perBelt([
  legality('l1', BLUE_PURPLE_FOOT_LOCK),
  legality('l2', BLUE_PURPLE_ILLEGAL_LEG_ATTACKS),
  official('o1', TIME_AT_PURPLE),
  official('o2', MIN_AGE_BROWN),
  official('o3', TIME_COUNTS_FROM_REGISTRATION),
  official('o4', STRIPES_AT_PROFESSORS_DISCRETION),
]);
const brownBeltFacts = (): CurriculumItem[] => perBelt([
  legality('l1', BROWN_BLACK_LEG_LOCKS),
  legality('l2', BROWN_BLACK_HEEL_HOOKS),
  official('o1', TIME_AT_BROWN),
  official('o2', MIN_AGE_BLACK),
  official('o3', BLACK_BELT_SIGNATURE),
  official('o4', BLACK_BELT_CERTIFICATE),
  official('o5', STRIPES_AT_PROFESSORS_DISCRETION),
]);

// ------------------------------------------------------------------------------------------------
// Adult stages

const ADULT_STAGES: CurriculumStage[] = [
  // ---- White belt: fundamentals, in the order the public curricula agree on (defence first) ----
  adultStage('white', 0, {
    title: 'Safety, movement and the map',
    theme: 'Learn to fall, move and tap, and know which position you are in.',
    focus: [
      'Tap early, and let go the moment a partner taps',
      'Breakfalls and rolling',
      'Solo movement: bridge, hip escape, technical stand-up',
      'Name the main positions and which are better or worse to be in',
    ],
    items: [
      technique('s1', 'back-breakfall'),
      technique('s2', 'side-breakfall'),
      technique('s3', 'forward-roll'),
      technique('s4', 'hip-escape'),
      technique('s5', 'bridge-upa-movement'),
      technique('s6', 'technical-stand-up'),
      technique('s7', 'closed-guard-position'),
      technique('s8', 'side-control-position'),
      technique('s9', 'mount-position'),
      milestone('s10', 'Tap early and clearly — by hand, foot or voice — and release at once when your partner taps.'),
      milestone('s11', 'Name guard, half guard, side control, knee on belly, mount, back control and turtle when you see them.'),
      legality('l1', ILLEGAL_IN_EVERY_DIVISION),
      ...whiteBeltFacts(),
    ],
  }),
  adultStage('white', 1, {
    title: 'Survive and escape',
    theme: 'Stay safe underneath and get out of the worst positions.',
    focus: [
      'Survival posture: elbows in, chin tucked, frames before strength',
      'One reliable escape each from mount, side control, back control and a headlock',
      'Recover guard rather than hold on',
      'Defend the rear naked choke',
    ],
    items: [
      technique('s1', 'trap-and-roll-mount-escape'),
      technique('s2', 'elbow-knee-mount-escape'),
      technique('s7', 'guard-recovery-frames'),
      technique('s3', 'side-control-guard-recovery'),
      technique('s10', 'headlock-escape'),
      technique('s4', 'back-control-position'),
      technique('s6', 'rnc-defense'),
      technique('s5', 'back-escape'),
      technique('s8', 'turtle-position'),
      milestone('s9', 'Drill the headlock escape on both sides, and ask your coach which version suits you.'),
      ...whiteBeltFacts(),
    ],
  }),
  adultStage('white', 2, {
    title: 'Guard basics, top and bottom',
    theme: 'Make the guard a place to work from, and learn to get past it.',
    focus: [
      'Posture and safe hands inside the closed guard',
      'Grips and control from your own guard',
      'Two sweeps, two ways to open the closed guard, and one pass',
      'Open guard: feet, knees and grips between you and the passer',
      'Half guard: stay on your side',
    ],
    items: [
      technique('s1', 'posture-in-closed-guard'),
      technique('s11', 'open-guard-basics'),
      technique('s2', 'collar-sleeve-grips'),
      technique('s3', 'scissor-sweep'),
      technique('s4', 'hip-bump-sweep'),
      technique('s10', 'closed-guard-opening-kneeling'),
      technique('s5', 'closed-guard-opening-standing'),
      technique('s6', 'knee-slice-pass'),
      technique('s7', 'half-guard-position'),
      milestone('m1', 'From your own closed guard, try both sweeps on a partner who only keeps their base, and note which grip you lose first.'),
      legality('l1', WHITE_CLOSED_GUARD_COMPRESSION),
      legality('l2', FINGERS_IN_CUFF),
      ...whiteBeltFacts(),
    ],
  }),
  adultStage('white', 3, {
    title: 'Top control and first submissions',
    theme: 'Climb the positional ladder, hold each step, then finish.',
    focus: [
      'Position before submission',
      'Pass, side control, mount, back: move up one step at a time',
      'Pin with a cross-face and underhook before you attack',
      'First submissions from mount, the back and closed guard, and how to defend a shoulder lock',
      'Start regular, controlled sparring',
    ],
    items: [
      technique('s1', 'cross-face-and-underhook'),
      technique('s3', 'side-control-to-mount'),
      technique('s5', 'seatbelt-control'),
      technique('s4', 'mount-to-back-take'),
      technique('s6', 'rear-naked-choke'),
      technique('s7', 'americana-from-mount'),
      technique('s11', 'shoulder-lock-defense'),
      technique('s8', 'armbar-from-closed-guard'),
      technique('s9', 'cross-collar-choke-closed-guard'),
      milestone('s10', 'Apply every submission slowly enough that your partner has time to tap.'),
      legality('l1', WHITE_STRAIGHT_FOOT_LOCK),
      legality('l2', WHITE_ILLEGAL_SUBMISSIONS),
      ...whiteBeltFacts(),
    ],
  }),
  adultStage('white', 4, {
    title: 'Combinations, takedowns and a plan',
    theme: 'Link techniques together and start every round knowing what you want.',
    focus: [
      'Stance and grips first, then one takedown, its defense and a safe guard pull',
      'Two-technique chains from closed guard',
      'Defend the armbar, triangle and guillotine when a partner tries them on you',
      'A simple plan for every major position',
    ],
    items: [
      technique('s12', 'standing-base-and-grips'),
      technique('s2', 'sprawl'),
      technique('s1', 'double-leg-takedown'),
      technique('s3', 'guard-pull'),
      technique('s4', 'triangle-choke'),
      technique('s5', 'kimura-from-closed-guard'),
      technique('s6', 'armbar-defense-stack'),
      technique('s7', 'triangle-defense-posture'),
      technique('s8', 'guillotine-defense'),
      milestone('s10', 'Chain two attacks from closed guard, for example hip bump sweep into kimura, or armbar into triangle.'),
      milestone('s11', 'Write one sentence for each major position: what you do first when you land there.'),
      legality('l1', WHITE_JUMPING_GUARD),
      legality('l2', WHITE_SINGLE_LEG_HEAD_OUTSIDE),
      legality('l3', GUARD_PULL_NEEDS_A_GRIP),
      ...whiteBeltFacts(),
    ],
  }),

  // ---- Blue belt: depth in escapes and defence, then a personal game ----
  adultStage('blue', 0, {
    title: 'Round out the fundamentals',
    theme: 'Fill the gaps before you specialize.',
    focus: [
      'Find the pins and submissions you still cannot answer',
      'A second attack from mount and from side control',
      'More takedowns, thrown with care for your partner',
      'Passing on the feet',
    ],
    items: [
      technique('s1', 'single-leg-takedown'),
      technique('s2', 'osoto-gari'),
      technique('s3', 'flower-sweep'),
      technique('s10', 'knee-on-belly-position'),
      technique('s4', 'toreando-pass'),
      technique('s5', 'armbar-from-mount'),
      technique('s6', 'cross-collar-choke-from-mount'),
      technique('s11', 'americana-from-side-control'),
      technique('s7', 'kimura-from-side-control'),
      technique('s8', 'guillotine-choke'),
      technique('s12', 'ankle-pick'),
      technique('s13', 'body-lock-takedown'),
      technique('s14', 'ouchi-gari'),
      technique('s15', 'lumberjack-sweep'),
      technique('s16', 'stack-pass'),
      technique('s17', 'x-pass'),
      technique('s18', 'kesa-gatame'),
      technique('s19', 'high-mount'),
      technique('s20', 'technical-mount'),
      milestone('s9', 'List the positions where you get stuck most often and ask your coach which to work on first.'),
      ...blueBeltFacts(),
    ],
  }),
  adultStage('blue', 1, {
    title: 'Escapes under pressure',
    theme: 'Get out against people who know how to hold you.',
    focus: [
      'Escape from a settled pin, not only during the scramble',
      'A second line of defense when the first escape is blocked: turtle, knee on belly, north-south and the armbar',
      'Late-stage submission defense, practiced safely',
    ],
    items: [
      technique('s6', 'side-control-underhook-escape'),
      technique('s7', 'turtle-escape'),
      technique('s8', 'knee-on-belly-escape'),
      technique('s1', 'north-south-position'),
      technique('s9', 'north-south-escape'),
      technique('s10', 'armbar-escape-bottom'),
      technique('s11', 'front-headlock-escape'),
      technique('s12', 'omoplata-defense'),
      technique('s13', 'bow-and-arrow-escape'),
      technique('s14', 'standing-guillotine-defense'),
      milestone('s2', 'In positional sparring from a settled pin, escape mount, side control, back control and knee on belly against partners your own size.'),
      milestone('s3', 'For each pin, add a second escape that starts from the reaction to your first one.'),
      milestone('s4', 'Drill late defense to the armbar, triangle, rear naked choke and guillotine with a partner who adds resistance gradually. In live rounds, still tap early.'),
      milestone('s5', 'Escape turtle to guard or to your feet without giving up your back.'),
      ...blueBeltFacts(),
    ],
  }),
  adultStage('blue', 2, {
    title: 'Guard retention and half guard',
    theme: 'Become hard to pass.',
    focus: [
      'Frames, hip movement and re-guarding against a committed passer',
      'Half guard as a place to attack from',
      'Sweeps for when the closed guard is opened or they stand up',
      'Passing the half guard from the top',
    ],
    items: [
      technique('s6', 'knee-shield-half-guard'),
      technique('s1', 'half-guard-underhook-sweep'),
      technique('s2', 'butterfly-sweep'),
      technique('s3', 'tripod-sweep'),
      technique('s7', 'double-ankle-sweep'),
      technique('s8', 'half-guard-pass'),
      technique('s9', 'granby-roll'),
      technique('s10', 'leg-pummeling'),
      technique('s11', 'butterfly-guard-position'),
      technique('s12', 'darce-choke-defense'),
      milestone('s4', 'Hold your guard for a full round against a partner who is only trying to pass.'),
      milestone('s5', 'From a flattened half guard, recover the knee shield or the underhook before you attack.'),
      ...blueBeltFacts(),
    ],
  }),
  adultStage('blue', 3, {
    title: 'Build an A-game',
    theme: 'Pick your best routes and connect them.',
    focus: [
      'One guard, one pass, one takedown or pull, two finishes',
      'Routes to the back',
      'Your first leg lock: the escape before the attack',
      'Write the game down and test it',
    ],
    items: [
      technique('s3', 'snap-down'),
      technique('s2', 'back-take-from-turtle'),
      technique('s1', 'arm-drag-to-back'),
      technique('s7', 'straight-ankle-lock-escape'),
      technique('s4', 'straight-ankle-lock'),
      technique('s8', 'sit-out'),
      technique('s9', 'front-headlock-position'),
      technique('s10', 'front-headlock-go-behind'),
      technique('s11', 'duck-under'),
      milestone('s5', 'Choose one guard, one pass, one takedown or guard pull and two submissions, and map how they connect as a game plan.'),
      milestone('s6', 'For each step of that plan, note the most common defense you meet and your answer to it.'),
      ...blueBeltFacts(),
    ],
  }),
  adultStage('blue', 4, {
    title: 'Pressure-test the game',
    theme: 'Make it work on fresh, resisting partners.',
    focus: [
      'Start rounds in your weakest positions on purpose',
      'A standing exchange you trust, in gi and no-gi',
      'Review the journal for what actually works',
    ],
    items: [
      technique('s1', 'o-goshi'),
      technique('s2', 'collar-drag'),
      technique('s3', 'knee-on-belly-from-side-control'),
      technique('s4', 'arm-triangle-choke'),
      milestone('s5', 'Use your A-game against partners of different sizes and note where it breaks down.'),
      milestone('s6', 'Start five rounds from your worst position and track how often you get out.'),
      ...blueBeltFacts(),
    ],
  }),

  // ---- Purple belt: the guard as an attacking system ----
  adultStage('purple', 0, {
    title: 'Choose your guards',
    theme: 'Settle on the guards you will build an attacking system around.',
    focus: [
      'One closed or half guard and one open guard',
      'Grips first: win the grip fight before you attack',
      'Entries to your guard from standing and from scrambles',
    ],
    items: [
      technique('s4', 'de-la-riva-guard'),
      technique('s5', 'reverse-de-la-riva-guard'),
      technique('s6', 'de-la-riva-sweep'),
      technique('s7', 'deep-half-guard'),
      technique('s8', 'headquarters-position'),
      milestone('s1', 'Pick two guards to specialize in and list three attacks from each.'),
      milestone('s2', 'Win your preferred grips against a partner who is only trying to strip them.'),
      milestone('s3', 'Enter your chosen guard from standing and from a failed takedown.'),
      ...purpleBeltFacts(),
    ],
  }),
  adultStage('purple', 1, {
    title: 'Attack in chains',
    theme: 'Make each defense open the next attack.',
    focus: [
      'Armbar, triangle and omoplata as one system',
      'Spider guard: break balance first, then attack',
      'Attack the reaction, not the position',
      'Stay on offense when the first attack fails',
    ],
    items: [
      technique('s1', 'omoplata'),
      technique('s4', 'spider-guard'),
      technique('s5', 'omoplata-sweep'),
      technique('s6', 'hitchhiker-escape'),
      technique('s7', 'loop-choke'),
      technique('s8', 'wrist-lock'),
      technique('s9', 's-mount'),
      technique('s10', 'mounted-triangle'),
      technique('s11', 'armbar-from-side-control'),
      technique('s12', 'triangle-from-side-control'),
      milestone('s2', 'Flow between armbar, triangle and omoplata from guard without losing control of the posture.'),
      milestone('s3', 'For your three best guard attacks, name the usual defense and the attack it opens.'),
      ...purpleBeltFacts(),
    ],
  }),
  adultStage('purple', 2, {
    title: 'Sweep or submit',
    theme: 'Force a choice between being swept and being submitted.',
    focus: [
      'Pair every sweep with a submission threat',
      'Get under a standing opponent and come up with a leg',
      'Come up on top in a position you can hold',
      'Finish from the back once the sweep puts you there',
    ],
    items: [
      technique('s5', 'single-leg-x-guard'),
      technique('s1', 'bow-and-arrow-choke'),
      technique('s2', 'ezekiel-choke'),
      technique('s6', 'x-guard-position'),
      technique('s7', 'single-leg-x-sweep'),
      technique('s8', 'waiter-sweep'),
      technique('s9', 'half-butterfly-sweep'),
      technique('s10', 'balloon-sweep'),
      technique('s11', 'clock-choke'),
      technique('s12', 'baseball-bat-choke'),
      technique('s13', 'knee-on-belly-collar-choke'),
      milestone('s3', 'Build two sweep-and-submission pairs from each of your guards.'),
      milestone('s4', 'After every sweep in sparring, settle a scoring position before you attack again.'),
      ...purpleBeltFacts(),
    ],
  }),
  adultStage('purple', 3, {
    title: 'Retention into offense',
    theme: 'Turn a failed pass into your attack.',
    focus: [
      'Re-guard straight into an attacking position',
      'Counter the passes you meet most',
      'Open guards against a standing passer',
    ],
    items: [
      technique('s4', 'lasso-guard'),
      technique('s5', 'x-guard-sweep'),
      technique('s6', 'smash-pass'),
      technique('s7', 'leg-weave-pass'),
      technique('s8', 'backstep-pass'),
      technique('s9', 'hip-switch-pass'),
      technique('s10', 'body-triangle'),
      technique('s11', 'crucifix'),
      technique('s12', 'crucifix-escape'),
      technique('s13', 'backdoor-escape'),
      milestone('s1', 'From a nearly passed guard, recover directly into a sweep or submission entry.'),
      milestone('s2', 'Name the three passes that beat you most and build one counter to each.'),
      milestone('s3', 'Keep an attacking open guard for a full round against a standing passer.'),
      ...purpleBeltFacts(),
    ],
  }),
  adultStage('purple', 4, {
    title: 'A second game',
    theme: 'Add options for when the first game is shut down.',
    focus: [
      'A second guard for opponents who solve the first',
      'Explain what you do so that a newer student can follow it',
      'Keep the fundamentals sharp',
    ],
    items: [
      technique('s4', 'half-guard-back-take'),
      technique('s5', 'seoi-nage'),
      technique('s6', 'uchi-mata'),
      technique('s7', 'harai-goshi'),
      technique('s8', 'deashi-harai'),
      technique('s9', 'firemans-carry'),
      technique('s10', 'tomoe-nage'),
      technique('s11', 'sumi-gaeshi'),
      technique('s12', 'darce-choke'),
      technique('s13', 'anaconda-choke'),
      technique('s14', 'von-flue-choke'),
      milestone('s1', 'Develop a second guard to switch to when your main guard is being passed.'),
      milestone('s2', 'Explain one of your chains to a newer training partner, step by step.'),
      milestone('s3', 'Revisit the white belt escapes and check they still work against your current partners.'),
      ...purpleBeltFacts(),
    ],
  }),

  // ---- Brown belt: passing, top pressure, and the leg locks that open up at this level ----
  adultStage('brown', 0, {
    title: 'Pressure passing',
    theme: 'Pass by taking away space.',
    focus: [
      'Control the hips before you move around the legs',
      'Head, shoulder and hip pressure',
      'Finish the pass in a pin you can hold',
    ],
    items: [
      technique('s1', 'double-under-pass'),
      technique('s2', 'over-under-pass'),
      technique('s5', 'deep-half-guard-pass'),
      milestone('s3', 'Pass and hold the pin for a settled three seconds before you move on.'),
      milestone('s4', 'Pass the half guard of a partner who has the underhook.'),
      ...brownBeltFacts(),
    ],
  }),
  adultStage('brown', 1, {
    title: 'Passing in chains',
    theme: 'Switch sides and styles faster than the guard can reset.',
    focus: [
      'Link loose passing to tight passing',
      'Change direction when the first side is blocked',
      'Pass straight into an attack',
    ],
    items: [
      technique('s1', 'leg-drag-pass'),
      technique('s4', 'body-lock-pass'),
      milestone('s2', 'Chain three passes, for example toreando to knee slice to leg drag, against live guard retention.'),
      milestone('s3', 'Pass directly to knee on belly, mount or the back rather than stopping in side control.'),
      ...brownBeltFacts(),
    ],
  }),
  adultStage('brown', 2, {
    title: 'Leg locks at brown belt',
    theme: 'Add the straight-leg and compression attacks that the rules open up, with control.',
    focus: [
      'Control the position before the lock',
      'Know exactly what is legal in your division',
      'Defend and escape before you specialize in attacking',
    ],
    items: [
      technique('s5', 'leg-entanglement-escape'),
      technique('s1', 'kneebar'),
      technique('s6', 'toe-hold'),
      technique('s7', 'k-guard'),
      technique('s8', 'fifty-fifty-guard'),
      technique('s9', 'toe-hold-defense'),
      milestone('s2', 'Learn the toe hold and the calf and bicep slicers from your coach, applied slowly and with clear control.'),
      milestone('s3', 'Escape the knee bar and the straight ankle lock before the lock is tight.'),
      milestone('s4', 'Before each competition, check the leg-lock rules of that organizer, division and attire.'),
      ...brownBeltFacts(),
    ],
  }),
  adultStage('brown', 3, {
    title: 'Top pressure and finishing',
    theme: 'Make every top position cost energy, then finish.',
    focus: [
      'Move between pins without giving space',
      'Submission chains from the top',
      'Recognize a slicer in time, on either side of it',
      'Use the threat of a pass to open submissions',
    ],
    items: [
      technique('s4', 'north-south-choke'),
      technique('s5', 'bicep-slicer'),
      technique('s6', 'buggy-choke'),
      milestone('s1', 'Move through side control, north-south, knee on belly and mount while keeping your partner flat.'),
      milestone('s2', 'Chain three submissions from mount or side control, each set up by the defense to the one before.'),
      milestone('s3', 'Finish from the back against a partner who is only defending.'),
      ...brownBeltFacts(),
    ],
  }),
  adultStage('brown', 4, {
    title: 'No weak positions',
    theme: 'Close the remaining gaps in a complete game.',
    focus: [
      'An answer in every position, top and bottom',
      'Standing game in gi and no-gi',
      'Know the dangerous leg locks well enough to tap in time',
      'Teach clearly',
    ],
    items: [
      technique('s4', 'calf-slicer'),
      technique('s5', 'heel-hook-awareness'),
      technique('s6', 'berimbolo'),
      technique('s7', 'lapel-guard'),
      milestone('s1', 'Go through every major position with your coach and agree which still needs work.'),
      milestone('s2', 'Hold your own in the standing exchange in both gi and no-gi.'),
      milestone('s3', 'Teach a fundamental technique to a beginner and answer their questions.'),
      ...brownBeltFacts(),
    ],
  }),

  // ---- Black belt. No technique records on purpose: the work here is refining and teaching the ones above. ----
  adultStage('black', 0, {
    title: 'Refinement and teaching',
    theme: 'Sharpen the finishing mechanics and pass the art on.',
    focus: [
      'Finishing mechanics and submission systems',
      'Efficiency: less effort for the same result',
      'Teaching and looking after training partners',
      'Keep learning',
    ],
    items: [
      milestone('s1', 'Refine the finishing details of your highest-percentage submissions.'),
      milestone('s2', 'Connect your submissions into systems that cover the common escapes.'),
      milestone('s3', 'Teach regularly, and adapt what you teach to the person in front of you.'),
      milestone('s4', 'Return to a fundamental every month and look for a detail you have been missing.'),
      legality('l1', BROWN_BLACK_LEG_LOCKS),
      legality('l2', BROWN_BLACK_HEEL_HOOKS),
      official('o1', BLACK_BELT_DEGREES),
      official('o2', BLACK_BELT_DEGREES_REGULATED),
      official('o3', BLACK_BELT_CERTIFICATE),
    ],
  }),
];

// ------------------------------------------------------------------------------------------------
// Youth stages: one per IBJJF belt group, deliberately light. No submission that the research
// lists as restricted for children appears here, and the two youngest groups have none at all.

const COACH_LED = "Coach-led: your coach decides what is right for a child's age and size";

const YOUTH_STAGES: CurriculumStage[] = [
  youthStage('white', {
    title: 'First steps',
    theme: 'Learn to move, fall and play safely with a partner.',
    focus: [
      'Listening, tapping and stopping',
      'Falling safely',
      'Bridge, hip escape and getting back up',
      COACH_LED,
    ],
    items: [
      technique('s1', 'back-breakfall'),
      technique('s2', 'side-breakfall'),
      technique('s3', 'hip-escape'),
      technique('s4', 'bridge-upa-movement'),
      technique('s5', 'technical-stand-up'),
      technique('s6', 'mount-position'),
      milestone('s7', 'Tap or say "stop" when something hurts, and let go straight away when a partner taps.'),
      legality('l1', YOUTH_4_TO_12_ILLEGAL),
      legality('l2', YOUTH_JUMPING_GUARD),
      official('o1', YOUTH_WHITE_ANY_AGE),
      official('o2', NO_MINIMUM_AT_YOUTH_BELTS),
    ],
  }),
  youthStage('grey', {
    title: 'Hold and escape',
    theme: 'Know the positions and get out from underneath.',
    focus: [
      'Names of the positions',
      'Escaping mount and side control',
      'Positional games rather than submissions',
      COACH_LED,
    ],
    items: [
      technique('s1', 'forward-roll'),
      technique('s2', 'closed-guard-position'),
      technique('s3', 'side-control-position'),
      technique('s4', 'back-control-position'),
      technique('s5', 'trap-and-roll-mount-escape'),
      technique('s6', 'elbow-knee-mount-escape'),
      technique('s9', 'guard-recovery-frames'),
      technique('s7', 'side-control-guard-recovery'),
      technique('s10', 'headlock-escape'),
      milestone('s8', 'Play escape games: start underneath and get back to guard or to your feet.'),
      legality('l1', YOUTH_4_TO_12_ILLEGAL),
      legality('l2', YOUTH_JUMPING_GUARD),
      official('o1', youthAgeRange('grey', 'grey and white, grey, grey and black', '4–15')),
      official('o2', NO_MINIMUM_AT_YOUTH_BELTS),
    ],
  }),
  youthStage('yellow', {
    title: 'Guard and sweeps',
    theme: 'Use the legs to keep a partner away and to get on top.',
    focus: [
      'Keeping the guard with frames and hip movement',
      'Two sweeps from closed guard',
      'Stance, grips, a safe takedown and its defense',
      'Protecting the neck when someone is on your back',
      COACH_LED,
    ],
    items: [
      technique('s1', 'guard-recovery-frames'),
      technique('s2', 'posture-in-closed-guard'),
      technique('s9', 'collar-sleeve-grips'),
      technique('s3', 'scissor-sweep'),
      technique('s4', 'hip-bump-sweep'),
      technique('s5', 'half-guard-position'),
      technique('s10', 'rnc-defense'),
      technique('s6', 'back-escape'),
      technique('s11', 'standing-base-and-grips'),
      technique('s8', 'sprawl'),
      technique('s7', 'double-leg-takedown'),
      milestone('m1', 'Keep your guard with your legs and grips for a short round while your partner only tries to get past, slowly and under your coach’s eye.'),
      legality('l1', YOUTH_4_TO_12_ILLEGAL),
      legality('l2', YOUTH_JUMPING_GUARD),
      official('o1', youthAgeRange('yellow', 'yellow and white, yellow, yellow and black', '7–15')),
      official('o2', NO_MINIMUM_AT_YOUTH_BELTS),
    ],
  }),
  youthStage('orange', {
    title: 'Getting on top and staying there',
    theme: 'Pass, pin and move up, with the first carefully controlled submissions.',
    focus: [
      'Opening and passing the guard',
      'Holding side control and mount',
      'Position before submission',
      'Slow, controlled submissions only as your coach teaches them',
      COACH_LED,
    ],
    items: [
      technique('s1', 'closed-guard-opening-standing'),
      technique('s2', 'knee-slice-pass'),
      technique('s3', 'cross-face-and-underhook'),
      technique('s4', 'side-control-to-mount'),
      technique('s5', 'knee-on-belly-position'),
      technique('s7', 'americana-from-mount'),
      technique('s10', 'shoulder-lock-defense'),
      technique('s8', 'armbar-from-closed-guard'),
      milestone('s9', 'Keep your breakfalls sharp. Standing throws only when your coach teaches and supervises them, on a crash mat, and never as a live throw in sparring.'),
      legality('l1', YOUTH_4_TO_12_ILLEGAL),
      legality('l2', YOUTH_13_TO_15_ILLEGAL),
      legality('l3', YOUTH_JUMPING_GUARD),
      legality('l4', FINGERS_IN_CUFF),
      official('o1', youthAgeRange('orange', 'orange and white, orange, orange and black', '10–15')),
      official('o2', NO_MINIMUM_AT_YOUTH_BELTS),
    ],
  }),
  youthStage('green', {
    title: 'Linking it together',
    theme: 'Connect takedown, pass, control and finish.',
    focus: [
      'Routes to the back and controlling it',
      'Two-step combinations',
      'Careful, controlled finishing',
      COACH_LED,
    ],
    items: [
      technique('s1', 'guard-pull'),
      technique('s2', 'toreando-pass'),
      technique('s3', 'side-control-underhook-escape'),
      technique('s5', 'seatbelt-control'),
      technique('s4', 'mount-to-back-take'),
      technique('s6', 'rear-naked-choke'),
      technique('s7', 'cross-collar-choke-closed-guard'),
      technique('s8', 'kimura-from-closed-guard'),
      milestone('s9', 'Link two techniques, for example a sweep into a pass, or a pass into mount.'),
      legality('l1', YOUTH_13_TO_15_ILLEGAL),
      legality('l2', YOUTH_JUMPING_GUARD),
      legality('l3', YOUTH_SINGLE_LEG_HEAD_OUTSIDE),
      official('o1', youthAgeRange('green', 'green and white, green, green and black', '13–15')),
      official('o2', NO_MINIMUM_AT_YOUTH_BELTS),
      official('o3', YOUTH_TO_ADULT_AT_16),
    ],
  }),
];

/** Adult stages in belt and stripe order, then youth stages in belt-group order. */
export const CURRICULUM: CurriculumStage[] = [...ADULT_STAGES, ...YOUTH_STAGES];

// ------------------------------------------------------------------------------------------------
// Items that moved or left. Marks are stored as "<stage id>:<item id>", so old keys are kept here for good.

/** Old key -> key of the same technique in its new stage. A tick on the old key still counts. */
export const MOVED_ITEMS: Readonly<Record<string, string>> = {
  'adult:white:2:s8': 'adult:blue:2:s6', // knee-shield-half-guard
  'adult:white:2:s9': 'adult:blue:1:s6', // side-control-underhook-escape
  'adult:white:3:s2': 'adult:blue:0:s10', // knee-on-belly-position
  'adult:white:4:s9': 'adult:blue:1:s8', // knee-on-belly-escape
};

/** Every key that no longer appears in a stage, with the reason. These ids are never used again. */
export const RETIRED_ITEMS: Readonly<Record<string, string>> = {
  'adult:white:2:s8': 'Knee shield half guard moved to blue belt.',
  'adult:white:2:s9': 'Side control underhook escape moved to blue belt.',
  'adult:white:3:s2': 'Knee on belly moved to blue belt.',
  'adult:white:4:s9': 'Knee on belly escape moved to blue belt.',
  'youth:orange:0:s6': 'Osoto gari left the youth path because of its head-injury record. Coaches teach throws in person.',
};

/**
 * Adds a copy under the new key for each mark on a moved item. A mark the user already has under the new
 * key wins. Pure: it changes nothing in storage, and the old marks stay in the list.
 */
export function withMovedMarks(marks: readonly CurriculumMark[]): CurriculumMark[] {
  const have = new Set(marks.map((mark) => `${mark.stageId}:${mark.itemId}`));
  const carried = marks.flatMap((mark) => {
    const target = MOVED_ITEMS[`${mark.stageId}:${mark.itemId}`];
    if (!target || have.has(target)) return [];
    const cut = target.lastIndexOf(':');
    return [{ ...mark, id: target, stageId: target.slice(0, cut), itemId: target.slice(cut + 1) }];
  });
  return [...marks, ...carried];
}

// ------------------------------------------------------------------------------------------------
// General official notes, for a "what is official?" panel

export interface OfficialNote {
  id: string;
  text: string;
  source: string;
}

export const OFFICIAL_NOTES: readonly OfficialNote[] = [
  { id: 'stripes', ...STRIPES_AT_PROFESSORS_DISCRETION },
  { id: 'time-registration', ...TIME_COUNTS_FROM_REGISTRATION },
  { id: 'black-degrees', ...BLACK_BELT_DEGREES_REGULATED },
  { id: 'youth-no-minimum', ...NO_MINIMUM_AT_YOUTH_BELTS },
  { id: 'youth-to-adult', ...YOUTH_TO_ADULT_AT_16 },
  {
    id: 'youth-stripe-schedules',
    text:
      'IBJJF suggests, and does not require, three stripe schedules for ages 4–15: monthly, triannual or quarterly. ' +
      "Adopting any of them is at each professor's discretion.",
    source: `${GRADUATION_DOC}, Annex I`,
  },
  {
    id: 'rules-edition',
    text:
      'IBJJF Rules Book v7.0 (published November 2026) has been in force since 1 January 2027. It replaced v6.1.',
    source: 'IBJJF Rule Changes 2027; IBJJF news, Official IBJJF Rules Update (13 Nov 2026)',
  },
  {
    id: 'illegal-list-not-exhaustive',
    text: 'IBJJF states that its illegal-moves table does not cover every prohibited situation and variation.',
    source: `${RULES_BOOK}, p. 29`,
  },
];

// ------------------------------------------------------------------------------------------------
// Rank lookups

const clampStripe = (stripes: number): number =>
  Number.isFinite(stripes) ? Math.min(4, Math.max(0, Math.trunc(stripes))) : 0;

/**
 * Stage id for a rank. Black belt has a single stage whatever the degree; a youth rank maps to its
 * belt group ('grey-white', 'grey' and 'grey-black' all give 'youth:grey:0').
 */
export function stageId(rank: Rank): string {
  if (rank.system === 'youth') return `youth:${rank.belt.split('-')[0]}:0`;
  if (rank.belt === 'black') return 'adult:black:0';
  return `adult:${rank.belt}:${clampStripe(rank.stripes)}`;
}

/** The stage a rank is working on, or null when the belt does not exist in that system. */
export function stageFor(rank: Rank): CurriculumStage | null {
  const id = stageId(rank);
  return CURRICULUM.find((stage) => stage.id === id) ?? null;
}

/**
 * The stage after the current one in the same system: white 4 stripes leads to blue 0, brown 4 to
 * black. Null at the end of a system (adult black belt, youth green group). The order of stages
 * is a study order only; it says nothing about when an instructor promotes.
 */
export function nextStage(rank: Rank): CurriculumStage | null {
  const id = stageId(rank);
  const stages = CURRICULUM.filter((stage) => stage.system === rank.system);
  const index = stages.findIndex((stage) => stage.id === id);
  return index === -1 ? null : (stages[index + 1] ?? null);
}
