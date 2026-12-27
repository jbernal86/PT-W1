# ROLLFORGE roadmap

Written from the final code of build 1 (27 December 2026). "Done" below means the code is on disk, wired into the app and
covered by the evidence named in the row. Evidence comes from `docs/testing-report.md` and from commands run for this
document; `docs/feature-registry.md` records how each feature was verified.

Nothing was tested on a physical device, in Safari or in Firefox. All technique content and all animations are drafts. None
has been reviewed by a qualified instructor.

## Phases 1 to 7

### Phase 1: research and foundations

| Item | State | Evidence |
|---|---|---|
| Competitive analysis | Done | `docs/research/competitive-analysis.md` |
| Rules, graduation and curriculum research | Done | `docs/research/rules-and-curriculum.md`, `docs/research/rulesets.json` |
| Stack and project set-up (Vite, React, TypeScript strict, three.js, Dexie, PWA plugin, Vitest) | Done | `package.json`, `vite.config.ts`, `tsconfig.json` |
| Visual direction chosen and documented | Done | `docs/design-system.md`, `docs/design/`, `docs/ui-guide.md`, `src/styles/app.css` |
| Data contract | Done | `src/data/types.ts`, `src/data/db.ts` (schema version 1) |

### Phase 2: 3D proof of concept (five positions and one synchronised transition)

| Item | State | Evidence |
|---|---|---|
| Procedural athletes: skeleton, body field, mesher in a worker, skinned mesh | Done | `src/engine/skeleton.ts`, `bodySdf.ts`, `mesher.ts`, `bodyWorker.ts`, `athlete.ts` |
| Pose model with IK and anchors; pair solve, blend, mirror | Done | `src/engine/pose.ts` |
| Stage: rendering, camera presets, playback, overlays, three quality tiers | Done | `src/engine/stage.ts` |
| Five positions: stance, closed guard, side control, mount, back control | Done (draft) | `src/demos/positions.ts` |
| One synchronised paired transition | Done (draft) | `tech-side-to-mount` in `src/demos/techniques.ts` |
| Mechanical validator | Done | `src/engine/validate.ts`, `scripts/check-demos.ts`; `npm run check:demos` covers 11 demos (10 plus the avatar idle) |
| Lab loads two athletes, plays, orbits, mirrors, steps | Done | `scripts/qa-flow.mjs` checks 5 and 6 |

### Phase 3: functional app

| Item | State | Evidence |
|---|---|---|
| Shell, tabs, hash router, error boundary | Done | `src/app/App.tsx`, `src/app/router.ts` |
| Onboarding | Done | `src/screens/Onboarding.tsx`; `scripts/qa-flow.mjs` checks 1 and 2 |
| Home dashboard | Done | `src/screens/Home.tsx` |
| Journal and quick log | Done | `src/screens/QuickLog.tsx`, `src/screens/Train.tsx`, `src/data/actions.ts`; `scripts/qa-flow.mjs` check 8 |
| Settings: profile, athletes, graphics, data, coach and voice, about | Done | `src/screens/Settings.tsx` |
| Backup, restore (replace or merge), erase | Done | `src/data/db.ts`, `db.test.ts`; `scripts/qa-offline.mjs` (export, erase, restore, bad file rejected). Merge restore is covered by the unit test only |
| Athlete customiser | Done | `src/ui/AthleteCustomizer.tsx` |
| Dominant side: demos start mirrored for a left-dominant user | Done | `DemoPlayer` `mirror` prop, `TechniqueDetail.tsx`, `Lab.tsx`; testing report section 2 |

### Phase 4: content (at least 50 technique records, at least 5 interactive demos)

| Item | State | Evidence |
|---|---|---|
| Technique records | Done (draft): 71 records, target was 50 | `src/data/techniques/batch1.ts` (35), `batch2.ts` (36) |
| Interactive demos | Done (draft): 5 technique demos and 5 position demos, target was 5 | `src/demos/` |
| Encyclopedia screens | Done | `src/screens/Learn.tsx`, `TechniqueDetail.tsx`; `scripts/qa-flow.mjs` checks 4 and 7 |
| Study plan: 21 adult and 5 youth stages | Done (draft) | `src/data/curriculum.ts`, `src/screens/Curriculum.tsx`; `scripts/qa-flow.mjs` check 3 |
| Rulesets: nine, five flagged verified | Done | `src/data/rulesets.json` |

### Phase 5: intelligence (spaced repetition, analytics, coach, quiz)

| Item | State | Evidence |
|---|---|---|
| Proficiency states and SM-2 style scheduling | Done | `src/logic/srs.ts`, `srs.test.ts` |
| Review queue and recall grading | Done | `src/screens/Train.tsx` |
| Quiz from encyclopedia fields | Done, with a known distractor limit | `src/logic/quiz.ts`, `quiz.test.ts` |
| Analytics with sample sizes | Done | `src/logic/analytics.ts`, `src/screens/Progress.tsx`; `scripts/qa-flow.mjs` checks 9 and 12 |
| Rules-based coach (ten rules) | Done | `src/logic/coach.ts`, `coach.test.ts`; `scripts/qa-flow.mjs` check 10 |

