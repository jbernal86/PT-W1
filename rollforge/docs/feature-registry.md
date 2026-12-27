# ROLLFORGE feature registry

Every user-facing feature, where it lives, its status and how it was verified. Written from the code on 27 December 2026.

## How to read this

**Status**

| Value | Meaning |
|---|---|
| Built | Code is on disk and reachable from the app shell |
| Partial | Some of it is there; the row says what is missing |
| In progress | In one of the three folders other agents were still editing when this was written (`src/screens/gameplan/`, `src/screens/compete/`, `src/screens/editor/`). The row describes the files on disk at that moment, not final behaviour |
| Not built | No code for it |

**How verified**

- A test file name means the logic behind the feature has unit tests in that file. The Vitest suite was not run for this
  document, so a test file name is evidence that tests exist, not that they pass.
- "not yet verified" means there is no automated test of the screen itself and no recorded manual check. No screen in this
  registry was opened in a browser for this document, and `docs/testing-report.md` did not exist at the time of writing.
- "command" means a script was run for this document and its result is given.

All technique content and all animations are draft. None has been reviewed by a qualified instructor.

## App shell

| Feature | Where | Status | How verified |
|---|---|---|---|
| Five-tab navigation (Home, Learn, 3D Lab, Train, Progress) | `src/app/App.tsx` | Built | not yet verified |
| Hash routing with back and deep links | `src/app/router.ts` | Built | not yet verified |
| Per-route error boundary | `src/app/App.tsx` | Built | not yet verified |
| "Not in this build" fallback for a missing feature folder | `src/app/App.tsx` | Built | not yet verified |
| Global LOG button and "L" shortcut | `src/app/App.tsx`, `src/app/store.ts` | Built | not yet verified |
| Reduce-motion setting applied app-wide | `src/app/App.tsx`, `/settings/graphics` | Built | not yet verified |
| Update banner ("A new version is ready") | `src/app/App.tsx`, `src/app/pwa.ts` | Built | not yet verified |

## Onboarding

| Feature | Where | Status | How verified |
|---|---|---|---|
| Welcome with privacy statement and "never awards or predicts a belt" statement | `src/screens/Onboarding.tsx` | Built | not yet verified |
| Rank entry: adult or youth belt, stripes, black belt degree 0 to 6 | `Onboarding.tsx` | Built | not yet verified |
| Training preferences and goals | `Onboarding.tsx` | Built | not yet verified |
| Athlete set-up (essentials of the customiser) | `Onboarding.tsx`, `src/ui/AthleteCustomizer.tsx` | Built | not yet verified |
| Request for persistent storage after onboarding | `src/data/db.ts` `requestPersistence` | Built | not yet verified |

## Home (`/home`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Avatar hero: the user's athlete in an idle stance, orbitable | `src/screens/Home.tsx`, `AVATAR_IDLE` in `src/demos/positions.ts` | Built | `demos.test.ts` (idle has no validator errors); screen not yet verified |
| Rank display with belt graphic | `Home.tsx` | Built | not yet verified |
| This week: sessions against target, seven-day strip, weeks on target | `Home.tsx`, `src/logic/analytics.ts` | Built | `analytics.test.ts` |
| Due-review card | `Home.tsx`, `src/logic/srs.ts` | Built | `srs.test.ts` |
| "Work on next": top three coach recommendations with evidence and n | `Home.tsx`, `src/app/useCoach.ts` | Built | `coach.test.ts` |
| Study plan card with "study guide only" wording | `Home.tsx`, `src/data/curriculum.ts` | Built | `curriculum.test.ts` |
| Shortcuts grid (3D Lab, Library, My game, Quiz, Round timer, Compete) | `Home.tsx` | Built | not yet verified. The My game link leads to "Not in this build" at time of writing |
| Last session card | `Home.tsx` | Built | not yet verified |

