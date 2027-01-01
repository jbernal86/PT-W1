# ROLLFORGE feature registry

Every user-facing feature of build 1 (27 December 2026), where it lives, its status and how it was verified.
The evidence base is `docs/testing-report.md`.

## How to read this

**Status**

| Value | Meaning |
|---|---|
| Built | Code is on disk and reachable from the app shell |
| Built (not tested on a physical device) | Built and exercised in headless Chromium; depends on device behaviour that was not tested |
| Partial | Some of it is there; the row says what is missing |
| Not built | No code for it |

**How verified**

| Entry | Meaning |
|---|---|
| A test file name | Unit tests in that file cover the logic. The suite was run for this document: 348 passed, 0 failed, 15 files |
| `scripts/qa-flow.mjs` | Playwright click-through of the core flows against the dev server at 390×844: 27 of 27 checks passed, no console errors (testing report section 2). The number after it is the row in that section |
| `scripts/qa-offline.mjs` | Playwright run against the production build under `vite preview`: 20 of 20 checks passed, no console errors (testing report section 3) |
| agent Playwright run + screenshot review | The area was tested in its own harness by the agent that built it, then opened in the real app shell by the main session at 390×844 and 1280×800 with screenshots read (testing report section 5). The agent scripts are not in the repository; their counts are quoted from the report |
| screenshot review | The screen was captured at 390×844 and 1280×800 and the screenshot read (testing report section 4). The specific control was not clicked by a script |
| command | A command run for this document, with its result |
| not verified | The testing report does not record this being exercised |

The two browser scripts were not re-run for this document; their results are quoted from the testing report.

**Limits that apply to every row:** all browser testing was headless Chromium with software WebGL. Nothing was tested on a
physical device, in Safari or in Firefox. No screen-reader pass was done. All technique content and all animations are
draft; none has been reviewed by a qualified instructor, and no test checks BJJ accuracy.

## App shell

| Feature | Where | Status | How verified |
|---|---|---|---|
| Five-tab navigation (Home, Learn, 3D Lab, Train, Progress) | `src/app/App.tsx` | Built | `scripts/qa-flow.mjs` (visits Learn, 3D Lab, Train and Progress screens by route); screenshot review |
| Hash routing with back and deep links | `src/app/router.ts` | Built | `scripts/qa-flow.mjs` (drives the app by route) |
| Per-route error boundary | `src/app/App.tsx` | Built | not verified |
| "Not in this build" fallback for a missing feature folder | `src/app/App.tsx` | Built | not verified |
| Global LOG button | `src/app/App.tsx`, `src/app/store.ts` | Built | `scripts/qa-flow.mjs` 8 (clicks the LOG button); screenshot review (log sheet) |
| "L" keyboard shortcut for the log sheet | `src/app/App.tsx` | Built | not verified |
| Reduce-motion setting applied app-wide | `src/app/App.tsx`, `/settings/graphics` | Built | not verified |
| Update banner ("A new version is ready") | `src/app/App.tsx`, `src/app/pwa.ts` | Built (not tested on a physical device) | not verified (testing report section 3 lists the update prompt as not tested) |

## Onboarding

| Feature | Where | Status | How verified |
|---|---|---|---|
| Welcome with privacy statement and "never awards or predicts a belt" statement | `src/screens/Onboarding.tsx` | Built | screenshot review |
| Name and rank entry: adult or youth belt, stripes, black belt degree 0 to 6 | `Onboarding.tsx` | Built | `scripts/qa-flow.mjs` 1 and 2 (blue belt, 3 stripes stored). Youth belts and black belt degrees: not verified |
| Training preferences and goals | `Onboarding.tsx` | Built | screenshot review |
| Athlete set-up (essentials of the customiser) | `Onboarding.tsx`, `src/ui/AthleteCustomizer.tsx` | Built | `scripts/qa-flow.mjs` 1 (profile stored with a look) |
| Request for persistent storage after onboarding | `src/data/db.ts` `requestPersistence` | Built | not verified |

