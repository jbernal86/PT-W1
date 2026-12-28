# Brief 3, sections 12–19: what exists and what was added

Sources: `docs/briefs/2026-12-brief-3.md` (the owner's brief), `docs/research/practitioner-research.md` (ranked decisions) and
`docs/research/rules-and-curriculum.md`.

This stage is data and logic only. "Exists" means a screen already shows it. Nothing added here is visible until the screens call it;
the functions to call are listed at the end.

**Status before this work**: `exists` (with the file), `partly`, `missing`.

## §12 The questions a practitioner should answer quickly

| Question | Before | Where |
|---|---|---|
| What should I work on tonight? | partly | `logic/coach.ts`, Home shows the top suggestion |
| What did my instructor show me last class? | partly | journal entry; nothing gathers it before class |
| Why do I keep getting stuck here? | partly | `analytics.positionStruggles` |
| What should I do when they counter? | partly | `counters`, `commonReactions`, `followUps` on each record |
| What am I neglecting? | partly | `analytics.strengthsAndWeaknesses`, `categoryCoverage` |
| What have I forgotten? | partly | `srs` due queue, coach "gone quiet" |
| What should I know at my level? | exists | `data/curriculum.ts`, `screens/Curriculum.tsx` |
| What should I review before next class? | missing | |
| How is my game developing? | partly | `screens/Progress.tsx` |

## §13 What went wrong

| Bullet | Before | Where |
|---|---|---|
| The problem list (mounted, side control, guard passed, back control, sweeps, heavier partners, grips, losing position on submissions) | missing | |
| Defensive concepts | missing | |
| Positional understanding | missing | |
| Appropriate techniques | partly | coach defensive-gap rule |
| Common mistakes | partly | per technique record |
| Related demonstrations | partly | `demos/index.ts`, not linked to problems |
| Supervised drills | partly | `drills` on technique records |
| Questions to ask the instructor | missing | |
| Personalized review plan | missing | |
| Based on real history, with sample sizes | partly | coach evidence lines |

## §14 Position explorer

| Bullet | Before | Where |
|---|---|---|
| Standing, closed, half, open, butterfly guard, side control, mount, back control, turtle, north-south | partly | position records for some; no record for butterfly guard |
| Choose top or bottom | missing | |
| Immediate priorities | missing | |
| Transitions, threats, defenses, escapes, sweeps, improvements, related, reactions, follow-ups | partly | fields on records, never gathered by position and side |
| Connected to demonstrations | partly | 5 position and 5 technique demos |

## §15 My game

| Bullet | Before | Where |
|---|---|---|
| Preferred starting position, guard, passing style, controls, escapes, submissions | missing | |
| Strongest and weakest positions | partly | `analytics.strengthsAndWeaknesses` |
| Reliable techniques | exists | proficiency "reliable", `screens/Progress.tsx` |
| Techniques under development | partly | proficiency states |
| Missing connections | missing | |
| Visual game tree | exists | `screens/gameplan/` |
| Identify gaps | missing | |
| Plans for gi / no-gi | partly | `GamePlan.attire` |
| Plans for competition | partly | a tournament can name a plan |
| Plans for open mat and training objectives | missing | |
| No single style forced | exists | free editor, optional templates |

## §16 Curriculum

| Bullet | Before | Where |
|---|---|---|
| Adult white to black, 0–4 stripes where they apply | exists | `data/curriculum.ts` (black has one stage) |
| Youth separate | exists | five youth stages |
| Fundamental concepts | partly | `focus` lines only |
| Suggested techniques | exists | stage items |
| Positional understanding, defensive, offensive development | missing | |
| Movement skills | partly | movement records at white belt |
| Training priorities | partly | `focus` lines |
| Common mistakes, review material | missing | |
| Suggested milestones | exists | milestone items |
| Progressively connected | partly | prerequisite order is checked |
| Official vs suggested kept apart | exists | `origin` on every item |
| Academy customization | partly | add your own items; cannot set a suggestion aside |
| Never award rank | exists | tests in `curriculum.test.ts` |

## §17 Journal

| Bullet | Before | Where |
|---|---|---|
| Basic log under 30 seconds | exists | `screens/QuickLog.tsx` (not timed with a real user) |
| Gi/no-gi, duration, rounds, techniques, what worked | exists | QuickLog |
| What went wrong | partly | free text and stuck/escaped chips |
| What to work on next | missing | |
| Details optional | exists | "More fields" |
| Voice entry | exists | browser dictation, off by default |
| Links to techniques, positions | exists | session fields |
| Links to animation steps, game plans, previous sessions | missing | |
| Links to review queues | partly | logged outcomes feed the schedule |
| Bookmark the exact moment in an animation | missing | |
| Resurface notes before the next relevant session | missing | |

## §18 Recommendations

| Bullet | Before | Where |
|---|---|---|
| Analyze rank, experience, frequency, positions, sessions, failed and successful techniques, problems, confidence, forgotten material, goals | partly | `logic/coach.ts`, `logic/analytics.ts` |
| Today's focus | partly | first coach suggestion |
| Before-class review | missing | |
| After-class reflection | missing | |
| Weekly training objective | missing | |
| Forgotten technique review | partly | review queue |
| Weakness analysis | partly | Progress "Needs work" |
| Questions for my instructor | missing | |
| No filler, never fabricate | exists | coach shows the numbers |

## §19 Learning features

| Bullet | Before | Where |
|---|---|---|
| Step-by-step, slow motion, looping, arrows, transparent athlete | exists | `ui/StageView.tsx` |
| Freeze-frame explanations | partly | pause on a step shows its cue and details |
| Personal bookmarks | missing | |
| Grip identification | partly | grip labels in demos, no exercise |
| Common mistake comparisons | partly | mistakes as text; no animation of the mistake |
| Positional quizzes | partly | one "which position" question kind |
| Technique recognition | partly | "which technique is described" |
| What happens next | exists | game plan walkthrough, `screens/gameplan/Play.tsx` |
| Spaced repetition | exists | `logic/srs.ts` |
| Personal review collections | missing | |
| Related technique recommendations | partly | links on the technique page |

## §7 fields used here

| Field | Before |
|---|---|
| Belt recommendation | exists (`Technique.level`) |
| Stripe recommendation | missing as a lookup |

<!-- ADDED -->