## Learn: encyclopedia (`/learn`, `/learn/t/:id`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| 71 technique records, all draft | `src/data/techniques/` | Built | `techniques.test.ts`; command: `validateTechniques()` returned no errors, 71 records, 71 draft |
| Search (accent-insensitive, over name, aliases, category, position, summary, tags) | `src/screens/Learn.tsx`, `searchTechniques` | Built | `techniques.test.ts` |
| Category chips; filters for position, level, attire | `Learn.tsx` | Built | not yet verified |
| Quick filters: has 3D demo, in my game, favourites | `Learn.tsx` | Built | not yet verified |
| Layout switch: A to Z or grouped by position | `Learn.tsx` | Built | not yet verified |
| Filters kept in the URL query | `Learn.tsx` | Built | not yet verified |
| Technique page: summary, steps, key details, mistakes, safety, grips, reactions, drills | `src/screens/TechniqueDetail.tsx` | Built | not yet verified |
| Draft tag on every record and "About this record" statement | `TechniqueDetail.tsx`, `ReviewTag` in `src/ui/kit.tsx` | Built | `techniques.test.ts` (all draft) |
| 3D demo embedded when one exists; "No 3D animation yet" when not | `TechniqueDetail.tsx` | Built | not yet verified. 9 of 71 records have a demo |
| Legality notes with "Checked against rule book" or "Unverified" tag | `TechniqueDetail.tsx` | Built | not yet verified. 29 notes on 16 records; 27 flagged verified in the data |
| Links: learn first, what comes next, how they counter | `TechniqueDetail.tsx` | Built | `techniques.test.ts` (references resolve) |
| Proficiency control (seven states) and next review date | `TechniqueDetail.tsx`, `src/data/actions.ts` | Built | `srs.test.ts`, `db.test.ts` |
| Favourite toggle, personal notes, on-the-mat history | `TechniqueDetail.tsx` | Built | not yet verified |
| Log this technique; add to my game | `TechniqueDetail.tsx` | Built | not yet verified |

## Learn: study plan (`/learn/curriculum`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| 21 adult stages (white to brown, stripes 0 to 4, plus black) and 5 youth stages | `src/data/curriculum.ts` | Built | `curriculum.test.ts` |
| Items grouped and labelled by origin: Official rule, Competition legality, Suggested milestone, My academy, Personal goal | `src/screens/Curriculum.tsx` | Built | `curriculum.test.ts` |
| Promotion disclaimer and youth disclaimer | `Curriculum.tsx` | Built | `curriculum.test.ts` (promotion wording) |
| Progress meter per stage; items tick automatically at "drilling" or better, with manual override | `Curriculum.tsx`, `curriculumMarks` table | Built | not yet verified |
| Add and remove academy or personal items | `Curriculum.tsx` | Built | not yet verified |
| "What is actually official?" panel | `Curriculum.tsx`, `OFFICIAL_NOTES` | Built | not yet verified |
| Youth-specific technique content beyond the youth stages | – | Not built | – |

## 3D Lab (`/lab`, `/lab/d/:demoId`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Five position demos and five technique demos | `src/demos/` | Built | `demos.test.ts`; command: `npx tsx scripts/check-demos.ts` exit 0, two warnings (see `docs/animation-registry.md`) |
| Player: play, pause, replay, scrub, frame step, speeds 0.25 / 0.5 / 0.75 / 1× | `src/ui/StageView.tsx` `DemoPlayer` | Built | not yet verified |
| Step card and step list; scrubber segmented by step; loop one step | `StageView.tsx` | Built | not yet verified |
| Camera presets (3/4, front, back, left, right, overhead, mat level, POV one, POV two) and free orbit | `StageView.tsx`, `src/engine/stage.ts` | Built | not yet verified |
| "Follow steps" automatic camera | `StageView.tsx` | Built | not yet verified |
| Overlays: movement arrows, grip rings, contact markers, limb highlight | `src/engine/stage.ts` | Built | not yet verified |
| Fade one athlete; mirror left and right; fullscreen | `StageView.tsx` | Built | not yet verified |
| Keyboard: space, arrows, `[` `]`, `m`, `l` | `StageView.tsx` | Built | not yet verified |
| Pause when the tab is hidden | `StageView.tsx` | Built | not yet verified |
| "Draft animation" tag | `src/screens/Lab.tsx` | Built | `demos.test.ts` (all draft) |
| Environment picker (six rooms) | `Lab.tsx`, `src/engine/environments.ts` | Built | not yet verified |
| Graphics quality: auto, low, medium, high | `Lab.tsx`, `src/engine/stage.ts` | Built | not yet verified. Real-device performance not verified |
| Swap which athlete is "me" | `Lab.tsx` | Built | not yet verified |
| "My demos" list from the editor | `Lab.tsx`, `customDemos` table | Built | not yet verified |
| Message when WebGL is unavailable | `Lab.tsx`, `webglAvailable` | Built | not yet verified |
| Video fallback for techniques without a demo | – | Not built | – |