## Home (`/home`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Avatar hero: the user's athlete in an idle stance, orbitable | `src/screens/Home.tsx`, `AVATAR_IDLE` | Built | `demos.test.ts`; command: `npm run check:demos` (avatar-idle, 0 notes); screenshot review |
| Rank display with belt graphic | `Home.tsx` | Built | screenshot review |
| This week: sessions against target, seven-day strip, weeks on target | `Home.tsx`, `src/logic/analytics.ts` | Built | `analytics.test.ts`; screenshot review with 12 weeks of sample history |
| Due-review card | `Home.tsx`, `src/logic/srs.ts` | Built | `srs.test.ts`; screenshot review |
| "Work on next": top three coach recommendations with evidence and n | `Home.tsx`, `src/app/useCoach.ts` | Built | `coach.test.ts`; screenshot review |
| Study plan card with "study guide only" wording | `Home.tsx`, `src/data/curriculum.ts` | Built | `curriculum.test.ts`; screenshot review |
| Shortcuts grid (3D Lab, Library, My game, Quiz, Round timer, Compete) | `Home.tsx` | Built | screenshot review |
| Last session card | `Home.tsx` | Built | screenshot review |

## Learn: encyclopedia (`/learn`, `/learn/t/:id`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| 162 technique records, each with a content status | `src/data/techniques/` | Built | `techniques.test.ts`; `scripts/qa-flow.mjs` 4 (162 listed; not run since batch 5) |
| Search (accent-insensitive, over name, aliases, category, position, summary, tags) | `src/screens/Learn.tsx`, `searchTechniques` | Built | `techniques.test.ts`; `scripts/qa-flow.mjs` 4 ("triangle" gives 5) |
| Category chips | `Learn.tsx` | Built | `scripts/qa-flow.mjs` 4 (Submission gives 16) |
| Filters for position, level, attire | `Learn.tsx` | Built | screenshot review |
| Quick filter: in my game | `Learn.tsx` | Built | `scripts/qa-flow.mjs` 7 |
| Quick filters: has 3D demo, favourites | `Learn.tsx` | Built | not verified |
| Layout switch: A to Z or grouped by position | `Learn.tsx` | Built | not verified |
| Filters kept in the URL query | `Learn.tsx` | Built | not verified |
| Technique page: summary, steps, key details, mistakes, safety, grips, reactions, drills | `src/screens/TechniqueDetail.tsx` | Built | screenshot review (technique with and without 3D) |
| Draft tag on every record and "About this record" statement | `TechniqueDetail.tsx`, `ReviewTag` in `src/ui/kit.tsx` | Built | `techniques.test.ts` (all draft); screenshot review |
| 3D demo embedded when one exists | `TechniqueDetail.tsx` | Built | `scripts/qa-flow.mjs` 5; `scripts/qa-offline.mjs` (loads offline). 7 of 162 records have a demo |
| "No 3D animation yet" when there is no demo | `TechniqueDetail.tsx` | Built | screenshot review |
| Demos start mirrored for a left-dominant user | `TechniqueDetail.tsx`, `DemoPlayer` `mirror` prop | Built | testing report section 2 ("Separately verified": stage flag and button state read back) |
| Legality notes with "Checked against rule book" or "Unverified" tag | `TechniqueDetail.tsx` | Built | not verified. 29 notes on 16 records; 27 flagged verified in the data |
| Links: learn first, what comes next, how they counter | `TechniqueDetail.tsx` | Built | `techniques.test.ts` (references resolve) |
| Proficiency control (seven states) and next review date | `TechniqueDetail.tsx`, `src/data/actions.ts` | Built | `srs.test.ts`, `db.test.ts`; `scripts/qa-flow.mjs` 7 |
| Add to my game | `TechniqueDetail.tsx` | Built | `scripts/qa-flow.mjs` 7 |
| Favourite toggle, personal notes, on-the-mat history, log this technique | `TechniqueDetail.tsx` | Built | not verified |

