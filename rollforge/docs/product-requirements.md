# ROLLFORGE product requirements

Written from the code as it stood on 27 December 2026. Statuses describe what is on disk, not what is planned.
Where something could not be checked from the code or from a command, it says "not verified".

Related documents: `docs/architecture.md`, `docs/feature-registry.md`, `docs/technique-database.md`,
`docs/animation-registry.md`, `docs/licenses.md`, `docs/roadmap.md`.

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
| Encyclopedia | 71 technique records, searchable and filterable, all draft |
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
| 3 | `TechniqueDetail.tsx` shows a "No 3D animation yet" panel when `demoForTechnique` returns nothing; 0 of 71 records carry a `sources` entry (none invented) |
| 4 | `src/logic/analytics.ts` header rule ("every result carries its sample size `n`"); `Progress.tsx` prints n beside each figure; `Recommendation.n` in `coach.ts` |
| 5 | No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource` call anywhere under `src/` (searched on 27 December 2026); data layer is Dexie only (`src/data/db.ts`) |
| 6 | `docs/licenses.md`: all 19 direct packages are MIT, Apache-2.0 or OFL-1.1 |
| 7 | `RequirementOrigin` in `src/data/types.ts` (`official`, `legality`, `suggested`, `academy`, `personal`); `ORIGIN_LABEL` groups in `Curriculum.tsx` |

One caveat on rule 5: in-app dictation is optional and off by default. When turned on it uses the browser's Web Speech API,
and some browsers send the audio to their vendor for recognition. The setting screen says so (`Settings.tsx`, "Coach and voice").

## 6. Requirements and status

Status values: **Built**, **Built (draft content)**, **Partial**, **In progress**, **Not built**.

"Built" means the code is on disk and wired into the app. It does not mean it was exercised in a browser for this document;
see `docs/feature-registry.md` for how each feature was or was not verified.

| Brief section | Status | Evidence |
|---|---|---|
| Competitive research | Built | `docs/research/competitive-analysis.md` (method and sources, product profiles, feature matrix, gaps, patterns). Content not audited for this document |
| Product vision | Built | This document; rules enforced in copy and tests as listed in section 5 |
| Visual identity | Built | `docs/design-system.md` ("Forge Line"), `docs/ui-guide.md`, `src/styles/app.css`, `src/ui/icons.tsx`. `node scripts/contrast.mjs` passed all 19 pairs when run for this document |
| 3D athletes and avatar customisation | Built | `src/engine/skeleton.ts`, `bodySdf.ts`, `mesher.ts`, `athlete.ts`; `src/ui/AthleteCustomizer.tsx`; `/settings/athlete`. Body variation is limited to two base shapes, three builds and height |
| Animation engine | Built (draft content) | `src/engine/pose.ts`, `demo.ts`, `stage.ts`, `validate.ts`; 10 demos plus the avatar idle in `src/demos/`. All are `draft`; two carry a validator warning |
| Animation editor | In progress | `src/screens/editor/` (12 files) and `src/logic/editorState.ts` exist and are routed at `/lab/editor`. Other agents were still editing this folder at the time of writing |
| Belt and stripe curriculum | Built (draft content) | `src/data/curriculum.ts`: 26 stages; `src/screens/Curriculum.tsx`. Suggested milestones are the development team's, not an instructor's |
| Technique encyclopedia | Built (draft content) | `src/data/techniques/`: 71 records, all `reviewStatus: 'draft'`; `Learn.tsx`, `TechniqueDetail.tsx` |
| Game tree | In progress | `src/logic/gametree.ts` and `src/screens/gameplan/` (route entry, plan list, tree editor, canvas, play screen, store), routed at `/game`. Other agents were still editing this folder at the time of writing; the route entry `GamePlans.tsx` was added while this document was being written |
| Coach | Built | `src/logic/coach.ts` (10 rules), `src/app/useCoach.ts`, `Home.tsx`, `Progress.tsx` (`/progress/coach`). External AI coach: Not built, deliberately |
| Training journal | Built | `src/screens/QuickLog.tsx`, `Train.tsx`, `src/data/actions.ts`, `src/logic/voiceParse.ts` |
| Proficiency, spaced repetition and quizzes | Built | `src/logic/srs.ts` (SM-2 style, not FSRS), `src/logic/quiz.ts`, `Train.tsx` (`/train/review`, `/train/quiz`), proficiency control in `TechniqueDetail.tsx` |
| Dashboard and analytics | Built | `Home.tsx`, `Progress.tsx`, `src/logic/analytics.ts` |
| Competition mode | In progress | `src/screens/compete/` (hub, tournament, match sheet, rules, simulator, timer), `src/logic/scoring.ts`, `src/logic/timer.ts`, `src/data/rulesets.json`. Other agents were still editing this folder at the time of writing |
| Mobile / PWA / offline | Partial | `vite.config.ts` (vite-plugin-pwa), `src/app/pwa.ts`, install panel in Settings. A `dist/` with `sw.js` and a manifest existed at the time of writing. Install and offline behaviour on a real phone: not verified |
| Privacy | Built | No network calls in `src/`; backup export and restore in `src/data/db.ts`; erase-everything in Settings |
| QA | Partial | 15 test files beside the code (about 331 `it`/`test` cases by text count). The suite was not run for this document. `npx tsx scripts/check-demos.ts` was run: exit 0, two warnings. No real-device testing recorded |

## 7. Reasons for every status that is not "Built"

| Item | Status | Reason |
|---|---|---|
| Animation engine content | Built (draft content) | Demos are hand-authored by the development team and unreviewed; two have a small below-mat warning |
| Curriculum | Built (draft content) | Official items are transcribed from the cited IBJJF documents; suggested milestones are unreviewed |
| Encyclopedia | Built (draft content) | All 71 records are `draft`; none cites a source; open questions are listed in `docs/technique-database.md` |
| Animation editor | In progress | Under active edit when this was written |
| Game tree | In progress | Under active edit when this was written; the route entry appeared during writing |
| Competition mode | In progress | Under active edit when this was written |
| Mobile / PWA / offline | Partial | Configuration and build output present; no device test |
| QA | Partial | Tests exist but were not run here; no device or instructor review |
| External AI coach | Not built | Deliberately not wired. Only the aggregate-only `buildCoachContext` seam exists and nothing calls it |
| Video fallback | Not built | No video element, upload or attachment code exists |
| Cloud sync | Not built | No server; conflicts with rule 5 unless made optional and encrypted |
| Multi-user | Not built | One profile row (`profile` table, single id) |
| Youth technique content | Not built | Only the five youth curriculum stages exist; records are adult-oriented |
| Instructor review workflow | Not built | The data fields exist (`reviewStatus`, `reviewedBy`) but there is no screen or process to set them |