## Pose and technique editor (`/lab/editor…`)

In progress at time of writing. The rows describe the files on disk.

| Feature | Where | Status | How verified |
|---|---|---|---|
| List of custom demos; built-ins open as copies; new blank demo; new from a position; import from file | `src/screens/editor/EditorList.tsx`, `Editor.tsx` | In progress | `editorState.test.ts` (copy, blank, import logic) |
| Workspace with 3D viewport, autosave, undo and redo | `editor/Workspace.tsx` | In progress | `editorState.test.ts` (history) |
| Timeline: draggable keys, add, duplicate, delete, mirror, copy pose, easing | `editor/Timeline.tsx` | In progress | `editorState.test.ts` |
| Draggable IK handles in the viewport | `editor/Handles.tsx` | In progress | `editorState.test.ts` (anchor re-expression) |
| Pose inspector: numeric controls, anchors, hand shapes, foot modes, saved pose library | `editor/PoseInspector.tsx` | In progress | not yet verified |
| Steps panel: titles, cues, camera, highlights, arrows, grips, contacts | `editor/StepsPanel.tsx` | In progress | `editorState.test.ts` (step edits) |
| Demo properties and export to `<id>.demo.json` | `editor/DemoPanel.tsx` | In progress | not yet verified |
| Checks panel: live validator and solver issues | `editor/ChecksPanel.tsx` | In progress | not yet verified |
| Instructor review workflow (marking a demo or record reviewed) | – | Not built | – |

## Train: log (`/train/log`, global LOG sheet)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Quick log: date, eight session types, attire, duration, rounds, intensity, feel | `src/screens/QuickLog.tsx` | Built | not yet verified |
| Add techniques with one of six outcomes; recent-technique chips | `QuickLog.tsx` | Built | `db.test.ts` (session records mat evidence) |
| Notes, and "Fill from notes" (on-device text parser proposes fields; the user applies them) | `QuickLog.tsx`, `src/logic/voiceParse.ts` | Built | `voiceParse.test.ts` |
| Dictation into notes (Web Speech API) | `QuickLog.tsx`, `/settings/coach` | Partial | not yet verified. Off by default; only offered where the browser supports it; the browser's speech service may send audio to its vendor |
| More fields: submissions for and against, positions, wins, struggles, instructor, time, tags | `QuickLog.tsx` | Built | not yet verified |
| Defaults from the last session; edit mode | `QuickLog.tsx` | Built | not yet verified |
| New sessions update technique progress; edits do not replay | `src/data/actions.ts` `saveSession` | Built | `db.test.ts`, `srs.test.ts` |

## Train: journal, review, quiz

| Feature | Where | Status | How verified |
|---|---|---|---|
| Journal list with search, type filter, month groups and hours | `src/screens/Train.tsx` (`/train`) | Built | not yet verified |
| Session detail with edit and delete (confirm) | `Train.tsx` (`/train/s/:id`) | Built | not yet verified |
| Review queue with recall card and four grades (Blank, Shaky, Solid, Automatic) | `Train.tsx` (`/train/review`), `src/logic/srs.ts` | Built | `srs.test.ts`, `db.test.ts` |
| 30-day recall figure with n | `Train.tsx`, `retention` in `srs.ts` | Built | `srs.test.ts` |
| Quiz: 5, 8 or 12 questions; tracked techniques or whole library; five question kinds | `Train.tsx` (`/train/quiz`), `src/logic/quiz.ts` | Built | `quiz.test.ts`. Known limit: a distractor can occasionally also be true (see `docs/technique-database.md`) |
| Quiz answers on tracked techniques feed the review schedule | `Train.tsx`, `gradeReview` | Built | `db.test.ts` |