## Learn: study plan (`/learn/curriculum`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| 21 adult stages (white to brown, stripes 0 to 4, plus black) and 5 youth stages | `src/data/curriculum.ts` | Built | `curriculum.test.ts` |
| Opens on the stage for the user's rank | `src/screens/Curriculum.tsx` | Built | `scripts/qa-flow.mjs` 3 (opens on "Blue 3") |
| Items grouped and labelled by origin: Official rule, Competition legality, Suggested milestone, My academy, Personal goal | `Curriculum.tsx` | Built | `curriculum.test.ts`; screenshot review |
| Promotion disclaimer ("not a grading sheet") | `Curriculum.tsx` | Built | `curriculum.test.ts`; `scripts/qa-flow.mjs` 3 |
| Checking an item off; progress meter per stage | `Curriculum.tsx`, `curriculumMarks` table | Built | `scripts/qa-flow.mjs` 3 (an item checks off) |
| Items tick automatically at "drilling" or better | `Curriculum.tsx` | Built | not verified |
| Add and remove academy or personal items | `Curriculum.tsx` | Built | not verified |
| "What is actually official?" panel; youth disclaimer | `Curriculum.tsx`, `OFFICIAL_NOTES` | Built | not verified |
| Youth-specific technique content beyond the youth stages | – | Not built | – |

## 3D Lab (`/lab`, `/lab/d/:demoId`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Five position demos and five technique demos | `src/demos/` | Built | `demos.test.ts`; command: `npm run check:demos`, 11 demos including the avatar idle, 0 errors, 2 warnings (see `docs/animation-registry.md`) |
| Lab loads with two athletes; playback | `src/screens/Lab.tsx`, `DemoPlayer` in `src/ui/StageView.tsx` | Built | `scripts/qa-flow.mjs` 5 (both athletes, time advances) |
| Orbit by drag; 0.5× speed; mirror; step forward | `StageView.tsx`, `src/engine/stage.ts` | Built | `scripts/qa-flow.mjs` 6 |
| Other speeds (0.25×, 0.75×), scrub, replay, loop one step, step list | `StageView.tsx` | Built | screenshot review (transport layout); individual controls not verified |
| Camera presets (3/4, front, back, left, right, overhead, mat level, POV one, POV two) | `StageView.tsx`, `src/engine/stage.ts` | Built | not verified |
| "Follow steps" automatic camera | `StageView.tsx` | Built | not verified |
| Overlays: movement arrows, grip rings, contact markers, limb highlight | `src/engine/stage.ts` | Built | screenshot review |
| Fade one athlete; fullscreen | `StageView.tsx` | Built | not verified |
| Keyboard: space, arrows, `[` `]`, `m`, `r` (loop). Beside a list, only once the player was clicked or focused; `L` always opens the log | `StageView.tsx`, `playerKeys.ts` | Built | `playerKeys.test.ts`; `scripts/qa/player.mjs` (space, `r`, `L`) |
| Pause when the tab is hidden | `StageView.tsx` | Built | not verified |
| "Draft animation" tag | `Lab.tsx` | Built | `demos.test.ts` (all draft); screenshot review |
| Environment picker (six rooms) | `Lab.tsx`, `src/engine/environments.ts` | Built | `scripts/qa-flow.mjs` (environment change is stored). The six rooms were not compared one by one |
| Graphics quality: auto, low, medium, high | `Lab.tsx`, `src/engine/stage.ts` | Built (not tested on a physical device) | not verified. Thresholds are untuned on real hardware |
| Swap which athlete is "me" | `Lab.tsx` | Built | not verified |
| "My demos" list from the editor | `Lab.tsx`, `customDemos` table | Built | agent Playwright run + screenshot review (an edited copy appears in the Lab) |
| Message when WebGL is unavailable | `Lab.tsx`, `webglAvailable` | Built | not verified |
| Video fallback for techniques without a demo | – | Not built | – |
| Spoken step cues | – | Not built | – |

## Pose and technique editor (`/lab/editor…`)

