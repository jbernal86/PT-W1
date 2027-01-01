# ROLLFORGE product requirements

Written from the final code of build 1 (27 December 2026). Statuses describe what is on disk, not what is planned.
The evidence base is `docs/testing-report.md`. Where something was not checked, it says "not verified".

Two limits apply to everything below: nothing was tested on a physical device, in Safari or in Firefox, and no instructor
has reviewed any content.

Related documents: `docs/architecture.md`, `docs/feature-registry.md`, `docs/technique-database.md`,
`docs/animation-registry.md`, `docs/licenses.md`, `docs/roadmap.md`, `docs/testing-report.md`, `docs/known-limitations.md`.

## 1. Who it is for

One adult hobbyist grappler who trains Brazilian Jiu-Jitsu a few times a week and wants one place to study, log and plan.

- Personal use comes first. The app is built for a single person on their own phone.
- Commercial potential is a later question. Nothing in the build assumes other users, accounts or payment.
- A youth belt system is selectable and a youth study plan exists, but the technique content is written for adults (see section 5).

## 2. Problems it solves

| Problem | What the app does about it |
|---|---|
| Written or video instruction is hard to study from different angles | Original 3D paired-athlete demos with free camera, step list, slow motion and mirroring |
| "What should I be working on at my belt?" has no single honest answer | A study plan per belt and stripe that separates official rules from suggestions |
| Class notes get lost | A training journal with a fast log sheet, technique outcomes and search |
| Techniques are forgotten between classes | Per-technique proficiency, spaced review and quizzes built from the encyclopedia |
| No view of how training is going | Analytics over the journal, each with its sample size |
| No plan for rolling or competition | Game plans as decision trees; competition tools (rules, scoring simulator, timer, record) |
| Training data ends up on someone else's server | Everything stays in the browser's IndexedDB; the only way out is a backup file the user exports |

## 3. Product pillars

| Pillar | Summary |
|---|---|
| 3D instruction | Procedural athletes and hand-authored demos played in a three.js viewport |
| Belt / stripe study plan | 26 stages (21 adult, 5 youth) with items labelled by origin |
| Encyclopedia | 162 technique records, searchable and filterable, each with a content status; none instructor verified |
| Journal | Session log with technique outcomes, notes, optional text parsing and dictation |
| Rules-based coach | Ten deterministic rules over the user's own data; each recommendation shows its evidence and sample size |
| Game planning / decision trees | Node-and-edge plans with templates and a "what happens next" walk-through |
| Analytics | Volume, streaks, coverage, exposure, trends, submission balance, recall |
| Competition prep | Tournaments, match record, ruleset browser, scoring simulator, round timer |
| Retention / review | SM-2 style scheduling, recall grading, quizzes |
| Avatars | Customisable athlete for the user and for the training partner |

## 4. Non-goals

- It does not replace an instructor, and it does not grade the user.
- No social features, leaderboards, sharing or multi-user support.
- No account, sign-in or cloud storage.
- No streaming of third-party instructional video.
- No medical, injury or weight-cutting advice beyond general safety notes on records.
- No large-language-model coach in this build. A data seam exists (`buildCoachContext` in `src/logic/coach.ts`) but nothing calls it.

## 5. Hard product rules

These are the owner's rules. They are not to be relaxed.

1. **Rank.** The app never awards or predicts a real-world belt or stripe, and never implies eligibility for one. Rank is entered by the user. Promotion is the instructor's decision.
2. **Draft until reviewed.** Every technique record and every animation is labelled draft until a qualified instructor reviews it. The app never claims professional validation.
3. **No fabrication.** No invented techniques, references, statistics or animations. A technique without an authored animation says "No 3D animation yet".
4. **Sample sizes.** Every analytic shows the sample size it is based on.
5. **Privacy.** No account, no server, no analytics. Training data never leaves the device unless the user exports a backup.
6. **No paid dependencies.** Nothing in the build requires payment or a subscription.
7. **Requirement origins are labelled separately.** Official federation requirements, competition legality, academy-specific requirements, suggested milestones and personal goals are always shown as different things.

How each rule shows up in the code:

| Rule | Evidence |
|---|---|
| 1 | `Onboarding.tsx` welcome text ("it never awards or predicts a belt or stripe"); `PROMOTION_DISCLAIMER` in `src/data/curriculum.ts`; study plan card on `Home.tsx` ("A study guide only") |
| 2 | `reviewStatus` on `Technique`, `review` on `TechniqueDemo`; `ReviewTag` in `src/ui/kit.tsx`; tests in `techniques.test.ts` and `demos.test.ts` assert every item is `draft` |
| 3 | `TechniqueDetail.tsx` shows a "No 3D animation yet" panel when `demoForTechnique` returns nothing; all 162 records list sources, 119 were compared with every source listed and the rest say Draft |
| 4 | `src/logic/analytics.ts` header rule ("every result carries its sample size `n`"); `Progress.tsx` prints n beside each figure; `Recommendation.n` in `coach.ts` |
| 5 | No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource` call anywhere under `src/` (searched on 27 December 2026; also `docs/testing-report.md` section 6); data layer is Dexie only (`src/data/db.ts`) |
| 6 | `docs/licenses.md`: all 19 direct packages are MIT, Apache-2.0 or OFL-1.1 |
| 7 | `RequirementOrigin` in `src/data/types.ts` (`official`, `legality`, `suggested`, `academy`, `personal`); `ORIGIN_LABEL` groups in `Curriculum.tsx` |

One caveat on rule 5: in-app dictation is optional and off by default. When turned on it uses the browser's Web Speech API,
and some browsers send the audio to their vendor for recognition. The setting screen says so (`Settings.tsx`, "Coach and voice").

## 6. Requirements and status

Status values: **Built**, **Built (draft content)**, **Built (not tested on a physical device)**, **Partial**, **Not built**.

"Built" means the code is on disk, wired into the app, and exercised as recorded in `docs/testing-report.md`. That testing
was headless Chromium with software WebGL at phone and laptop viewport sizes. `docs/feature-registry.md` gives the evidence
feature by feature.

Checks run again for this document: `npx tsc --noEmit` (0 errors), `npx vitest run` (348 passed, 15 files),
`npm run check:demos` (11 demos, 0 errors, 2 warnings), `node scripts/contrast.mjs` (19 of 19 pairs pass).
The browser scripts were not re-run for this document; their results are quoted from the testing report.

| Brief section | Status | Evidence |
|---|---|---|
| Competitive research | Built | `docs/research/competitive-analysis.md` (method and sources, product profiles, feature matrix, gaps, patterns). Content not audited for this document |
| Product vision | Built | This document; rules enforced in copy and tests as listed in section 5 |
| Visual identity | Built | `docs/design-system.md` ("Forge Line"), `docs/ui-guide.md`, `src/styles/app.css`, `src/ui/icons.tsx`. Contrast script: 19 of 19 pairs pass. Screenshot review: testing report section 4 |
| 3D athletes and avatar customisation | Built | `src/engine/skeleton.ts`, `bodySdf.ts`, `mesher.ts`, `athlete.ts`; `src/ui/AthleteCustomizer.tsx`; `/settings/athlete`. `scripts/qa-flow.mjs` check 1 (athlete created and stored). Body variation is limited to two base shapes, three builds and height |
| Animation engine | Built (draft content) | `src/engine/pose.ts`, `demo.ts`, `stage.ts`, `validate.ts`; a small set of demos (see `docs/animation-registry.md`) plus the avatar idle in `src/demos/`. `scripts/qa-flow.mjs` checks 5 and 6 (two athletes load, playback, orbit, speed, mirror, step). All demos are `draft`; two carry a validator warning |
| Animation editor | Built | `src/screens/editor/` and `src/logic/editorState.ts`, routed at `/lab/editor`. `editorState.test.ts`. Testing report section 5: agent Playwright runs desktop 97/97, mobile 26/26, handle drags 14/14; main-session check in the app shell at both viewport sizes. A developer tool: solo mode, spine, head, pole and hand-shape controls and numeric editing of arrows and contacts were not exercised in a browser |
| Belt and stripe curriculum | Built (draft content) | `src/data/curriculum.ts`: 26 stages; `src/screens/Curriculum.tsx`. `curriculum.test.ts`; `scripts/qa-flow.mjs` check 3. Suggested milestones are the development team's, not an instructor's |
| Technique encyclopedia | Built (draft content) | `src/data/techniques/`: 162 records, all `reviewStatus: 'draft'`; `Learn.tsx`, `TechniqueDetail.tsx`. `techniques.test.ts`; `scripts/qa-flow.mjs` check 4 |
| Game tree | Built | `src/logic/gametree.ts` and `src/screens/gameplan/`, routed at `/game`. `gametree.test.ts`. Testing report section 5: agent Playwright runs, 170 checks passing; main-session check of definition-of-done item 11 in the app shell. Some keyboard shortcuts, editor-side export, duplicate and delete, and the multi-root start chooser were not exercised |
| Coach | Built | `src/logic/coach.ts` (10 rules), `src/app/useCoach.ts`, `Home.tsx`, `Progress.tsx` (`/progress/coach`). `coach.test.ts`; `scripts/qa-flow.mjs` check 10. The phone page also has an AI coach tab that sends the training log to Claude only when asked (approved by the owner 1 January 2027); the web build has none |
| Training journal | Built | `src/screens/QuickLog.tsx`, `Train.tsx`, `src/data/actions.ts`, `src/logic/voiceParse.ts`. `db.test.ts`, `voiceParse.test.ts`; `scripts/qa-flow.mjs` check 8 |
| Proficiency, spaced repetition and quizzes | Built | `src/logic/srs.ts` (SM-2 style, not FSRS), `src/logic/quiz.ts`, `Train.tsx`, proficiency control in `TechniqueDetail.tsx`. `srs.test.ts`, `quiz.test.ts`; `scripts/qa-flow.mjs` (check 7; review and quiz screens open) |
| Dashboard and analytics | Built | `Home.tsx`, `Progress.tsx`, `src/logic/analytics.ts`. `analytics.test.ts`; `scripts/qa-flow.mjs` checks 9 and 12 |
| Competition mode | Built | `src/screens/compete/`, `src/logic/scoring.ts`, `src/logic/timer.ts`, `src/data/rulesets.json`. `scoring.test.ts`, `timer.test.ts`, `record.test.ts`. Testing report section 5: agent Playwright runs flow 126/126, timer 40/40, views 21/21; main-session check of hub, timer, simulator, rulesets and tournament screens. Beeps, vibration and wake lock on a real phone: not verified. The scoring engine was tested against the data file, not independently against the rule books |
| Mobile / PWA / offline | Built (not tested on a physical device) | `vite.config.ts`, `src/app/pwa.ts`. `scripts/qa-offline.mjs`: 20 of 20 against the production build (testing report section 3); 48 files precached. The browser's install prompt, home-screen launch and the update prompt: not tested |
| Privacy | Built | No network calls in `src/`; backup export, erase and restore covered by `db.test.ts` and `scripts/qa-offline.mjs`; testing report section 6 |
| QA | Partial | Type check, unit tests, demo validation and the scripted runs pass (counts in `docs/testing-report.md`). Missing: any physical device, Safari, Firefox, screen readers, long-term data volumes, instructor review of content |

## 7. Reasons for every status that is not plain "Built"

| Item | Status | Reason |
|---|---|---|
| Animation engine content | Built (draft content) | Demos are hand-authored by the development team and unreviewed; two have a small below-mat warning |
| Curriculum | Built (draft content) | Official items are transcribed from the cited IBJJF documents; suggested milestones are unreviewed |
| Encyclopedia | Built (draft content) | None of the 162 records is instructor verified; 119 are research checked; open questions are listed in `docs/technique-database.md` |
| Mobile / PWA / offline | Built (not tested on a physical device) | Offline, persistence and backup pass in headless Chromium against the production build; no phone, no real install, no update-prompt test |
| QA | Partial | Automated and scripted checks pass; device, browser-compatibility, accessibility and content-accuracy testing have not been done |
| Dictation | Partial | Optional and off by default; depends on the browser's speech service, which may send audio to its vendor. The testing report records no dictation test: not verified |
| AI coach | Phone page only | Owner approved 1 January 2027. Nothing is sent until the user taps. Tested with a stub; answers of the real model are not verified |
| Video fallback | Not built | No video element, upload or attachment code exists |
| Cloud sync | Not built | No server; conflicts with rule 5 unless made optional and encrypted |
| Multi-user | Not built | One profile row (`profile` table, id `me`) |
| Youth technique content | Not built | Only the five youth curriculum stages exist; records are adult-oriented |
| Instructor review workflow | Not built | The data fields exist (`reviewStatus`, `reviewedBy`) but there is no screen or process to set them |
| Spoken step cues | Not built | No speech-synthesis code exists |