### Phase 6: advanced features (game tree, competition, editor, voice)

| Item | State | Evidence |
|---|---|---|
| Game tree logic: graph, layout, validation, templates, import and export | Done | `src/logic/gametree.ts`, `gametree.test.ts` (42) |
| Game plan screens: list, tree editor, "What happens next?" walkthrough | Done | `src/screens/gameplan/`; agent Playwright runs, 170 checks passing (55/55, 27/27, 32/32, 48/48, 8/8); main-session check in the app shell; `scripts/qa-flow.mjs` check 11 (testing report section 5) |
| Scoring engine and timer state machine | Done | `src/logic/scoring.ts` (43 tests), `src/logic/timer.ts` (31 tests) |
| Competition screens: hub, tournaments, matches, rules, simulator, timer | Done | `src/screens/compete/`; agent Playwright runs flow 126/126, timer 40/40, views 21/21; main-session check of each screen in the app shell (testing report section 5) |
| Editor logic: history, key and step edits, import | Done | `src/logic/editorState.ts`, `editorState.test.ts` (34) |
| Pose and technique editor screens | Done | `src/screens/editor/`; agent Playwright runs desktop 97/97, mobile 26/26, handle drags 14/14; main-session check in the app shell (testing report section 5) |
| Voice: "Fill from notes" text parser | Done | `src/logic/voiceParse.ts`, `voiceParse.test.ts`; `scripts/qa-flow.mjs` check 8 |
| Voice: dictation | Partial: optional, off by default, depends on the browser's speech service. Not verified | `src/screens/QuickLog.tsx`, `/settings/coach` |
| Spoken step cues during playback | Not built | No speech-synthesis code exists |

Not exercised in the browser runs, by area (testing report section 5):

| Area | Not exercised |
|---|---|
| Game plans | Some keyboard shortcuts; editor-side export, duplicate and delete; the multi-root start chooser |
| Competition | Audible beeps, vibration and wake lock on a real phone. The scoring engine was tested against the data file, not independently against the rule books |
| Editor | Solo mode; spine, head, pole and hand-shape controls; numeric editing of arrows and contacts |

### Phase 7: QA and hardening

| Item | State | Evidence |
|---|---|---|
| Type check | Done | `npx tsc --noEmit`: 0 errors (run for this document) |
| Unit tests for data and logic | Done | `npx vitest run`: 348 passed, 15 files (run for this document) |
| Demo validation | Done | `npm run check:demos`: 11 demos, 0 errors, 2 warnings (run for this document); `docs/animation-registry.md` |
| Contrast check of the design tokens | Done | `node scripts/contrast.mjs`: 19 of 19 pairs pass (run for this document) |
| Combined check script | Done | `npm run check`; passing per testing report section 1 |
| Core-flow click-through in a browser | Done | `scripts/qa-flow.mjs`: 27 of 27, no console errors (testing report section 2) |
| Production build with service worker | Done | `dist/` contains `sw.js`, the manifest, the `GamePlans`, `Editor` and `Compete` chunks and `licenses/`; 48 precache entries |
| Offline, persistence and backup round trip | Done (not tested on a physical device) | `scripts/qa-offline.mjs`: 20 of 20 against the production build (testing report section 3) |
| Visual review at phone and laptop sizes | Done | Testing report section 4 |
| Testing report, known limitations, README | Done | `docs/testing-report.md`, `docs/known-limitations.md`, `README.md` |
| Install prompt, home-screen launch, update prompt | Not tested | Needs a real device and a second deployed version |
| Real-device testing | Not done | – |
| Safari and Firefox | Not tested | – |
| Screen-reader pass; keyboard-only use of the tree canvas and pose handles | Not tested | – |
| Component tests in the repository | Not built | The per-area agent Playwright scripts are not in the repository either |
| Instructor review | Not done | – |

## Next, in priority order

### 1. Instructor review pass on all 71 records and all animations

- Work through "Open questions for instructor review" in `docs/technique-database.md` first.
- Review every record, the ten demos and the avatar idle. Set `instructor-reviewed` and `reviewedBy` only on items actually reviewed.
- Build the missing review workflow: today the fields exist but nothing in the app sets them.
- Have the two `verified: false` legality notes (`straight-ankle-lock`, `kneebar`) and the four unverified rulesets checked against current rule books.
- Get a native-speaker check of the alternative names.

### 2. More 3D demos

Clear the two known validator warnings first (`tech-americana-mount`, `tech-scissor-sweep`).

Then author demos for the white-belt stages of the study plan. The list below was computed from `src/data/curriculum.ts` and
`src/demos/index.ts`: techniques referenced by a white-belt stage that have no demo. There are 35.