Evidence for this area: `editorState.test.ts` (34 tests) and testing report section 5. Agent-reported Playwright results:
desktop 97/97, mobile 26/26, extra handle drags 14/14. Main-session check: the Lab link opens the editor; a copy of the
scissor sweep opens in the app shell at 390×844 and 1280×800 with no page overflow, survives a reload and appears in the Lab.

| Feature | Where | Status | How verified |
|---|---|---|---|
| Editor list: your demos, built-ins (open as a copy), start blank, start from a position | `src/screens/editor/EditorList.tsx`, `Editor.tsx` | Built | `editorState.test.ts`; agent Playwright run + screenshot review |
| List actions: rename, duplicate, export, delete | `EditorList.tsx` | Built | agent Playwright run |
| Import a demo JSON file, with rejection of bad files | `EditorList.tsx`, `importDemo` | Built | `editorState.test.ts`; agent Playwright run |
| Built-in demos are never modified (copy on open) | `Editor.tsx` | Built | agent Playwright run + screenshot review |
| Workspace: 3D viewport, autosave with a Saved indicator, reload keeps the work | `editor/Workspace.tsx` | Built | agent Playwright run + screenshot review |
| Undo and redo (buttons and Ctrl/Cmd+Z) | `Workspace.tsx`, `editorState.ts` | Built | `editorState.test.ts`; agent Playwright run |
| Timeline: add, retime by drag, duplicate, delete and mirror a key; easing; copy a pose from another key | `editor/Timeline.tsx` | Built | `editorState.test.ts`; agent Playwright run |
| Draggable IK handles for limb targets and root | `editor/Handles.tsx` | Built | `editorState.test.ts` (anchor re-expression); agent Playwright run (handle drags 14/14) |
| Pose inspector sliders and numeric fields for limb targets and root | `editor/PoseInspector.tsx` | Built | agent Playwright run |
| Spine, head, pole and hand-shape controls | `PoseInspector.tsx` | Built | not verified (testing report: not exercised in a browser) |
| Saved pose library | `PoseInspector.tsx`, `kv` | Built | agent Playwright run |
| Steps: titles, cues, time range, camera, highlighted limbs, arrows, grip labels, contact markers | `editor/StepsPanel.tsx` | Built | `editorState.test.ts`; agent Playwright run. Numeric editing of arrows and contacts: not verified |
| Demo properties: name, kind, attire, roles, linked technique, opening camera, notes | `editor/DemoPanel.tsx` | Built | agent Playwright run |
| Solo drill mode | `DemoPanel.tsx` | Built | not verified (testing report: not exercised in a browser) |
| Export to `<id>.demo.json` | `DemoPanel.tsx`, `Workspace.tsx` | Built | `editorState.test.ts`; agent Playwright run |
| Checks: validator results for the timeline, reach warnings at the playhead | `editor/ChecksPanel.tsx`, `Workspace.tsx` | Built | agent Playwright run (reach warnings). Reach indicator aligned with the validator's 6 cm threshold |
| Preview in the normal player | `Workspace.tsx` | Built | agent Playwright run |
| Everything made here is tagged Draft | `Workspace.tsx`, `EditorList.tsx` | Built | screenshot review |
| Instructor review workflow (marking a demo or record reviewed) | – | Not built | – |

Stated limits: a developer tool, not a full animation package (no curve editor, no whole-body drag). Handle dragging has no
keyboard-only equivalent.

## Train: log (`/train/log`, global LOG sheet)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Quick log: date, eight session types, attire, duration, rounds, intensity, feel | `src/screens/QuickLog.tsx` | Built | `scripts/qa-flow.mjs` 8 (90 min, no-gi, 5 rounds saved); screenshot review |
| Techniques with one of six outcomes | `QuickLog.tsx` | Built | `db.test.ts`; `scripts/qa-flow.mjs` 8 (scissor sweep hit, RNC got-caught) |
| "Fill from notes": on-device parser proposes fields from typed notes; the user applies them | `QuickLog.tsx`, `src/logic/voiceParse.ts` | Built | `voiceParse.test.ts`; `scripts/qa-flow.mjs` 8 |
| Dictation into notes (Web Speech API) | `QuickLog.tsx`, `/settings/coach` | Partial | not verified. Off by default; offered only where the browser supports it (not Firefox); in Chrome the browser's speech service sends audio to its vendor |
| Recent-technique chips; more fields (submissions for and against, positions, wins, struggles, instructor, time, tags) | `QuickLog.tsx` | Built | not verified |
| Defaults from the last session; edit mode | `QuickLog.tsx` | Built | not verified |
| New sessions update technique progress; edits do not replay | `src/data/actions.ts` `saveSession` | Built | `db.test.ts`, `srs.test.ts` |
| Logging a session while offline | `QuickLog.tsx` | Built | `scripts/qa-offline.mjs` |