## Progress and coach (`/progress`, `/progress/coach`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Totals: mat time, live rounds, weeks on target, techniques tracked | `src/screens/Progress.tsx`, `src/logic/analytics.ts` | Built | `analytics.test.ts` |
| Sessions per week (12 weeks) with n | `Progress.tsx` | Built | `analytics.test.ts` |
| Technique states bar; coverage by category | `Progress.tsx` | Built | `analytics.test.ts` |
| Position exposure (n of sessions) | `Progress.tsx` | Built | `analytics.test.ts` |
| Intensity and feel trends | `Progress.tsx` | Built | `analytics.test.ts` |
| Strengths and weaknesses, hidden below five sessions, with n and window | `Progress.tsx`, `LOW_DATA_MIN_SESSIONS` | Built | `analytics.test.ts` |
| Submissions for and against per round (90 days, n); gi and no-gi split (n) | `Progress.tsx` | Built | `analytics.test.ts` |
| Rules-based coach: ten rules, each recommendation with why, evidence, n and confidence | `src/logic/coach.ts`, `src/app/useCoach.ts` | Built | `coach.test.ts` |
| Coach page: disclaimer, all recommendations, "How the coach thinks" (every rule listed) | `CoachPage` in `Progress.tsx` | Built | not yet verified |
| External AI coach | `buildCoachContext` in `src/logic/coach.ts` is the only trace | Not built | Deliberately not wired. `coach.test.ts` checks the context excludes personal text; nothing in the app calls it |

## My game: game plans (`/game…`)

In progress at time of writing. `src/app/App.tsx` loads `src/screens/gameplan/GamePlans.tsx`, which was not on disk, so the
route shows "Not in this build". The pieces below exist but were not reachable from the app shell.

| Feature | Where | Status | How verified |
|---|---|---|---|
| Plan list and route entry | `src/screens/gameplan/GamePlans.tsx` (missing) | In progress | not yet verified |
| Plan storage: create (blank or from template), rename, copy, delete, export and import as JSON | `gameplan/store.ts` | In progress | `gametree.test.ts` (template, duplicate, file parsing) |
| Two starter templates (`closed-guard-attack-chain`, `escape-first`) | `src/logic/gametree.ts` `TEMPLATES` | In progress | `gametree.test.ts` |
| Tree editor: pan, zoom, drag nodes, add node from the encyclopedia or free text, connect, collapse, auto-layout (top-down or left-right), find, undo and redo, autosave | `gameplan/Editor.tsx`, `Canvas.tsx`, `AddNodeSheet.tsx` | In progress | `gametree.test.ts` (graph, layout, collapse, routing) |
| Node kinds (position, technique, reaction, goal, note) and edge kinds (then, if-success, if-defended, counter) | `src/logic/gametree.ts` | In progress | `gametree.test.ts` |
| "What happens next?" walk-through with study and recall modes; self-marked tally is not stored | `gameplan/Play.tsx` | In progress | not yet verified |

## Compete (`/compete…`)

In progress at time of writing. The rows describe the files on disk.

