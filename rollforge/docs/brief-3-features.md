# Brief 3, sections 12–19: what exists and what was added

Sources: `docs/briefs/2026-12-brief-3.md` (the owner's brief), `docs/research/practitioner-research.md` (ranked decisions) and
`docs/research/rules-and-curriculum.md`.

The tables below were written for the data and logic stage: there "exists" means a screen showed it then. The screens were
built afterwards; where each section is now is listed under "On screen" at the end.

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


## Added on 28 December 2026 (data and logic)

All new text is draft study text written for ROLLFORGE, not reviewed by an instructor. "Now" below means the data and the
function exist and have unit tests.

### §12 The questions, and what answers each

| Question | Call |
|---|---|
| What should I work on tonight? | `todaysFocus(input, now)` |
| What did my instructor show me last class? | `beforeClass(input, now).lastSession`, `.questions`; `resurface(...)` |
| Why do I keep getting stuck here? | `rankProblems(...)`, `problemPlan(id, input)`, `explorePosition(position, side, input)` |
| What should I do when they counter? | `explorePosition(...).reactions` / `.followUps`, `relatedTechniques(id, input)` |
| What am I neglecting? | `weaknessAnalysis(input, now)`, `myGameView(input).gaps` |
| What have I forgotten? | `forgottenTechniques(input, now)`, `dueForReview(...)` (existing) |
| What should I know at my level? | `levelView(stageId, input)` |
| What should I review before next class? | `beforeClass(input, now)` |
| How is my game developing? | `myGameView(input)`, `weaknessAnalysis(input, now).worked` |

### §13 What went wrong

| Bullet | Now | Where |
|---|---|---|
| The eight problems of the brief | added | `data/problems.ts` `PROBLEMS` |
| Defensive concepts, positional understanding | added | each `Problem` (`concepts`, `understanding`) |
| Techniques, common mistakes, drills, demonstrations | added | `problemPlan()`: from the existing records; `demoIds` only where a demo exists |
| Questions for the instructor | added | each `Problem.questions` |
| Personalized review plan | added | `problemPlan().steps` (now, next class, ask, after class, later) |
| Real history with sample sizes | added | `problemEvidence()`, `sampleLine()`, `rankProblems()` over 90 days |
| Saving what went wrong | added | `Session.problems` (picked); `problemsInSession()` also reads what the entry already says |

### §14 Position explorer

| Bullet | Now | Where |
|---|---|---|
| Every listed position, top and bottom (plus standing and leg entanglement) | added | `data/positionGuide.ts`, `explorerPositions(rank)` |
| Priorities | added (authored draft text) | `PositionView.priorities` |
| Transitions, threats, defenses, escapes, sweeps, improvements, submissions, related | added | `explorePosition()`, built from technique records |
| Opponent reactions and follow-ups | added | `reactions`, `followUps` |
| Demonstrations | partly | `demoIds`; only the existing 10 demos |
| Butterfly guard technique of its own | missing | priorities are written; the records have no butterfly-guard technique beyond those listed under it |

### §15 My game

| Bullet | Now | Where |
|---|---|---|
| Starting position, guard, passing, controls, escapes, submissions, strongest and weakest | added | `MyGame`, `gameOptions()`, `loadMyGame()`, `saveMyGame()` (kv key `myGame`) |
| What the log shows beside your own answer | added | `myGameView().strongest.log` / `.weakest.log` with counts |
| Reliable and developing techniques | added | `myGameView().reliable` / `.developing` |
| Missing connections, gaps | added | `myGameView().gaps`, `planGaps(plan, techniques)` |
| Separate plans for gi, no-gi, competition, open mat, objectives | added | `GamePlan.context`, `.objective`; `plansFor()`, `PLAN_CONTEXT_LABEL` |
| Visual game tree | existed | `screens/gameplan/` |

### §16 Curriculum

| Bullet | Before | Now |
|---|---|---|
| Adult white to black, stripes 0–4 (black 0); youth separate | exists | unchanged |
| Fundamental concepts, positional understanding, defensive and offensive development, movement, priorities | missing (only `focus` lines) | added: `data/curriculumGuide.ts`, `levelView().sections` |
| Suggested techniques, suggested milestones | exists | `levelView().techniques` / `.milestones`; one milestone added to `adult:white:2` and `youth:yellow:0` |
| Common mistakes, review material | missing per level | added: `levelView().mistakes` / `.review` (youth review only from youth levels) |
| Academy customisation | partly (add a text item) | added: `addOwnItem()` (text or technique, filed under a part), `setItemHidden()` |
| Official and suggested kept apart; never award rank | exists | `levelView().official` / `.legality` are separate from suggestions; tests forbid promotion wording |

### §17 Journal

| Bullet | Before | Now |
|---|---|---|
| Quick log fields: gi/no-gi, duration, rounds, techniques, what worked, what went wrong | exists | `Session.problems` added for "what went wrong" |
| What to work on next | missing | added: `Session.next`, `.nextTechniqueIds`; `nextFocusFromText()` offers it from typed or dictated notes |
| Under 30 seconds, details optional | exists | `screens/QuickLog.tsx` (not re-timed here) |
| Voice entry | exists | `logic/voiceParse.ts` |
| Links to techniques, animation steps, positions, plans, sessions, review queue | missing | added: `StudyNote`, `addNote()`, `Session.planId` / `.previousSessionId`, `previousSessions()`, `queueForReview()` |
| Bookmark a moment with a question | missing | added: `addNote({kind: 'bookmark', moment: {demoId, step, time}})`, `bookmarksFor()` |
| Resurface before the next relevant session | missing | added: `resurface()` |

### §18 Recommendations (`logic/training.ts`)

| Bullet | Before | Now |
|---|---|---|
| Today's focus | partly | added: `todaysFocus()`: your own "next" first, then what repeats in your last 6 mat sessions, then the coach |
| Before-class review | missing | added: `beforeClass()` |
| After-class reflection | missing | added: `afterClass()` |
| Weekly objective | missing | added: `weeklyObjective()` (fixed for the week) |
| Forgotten techniques | partly | added: `forgottenTechniques()` (45 days) |
| Weakness analysis | partly | added: `weaknessAnalysis()` (90 days, says when under 5 sessions) |
| Questions for the instructor | missing | added: `suggestedQuestions()` |
| Grounded, with counts, no filler | exists | every result carries `evidence`, `why` or `n` |

### §19 Learning features

| Bullet | Before | Now |
|---|---|---|
| Step-by-step, slow motion, looping, arrows, transparent athlete | exists | unchanged |
| Freeze-frame explanations | partly | unchanged (player) |
| Personal bookmarks | missing | added (§17) |
| Grip identification | partly | added: `gripGuide(demoId)`, quiz kind `grips` |
| Common mistake comparisons | partly | added: `mistakeComparison()`, quiz kind `spot-the-mistake`. No animation of a mistake exists |
| Positional quizzes | partly | added: quiz kind `position-answer` |
| Technique recognition | partly | unchanged (`identify`) |
| What happens next | exists (game plans) | added: quiz kind `what-happens-next` |
| Spaced repetition | exists | unchanged |
| Review collections | missing | added: `createCollection()` and the rest of `data/notes.ts` |
| Related techniques | partly | added: `relatedTechniques()` |

### §7 fields used here

`recommendedStages(techniqueId, curriculum)` gives the first adult and youth stage that suggests studying a technique.

## For the screens

Read the rows with the tables of `data/db.ts` (`sessions`, `progress`, `reviews`, `notes`, `collections`, `curriculumMarks`,
`gamePlans`, `profile`), write through `data/actions.ts`, `data/notes.ts`, `data/myGameStore.ts` and `data/studyItems.ts`.

| Screen need | Call |
|---|---|
| Home / before class | `beforeClass(input, now)`, `weeklyObjective(input, now)`; `TrainingInput` = the coach's `CoachInput` plus `notes` |
| After saving a session | `afterClass(input, savedSession, now)` |
| Progress | `weaknessAnalysis`, `forgottenTechniques`, `suggestedQuestions` |
| Log form | save `problems` (ids from `PROBLEMS`), `next`, `nextTechniqueIds`, `planId`, `previousSessionId` with `saveSession()`; `nextFocusFromText(notes, TECHNIQUES)` |
| What went wrong | `rankProblems()` for the order, `sampleLine()`, `problemPlan(id, {rank, sessions, progress, techniques, curriculum, now})` |
| Positions | `explorerPositions(rank)`, `explorePosition(id, 'top' \| 'bottom', {rank, techniques, curriculum, progress})` |
| My game | `loadMyGame`, `saveMyGame` (`data/myGameStore.ts`), `gameOptions`, `myGameView({game, progress, sessions, techniques, curriculum, rank, now})` |
| Game plans | `plansFor(plans, {attire, context})`, `planGaps(plan, techniques)` |
| Study plan | `levelView(stageId, {curriculum, techniques, marks, progress, now})`, `addOwnItem`, `setItemHidden` (`data/studyItems.ts`) |
| Technique page | `relatedTechniques`, `mistakeComparison`, `recommendedStages`, `queueForReview` |
| Player | `addNote` (bookmark), `bookmarksFor(notes, demoId)`, `gripGuide(demoId)` |
| Notes | `resurface`, `notesFor`, `instructorQuestions`, `editNote`, `resolveNote`, `reopenNote`, `snoozeNote`, `deleteNote`/`restoreNote`; collections likewise |
| Quiz | `learnQuiz({techniques, rank, curriculum, count, rng: seededRng(seed), kinds?, position?})`, `LEARN_KIND_LABEL` |

Show the notices that come with the results (`PROBLEM_NOTICE`, `EXPLORER_NOTICE`, `GUIDE_NOTICE`, `STUDY_NOTICE`, `youthNote`,
`disclaimers`).

## Stored data

Version 2 (from 1). New tables `notes` and `collections`; new optional fields on sessions (`problems`, `next`,
`nextTechniqueIds`, `planId`, `previousSessionId`), game plans (`context`, `objective`) and curriculum items (`section`). A
version 1 database and a version 1 backup are read unchanged (`src/data/schema2.test.ts`).

## On screen (28 December 2026)

Tested as described in `docs/testing-report.md` section 11.

| Section | Where |
|---|---|
| §12 | Home "Today's focus"; `/train/next` Before class; Progress "Look closer" |
| §13 | `/train/wrong` and `/train/wrong/<problem>`: from Home, the line after logging, a journal entry and Progress |
| §14 | `/learn/positions` and `/learn/positions/<id>?side=`: from the Library header and a problem |
| §15 | `/game/mine` (from Home, Progress, game plans); purpose, objective and loose ends on `/game` |
| §16 | `/learn/curriculum` (`?stage=` opens one): guidance, own items, "Choose what to show" |
| §17 | Log sheet (what went wrong, next time, plan and earlier session under "More fields"); journal entry; Train > Notes; player options "Bookmark or ask about this moment" |
| §18 | Before class, the questions on a recent entry, Notes "Suggested from your journal", Progress |
| §19 | Train > Quiz "About"; technique page (grips, comparison, related, notes, review, collections); Train > Notes collections |

Not on screen: `gameOptions` choices are offered only through My game; there is no animation of a mistake; `positionExplorer`
has no butterfly-guard technique of its own; no reminder or notification of any kind.