## Train: journal, review, quiz

| Feature | Where | Status | How verified |
|---|---|---|---|
| Journal list with search, type filter, month groups and hours | `src/screens/Train.tsx` (`/train`) | Built | screenshot review |
| Session detail with edit and delete (confirm) | `Train.tsx` (`/train/s/:id`) | Built | not verified |
| Review queue with recall card and four grades (Blank, Shaky, Solid, Automatic) | `Train.tsx` (`/train/review`), `src/logic/srs.ts` | Built | `srs.test.ts`, `db.test.ts`; `scripts/qa-flow.mjs` (review screen opens); screenshot review |
| 30-day recall figure with n | `Train.tsx`, `retention` in `srs.ts` | Built | `srs.test.ts` |
| Quiz: 5, 8 or 12 questions; tracked techniques or whole library; five question kinds | `Train.tsx` (`/train/quiz`), `src/logic/quiz.ts` | Built | `quiz.test.ts`; `scripts/qa-flow.mjs` (quiz presents a question). Known limit: a distractor can occasionally also be true (see `docs/technique-database.md`) |
| Quiz answers on tracked techniques feed the review schedule | `Train.tsx`, `gradeReview` | Built | `db.test.ts` (grading); the quiz path itself not verified |

## Progress and coach (`/progress`, `/progress/coach`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Totals with n: mat time, live rounds, weeks on target, techniques tracked | `src/screens/Progress.tsx`, `src/logic/analytics.ts` | Built | `analytics.test.ts`; `scripts/qa-flow.mjs` 12 |
| Sessions per week (12 weeks) with n; technique states; coverage by category; position exposure; intensity and feel trends | `Progress.tsx` | Built | `analytics.test.ts`; screenshot review with 12 weeks of sample history |
| Strengths and weaknesses, silent below five sessions, with n and window | `Progress.tsx`, `LOW_DATA_MIN_SESSIONS` | Built | `analytics.test.ts`; `scripts/qa-flow.mjs` 9 (declines to guess with one session) |
| Submissions for and against (90 days, n); gi and no-gi split (n); 30-day recall (n) | `Progress.tsx` | Built | `analytics.test.ts`, `srs.test.ts`; screenshot review |
| Rules-based coach: ten rules, each recommendation with why, evidence, n and confidence | `src/logic/coach.ts`, `src/app/useCoach.ts` | Built | `coach.test.ts`; `scripts/qa-flow.mjs` 10 |
| Coach page: disclaimer, all recommendations, "How the coach thinks" (every rule listed) | `CoachPage` in `Progress.tsx` | Built | `scripts/qa-flow.mjs` 10 ("rules engine" disclaimer); screenshot review |
| Statement that there is no external AI coach in this build | `Progress.tsx`, `/settings/coach` | Built | read in the code for this document |
| External AI coach | `buildCoachContext` in `src/logic/coach.ts` is the only trace | Not built | Deliberately not wired. `coach.test.ts` checks the context strips name, academy, notes and tournament details; nothing in the app calls it |

## My game: game plans (`/game…`)

