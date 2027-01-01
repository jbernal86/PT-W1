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
/** the second round, for records that had no source and for the pages re-read that day */
const LATER = '2027-01-01';

const src =
  (kind: SourceKind, title: string, url: string) =>
  (supports: string): TechniqueSource => ({ title, url, kind, accessed: CHECKED, supports });

const atlas = (page: string, path: string) => src('secondary', `The BJJ Atlas: ${page}`, `https://thebjjatlas.com/${path}`);
const ujj = (page: string, path: string) =>
  src('secondary', `Ultimate Jujitsu: ${page}`, `https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/${path}/`);
const jitsuiq = (page: string, path: string) => src('secondary', `Jitsu IQ: ${page}`, `https://jitsuiq.com/${path}.html`);
const evolve = (page: string, path: string) => src('secondary', `Evolve MMA: ${page}`, `https://evolve-mma.com/blog/${path}/`);
const kesting = (page: string, path: string) => src('instructor', `Stephan Kesting, Grapplearts: ${page}`, `https://www.grapplearts.com/${path}/`);
/** Marks a page as opened in the second round. */
const again = (source: TechniqueSource): TechniqueSource => ({ ...source, accessed: LATER });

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
const ATLAS_LEG_DEFENCE = atlas('Leg lock defense', 'leg-locks/leg-lock-defense');
const ATLAS_KIMURA = atlas('Kimura', 'submissions/kimura');
const ATLAS_ARMBAR = atlas('Armbar', 'submissions/armbar');

const ELITE_JUDO = src('secondary', 'Elite Sports (Silvano Costa): Basic judo throws', 'https://www.elitesports.com/blogs/news/basic-judo-throws');
const EVOLVE_UNI_HEADLOCK = src(
  'secondary',
  'Evolve University: How to escape from the front headlock',
  'https://evolve-university.com/blog/how-to-escape-from-the-front-headlock/',
);

const LIMP_ADVICE = MEDLINE('First-aid steps for a partner who has passed out: check breathing, side position, no slapping or water, when to call for help.');

const CPR_ADVICE = again(src('official', 'Resuscitation Council UK 2025: Adult basic life support', 'https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/adult-basic-life-support-guidelines')(
  'Unresponsive and not breathing normally means cardiac arrest: call for help and start CPR. Gasping is not normal breathing.',
));

/** Backs LIMP_PARTNER in shared.ts. Exported so the documentation and tests can point at it. */
export const CHOKE_SAFETY_SOURCES: TechniqueSource[] = [
  LIMP_ADVICE,
  CPR_ADVICE,
  again(src('official', 'NHS: First aid', 'https://www.nhs.uk/conditions/first-aid/')('Check for breathing; if someone is unresponsive and not breathing normally, call for help and start CPR.')),
  KESTING_CHOKED('What passing out looks like on the mat, and rolling the person onto their side only if there is no neck or back injury.'),
];