| Feature | Where | Status | How verified |
|---|---|---|---|
| Hub: next tournament with days out, tools, record, tournament lists, loose matches | `src/screens/compete/Compete.tsx` | In progress | `record.test.ts` (buckets, days until) |
| Tournament planner: create and edit, status (planned, done, withdrawn), ruleset, attire, weight class, linked game plan | `compete/Tournament.tsx` | In progress | not yet verified |
| Prep checklist per tournament (nine default items, stored in `kv`) | `compete/Tournament.tsx` | In progress | not yet verified |
| Match record: result, method, finish technique, score, duration | `compete/MatchSheet.tsx` | In progress | not yet verified |
| Competition record: wins, losses, draws, by method, submissions for and against, always with n; "small sample" note under five matches | `compete/Compete.tsx`, `compete/record.ts` | In progress | `record.test.ts` |
| Ruleset browser: nine rulesets with scoring, penalties, durations, weight classes, illegal techniques, source and a Verified or Unverified tag | `compete/Rules.tsx`, `src/data/rulesets.json` | In progress | `scoring.test.ts` (data file matches the research copy). Five rulesets are flagged verified in the data, four unverified |
| "The organiser's current rule book is the authority" note | `compete/shared.tsx` | In progress | not yet verified |
| Scoring simulator: pick ruleset and length, award points, advantages and penalties per side, undo, match clock, result with reason, saved practice notes | `compete/Simulator.tsx`, `src/logic/scoring.ts` | In progress | `scoring.test.ts` |
| Round timer: presets (5 × 5:00, 6 × 6:00, 10:00) and custom rounds, rest, prep; beeps, vibration, screen wake lock | `compete/Timer.tsx`, `src/logic/timer.ts`, `compete/audio.ts` | In progress | `timer.test.ts`. Sound, vibration and wake lock on a real device: not verified |

## Settings (`/settings…`)

| Feature | Where | Status | How verified |
|---|---|---|---|
| Profile and rank: belt, stripes, dates, academy, weekly target, attire, dominant side, competes, goals | `src/screens/Settings.tsx` (`/settings/profile`) | Built | `db.test.ts` (profile save) |
| Athlete customiser for me and for the training partner, with live preview | `/settings/athlete`, `src/ui/AthleteCustomizer.tsx` | Built | not yet verified |
| Customiser options: attire, gi colour, rash guard and shorts colours, sleeves, bottoms, detail colour, six skin tones and two mannequin finishes, body type, build, height 150 to 205 cm, hair and hair colour, partner belt and stripes | `AthleteCustomizer.tsx` | Partial | not yet verified. Body shapes are limited to two base types and three builds |
| Scene and graphics: environment, quality, reduce motion | `/settings/graphics` | Built | not yet verified |
| Your data: row counts, persistence status | `/settings/data` | Built | not yet verified |
| Export backup to a JSON file; last backup time | `/settings/data`, `exportBackup` | Built | `db.test.ts` |
| Restore backup with replace or merge and a confirm step; refuses foreign or newer files | `/settings/data`, `validateBackup`, `importBackup` | Built | `db.test.ts` |
| Erase everything | `/settings/data`, `wipeAll` | Built | `db.test.ts` (wipe inside the round trip) |
| Coach and voice: built-in coach status, external AI "Not connected", dictation toggle | `/settings/coach` | Built | not yet verified |
| About: version, content counts, data checks, install panel, validation and safety statements, open-source list | `/settings/about` | Built | not yet verified |

## PWA and offline

| Feature | Where | Status | How verified |
|---|---|---|---|
| Web app manifest, icons, shortcuts | `vite.config.ts`, `public/icons/` | Built | `dist/manifest.webmanifest` present at time of writing (build not run for this document) |
| Service worker precache of the app shell and assets | `vite.config.ts` | Partial | `dist/sw.js` present at time of writing. Offline use in a browser: not yet verified |
| Install prompt and install panel | `src/app/pwa.ts`, `/settings/about` | Partial | not yet verified on any device |
| Update prompt | `src/app/pwa.ts`, `App.tsx` | Partial | not yet verified |
| Online and offline indicator hook | `useOnline` in `src/app/pwa.ts` | Built | not yet verified |

## Explicitly not built

| Feature | Notes |
|---|---|
| External AI coach | Deliberately not wired. The aggregate-only context builder exists; no caller, no network code, no setting to enable it |
| Video fallback | No video upload, attachment or playback anywhere |
| Cloud sync | No server. The only transfer is a backup file the user moves by hand |
| Multi-user | One profile row with id `me` |
| Youth-specific technique content | Only the five youth curriculum stages exist; technique records are written for adults |
| Instructor review workflow | `reviewStatus` and `reviewedBy` fields exist; no screen or process sets them |
| Component or end-to-end tests | Only unit tests of data and logic exist |