Evidence for this area: `gametree.test.ts` (42 tests), `scripts/qa-flow.mjs` 11, and testing report section 5.
Agent-reported Playwright results: 170 checks, all passing on the final run (editor and list on desktop 55/55, touch phone
viewport 27/27, a 120-node plan 32/32, the walkthrough 48/48, inside the app shell 8/8). Main-session check in the real app at
390×844 and 1280×800: New plan → "Closed guard attack chain" stores a plan of 16 nodes and 15 connections, the editor renders
with no page overflow, Play opens the walkthrough with the three first branches, and the plan is listed after a reload.

| Feature | Where | Status | How verified |
|---|---|---|---|
| Saved plans list (`/game`) with a thumbnail of each tree | `src/screens/gameplan/GamePlans.tsx`, `PlanList.tsx` | Built | `scripts/qa-flow.mjs` 11; agent Playwright run + screenshot review |
| New plan: blank or from a starter chain ("Closed guard attack chain", "Escape first") | `PlanList.tsx`, `gameplan/store.ts`, `TEMPLATES` in `src/logic/gametree.ts` | Built | `gametree.test.ts`; `scripts/qa-flow.mjs` 11; agent Playwright run |
| List actions: rename, duplicate, export as JSON, delete (confirm) | `PlanList.tsx`, `store.ts` | Built | agent Playwright run |
| Import a plan file; broken items left out; bad files rejected | `PlanList.tsx`, `parsePlanFile` | Built | `gametree.test.ts`; agent Playwright run |
| Tree editor (`/game/:id`): add a node from the encyclopedia or as free text | `gameplan/Editor.tsx`, `AddNodeSheet.tsx` | Built | agent Playwright run + screenshot review |
| Node kinds (position, technique, reaction, goal, note); link a node to an encyclopedia record | `Editor.tsx`, `gametree.ts` | Built | `gametree.test.ts`; agent Playwright run |
| Connect nodes with "then", "if it works", "if they defend", "they counter"; optional label | `Editor.tsx` | Built | `gametree.test.ts`; agent Playwright run |
| Drag to move a node (mouse and touch), positions saved | `gameplan/Canvas.tsx` | Built | agent Playwright run. Median frame 16.7 ms while dragging on a 120-node plan in the test (software rendering, not a phone) |
| Pan, zoom (wheel, buttons, pinch), fit to screen | `Canvas.tsx` | Built | agent Playwright run |
| Auto layout without overlaps; top-down or left-to-right | `Editor.tsx`, `autoLayout` | Built | `gametree.test.ts`; agent Playwright run |
| Find a node; focus on one branch; collapse and expand; minimap | `Editor.tsx`, `Canvas.tsx` | Built | `gametree.test.ts` (collapse, visibility); agent Playwright run |
| Undo and redo; debounced autosave | `Editor.tsx`, `store.ts` | Built | agent Playwright run; `scripts/qa-flow.mjs` 11 (plan listed after reload) |
| Editor-side export, duplicate and delete (plan options sheet) | `Editor.tsx` | Built | not verified (testing report: not exercised) |
| Keyboard shortcuts (Ctrl/Cmd+Z, Y, Delete, Escape) | `Editor.tsx` | Built | not verified in full (testing report: some shortcuts not exercised) |
| "What happens next?" walkthrough (`/game/:id/play`): Study and Recall modes, breadcrumb, back, restart | `gameplan/Play.tsx` | Built | `gametree.test.ts` (branch grouping); `scripts/qa-flow.mjs` 11; agent Playwright run (48/48) |
| Recall tally is self-assessed and not saved | `Play.tsx` | Built | agent Playwright run |
| Choosing where to start when a plan has several roots | `Play.tsx` | Built | not verified (testing report: multi-root start chooser not exercised) |
| Link from a walkthrough step to the technique page or its 3D demo | `Play.tsx` | Built | not verified |

Stated limits: free positioning by drag has no keyboard-only equivalent. A very wide single-root plan is unreadable when
fitted to a phone screen; focus, find, collapse and the minimap are the tools for that. The two starter chains are
developer-written suggestions, like the rest of the content.

## Compete (`/compete…`)

