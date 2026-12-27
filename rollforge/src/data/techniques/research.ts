// What was actually read for each record, and what came of it.
//
// Rules for this file:
//  - List a page only if it was opened. `supports` says what it backs and, where it matters, how it differs.
//  - `researchChecked` needs complete sources AND either two independent publishers or one named instructor.
//    It means "we compared the text with these pages". It does not mean an instructor approved it.
//  - One general reference site on its own is listed, but the record stays a draft.
//  - Where the pages disagree on something that matters, use `needsInstructor` and say what the doubt is.
//  - Text is our own wording. Nothing is copied from these pages.
import type { SourceKind, Technique, TechniqueSource } from '../types';

export type ResearchEntry = Pick<Technique, 'sources' | 'researchChecked' | 'needsInstructor'>;

const CHECKED = '2026-12-27';

const src =
  (kind: SourceKind, title: string, url: string) =>
  (supports: string): TechniqueSource => ({ title, url, kind, accessed: CHECKED, supports });

const atlas = (page: string, path: string) => src('secondary', `The BJJ Atlas: ${page}`, `https://thebjjatlas.com/${path}`);
const ujj = (page: string, path: string) =>
  src('secondary', `Ultimate Jujitsu: ${page}`, `https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/${path}/`);
const jitsuiq = (page: string, path: string) => src('secondary', `Jitsu IQ: ${page}`, `https://jitsuiq.com/${path}.html`);
const evolve = (page: string, path: string) => src('secondary', `Evolve MMA: ${page}`, `https://evolve-mma.com/blog/${path}/`);
const kesting = (page: string, path: string) => src('instructor', `Stephan Kesting, Grapplearts: ${page}`, `https://www.grapplearts.com/${path}/`);

// ------------------------------------------------------------------------------------------------
// Pages used by more than one record

const MURAYAMA = src(
  'official',
  'Murayama et al. 2020, Neurologia medico-chirurgica: severe judo head injuries',
  'https://doi.org/10.2176/nmc.oa.2020-0043',
);
const MEDLINE = src('official', 'MedlinePlus (US National Library of Medicine): Unconsciousness, first aid', 'https://medlineplus.gov/ency/article/000022.htm');
const IBJJF_RULES = src('official', 'IBJJF Rules Book v7.0 (November 2026)', 'https://ibjjf.com/books-videos');
const ADCC_RULES = src('official', 'ADCC Rules and Regulations', 'https://adcc-official.com/rules.html');
const DANAHER_SIDE = src(
  'instructor',
  'John Danaher, written up by BJJ Fanatics: framing from bottom side control',
  'https://bjjfanatics.com/blogs/news/effective-framing-options-from-bottom-side-control-with-john-danaher',
);
const KESTING_RNC = kesting('How to finish the rear naked choke', 'how-to-finish-rear-naked-choke');
const KESTING_CHOKED = kesting('Choke recovery', 'choke-recovery-in-bjj-and-submission-grappling');
const EVOLVE_ESCAPES = evolve('10 fundamental BJJ escapes', '10-fundamental-bjj-escapes-all-grapplers-should-know');
const ATLAS_SIDE_ESCAPES = atlas('Side control escapes', 'escapes/side-control-escapes');
const ATLAS_MOUNT_ESCAPES = atlas('Mount escapes', 'escapes/mount-escapes');
const ATLAS_BACK = atlas('Back mount', 'immobilizations/back-mount');
const ATLAS_BACK_ESCAPES = atlas('Back escapes', 'escapes/back-escapes');
const ATLAS_LEG_DEFENCE = atlas('Leg lock defence', 'leg-locks/leg-lock-defense');
const ATLAS_KIMURA = atlas('Kimura', 'submissions/kimura');
const ATLAS_ARMBAR = atlas('Armbar', 'submissions/armbar');

const LIMP_ADVICE = MEDLINE('First-aid steps for a partner who has passed out: check breathing, side position, no slapping or water, when to call for help.');