const checked = (...sources: TechniqueSource[]): ResearchEntry => ({ sources, researchChecked: CHECKED });
const partly = (...sources: TechniqueSource[]): ResearchEntry => ({ sources });
const doubt = (needsInstructor: string, ...sources: TechniqueSource[]): ResearchEntry => ({ sources, needsInstructor });
const checkedLater = (...sources: TechniqueSource[]): ResearchEntry => ({ sources: sources.map(again), researchChecked: LATER });
const partlyLater = (...sources: TechniqueSource[]): ResearchEntry => ({ sources: sources.map(again) });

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
  'bridge-upa-movement': checkedLater(
    ATLAS_MOUNT_ESCAPES('Heels close, hips driven up and over one shoulder.'),
    kesting('Develop a powerful bridge', 'develop-powerful-bridge-bjj')('Drive from the feet, lift the hips high and keep the weight off the head and neck.'),
  ),
  'forward-roll': partlyLater(
    src('secondary', 'Rob Baard, Martial Arts Geelong: free guide to rolling', 'https://www.martialartsgeelong.com.au/uploads/1/3/6/2/136285970/roll_leadmagnet.pdf')(
      'Chin tucked, fingers turned inward, rolling on the diagonal from one shoulder to the opposite hip.',
    ),
    kesting('How to do the forward roll', 'how-to-do-the-forward-roll')('General advice only. The detail is in a video we did not watch.'),
  ),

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
  'turtle-position': checkedLater(
    atlas('Turtle escapes', 'turtle/turtle-escapes')('Elbows to knees, neck protected, and moving early rather than waiting.'),
    atlas('Turtle attacks', 'turtle/turtle-attacks')('What the person on top is looking for.'),
    evolve('The complete guide to the turtle position', 'the-complete-guide-to-the-bjj-turtle-position')('A compact shape, hand fighting and using it as a transition.'),
  ),
  'posture-in-closed-guard': checkedLater(
    kesting('Guard posture mistakes', 'bjj-guard-posture-mistakes-thatll-get-killed-mats')('No hand on the mat, elbows inside your own side, never one arm under a leg.'),
    kesting('Breaking the closed guard', 'breaking-closed-guard')('Posture before any attempt to open the legs.'),
  ),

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
  'armbar-defense-stack': partlyLater(
    src('secondary', 'BJJ Fanatics: Escaping the armbar', 'https://bjjfanatics.com/blogs/news/escaping-the-armbar')('Clasp your own arms, stack their hips over their shoulders and work the arm out toward side control.'),
    atlas('Stack pass', 'guard-passing/stack-pass')('The stacking posture and passing once the legs loosen.'),
  ),
  'triangle-defense-posture': partly(
    again(evolve('5 must-know triangle escapes', '5-must-know-triangle-escapes-for-your-bjj-game')('Posture early, control the hips and do not let the angle form. Each escape is described only briefly.')),
    LIMP_ADVICE,
  ),
  'guillotine-defense': {
    sources: [
      again(kesting('Strong side and weak side in the guillotine', 'strong-weak-side-guillotine-choke')('Which side to move to so the choke loses pressure.')),
      again(evolve('BJJ 101, the guillotine choke', 'bjj-101-the-guillotine-choke')('Arm over the shoulder on the far side, hips to the side away from your head.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },
  'guard-recovery-frames': checkedLater(
    atlas('Guard retention', 'guard-system/guard-retention')('Frames first, stay on the side, bring the knee back inside.'),
    evolve('7 guard recovery fundamentals', '7-guard-recovery-fundamentals-you-should-know-in-bjj')('Hip movement, frames and early reaction.'),
  ),
  'knee-shield-half-guard': partlyLater(evolve('BJJ 101, the knee shield half guard', 'bjj-101-knee-shield-half-guard')('Shin across the chest, on the side, frames in front. Only one page read.')),
  'single-leg-takedown': checkedLater(
    evolve('Everything about the single leg takedown', 'everything-you-need-to-know-about-the-single-leg-takedown')('Level change, leg held tight to the chest, head up; it calls the head on the inside safer.'),
    atlas('Single leg', 'standing/single-leg')('The same outline and finishes. It prefers the head on the outside.'),
  ),
  'o-goshi': checkedLater(
    src('secondary', 'Elite Sports: Basic judo throws', 'https://www.elitesports.com/blogs/news/basic-judo-throws')('Sleeve grip, arm round the waist, step in and turn, hips below theirs and rotate them over.'),
    src('secondary', 'Wikipedia: O goshi', 'https://en.wikipedia.org/wiki/O_goshi')('Break the balance forward, hips in front and below, bend forward and keep pulling.'),
  ),
  'guard-pull': {
    sources: [
      again(atlas('Guard pulls', 'standing/guard-pulls')('Grip first, foot on the hip, sit close and keep hold.')),
      again(jitsuiq('Guard pull', 'takedowns/guard-pull')('Grips first, a foot on the hip or thigh, sit with control and go straight to a guard.')),
      IBJJF_RULES('Pulling guard without a grip is a serious foul (art. 6.2.2 A).'),
    ],
    researchChecked: LATER,
  },
  'snap-down': partlyLater(evolve('BJJ takedown 101, the snap down', 'bjj-takedown-101-the-snap-down')('Collar tie, step back and pull the head and shoulders down. Only one page read.')),
  'collar-drag': checkedLater(
    kesting('Collar drag from open guard', 'collar-drag-from-open-guard')('Pulling the collar past your hip to unbalance them and come to the side.'),
    jitsuiq('Collar drag takedown', 'takedowns/collar-drag-takedown')('The standing version: pull, step off the line and follow.'),
  ),
  'half-guard-underhook-sweep': checkedLater(
    evolve('The dogfight position', 'understanding-the-dogfight-position-in-bjj')('Underhook, come up to the knees and drive or trip.'),
    atlas('Half guard', 'guard-system/half-guard')('The underhook as the way to the sweep or the back.'),
  ),
  'closed-guard-opening-standing': checkedLater(
    kesting('Breaking the closed guard', 'breaking-closed-guard')('Posture first, control an arm or the torso, then stand; why standing often works.'),
    atlas('Stack pass', 'guard-passing/stack-pass')('Going on to pass once the legs open.'),
  ),
  'double-under-pass': checkedLater(
    evolve('The double under pass', 'how-to-properly-utilize-the-double-under-pass-for-bjj')('Both arms under the legs, hips stacked, move to one side.'),
    atlas('Stack pass', 'guard-passing/stack-pass')('The same stack and walk round.'),
  ),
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
  'shoulder-lock-defense': checked(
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
    jitsuiq('X guard', 'positions/guard/x-guard')('Places the two hooks on different legs from the Atlas page; versions differ.'),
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
  'knee-on-belly-from-side-control': checkedLater(
    atlas('Knee on belly', 'immobilizations/knee-on-belly')('Rising from side control, shin across, other foot posted wide.'),
    evolve('Why knee on belly is so dominant', 'heres-why-the-knee-on-belly-position-is-so-dominant')('Grips and balance when moving up from side control.'),
  ),
  'mount-to-back-take': checkedLater(
    evolve('The technical mount', 'the-technical-mount-in-bjj-explained')('Technical mount as they turn, and moving on to the back.'),
    src('secondary', 'Digitsu: Technical mount', 'https://digitsu.com/t/technical-mount')('The same position and what it leads to.'),
    ATLAS_BACK('Seatbelt control once on the back.'),
  ),
  'back-take-from-turtle': {
    sources: [
      again(atlas('Turtle attacks', 'turtle/turtle-attacks')('Seatbelt before hooks. It puts the far hook in first; ours starts with the near one.')),
      again(src('secondary', 'Digitsu: Turtle to back take', 'https://digitsu.com/t/turtle-to-back-take')('Seatbelt, near hook first, then roll them.')),
      IBJJF_RULES('What scores as back control (art. 4.5).'),
      ADCC_RULES('Back control with both hooks or a body triangle scores 3 points.'),
    ],
    researchChecked: LATER,
  },
  'arm-drag-to-back': checkedLater(
    kesting('The arm drag', 'the-bjj-arm-drag')('Grip behind the triceps, pull across and move your body to the side.'),
    evolve('The arm drag', 'the-arm-drag-bjjs-silent-game-changer')('The same grips and the route to the back.'),
  ),
  'cross-face-and-underhook': checkedLater(
    atlas('Side control', 'immobilizations/side-control')('Cross-face and underhook to keep them flat.'),
    evolve('How to do a crossface', 'how-to-perform-a-crossface-in-bjj')('Shoulder pressure that turns the head away.'),
  ),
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
  'bow-and-arrow-choke': {
    sources: [
      again(atlas('Bow and arrow', 'submissions/bow-and-arrow')('Trouser leg on the same side as the free hand, turning toward the collar grip.')),
      again(evolve('How to complete the bow and arrow choke', 'how-to-complete-the-bow-and-arrow-choke-in-bjj')('Thumb inside the collar, trousers near the knee, body turned side-on.')),
      again(src('secondary', 'Elite Sports: Bow and arrow choke', 'https://www.elitesports.com/blogs/news/bow-and-arrow-choke-in-bjj')('One leg across the torso and the other behind the shoulder.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },
  'north-south-choke': {
    sources: [
      again(kesting('How to do the north-south choke', 'how-to-do-the-north-south-choke')('Biceps against the side of the neck, ribs turning the head up.')),
      again(evolve('What is the north-south choke', 'what-is-the-north-south-choke-in-bjj')('Deep arm, low hips and moving the body to tighten.')),
      again(atlas('North-south choke', 'submissions/north-south-choke')('Arm deep under the neck, hands clasped, body weight.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },
  'cross-collar-choke-from-mount': {
    sources: [
      again(atlas('Cross collar choke', 'submissions/cross-collar-choke')('Deep first grip, second hand palm down, wrists crossed.')),
      again(evolve('BJJ 101, the collar choke', 'bjj-101-collar-choke')('Collar grips from mount and finishing by lowering the chest.')),
      again(src('secondary', 'Wikipedia: Kata juji jime', 'https://en.wikipedia.org/wiki/Kata_juji_jime')('One palm faces each way.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },
  'arm-triangle-choke': {
    sources: [
      again(atlas('Arm triangle', 'submissions/arm-triangle')('Their arm across their neck, your arm round the head, move to the side.')),
      again(kesting('How to do the head and arm choke', 'how-to-do-the-head-and-arm-choke-aka-kata-gatame')('Closing the space with the head and walking the hips round.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },
  'ezekiel-choke': {
    sources: [
      again(evolve('BJJ 101, the ezekiel choke', 'bjj-101-ezekiel-choke')('Hand in your own sleeve, other forearm across the neck.')),
      again(atlas('Ezekiel', 'submissions/ezekiel')('The same grips and direction of pressure.')),
      LIMP_ADVICE,
    ],
    researchChecked: LATER,
  },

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
  // ---- Batch 5
  'ankle-pick': {
    sources: [
      again(jitsuiq('Ankle pick', 'takedowns/ankle-pick')('Moving their weight onto one leg, pulling the upper body one way and the ankle the other.')),
      again(evolve('How to use ankle picks', 'heres-how-to-utilize-ankle-picks-for-bjj')('From a collar tie, moving their upper body one way and the ankle the other.')),
    ],
    researchChecked: LATER,
  },
  'body-lock-takedown': {
    sources: [
      again(jitsuiq('Body lock takedown', 'takedowns/body-lock-takedown')('Locked hands around the waist, chest to chest, stepping to the side and tripping.')),
      again(evolve('The body lock takedown', 'how-to-use-the-body-lock-takedown-in-bjj-and-wrestling')('The clinch, blocking a leg and landing on top.')),
    ],
    researchChecked: LATER,
  },
  'ouchi-gari': {
    sources: [
      again(ELITE_JUDO('Breaking their balance to the rear corner and reaping the inside of the leg.')),
      again(src('secondary', 'Wikipedia: O uchi gari', 'https://en.wikipedia.org/wiki/Ouchi_gari')('The major inner reap: one leg is reaped from the inside.')),
    ],
    researchChecked: LATER,
  },
  'duck-under': {
    sources: [
      again(jitsuiq('Duck under', 'takedowns/duck-under')('Lifting the arm, dropping the level and passing the head under it to the side or back.')),
    ],
  },
  'seoi-nage': {
    sources: [
      again(src('secondary', 'Wikipedia: Seoi nage', 'https://en.wikipedia.org/wiki/Seoi_nage')('The shoulder throw and its one-arm form.')),
      again(ELITE_JUDO('Grips, pulling forward and up, turning in with bent knees and throwing over the shoulder.')),
      again(evolve('Seoi nage for BJJ', 'what-is-the-seoi-nage-and-how-it-works-for-bjj')('Breaking balance before turning in, hips below theirs.')),
    ],
    researchChecked: LATER,
  },
  'uchi-mata': {
    sources: [
      again(jitsuiq('Uchi mata', 'takedowns/uchi-mata')('Turning in and sweeping the leg up into the inner thigh while the hands rotate them.')),
      again(evolve('The uchi mata in BJJ', 'how-to-master-the-uchi-mata-in-bjj')('Off-balancing forward and the one-leg sweep.')),
      again(src('secondary', 'Wikipedia: Uchi mata', 'https://en.wikipedia.org/wiki/Uchi_mata')('The throw by a sweep against the inner thigh.')),
    ],
    researchChecked: LATER,
  },
  'harai-goshi': {
    sources: [
      again(evolve('The harai goshi for BJJ', 'understanding-the-harai-goshi-for-bjj')('Pulling them forward, hip contact and sweeping the leg back.')),
      again(src('secondary', 'Wikipedia: Harai goshi', 'https://en.wikipedia.org/wiki/Harai_goshi')('The sweeping hip throw.')),
    ],
    researchChecked: LATER,
  },
  'deashi-harai': {
    sources: [
      again(ELITE_JUDO('Catching the advancing foot with the sole as it takes weight.')),
      again(evolve('Foot sweeps in BJJ', 'what-you-should-know-about-foot-sweeps-in-bjj')('Timing the sweep and following a failed outer reap with it.')),
    ],
    researchChecked: LATER,
  },
  'firemans-carry': {
    sources: [
      again(evolve('The fireman\'s carry', 'understanding-the-firemans-carry-and-its-application-for-bjj')('Dropping under the arm, loading across the shoulders and turning them down.')),
    ],
  },
  'tomoe-nage': {
    sources: [
      again(jitsuiq('Tomoe nage', 'takedowns/tomoe-nage')('Sitting under a forward-moving opponent with a foot on the belly or hip.')),
      again(src('secondary', 'Wikipedia: Tomoe nage', 'https://en.wikipedia.org/wiki/Tomoe_nage')('The circle throw, a sacrifice technique.')),
    ],
    researchChecked: LATER,
  },
  'sumi-gaeshi': {
    sources: [
      again(src('secondary', 'Wikipedia: Sumi gaeshi', 'https://en.wikipedia.org/wiki/Sumi_gaeshi')('The corner reversal: a foot or knee in the upper thigh, clear of the groin.')),
      again(evolve('Countering takedowns in no-gi', '5-ways-to-counter-takedowns-in-no-gi-bjj')('Using it from a guillotine grip against a takedown attempt.')),
    ],
    researchChecked: LATER,
  },
  'front-headlock-position': {
    sources: [
      again(jitsuiq('Front headlock', 'grips/body-grips/front-headlock')('Controlling the head and an arm from in front.')),
      again(evolve('Three uses of the front headlock', '3-ways-to-use-the-front-headlock-in-bjj')('Chin cup, shoulder on the back of the neck, elbow control and knees off the mat.')),
    ],
    researchChecked: LATER,
  },
  'front-headlock-go-behind': {
    sources: [
      again(evolve('Three uses of the front headlock', '3-ways-to-use-the-front-headlock-in-bjj')('Pulling the elbow from the knee and spinning behind.')),
      again(evolve('Front headlocks, gator rolls and leg attacks', 'blending-wrestling-for-jiu-jitsu-through-front-headlocks-gator-rolls-and-leg-attacks')('Going behind on the side of the trapped arm.')),
    ],
  },
  'front-headlock-escape': {
    sources: [
      again(EVOLVE_UNI_HEADLOCK('Defending the choke, moving the head to their chest, passing the elbow across and circling behind.')),
      again(jitsuiq('Front headlock', 'grips/body-grips/front-headlock')('Defending by controlling the choking arm and posture.')),
    ],
    researchChecked: LATER,
  },
  'darce-choke': {
    sources: [
      again(evolve('BJJ 101, the anaconda choke', 'bjj-101-anaconda-choke')('How the two arm-in chokes differ: here the choking arm enters under the armpit and locks beside the neck.')),
      again(jitsuiq('D\'Arce choke', 'submissions/chokes/darce-choke')('The same grip and finishing pressure.')),
      again(kesting('D\'Arce choke against the half guard', 'step-by-step-darce-choke-vs-the-half-guard')('Catching it from top half guard.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'anaconda-choke': {
    sources: [
      again(atlas('Anaconda choke', 'submissions/anaconda')('Arm under the neck first, locking on the biceps and rolling.')),
      again(jitsuiq('Anaconda choke', 'submissions/chokes/anaconda')('The same lock and the finish from the roll.')),
      again(kesting('The anaconda choke', 'the-anaconda-choke')('The choke finished with a roll, and where the head goes during it.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'darce-choke-defense': {
    sources: [
      again(kesting('Brabo choke defense', 'brabo-choke-defense')('Getting flat on your back before their hands join, so that they have to let go.')),
      again(jitsuiq('D\'Arce choke', 'submissions/chokes/darce-choke')('Defending with posture, arm control and frames.')),
    ],
    researchChecked: LATER,
  },
  'von-flue-choke': {
    sources: [
      again(kesting('The Von Flue choke', 'how-to-do-the-von-flue-choke')('Passing to the far side from the trapped head, the palm-to-palm grip and shoulder pressure.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'clock-choke': {
    sources: [
      again(atlas('Clock choke', 'submissions/clock-choke')('Collar grips on a turtled opponent and walking toward the head.')),
      again(evolve('The clock choke', 'how-to-perform-the-clock-choke-in-bjj')('The same grips, weight on their back and the circle.')),
      again(kesting('Clock choke', 'clock-choke')('The choke on the turtle position.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'granby-roll': {
    sources: [
      again(jitsuiq('Granby roll', 'movement-mechanics/granby-roll')('Rolling across the shoulders to change the direction you face.')),
      again(atlas('Guard retention', 'guard-system/guard-retention')('Chin tucked, rolling over a shoulder and not the head.')),
    ],
    researchChecked: LATER,
  },
  'sit-out': {
    sources: [
      again(jitsuiq('Sit-out', 'movement-mechanics/sit-out')('Posting a hand and kicking a leg through to turn the hips.')),
      again(atlas('Turtle escapes', 'turtle/turtle-escapes')('The sit-out as a way out of turtle.')),
    ],
    researchChecked: LATER,
  },
  'lumberjack-sweep': {
    sources: [
      again(jitsuiq('Lumberjack sweep', 'sweeps/lumberjack-sweep')('Holding both ankles as they stand and pushing the hips.')),
      again(evolve('The lumberjack sweep', 'what-is-the-lumberjack-sweep-in-bjj')('The same grips and following to the top.')),
    ],
    researchChecked: LATER,
  },
  'omoplata-sweep': {
    sources: [
      again(evolve('The omoplata sweep', 'how-to-perform-the-omoplata-sweep-in-bjj')('Rolling them from the omoplata and coming up.')),
      again(atlas('Omoplata', 'submissions/omoplata')('The position, the hip grip and sweeping as an alternative to the finish.')),
    ],
    researchChecked: LATER,
  },
  'omoplata-defense': {
    sources: [
      again(kesting('An omoplata escape', 'my-favourite-omoplata-escape')('Before being flattened, dropping the far shoulder and spinning out on the near one.')),
      again(atlas('Omoplata', 'submissions/omoplata')('The usual counters to the lock.')),
    ],
    researchChecked: LATER,
  },
  'loop-choke': {
    sources: [
      again(atlas('Loop choke', 'submissions/loop-choke')('One deep collar grip looped over the head.')),
      again(evolve('The loop choke', 'how-to-use-the-loop-choke-in-bjj')('Catching a head that is lowered, from guard.')),
      again(jitsuiq('Loop choke', 'submissions/chokes/loop-choke')('The grip and the closing motion.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'wrist-lock': {
    sources: [
      again(atlas('Wrist lock', 'submissions/wrist-lock')('Holding the elbow still while the hand is bent, and applying slowly.')),
      again(jitsuiq('Wrist lock', 'submissions/locks/joint-locks/wrist-lock')('Where it appears and the direction of the bend.')),
      again(evolve('Wrist locks in BJJ', 'heres-what-you-need-to-know-about-wrist-locks-in-bjj')('Its use against grips and posted hands.')),
    ],
    researchChecked: LATER,
  },
  'hitchhiker-escape': {
    sources: [
      again(evolve('The hitchhiker escape', 'what-is-the-hitchhiker-escape-in-bjj')('Thumb down, turning with it early and slipping the elbow past the hips.')),
      again(kesting('The fastest armbar escape', 'the-fastest-armbar-escape')('An abbreviated form of the same escape, used from closed guard.')),
    ],
    researchChecked: LATER,
  },
  'stack-pass': {
    sources: [
      again(atlas('Stack pass', 'guard-passing/stack-pass')('Folding their knees toward their face and walking around.')),
      again(jitsuiq('Stack pass', 'guard-passes/stack-pass')('Controlling the legs and folding them toward the chest.')),
    ],
    researchChecked: LATER,
  },
  'x-pass': {
    sources: [
      again(evolve('The X-pass', 'how-to-do-an-x-pass-in-bjj')('Controlling a leg, stepping across and passing the other way.')),
      again(atlas('Speed passing', 'guard-passing/speed-passing')('The X-pass as a movement pass next to the toreando.')),
    ],
    researchChecked: LATER,
  },
  'smash-pass': {
    sources: [
      again(atlas('Smash pass', 'guard-passing/smash-pass')('Flattening with pressure and freeing the leg.')),
      again(jitsuiq('Crossface smash pass', 'guard-passes/crossface-smash-pass')('The crossface and hip pressure.')),
      again(evolve('The smash pass', 'what-is-the-smash-pass-in-bjj')('Smashing the leg and passing to side control or mount.')),
    ],
    researchChecked: LATER,
  },
  'leg-weave-pass': {
    sources: [
      again(kesting('The leg weave pass', 'how-to-do-the-leg-weave-guard-pass')('Weaving the arm, head on the belly, raising the hips and circling.')),
      again(evolve('The leg weave pass', 'how-to-perform-the-leg-weave-pass-in-bjj')('The same arm position against the legs.')),
    ],
    researchChecked: LATER,
  },
  'backstep-pass': {
    sources: [
      again(jitsuiq('Backstep pass', 'guard-passes/backstep-pass')('Stepping the leg back to get around a frame.')),
      again(atlas('Knee cut', 'guard-passing/knee-cut')('The backstep as the answer to a blocked knee cut.')),
    ],
    researchChecked: LATER,
  },
  'hip-switch-pass': {
    sources: [
      again(jitsuiq('Hip switch pass', 'guard-passes/hip-switch-pass')('Turning the hips to free the trapped leg.')),
      again(atlas('Half guard passing', 'guard-passing/half-guard-passing')('The hip switch among the half guard passes.')),
    ],
    researchChecked: LATER,
  },
  'headquarters-position': {
    sources: [
      again(jitsuiq('Headquarters', 'positions/guard/headquarters')('The staging posture with one leg held between yours.')),
      again(evolve('Headquarters passing', 'understanding-headquarters-passing-in-bjj')('Posture, grips and the passes that start there.')),
    ],
    researchChecked: LATER,
  },
  'deep-half-guard-pass': {
    sources: [
      again(jitsuiq('Deep half guard', 'positions/guard/deep-half-guard')('How the top player answers: heavy hips, the crossface, freeing the leg and the passes that follow.')),
      again(kesting('Passing deep half guard', 'how-to-pass-deep-half-guard')('Only says that passing it is a skill of its own. The detail is in a video we did not watch.')),
    ],
  },
  'deep-half-guard': {
    sources: [
      again(atlas('Deep half guard', 'guard-system/deep-half-guard')('Getting under their hips and why their weight helps.')),
      again(jitsuiq('Deep half guard', 'positions/guard/deep-half-guard')('The position and its sweeps.')),
      again(evolve('Deep half guard', 'bjj-101-deep-half-guard')('Moving side to side and protecting the neck first.')),
    ],
    researchChecked: LATER,
  },
  'waiter-sweep': {
    sources: [
      again(atlas('Waiter sweep', 'sweeps/waiter-sweep')('Shin under the trapped knee, lifting while pulling the far leg.')),
      again(jitsuiq('Deep half guard', 'positions/guard/deep-half-guard')('Names the waiter sweep among the sweeps from deep half.')),
    ],
    researchChecked: LATER,
  },
  'half-butterfly-sweep': {
    sources: [
      again(evolve('The half butterfly guard', 'an-introduction-to-the-half-butterfly-guard-in-bjj')('One leg trapped, one hook, underhook and sweep.')),
      again(kesting('The butterfly sweep from half guard', 'the-butterfly-sweep-from-half-guard')('Staying off the back, lifting repeatedly and the two-on-one option.')),
    ],
    researchChecked: LATER,
  },
  'butterfly-guard-position': {
    sources: [
      again(atlas('Butterfly guard', 'guard-system/butterfly-guard')('Seated posture, both hooks and upper body control.')),
      again(jitsuiq('Butterfly guard', 'positions/guard/butterfly-guard')('The same shape and its uses.')),
    ],
    researchChecked: LATER,
  },
  'reverse-de-la-riva-guard': {
    sources: [
      again(jitsuiq('Reverse De la Riva', 'positions/guard/reverse-de-la-riva')('A hook from the inside around the lead leg, with a frame and a cuff grip.')),
      again(evolve('The reverse De la Riva guard', 'what-is-the-reverse-de-la-riva-guard-in-bjj')('The inside hook, staying on the side and use against the knee cut.')),
    ],
    researchChecked: LATER,
  },
  'x-guard-position': {
    sources: [
      again(atlas('X-guard', 'guard-system/x-guard')('Legs in an X on one leg while the other is held.')),
      again(jitsuiq('X-guard', 'positions/guard/x-guard')('Hook placement and sweeping from underneath.')),
      again(kesting('What is the X-guard', 'what-is-the-x-guard')('An introduction to the position.')),
    ],
    researchChecked: LATER,
  },
  'de-la-riva-sweep': {
    sources: [
      again(atlas('De la Riva sweep', 'sweeps/dlr-sweep')('The hook, ankle grip and foot on the hip, and coming up.')),
      again(jitsuiq('De la Riva sweep', 'sweeps/de-la-riva-sweep')('Pushing and pulling to break the balance.')),
    ],
    researchChecked: LATER,
  },
  'berimbolo': {
    sources: [
      again(atlas('Berimbolo', 'sweeps/berimbolo')('Off-balancing, inverting on the shoulders and climbing to the back.')),
      again(jitsuiq('Berimbolo', 'movement-mechanics/berimbolo')('The inversion and hip control.')),
      again(evolve('Using the berimbolo', 'when-and-how-should-i-use-the-berimbolo-in-bjj')('Entry from De la Riva and grips.')),
    ],
    researchChecked: LATER,
  },
  'single-leg-x-sweep': {
    sources: [
      again(atlas('Single-leg X sweep', 'sweeps/single-leg-x-sweep')('Holding the ankle, extending the hips and standing up.')),
      again(jitsuiq('Single-leg X guard', 'positions/guard/single-leg-x-guard')('Foot placement and the reaping risk.')),
    ],
    researchChecked: LATER,
  },
  'balloon-sweep': {
    sources: [
      again(jitsuiq('Balloon sweep', 'sweeps/balloon-sweep')('Lifting a forward-leaning opponent over with the feet.')),
      again(evolve('The overhead sweep', '3-reasons-why-you-need-the-overhead-sweep-in-bjj')('Grips, timing and following to mount.')),
    ],
    researchChecked: LATER,
  },
  'k-guard': {
    sources: [
      again(atlas('K-guard', 'guard-system/k-guard')('Side-lying shape, the clasp around the leg and where it leads.')),
      again(evolve('The K-guard', 'an-introduction-to-the-k-guard-in-bjj')('Entries and uses.')),
    ],
    researchChecked: LATER,
  },
  'fifty-fifty-guard': {
    sources: [
      again(atlas('50/50 guard', 'guard-system/50-50')('The mirrored entanglement, heel safety and coming up.')),
      again(evolve('The 50/50 guard', 'what-is-the-50-50-guard-in-bjj')('Both players having the same attacks and sweeps.')),
      again(jitsuiq('50/50 guard', 'positions/guard/fifty-fifty-guard')('Leg positions and clearing them.')),
    ],
    researchChecked: LATER,
  },
  'lapel-guard': {
    sources: [
      again(atlas('Lapel guard', 'guard-system/lapel-guard')('Feeding the lapel around a leg and sweeping or taking the back.')),
      again(evolve('BJJ lapel guards', 'ultimate-guide-to-bjj-lapel-guards')('The family of lapel guards.')),
    ],
    researchChecked: LATER,
  },
  'kesa-gatame': {
    sources: [
      again(evolve('The kesa gatame pin', 'understanding-the-kesa-gatame-pin-in-bjj')('Arm round the head, the near arm controlled and a wide leg base.')),
      again(kesting('Kesa gatame in BJJ', 'kesa-gatame-in-bjj-an-unorthodox-position')('Its use and risks in BJJ.')),
      again(src('secondary', 'Wikipedia: Kesa gatame', 'https://en.wikipedia.org/wiki/Kesa-gatame')('The judo scarf hold.')),
    ],
    researchChecked: LATER,
  },
  'baseball-bat-choke': {
    sources: [
      again(atlas('Baseball bat choke', 'submissions/baseball-bat-choke')('Two opposed collar grips and rotating the body.')),
      again(jitsuiq('Baseball choke', 'submissions/chokes/baseball-choke')('The same grips.')),
      again(evolve('The baseball choke', 'bjj-101-baseball-choke')('Setting the grips without warning and finishing toward north-south.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'armbar-from-side-control': {
    sources: [
      again(kesting('Two armbars from side control', 'two-powerful-armbars-from-side-control')('The figure-four grip, stepping over the head and finishing.')),
    ],
    researchChecked: LATER,
  },
  'triangle-from-side-control': {
    sources: [
      again(kesting('Triangle choke from side control', 'triangle-choke-from-side-control')('The arm on the hip, the knee-on-belly threat and swinging the leg over.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'buggy-choke': {
    sources: [
      again(atlas('Buggy choke', 'submissions/buggy-choke')('Arm around the neck from underneath and the leg as the closing lever.')),
      again(jitsuiq('Buggy choke', 'submissions/chokes/buggy-choke')('The grip on your own leg.')),
      again(evolve('The buggy choke', 'what-is-the-buggy-choke-in-bjj')('When it is available and its limits.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'high-mount': {
    sources: [
      again(jitsuiq('High mount', 'positions/mount/high-mount')('Knees walked up under the arms and what it attacks.')),
      again(atlas('Front mount', 'immobilizations/front-mount')('Climbing from low to high mount.')),
    ],
    researchChecked: LATER,
  },
  'technical-mount': {
    sources: [
      again(jitsuiq('Technical mount', 'positions/mount/technical-mount')('One knee down behind the back, the other foot posted, as they turn.')),
      again(evolve('The technical mount', 'the-technical-mount-in-bjj-explained')('The same shape and the route to the back.')),
    ],
    researchChecked: LATER,
  },
  's-mount': {
    sources: [
      again(jitsuiq('S-mount', 'positions/mount/s-mount')('Leg positions around the head and armpit.')),
      again(evolve('The S-mount', 'how-to-perform-the-s-mount-in-bjj')('Entering from high mount and attacking the arm.')),
      again(atlas('Front mount', 'immobilizations/front-mount')('The S-mount as an armbar position.')),
    ],
    researchChecked: LATER,
  },
  'mounted-triangle': {
    sources: [
      again(atlas('Mounted triangle', 'submissions/mounted-triangle')('One arm in, the leg behind the neck and locking it.')),
      again(jitsuiq('Mounted triangle', 'submissions/chokes/mounted-triangle')('The same lock and finishing posture.')),
      again(LIMP_ADVICE),
    ],
    researchChecked: LATER,
  },
  'body-triangle': {
    sources: [
      again(atlas('Body triangle', 'immobilizations/body-triangle')('The leg across the waist locked behind the knee, and which side to lock.')),
      again(atlas('Back mount', 'immobilizations/back-mount')('Body triangle next to the hooks and the seatbelt.')),
      again(evolve('A stronger body triangle', '3-ways-to-secure-a-stronger-body-triangle-in-bjj')('Setting and tightening the lock.')),
    ],
    researchChecked: LATER,
  },
  'crucifix': {
    sources: [
      again(atlas('Crucifix', 'submissions/crucifix')('Trapping one arm with the legs and one with the arms, and the attacks.')),
      again(jitsuiq('Crucifix', 'positions/back/crucifix')('The same control from turtle and back.')),
      again(evolve('The crucifix', 'bjj-101-the-crucifix')('Entries and the leg trap.')),
    ],
    researchChecked: LATER,
  },
  'crucifix-escape': {
    sources: [
      again(kesting('Crucifix defenses', 'crucifix-defences-bjj')('Lining up the spine, guarding the neck, shrimping the arm free and turning on top.')),
    ],
    researchChecked: LATER,
  },
  'bow-and-arrow-escape': {
    sources: [
      again(kesting('A bow and arrow choke escape', 'bow-arrow-choke-escape')('Sliding down, staying parallel, blocking the leg grab, lifting the elbow and turning in.')),
    ],
    researchChecked: LATER,
  },
  'backdoor-escape': {
    sources: [
      again(jitsuiq('Backdoor escape', 'escapes/backdoor-escape')('Sliding the hips and head out underneath and turning toward the legs.')),
      again(evolve('The backdoor escape', 'mastering-the-backdoor-escape-in-bjj')('The same route out when there is space.')),
    ],
    researchChecked: LATER,
  },
  'toe-hold-defense': {
    sources: [
      again(evolve('Escaping the toe hold', '5-ways-to-escape-the-toe-hold-in-bjj')('Breaking the grip early and turning with the foot.')),
      again(atlas('Leg lock defense', 'leg-locks/leg-lock-defense')('Clearing the leg and tapping early.')),
    ],
    researchChecked: LATER,
  },
  'leg-pummeling': {
    sources: [
      again(jitsuiq('Leg pummeling', 'movement-mechanics/leg-pummeling')('Circling the legs back inside with hip rotation.')),
      again(evolve('Seven guard recovery fundamentals', '7-guard-recovery-fundamentals-you-should-know-in-bjj')('Shrimping and a high-leg pummel to rebuild frames.')),
    ],
    researchChecked: LATER,
  },
  'standing-guillotine-defense': {
    sources: [
      again(kesting('Standing guillotine choke escapes', 'standing-guillotine-choke-escapes')('Posture, looking up as the arm wraps and the arm over the shoulder.')),
    ],
    researchChecked: LATER,
  },
  'knee-on-belly-collar-choke': {
    sources: [
      again(kesting('A choke from knee on belly', 'powerful-choke-knee-on-belly')('Taking the far-collar grip first, going to knee on belly, crossing over and adding the second grip. The finish itself is in a video we did not watch.')),
      again(LIMP_ADVICE),
    ],
  },
};