Evidence for this area: `scoring.test.ts` (43 tests), `timer.test.ts` (31), `record.test.ts` (7), and testing report section 5.
Agent-reported Playwright results: flow 126/126, timer 40/40 (real time), views 21/21 (desktop and landscape).
Main-session check: hub, timer, simulator, rulesets and tournament screens render in the app shell; screenshots read.
`scripts/qa-offline.mjs` also opens the lazily loaded competition screen with the network off.

| Feature | Where | Status | How verified |
|---|---|---|---|
| Hub: next tournament with days out, tools, record, tournament lists, loose matches | `src/screens/compete/Compete.tsx` | Built | `record.test.ts`; agent Playwright run + screenshot review |
| Tournament create, edit and delete with persistence; status (planned, done, withdrawn), ruleset, attire, weight class, placing, linked game plan | `compete/Tournament.tsx` | Built | agent Playwright run + screenshot review |
| Prep checklist per tournament (nine default items, stored in `kv`) | `compete/Tournament.tsx` | Built | agent Playwright run |
| Undo after deleting a tournament (with its matches and checklist), a game plan or a demo of your own, for ten minutes | `data/remove.ts`, `app/undo.ts`, `ui/UndoNote.tsx` | Built | `remove.test.ts`, `undo.test.ts`; `scripts/qa/screens.mjs` |
| Match records (result, method, points, finish, duration, notes), inside a tournament or on their own | `compete/MatchSheet.tsx` | Built | agent Playwright run |
| Competition record: wins, losses, draws, by method, submissions for and against, always with n; "small sample" note under five matches | `Compete.tsx`, `compete/record.ts` | Built | `record.test.ts`; agent Playwright run (totals) |
| Ruleset browser: nine rulesets with scoring, penalties, durations, weight classes, illegal techniques, source link and a Verified or Unverified label | `compete/Rules.tsx`, `src/data/rulesets.json` | Built | `scoring.test.ts` (data file matches the research copy); agent Playwright run (all 9 with the correct label and source link) |
| "The organiser's current rule book is the authority" note | `compete/shared.tsx` | Built | screenshot review |
| Scoring simulator: ruleset and match length, points per side, advantages, penalties, undo, submission and time endings, result with reason | `compete/Simulator.tsx`, `src/logic/scoring.ts` | Built | `scoring.test.ts`; agent Playwright run (for example IBJJF takedown + pass + mount = 9, undo, penalties, submission ends the match, time expiry) |
| Simulator practice notes, kept apart from the match record | `Simulator.tsx`, `kv` | Built | not verified |
| Round timer: presets (5 × 5:00, 6 × 6:00, 10:00), custom rounds, rest and prep, pause, skip, full screen | `compete/Timer.tsx`, `src/logic/timer.ts` | Built | `timer.test.ts`; agent Playwright run (40/40 in real time, including clock jumps) |
| Timer beeps, vibration and screen wake lock | `compete/audio.ts` | Built (not tested on a physical device) | not verified on a real phone |

Stated limits: the simulator applies the points tables of the selected ruleset and records what the referee awarded; it does
not judge whether a position was held for the required count. The scoring engine was tested against the data file, not
independently against the rule books. Four rulesets (both NAGA rulesets, SJJIF, the EBI format) are marked Unverified.