/** Backs LIMP_PARTNER in shared.ts. Exported so the documentation and tests can point at it. */
export const CHOKE_SAFETY_SOURCES: TechniqueSource[] = [
  LIMP_ADVICE,
  KESTING_CHOKED('What passing out looks like on the mat, and rolling the person onto their side only if there is no neck or back injury.'),
];

const checked = (...sources: TechniqueSource[]): ResearchEntry => ({ sources, researchChecked: CHECKED });
const partly = (...sources: TechniqueSource[]): ResearchEntry => ({ sources });
const doubt = (needsInstructor: string, ...sources: TechniqueSource[]): ResearchEntry => ({ sources, needsInstructor });

export const RESEARCH: Record<string, ResearchEntry> = {
  // ---- Movement
  'back-breakfall': checked(
    src('official', 'ActiveSG Circle (Sport Singapore): How to do a break fall in judo', 'https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo')('Chin tucked, rounded back, arms striking the mat.'),
    evolve('BJJ 101, breakfalls', 'bjj-101-breakfalls')('Chin tucked, arms striking the mat at an angle, not reaching back with the hands.'),
  ),
  'side-breakfall': checked(
    src('secondary', 'AKBAN Academy: Yoko ukemi, side break fall', 'https://www.akban.org/wiki/new_Yoko_ukemi_-_Side_break_fall')('Landing along one side with the arm striking the mat. The way into the fall differs a little from ours.'),
    src('official', 'ActiveSG Circle (Sport Singapore): How to do a break fall in judo', 'https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo')('Side landing, arm position and head off the mat.'),
  ),
  'hip-escape': checked(
    kesting('Ultimate guide to hip movement and shrimping', 'ultimate-guide-developing-bjj-hip-movement-shrimping')('Post a foot, turn to the side, lift the hips and send them back, then change sides.'),
  ),
  'technical-stand-up': checked(
    jitsuiq('Technical stand-up', 'movement-mechanics/technical-stand-up')('Post on opposite hand and foot, lift the hips, swing the leg back under you.'),
    ujj('Standing up in base', 'transitions/standing-up-in-base')('The same post, lift and leg swing with a hand kept up as a guard.'),
  ),
  sprawl: partly(jitsuiq('Sprawl', 'movement-mechanics/sprawl')('Hips down and back, legs thrown behind, weight on the opponent. Only one page read.')),

  // ---- Positions
  'closed-guard-position': checked(
    atlas('Closed guard', 'guard-system/closed-guard')('Ankles crossed behind the back, posture control and working at an angle.'),
    ujj('The guard', 'positions/the-guard')('Legs locked around the waist and control of the head and arms.'),
  ),
  'side-control-position': checked(
    atlas('Side control', 'immobilizations/side-control')('Chest pressure, cross-face, underhook and hip control.'),
    ujj('The side mount', 'positions/the-side-mount')('Low hips and a knee close to the hip to block guard recovery.'),
  ),
  'mount-position': checked(
    atlas('Front mount', 'immobilizations/front-mount')('Low mount to hold, high mount to attack.'),
    ujj('The mount', 'positions/the-mount')('Low hips, hooked feet and hands posted against the bridge.'),
  ),
  'back-control-position': checked(
    ATLAS_BACK('Seatbelt and hooks, chest to back.'),
    ujj('The back mount', 'positions/the-back-mount')('Hooks inside the thighs and never crossing the feet.'),
    IBJJF_RULES('What scores as back control (art. 4.5) and what earns only an advantage (art. 5.6.5).'),
    ADCC_RULES('Back control with both hooks or a body triangle scores 3 points.'),
  ),
  'seatbelt-control': checked(
    KESTING_RNC('Over-and-under arm control from the back and staying tight behind the shoulders.'),
    ATLAS_BACK('Seatbelt, hooks and body triangle, and how rule sets differ on the triangle.'),
    IBJJF_RULES('A body triangle does not score back control points (art. 4.5, 5.6.5).'),
  ),
  'knee-on-belly-position': checked(
    atlas('Knee on belly', 'immobilizations/knee-on-belly')('Shin across the belly, other leg posted wide, upright posture and grips.'),
    ujj('Knee on chest or stomach', 'positions/knee-on-chest-stomach')('The same base and hand positions.'),
  ),
  'north-south-position': checked(
    ujj('North-south', 'positions/north-south')('Chest to chest facing the feet, with low hips.'),
    atlas('North-south escapes', 'escapes/north-south-escapes')('What the top player controls, seen from the bottom.'),
  ),
  'half-guard-position': partly(atlas('Half guard', 'guard-system/half-guard')('On the side, not flat, with the underhook.'), jitsuiq('Half guard', 'positions/guard/half-guard')('General description only. Read too briefly to count as a check.')),

  // ---- Escapes and defence
  'trap-and-roll-mount-escape': checked(
    ATLAS_MOUNT_ESCAPES('Trap the arm and foot on one side, bridge up and over the shoulder.'),
    ujj('Upward lift escape', 'escapes/upward-lift-escape')('The same trap, bridge and roll.'),
    EVOLVE_ESCAPES('The same escape in outline.'),
  ),
  'elbow-knee-mount-escape': checked(
    ATLAS_MOUNT_ESCAPES('Frame, hip escape, bring the knee through to half guard or guard.'),
    src('secondary', 'Elite Sports: How to escape the mount', 'https://www.elitesports.com/blogs/news/how-to-escape-the-mount-in-bjj')('Elbow and knee meeting, shrimping to both sides.'),
  ),
  'side-control-guard-recovery': checked(
    kesting('How to escape side control', 'how-to-escape-side-control')('Frames first, then hip movement and the knee coming in.'),
    DANAHER_SIDE('Frame positions. Differs: also teaches an over-the-back frame with the biceps against the head.'),
    ATLAS_SIDE_ESCAPES('Frame, bridge, shrimp, knee in.'),
  ),
  'side-control-underhook-escape': checked(
    DANAHER_SIDE('Using the far arm under the armpit to come up.'),
    ATLAS_SIDE_ESCAPES('Underhook, turn to the knees and come up on the legs.'),
  ),
  'back-escape': partly(ATLAS_BACK_ESCAPES('Protect the neck, clear the bottom hook, get the back to the mat. Only one page read.')),
  'rnc-defense': partly(ATLAS_BACK_ESCAPES('Chin down and two hands on the choking arm. Only one page read.'), LIMP_ADVICE),
  'knee-on-belly-escape': partly(atlas('Knee on belly escapes', 'escapes/knee-on-belly-escapes')('Frame on the knee and hip escape.'), EVOLVE_ESCAPES('Mentions the escape in one line only.')),
  'headlock-escape': checked(
    kesting('How to escape kesa gatame and the headlock', 'how-to-escape-kesa-gatame-and-the-headlock')('Turn to the side to breathe, frame, bridge and roll. The hold with the arm trapped is much harder.'),
    ujj('Headlock escape, arm frame', 'escapes/head-lock-escape-arm-frame')('The frame across the neck when the head is up.'),
    ujj('Headlock escape, hip roll', 'escapes/head-lock-escape-hip-roll')('Clasping the waist, hips under and rolling them over.'),
    ujj('Headlock escape, leg hook', 'escapes/head-lock-escape-leg-hook')('Hooking the leg when the head is low.'),
  ),
  'turtle-escape': checked(
    kesting('Turtle escapes', 'the-cheat-code-for-bjj-turtle-escapes')('Two hands on one wrist, move the head away and sit to guard, or stand.'),
    evolve('5 best turtle escapes', '5-best-turtle-escapes-in-bjj')('Other options such as the sit-out and the roll.'),
    atlas('Turtle escapes', 'turtle/turtle-escapes')('Staying compact and recovering guard.'),
  ),
  'armbar-escape-bottom': checked(
    src('instructor', 'Kurt Osiander, written up by BJJ Fanatics: How to escape the armbar', 'https://bjjfanatics.com/blogs/news/how-to-escape-the-armbar')(
      'Keep the elbow on your side, bridge when they have no hand posted, hold the bridge, come to the knees, posture and slip the arm out. Watch for the triangle and omoplata.',
    ),
  ),
  'north-south-escape': partly(atlas('North-south escapes', 'escapes/north-south-escapes')('Protect the neck, frame, bridge straight up, turn to the side. Only one page describes it in detail.')),
  'shoulder-lock-defense': doubt(
    'The kimura half was compared with named instructors, but we found no good source for the americana half (straightening and hiding the wrist).',
    kesting('How to defend and escape the kimura from side control', 'how-to-defend-and-escape-the-kimura-from-side-control')('Why the shoulder is hurt so easily here and why to tap early. The escape itself is in a video we did not watch.'),
    kesting('5 kimura counters', '5-kimura-counters')('The counter from inside the closed guard: move as it opens, push the opposite leg down and step over.'),
    src('instructor', 'Roger Gracie, written up by BJJEE: kimura defence', 'https://www.bjjee.com/articles/master-your-escapes-roger-gracies-kimura-defense-with-game-changing-details/')('Hold your own collar or thigh, elbow tight, and keep the other elbow close too.'),
    src('instructor', 'Igor Gracie, written up by BJJEE: north-south kimura escape', 'https://www.bjjee.com/articles/escaping-the-worst-position-in-jiu-jitsu-north-south-kimura-with-this-simple-movement/')('The same first steps, and getting the elbow off the mat to recover guard.'),
  ),

  // ---- Standing
  'standing-base-and-grips': checked(
    evolve('How to set up takedowns from the collar tie', 'how-to-set-up-takedowns-from-the-collar-tie-in-bjj')('Collar tie hand and forearm position, and moving the opponent with it.'),
    src('secondary', 'Evolve University: How to deal with collar ties', 'https://evolve-university.com/blog/how-to-deal-with-collar-ties-in-bjj/')('Inside position and clearing the tie early.'),
    atlas('Grip fighting', 'standing/grip-fighting')('Stance, first grip and breaking grips with two hands toward the thumb.'),
  ),
  'double-leg-takedown': checked(
    jitsuiq('Double leg takedown', 'takedowns/double-leg-takedown')('Level change, penetration step, hands behind the knees, drive.'),
    atlas('Double leg', 'standing/double-leg')('The same outline. Head position varies between pages, and our text says so.'),
  ),
  'osoto-gari': partly(
    MURAYAMA('Head-injury risk of this throw, who was injured, and the advice to master breakfalls before sparring. It does not teach the throw.'),
    src('official', 'CDC HEADS UP: Signs and symptoms of concussion', 'https://www.cdc.gov/heads-up/signs-symptoms/index.html')('Warning signs after a knock to the head.'),
    atlas('Osoto gari', 'standing/osoto-gari')('Outline of the throw. Only one page describes the technique.'),
  ),

  // ---- Guards
  'open-guard-basics': checked(
    atlas('Guard retention', 'guard-system/guard-retention')('Feet, knees and hands as layers, staying on the side and reacting early.'),
    jitsuiq('Open guard', 'positions/guard/open-guard')('Legs and feet manage distance, grips anchor the guard, hips stay mobile.'),
  ),
  'collar-sleeve-grips': partly(atlas('Collar and sleeve guard', 'guard-system/collar-sleeve')('Which hand takes which grip.'), IBJJF_RULES('Fingers inside the sleeve opening are a serious foul (art. 6.2.2 H).')),
  'de-la-riva-guard': checked(
    atlas('De La Riva', 'guard-system/de-la-riva')('Outside hook, other foot on the hip and opposite sleeve. It places the hook behind the knee.'),
    jitsuiq('De La Riva', 'positions/guard/de-la-riva')('Hook around the outside of the leg, foot on the hip or thigh, collar or trouser grips and a link to the tripod sweep.'),
  ),
  'spider-guard': checked(
    atlas('Spider guard', 'guard-system/spider-guard')('Both sleeves, feet on the biceps, push and pull.'),
    jitsuiq('Spider guard', 'positions/guard/spider-guard')('The same, with one foot on the hip as an alternative.'),
    IBJJF_RULES('Fingers inside the sleeve opening are a serious foul (art. 6.2.2 H), although some guides show that grip.'),
  ),
  'lasso-guard': checked(
    atlas('Lasso guard', 'guard-system/lasso-guard')('Leg over and around the arm from the outside, deep shin, other foot free. It shows fingers inside the cuff, which IBJJF rules forbid.'),
    jitsuiq('Lasso guard', 'positions/guard/lasso-guard')('Leg wrapped around the arm, foot or shin behind the upper arm, free foot on the hip or biceps.'),
    IBJJF_RULES('Fingers inside the sleeve opening are a serious foul (art. 6.2.2 H).'),
  ),
  'single-leg-x-guard': partly(
    atlas('Single leg X', 'guard-system/single-leg-x')('Inside foot hooks behind the knee, ankle held, hips close. It names the hip for the other foot differently from us.'),
    jitsuiq('Single leg X guard', 'positions/guard/single-leg-x-guard')('Sweep by lifting the leg and tipping them, then standing up.'),
  ),
  'x-guard-sweep': partly(
    atlas('X-guard sweep', 'sweeps/x-guard-sweep')('One leg behind the knee, one across the belt line, stand up with the leg.'),
    jitsuiq('X guard', 'positions/guard/x-guard')('Describes the two hooks on different legs from the Atlas page, so the hook detail is unsettled.'),
  ),

  // ---- Sweeps
  'scissor-sweep': checked(
    atlas('Scissor sweep', 'sweeps/scissor-sweep')('Collar and sleeve, shin across, lower leg chopping, sweep toward the sleeve.'),
    src('secondary', 'AKBAN Academy: Scissor sweep', 'https://www.akban.org/wiki/Scissor_sweep')('The same grips, side and leg roles.'),
    ujj('Scissor sweep', 'transitions/scissor-sweep')('The same leg action.'),
  ),
  'hip-bump-sweep': partly(atlas('Hip bump sweep', 'sweeps/hip-bump-sweep')('Shows a version with an underhook. Ours reaches over the shoulder.')),
  'flower-sweep': partly(atlas('Flower sweep', 'sweeps/flower-sweep')('Same idea. Which leg swings and which one lifts is unclear on the page.')),
  'butterfly-sweep': partly(atlas('Butterfly sweep', 'sweeps/butterfly-sweep')('Same outline. Some details on the page are unclear.')),
  'tripod-sweep': checked(
    evolve('Tripod sweep', 'unlocking-the-secrets-of-the-bjj-tripod-sweep')('Hold near the ankle, hook the far leg, push the hip.'),
    jitsuiq('Tripod sweep', 'sweeps/tripod-sweep')('The same three contact points. Neither page fixes which hip the foot goes on.'),
  ),
  'double-ankle-sweep': checked(
    evolve('How to master the double ankle sweep', 'how-to-master-the-double-ankle-sweep-in-bjj')('Heels held, hips pushed, come up straight away.'),
    ujj('Double ankle grab sweep', 'transitions/double-ankle-grab-sweep')('Heels held from outside while the knees and hips push.'),
  ),

  // ---- Passes
  'closed-guard-opening-kneeling': checked(
    ujj('Guard escape, push', 'escapes/guard-escape-push')('Posture, knee at the tailbone, other knee out, push until the feet open.'),
    kesting('Breaking the closed guard', 'breaking-closed-guard')('Posture first, no elbow grinding, and why standing is often better.'),
  ),
  'half-guard-pass': checked(
    atlas('Half guard passing', 'guard-passing/half-guard-passing')('Underhook, cross-face, flatten, slide the knee out.'),
    jitsuiq('Half guard passing', 'guard-passes/half-guard-passing')('Win the underhook, flatten with the cross-face, slide the knee through to side control.'),
  ),
  'knee-slice-pass': partly(atlas('Knee cut', 'guard-passing/knee-cut')('Same outline.'), jitsuiq('Knee cut', 'movement-mechanics/knee-cut')('Describes the knee movement, not the whole pass.')),
  'toreando-pass': partly(atlas('Toreando', 'guard-passing/toreando')('Same outline. Only one page read.')),
  'leg-drag-pass': partly(atlas('Leg drag', 'guard-passing/leg-drag')('Same outline.'), jitsuiq('Leg drag pass', 'guard-passes/leg-drag-pass')('Drag, pin and settle the shoulders. Knee placement is not covered.')),
  'over-under-pass': partly(jitsuiq('Over-under pass', 'guard-passes/over-under-pass')('One arm under, one over, shoulder pressure. Only one page read.')),
  'body-lock-pass': partly(atlas('Body lock pass', 'guard-passing/body-lock-pass')('Clasped hands at the hips, flatten, clear the legs. Only one page read.')),

  // ---- Transitions
  'side-control-to-mount': partly(ujj('Side mount to mount, knee drive', 'transitions/side-mount-to-mount-knee-drive')('The knee slides across the belly. Only one page read.')),
  'half-guard-back-take': partly(
    src('secondary', 'Jiu Jitsu Brotherhood: A simple half guard back take', 'https://www.jiujitsubrotherhood.com/blogs/techniques/a-simple-half-guard-back-take')('The same route from underhook to back. Entry details differ.'),
    atlas('Half guard', 'guard-system/half-guard')('Mentions the back take from the underhook.'),
  ),

  // ---- Submissions
  'rear-naked-choke': checked(
    KESTING_RNC('Elbow under the chin, hand to the biceps, other hand behind the head, squeeze.'),
    src('instructor', 'John Danaher, written up by BJJ Fanatics: The rear naked choke', 'https://bjjfanatics.com/blogs/news/the-perfect-rear-naked-choke-with-john-danaher')('Hand fighting, depth of the arm and finishing mechanics.'),
    atlas('Rear naked choke', 'submissions/rear-naked-choke')('The same finish.'),
    LIMP_ADVICE,
  ),
  'americana-from-mount': checked(
    atlas('Americana', 'submissions/americana')('Wrist pinned, figure-four, slide and lift.'),
    ujj('Americana from the mount', 'arm-locks/americana-from-the-mount')('The same grip and direction.'),
    evolve('BJJ 101, the americana', 'bjj-101-the-americana')('Wrist stays on the mat as the elbow lifts.'),
  ),
  'americana-from-side-control': checked(
    ujj('Americana from side mount', 'arm-locks/americana-from-side-mount')('Same grip from side control on the far arm.'),
    atlas('Americana', 'submissions/americana')('Side control version and the slide toward the hip.'),
  ),
  'armbar-from-closed-guard': checked(
    ujj('Armbar from the guard', 'arm-locks/arm-bar-from-the-guard')('Foot on the hip, turn, leg over the head, squeeze and extend.'),
    ATLAS_ARMBAR('The same angle change and finish.'),
  ),
  'armbar-from-mount': partly(ujj('Armbar from the mount', 'arm-locks/arm-bar-from-the-mount')('Same outline.'), ATLAS_ARMBAR('Same outline, but the pages differ on which arm scoops the elbow.')),
  'triangle-choke': checked(
    ujj('Triangle choke from the guard', 'chokes/triangle-choke-from-the-guard')('One arm in, one out, leg across the neck, lock and angle.'),
    atlas('Triangle', 'submissions/triangle')('The same lock and the need for an angle.'),
    LIMP_ADVICE,
  ),
  'kimura-from-closed-guard': checked(
    ujj('Kimura from the guard', 'arm-locks/kimura-from-the-guard')('Wrist, sit up, reach over, figure-four, hips out.'),
    ATLAS_KIMURA('The same grip and rotation.'),
  ),
  'kimura-from-side-control': partly(ujj('Kimura from side mount', 'arm-locks/kimura-from-side-mount')('Same far-arm version.'), ATLAS_KIMURA('Shows the near arm instead.')),
  'cross-collar-choke-closed-guard': partly(
    ujj('Collar choke from the guard', 'chokes/collar-choke-from-the-guard')('Same grips.'),
    atlas('Cross collar choke', 'submissions/cross-collar-choke')('Same grips. The pages describe the finishing pull differently.'),
    LIMP_ADVICE,
  ),
  'guillotine-choke': partly(
    ujj('Guillotine choke from the guard', 'chokes/guillotine-choke-from-the-guard')('Same outline.'),
    atlas('Guillotine', 'submissions/guillotine')('Same outline. The pages differ on wrist or elbow depth.'),
    LIMP_ADVICE,
  ),
  omoplata: partly(ujj('Omoplata from the guard', 'arm-locks/omoplata-from-the-guard')('Same outline. Only one page read.')),
  'bow-and-arrow-choke': doubt(
    'Sources disagree about which leg you hold and which way you turn to finish.',
    atlas('Bow and arrow', 'submissions/bow-and-arrow')('Holds the trouser leg on the same side as the free hand and turns toward the collar grip. Our text describes a different side.'),
    LIMP_ADVICE,
  ),
  'north-south-choke': partly(atlas('North-south choke', 'submissions/north-south-choke')('Arm deep under the neck, hands clasped, body weight. Hand and hip details for the finish are doubtful.'), LIMP_ADVICE),

  // ---- Leg locks and awareness
  'straight-ankle-lock': partly(
    IBJJF_RULES('Who may use it, and knee reaping.'),
    atlas('Straight ankle lock', 'leg-locks/straight-ankle-lock')('Mechanics only. Its statement that white belts may use it does not match the current IBJJF rules.'),
    jitsuiq('Straight ankle lock', 'submissions/locks/joint-locks/straight-ankle-lock')('Forearm on the Achilles, foot trapped, hips extend.'),
  ),
  'straight-ankle-lock-escape': partly(ATLAS_LEG_DEFENCE('The boot only delays, remove the hooks, tap early. Only one page read.')),
  'leg-entanglement-escape': partly(ATLAS_LEG_DEFENCE('Clear the hook behind the knee, free the knee line, tap when nothing improves. Only one page read.')),
  kneebar: partly(IBJJF_RULES('Who may use it.'), atlas('Kneebar', 'leg-locks/kneebar')('Mechanics only. Only one page read.')),
  'toe-hold': partly(IBJJF_RULES('Who may use it, and the outward-pressure rule.'), atlas('Toe hold', 'leg-locks/toe-hold')('Figure-four on the front of the foot and turning with the body. Only one page read.')),
  'calf-slicer': partly(IBJJF_RULES('Who may use it.'), atlas('Calf slicer', 'leg-locks/calf-slicer')('Shin behind the knee and compression. Only one page read.')),
  'bicep-slicer': partly(IBJJF_RULES('Who may use it.'), evolve('What is the bicep slicer', 'what-is-the-bicep-slicer-submission-in-bjj')('Shin or forearm in the elbow crease, from a defended armbar. Only one page read.')),
  'heel-hook-awareness': partly(IBJJF_RULES('Where heel hooks are banned.'), ATLAS_LEG_DEFENCE('The knee can be damaged before it hurts, so tap early. Only one page read.')),
};