| Stage | Title | Already has a demo | Needs a demo |
|---|---|---|---|
| White, 0 stripes | Safety, movement and the map | `hip-escape`, three position records | `back-breakfall`, `side-breakfall`, `forward-roll`, `bridge-upa-movement`, `technical-stand-up` |
| White, 1 stripe | Survive and escape | `back-control-position` | `trap-and-roll-mount-escape`, `elbow-knee-mount-escape`, `side-control-guard-recovery`, `back-escape`, `rnc-defense`, `guard-recovery-frames`, `turtle-position` |
| White, 2 stripes | Guard basics, top and bottom | `scissor-sweep` | `posture-in-closed-guard`, `collar-sleeve-grips`, `hip-bump-sweep`, `closed-guard-opening-standing`, `knee-slice-pass`, `half-guard-position`, `knee-shield-half-guard`, `side-control-underhook-escape` |
| White, 3 stripes | Top control and first submissions | `side-control-to-mount`, `rear-naked-choke`, `americana-from-mount` | `cross-face-and-underhook`, `knee-on-belly-position`, `mount-to-back-take`, `seatbelt-control`, `armbar-from-closed-guard`, `cross-collar-choke-closed-guard` |
| White, 4 stripes | Combinations, takedowns and a plan | none | `double-leg-takedown`, `sprawl`, `guard-pull`, `triangle-choke`, `kimura-from-closed-guard`, `armbar-defense-stack`, `triangle-defense-posture`, `guillotine-defense`, `knee-on-belly-escape` |

Suggested order: the two mount escapes and the side-control guard recovery (they can start from the existing mount and
side-control poses), then the closed-guard group, then takedowns (only one standing pose, `pos-stance`, exists so far).
Each new demo is a draft and needs the same instructor review.

### 3. Real-device testing, Android first

- Measure mesh build time, frame rate and memory on a low and a mid-range Android phone at each quality tier.
- Tune `detectQuality()` and the tier values in `src/engine/stage.ts` from the measurements.
- Test install (the USB port-forwarding route in `README.md` is untested), offline start, update prompt, wake lock,
  vibration and timer audio on the device.
- Check touch on the tree canvas and the pose handles, which were only driven by scripted touch events.
- Repeat the core flows in Safari on iOS and in Firefox.
- Record the results in `docs/testing-report.md`.

### 4. Richer avatar body shapes

Today: two base shapes, three builds, height from 150 to 205 cm, three hair options. Add more body variation
(`BodyParams` in `src/engine/skeleton.ts`, `buildBody` in `src/engine/bodySdf.ts`) and re-run the demo validator across body
combinations, since reach changes with proportions. `validateDemo` already accepts `bodyA` and `bodyB`.

### 5. Video fallback attach

Let the user attach their own video to a technique that has no 3D demo. It must stay on the device, be included in or
clearly excluded from backups, and never be uploaded. No code exists for this yet.

### 6. Optional encrypted sync

Only as an explicit opt-in, with end-to-end encryption, because the default rule is that training data never leaves the
device. Needs a migration path first: `SCHEMA_VERSION` is 1 and there is no upgrade code. Backups are plain JSON today.

### 7. Youth content review

The five youth stages exist. Per the comment in `src/data/curriculum.ts` they avoid submissions the research lists as
restricted for children, and the two youngest groups have none. The technique records themselves are written for adults. A qualified youth coach should review the stages before any
youth-specific records are added.

### 8. Optional external AI coach behind explicit consent

`buildCoachContext` in `src/logic/coach.ts` already produces an aggregate-only summary that leaves out the name, academy,
goals, free text, tournament names and exact dates. Nothing calls it. Wiring it up needs a clear consent screen that shows
exactly what would be sent, an off switch, and the owner's approval. The rules-based coach stays the default.

## Smaller follow-ups

Resolved since the first version of this document: the demo check script now covers the avatar idle; the coach page no
longer says an external AI coach can be set up; the OFL licence texts ship in `public/licenses/`; the PNG icons have a
script (`scripts/make-icons.mjs`); `docs/known-limitations.md` gives the demo count the code gives (62 records without a demo);
the font licences are linked from About and precached; the per-area browser scripts are kept in `scripts/qa/`.

Still open:

| Item | Where |
|---|---|
| Improve quiz distractor filtering so a "wrong" option cannot also be true | `src/logic/quiz.ts` |
| No record cites a source; add real ones as they are consulted | `src/data/techniques/` |
| Exercise the controls the browser runs skipped (table under Phase 6) | `src/screens/gameplan/`, `src/screens/editor/` |
| Add component tests for the screens | – |
| Link the font licence texts from the About page, and decide whether to precache them | `src/screens/Settings.tsx`, `vite.config.ts` |
| Dictation has no recorded test | `src/screens/QuickLog.tsx` |
| The pose editor keeps a last-moment stash in `localStorage`; it is not part of a backup | `src/screens/editor/Workspace.tsx` |
| No migration code exists beyond schema version 1 | `src/data/db.ts` |