## Settings (`/settings…`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Profile and rank: belt, stripes, dates, academy, weekly target, attire, competes, goals | `src/screens/Settings.tsx` (`/settings/profile`) | Built | `db.test.ts` (profile save); screenshot review |
| Dominant side; Left starts demos mirrored | `/settings/profile`, `TechniqueDetail.tsx`, `Lab.tsx` | Built | testing report section 2 ("Separately verified") |
| Athlete customiser for me and for the training partner, with live preview | `/settings/athlete`, `src/ui/AthleteCustomizer.tsx` | Built | screenshot review (athletes) |
| Customiser options: attire, gi colour, rash guard and shorts colours, sleeves, bottoms, detail colour, six skin tones and two mannequin finishes, body type, build, height 150 to 205 cm, hair and hair colour, partner belt and stripes | `AthleteCustomizer.tsx` | Built | not verified option by option. Body shapes are limited to two base types and three builds |
| Scene and graphics: environment, quality, reduce motion | `/settings/graphics` | Built | `scripts/qa-flow.mjs` (environment change is stored); quality and reduce motion not verified |
| Your data: row counts, persistence status | `/settings/data` | Built | screenshot review (data) |
| Export backup to a JSON file | `/settings/data`, `exportBackup` | Built | `db.test.ts`; `scripts/qa-offline.mjs` (valid JSON with the profile and both sessions) |
| Restore backup; refuses a file that is not a ROLLFORGE backup | `/settings/data`, `validateBackup`, `importBackup` | Built | `db.test.ts`; `scripts/qa-offline.mjs` (profile and both sessions return; bad file rejected and changes nothing) |
| Merge restore | `importBackup` | Built | `db.test.ts`. Not exercised in the browser script |
| Erase everything | `/settings/data`, `wipeAll` | Built | `db.test.ts`; `scripts/qa-offline.mjs` (returns the app to first run) |
| Online or offline status in the install panel | `/settings/about`, `useOnline` | Built | `scripts/qa-offline.mjs` (Settings shows Offline) |
| Coach and voice: built-in coach status, external AI "Not connected", dictation toggle | `/settings/coach` | Built | not verified |
| About: version, content counts, data checks, validation and safety statements, open-source list | `/settings/about` | Built | `scripts/qa-flow.mjs` (About states the content is not professionally validated) |

## PWA and offline

Status for the area: **Built (not tested on a physical device)**. Evidence: `scripts/qa-offline.mjs`, 20 of 20 against the
production build (testing report section 3).

| Feature | Where | Status | How verified |
|---|---|---|---|
| Web app manifest: name, standalone display, three icons, shortcuts | `vite.config.ts`, `public/icons/` | Built | `scripts/qa-offline.mjs` (manifest linked; name, display and icons present). Shortcuts not verified |
| Service worker registers and activates; 48 files precached | `vite.config.ts`, `src/app/pwa.ts` | Built | `scripts/qa-offline.mjs`; command: 48 precache entries counted in `dist/sw.js` |
| Offline use: shell reloads, library lists 162 records, a 3D demo loads from cache, the lazily loaded competition screen opens, a session can be logged | `vite.config.ts` | Built (not tested on a physical device) | `scripts/qa-offline.mjs` |
| Data survives a reload | `src/data/db.ts` | Built | `scripts/qa-offline.mjs` (profile and a logged session) |
| Install prompt, install panel and home-screen launch | `src/app/pwa.ts`, `/settings/about` | Built (not tested on a physical device) | not verified (needs a real device) |
| Update prompt when a new version is deployed | `src/app/pwa.ts`, `App.tsx` | Built (not tested on a physical device) | not verified |
| Font licence texts shipped with the app | `public/licenses/` | Built | command: three `OFL-*.txt` files present in `public/licenses/` and `dist/licenses/` |

Install and offline use need `localhost` or HTTPS. `README.md` describes a USB port-forwarding route for Android; that route
has not been tested on a phone.

## Explicitly not built

| Feature | Notes |
|---|---|
| External AI coach | Deliberately not wired. The aggregate-only context builder exists; no caller, no network code, no setting to enable it |
| Video fallback | No video upload, attachment or playback anywhere |
| Cloud sync | No server. The only transfer is a backup file the user moves by hand |
| Multi-user | One profile row with id `me` |
| Youth-specific technique content | Only the five youth curriculum stages exist; technique records are written for adults |
| Instructor review workflow | `reviewStatus` and `reviewedBy` fields exist; no screen or process sets them |
| Spoken step cues | No speech-synthesis code |

## Not tested at all

From testing report section 7: any physical device (touch feel, frame rate, heat, battery, real install, real audio, wake
lock); Safari/iOS and Firefox; screen readers and keyboard-only use of the tree canvas and pose handles; long-term data
volumes; BJJ accuracy of any record, cue, curriculum item or animation; competition rules beyond what
`docs/research/rules-and-curriculum.md` cites.
