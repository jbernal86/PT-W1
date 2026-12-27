# ROLLFORGE architecture

Written from the code as it stood on 27 December 2026. Three folders were being edited by other agents while this was
written (`src/screens/gameplan/`, `src/screens/compete/`, `src/screens/editor/`); statements about them describe the files
on disk at that moment and are marked "in progress at time of writing".

## 1. Stack

| Concern | Choice | Where |
|---|---|---|
| Build | Vite 8, TypeScript 7 (strict, ES2022, bundler resolution) | `vite.config.ts`, `tsconfig.json` |
| UI | React 19, plain CSS with tokens | `src/screens/`, `src/ui/`, `src/styles/app.css` |
| 3D | three.js 0.188 used directly | `src/engine/` |
| Storage | Dexie 4 over IndexedDB | `src/data/db.ts` |
| Ephemeral UI state | zustand (log sheet open/draft only) | `src/app/store.ts` |
| Routing | Hand-written hash router | `src/app/router.ts` |
| Offline | vite-plugin-pwa (Workbox precache) | `vite.config.ts`, `src/app/pwa.ts` |
| Tests | Vitest, fake-indexeddb | `*.test.ts` beside the code |

There is no backend. Nothing under `src/` calls `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource`
(searched on 27 December 2026).

## 2. Directory map

| Path | Contents |
|---|---|
| `src/engine/` | 3D engine: `skeleton.ts` (31 bones, anchors), `bodySdf.ts` (body as a signed distance field), `mesher.ts` (surface nets), `bodyWorker.ts` (mesher in a Web Worker), `athlete.ts` (skinned mesh, looks, highlight), `pose.ts` (pose model, IK, pair solve, blend, mirror), `demo.ts` (demo format, sampling), `validate.ts` (mechanical checks), `stage.ts` (renderer, camera, playback, overlays), `environments.ts` (six rooms drawn in code) |
| `src/demos/` | Authored content: `positions.ts` (five positions and the avatar idle), `techniques.ts` (five technique demos), `index.ts` (registry and links to encyclopedia ids), `demos.test.ts` |
| `src/data/` | `types.ts` (the data contract), `db.ts` (tables, hooks, backup and restore), `actions.ts` (writes that touch more than one table), `techniques/` (`batch1.ts`, `batch2.ts`, `index.ts`), `curriculum.ts`, `rulesets.ts` and `rulesets.json` |
| `src/logic/` | Pure functions with tests: `srs`, `analytics`, `coach`, `quiz`, `scoring`, `timer`, `gametree`, `editorState`, `voiceParse`, `dates` |
| `src/screens/` | One file per screen (`Home`, `Learn`, `TechniqueDetail`, `Curriculum`, `Lab`, `Train`, `QuickLog`, `Progress`, `Settings`, `Onboarding`) and three feature folders: `gameplan/`, `compete/`, `editor/` |
| `src/ui/` | `kit.tsx` (shared components), `icons.tsx` (inline SVG icons and the logo), `StageView.tsx` (viewport and demo player), `AthleteCustomizer.tsx` |
| `src/app/` | `App.tsx` (shell, tabs, routes, error boundary), `router.ts`, `store.ts`, `useCoach.ts`, `pwa.ts` |
| `src/styles/` | `app.css` (design tokens and classes), `fonts.ts` (self-hosted font imports) |
| `src/dev/` | Entry scripts for harness pages: `harness.ts` (engine, exposes `window.RF`), `compete-harness.tsx`, `editor-harness.tsx`, `gameplan-harness.tsx` |
| `dev/` | Harness HTML pages served only by the dev server: `compete.html`, `editor.html`, `gameplan.html` |
| `scripts/` | `check-demos.ts` (validate every demo), `contrast.mjs` (WCAG contrast of the tokens), `meshbench.ts` (mesher timing), `shots.mjs` (Playwright screenshots of `lab.html`) |
| `docs/` | This documentation, `design-system.md`, `ui-guide.md`, `progress.md`, `known-limitations.md`, `design/` (concept board), `research/` (competitive analysis, rules and curriculum research, `rulesets.json`) |
| `public/` | `favicon.svg` and four PNG app icons. Nothing else |
| `tests/` | Empty. Tests live beside the code they cover |

Root HTML entries: `index.html` (the app, `src/main.tsx`) and `lab.html` (engine harness). Both are Rollup inputs.

## 3. Data flow

```
IndexedDB (Dexie tables, src/data/db.ts)
        |  liveQuery
        v
useLive / useProfile / useSessions / useProgress / useReviews
        |  plain arrays and objects
        v
pure logic in src/logic (no storage, no clock: "now" is passed in)
        |
        v
screens (src/screens) render the result; writes go back through src/data/actions.ts or db.<table>.put
```

Static content (technique records, curriculum, rulesets, demos) is TypeScript or JSON bundled with the app. It is not stored
in IndexedDB. User data references it by id, which is why technique ids and curriculum item ids are permanent.

### Tables (schema version 1)

| Table | Key and indexes | Holds |
|---|---|---|
| `profile` | `id` | One row, id `me`: rank, preferences, athlete looks |
| `sessions` | `id, date, type` | Journal entries |
| `progress` | `techniqueId, due, state` | Proficiency and review schedule per technique |
| `reviews` | `id, techniqueId, date` | Review log (`recall`, `quiz`, `mat`) |
| `gamePlans` | `id, updatedAt` | Game plans (nodes and edges) |
| `tournaments` | `id, date` | Planned and past tournaments |
| `matches` | `id, tournamentId, date` | Match records |
| `curriculumMarks` | `id, stageId` | Manual ticks and custom study-plan items |
| `customDemos` | `id` | Demos made in the editor |
| `kv` | `key` | Small settings: last backup time, dictation toggle, timer and simulator preferences, tournament checklists, game-plan view state, editor pose library |

### Writes worth knowing

- `saveSession(s, isNew)` in `src/data/actions.ts`: a new session folds its technique outcomes into `progress` through
  `applyMatEvidence` and writes `mat` review logs for drilled and hit outcomes. Editing an existing session does not replay this.
- `setProficiency`: moving a technique off `unseen` schedules its first review for the next day.
- `gradeReview`: one transaction over `progress` and `reviews`.

## 4. Routing

`src/app/router.ts` reads `location.hash` through `useSyncExternalStore` and returns `{ path, parts, query }`.
The default route is `/home`. `nav(to, replace)`, `href(to)` and `back(fallback)` are the only navigation helpers.

Until onboarding is complete the shell renders `Onboarding` instead of any route.

| Route | Screen | Notes |
|---|---|---|
| `/home` | `Home.tsx` | `/` and `/welcome` redirect here |
| `/learn` | `Learn.tsx` | Query: `q`, `cat`, `pos`, `lvl`, `att`, `quick=3d\|game\|fav`, `view=positions` |
| `/learn/t/:id` | `TechniqueDetail.tsx` | |
| `/learn/curriculum` | `Curriculum.tsx` | |
| `/lab`, `/lab/d/:demoId` | `Lab.tsx` | |
| `/lab/editor` | `editor/Editor.tsx` → `EditorList` | In progress at time of writing |
| `/lab/editor/:customDemoId` | `editor/Workspace.tsx` | In progress at time of writing |
| `/lab/editor/new?from=<demoId>` or `?blank=1` | Creates a demo, then opens it | Optional `?q=low\|medium\|high` on every editor route |
| `/train` | `Train.tsx` (journal) | |
| `/train/review` | `Train.tsx` (review queue) | |
| `/train/quiz` | `Train.tsx` (quiz) | |
| `/train/s/:id` | `Train.tsx` (session detail) | |
| `/train/log` | Opens the log sheet, then replaces the route with `/train` | |
| `/progress` | `Progress.tsx` | |
| `/progress/coach` | `CoachPage` in `Progress.tsx` | |
| `/game` | `gameplan/GamePlans.tsx` → `PlanList` | In progress at time of writing |
| `/game/:id` | `gameplan/Editor.tsx` | In progress at time of writing |
| `/game/:id/play` | `gameplan/Play.tsx` | Optional `?from=<nodeId>&mode=study\|recall` |
| `/compete` | `compete/Compete.tsx` hub | In progress at time of writing |
| `/compete/t/new`, `/compete/t/:id` (`?edit=1`) | `compete/Tournament.tsx` | |
| `/compete/rules`, `/compete/rules/:id` | `compete/Rules.tsx` | |
| `/compete/sim` (alias `/compete/simulator`) | `compete/Simulator.tsx` | |
| `/compete/timer` | `compete/Timer.tsx` | |
| `/settings`, `/settings/profile\|athlete\|graphics\|data\|coach\|about` | `Settings.tsx` | |
| anything else | "Nothing here" | |

Shell details (`src/app/App.tsx`):

- Tabs: Home, Learn, 3D Lab, Train, Progress. `/game` and `/compete` highlight Progress; `/settings` highlights Home.
- Screens are lazy-loaded. The three feature folders are resolved through `import.meta.glob`, so the shell still boots when one
  is missing and shows "Not in this build" for that route.
- Each route sits inside an error boundary keyed by path.
- The "L" key opens the log sheet, except in the Lab, where "l" toggles step looping.
- A banner offers to reload when a new service worker is waiting.

## 5. 3D engine

### Conventions

- Units are metres. Y is up.
- An athlete faces +Z. The athlete's LEFT is +X.
- Every bone has an identity rest orientation; a bone matrix is `T(pos) R(q) T(-rest)` (`src/engine/skeleton.ts`).
- Supine is root rotation `[0, -90, 0]` (head toward −Z).
- The reference body is 1.80 m; `buildRig` scales by `height / 1.8`.

### Pipeline

```
BodyParams (sex, height, build) + OutfitParams (attire, sleeves, bottoms, hair)
   -> buildBody()            body as a smooth union of round cones and ellipsoids   (bodySdf.ts)
   -> generateBodyMesh()     surface nets at a voxel size set by the quality tier   (mesher.ts)
        runs in bodyWorker.ts; falls back to the main thread when Worker is missing
   -> SkinnedMesh            positions, normals, skin weights, garment ids          (athlete.ts)
        material patched with onBeforeCompile for garment, belt, stripes, highlight
```

`mesher.ts` has no DOM or three.js dependency, so it also runs in Node tests. `requestBodyMesh` keeps a cache of ten meshes.

### Pose model

A pose is a set of intentions, not joint angles (`src/engine/pose.ts`):

- `root`: position, optional anchor, rotation `[yaw, pitch, roll]`.
- `spine`, `head`: bend values.
- `armL`, `armR`, `legL`, `legR`: an IK target plus an optional pole, hand shape or foot mode.

A target is `{ a, p }`. The anchor `a` is `world`, `self:<bone|anchor>` or `opp:<bone|anchor>`. A hand anchored to
`opp:sleeveR` is a sleeve grip. Anchor names (collar, lapel, wrist, kneePit and so on) are listed in `ANCHORS` in `skeleton.ts`.

| Function | What it does |
|---|---|
| `solveArm`, `solveLeg` | Analytic two-bone IK. Reports a reach issue when the target is more than 3 cm out of reach. Hands and feet are kept above the mat |
| `solvePair` | Solves both athletes. If A's root is anchored to the opponent, B's torso is solved first. Limbs are solved in three passes so that mutual grips settle; issues are collected on the last pass |
| `blendPair` | Interpolates two pair poses. Same anchor: linear. Different anchors: blend in world space. A planted foot that moves more than 5 cm steps with a lift instead of sliding |
| `mirrorPair` | Left-right mirror of a pair pose |

Pole vectors are in chest space (arms) or pelvis space (legs) unless `poleWorld` is set. If `poleWorld` differs between two
adjacent keys the pole is not interpolated; it switches at the midpoint. Keep the pole space the same on adjacent keys.

### Demo format

`TechniqueDemo` in `src/engine/demo.ts`:

| Field | Meaning |
|---|---|
| `id`, `name`, `kind` (`position` or `technique`), `attire`, `roles` | Identity |
| `techniqueId` | Encyclopedia record it demonstrates, if any |
| `keys` | `{ t, pose, ease?, label? }`; `t` in seconds; `ease` is `io`, `in`, `out`, `lin` or `hold` |
| `steps` | `{ title, from, to, cue, details?, camera?, highlight?, arrows?, grips?, contacts? }` |
| `camera` | Default camera preset |
| `solo` | Only athlete A is shown |
| `review` | `draft` or `instructor-reviewed` |

`samplePose(demo, t, mirror)` returns the pair pose at a time. `demoDuration` is the time of the last key.

### Validation

`validateDemo` (`src/engine/validate.ts`) checks structure and timing, then solves the whole timeline every 0.1 s.

| Check | Warning | Error |
|---|---|---|
| Limb cannot reach its target | 6 cm or more short | 15 cm or more short |
| Body part below the mat | more than 3.5 cm | more than 8 cm |

It checks mechanics only. It says nothing about whether the technique is taught correctly.
Run it with `npm run check:demos` (or `npx tsx scripts/check-demos.ts`). The script covers `ALL_DEMOS`; the avatar idle is
covered only by `demos.test.ts`.

### Stage

`Stage` (`src/engine/stage.ts`) owns the renderer, both athletes, the environment, the camera and playback.

- Construction: `new Stage(container, { quality, environment, lookA, lookB, interactive, solo })`, then await `ready`.
- Content: `loadDemo`, `applyPose`, `setLooks`, `setEnvironment`, `setQuality`.
- Playback: `play`, `pause`, `toggle`, `seek`, `gotoStep`, `frame(±1)` (1/30 s), `setSpeed`, `setMirror`, `setLoopStep`, `state`.
- Camera: `setCamera(preset)`, `setCameraPose`, `cameraFor`, `fitDistance`, `center`.
- Overlays: arrows, grip rings, contact rings, labels; `project` maps a world point to screen.
- Rendering is on demand (`invalidate`), not a permanent loop. `dispose` forces a context loss.

React talks to it only through `StageView` and `DemoPlayer` in `src/ui/StageView.tsx`.

### Quality tiers

| Tier | Voxel size (m) | Device pixel ratio cap | Shadow map |
|---|---|---|---|
| low | 0.0115 | 1.25 | 1024 |
| medium | 0.0085 | 1.75 | 2048 |
| high | 0.0065 | 2 | 2048 |

`detectQuality()`: device memory of 2 GB or less, or four cores or fewer, gives low on mobile and medium on desktop;
other mobiles get medium; everything else gets high. The user can override it in Settings or the Lab.
Performance on real Android hardware: not verified.

## 6. How to add things

### A technique record

1. Create a new batch file in `src/data/techniques/` (do not edit ids in existing batches) and spread it into `TECHNIQUES` in `index.ts`.
2. Fill the `Technique` fields (`src/data/types.ts`). The id is kebab-case and permanent.
3. Set `reviewStatus: 'draft'`. Do not set `instructor-reviewed` unless a qualified instructor reviewed that record; then set `reviewedBy`.
4. Submissions need `submissionType` and a `safety` note. Takedowns need a `safety` note.
5. Only add `sources` you have actually read. A source needs a title.
6. Run the tests: `validateTechniques()` must return no errors (`techniques.test.ts`). It also checks that every referenced id exists.

### A 3D demo

1. Author poses in `src/demos/positions.ts` or `src/demos/techniques.ts` using the helpers there (`w`, `on`, `supine`, `mod`).
2. Add it to `POSITION_DEMOS` or `TECHNIQUE_DEMOS`; set `techniqueId` to link it to a record; set `review: 'draft'`.
3. Run `npm run check:demos`. Errors fail the run; read the warnings.
4. Look at it in the Lab or `lab.html`. Passing numbers is not enough.
5. Add the row to `docs/animation-registry.md`.

Custom demos made in the editor are stored in the `customDemos` table and appear under "My demos" in the Lab. They are not
part of the bundled set.

### A coach rule

1. Write `function ruleX(ctx: RuleContext): Recommendation[]` in `src/logic/coach.ts`. It must be pure.
2. Every recommendation needs `n`, `basis` (`record` or `sample`), `evidence`, `confidence` and a `ruleId`.
   Confidence comes from `CONFIDENCE_THRESHOLDS` (`medium` at 5, `high` at 12).
3. Add `{ id, kind, description, run }` to `RULES`. The description is shown to the user on `/progress/coach`.
4. Put thresholds in `COACH_THRESHOLDS` and routes in `COACH_ROUTES`.
5. Add tests to `coach.test.ts`.

## 7. Backup, restore and schema versioning

- `exportBackup()` returns a `BackupFile`: `{ app: 'rollforge', schema: 1, exportedAt, data: { …ten tables } }`.
  Settings downloads it as `rollforge-backup-YYYY-MM-DD.json` and records the time in `kv` (`backup.last`).
- `validateBackup(x)` rejects a file that is not a ROLLFORGE backup, has `schema` greater than `SCHEMA_VERSION`
  ("made by a newer version"), has no `data`, or has a table that is not an array. It returns row counts for the confirm dialog.
- `importBackup(file, mode)` runs in one read-write transaction. `replace` clears each table and writes the file's rows.
  `merge` writes the file's rows over existing keys and leaves other rows alone.
- `wipeAll()` clears every table. `requestPersistence()` asks the browser for persistent storage after onboarding.
- `SCHEMA_VERSION` is 1 and the Dexie database has one `version(1)`. There is no migration code yet. Changing a table shape
  needs a new `db.version(n)` with an upgrade function and a new `SCHEMA_VERSION`, plus an import path for older backups.
- Game plans and editor demos also have their own single-item export files (`rollforge-game-plan-<name>.json`, `<id>.demo.json`).

## 8. PWA and offline

From `vite.config.ts`:

| Setting | Value |
|---|---|
| `base` | `./` (works from any static path) |
| Registration | `registerType: 'prompt'`, `injectRegister: false`; `src/app/pwa.ts` registers the worker in production builds only |
| Precache | `**/*.{js,css,html,svg,png,woff2,json}`, excluding `lab.html`; file limit 6 MiB |
| Navigation fallback | `index.html` |
| Old caches | `cleanupOutdatedCaches: true` |
| Manifest | name and short name ROLLFORGE, `display: standalone`, `start_url` and `scope` `./`, colours `#07080a`, icons 192, 512 and maskable 512 |
| Shortcuts | `./#/train/log`, `./#/lab`, `./#/compete/timer` |
| Worker format | ES modules |

`src/app/pwa.ts` exposes `usePwa()` (`canInstall`, `updateReady`, `offlineReady`, `standalone`), `promptInstall()`,
`applyUpdate()` and `useOnline()`.

There is no runtime caching of network requests because the app makes none.

A `dist/` folder with `sw.js`, `manifest.webmanifest` and hashed assets existed at the time of writing. It was produced by
another agent's build; the build was not re-run for this document. Installing and running offline on a phone: not verified.

## 9. Tests

All tests are Vitest files beside the code. Counts are `it`/`test` lines found by text search, so treat them as approximate.

| File | Cases | Covers |
|---|---|---|
| `src/data/db.test.ts` | 7 | Profile save, session to mat evidence, review grading, backup round trip, merge restore, rejection of foreign files |
| `src/data/curriculum.test.ts` | 27 | Stage structure, items and origins, youth stages, agreement with the graduation data, promotion wording, stage helpers |
| `src/data/techniques/techniques.test.ts` | 5 | Record count, `validateTechniques`, all draft, safety notes, search |
| `src/demos/demos.test.ts` | 5 | Demo set, unique ids, links resolve, all draft, no validator errors |
| `src/logic/analytics.test.ts` | 24 | Aggregations and sample sizes |
| `src/logic/coach.test.ts` | 45 | Each rule, ordering, confidence, the external-AI context seam |
| `src/logic/dates.test.ts` | 14 | Local-time date helpers |
| `src/logic/editorState.test.ts` | 34 | History, key and step edits, anchor re-expression, import |
| `src/logic/gametree.test.ts` | 40 | Graph helpers, layout, validation, templates |
| `src/logic/quiz.test.ts` | 17 | Question building and distractors |
| `src/logic/scoring.test.ts` | 38 | Scoring engine; also fails if `src/data/rulesets.json` and `docs/research/rulesets.json` differ |
| `src/logic/srs.test.ts` | 30 | Scheduling, mat evidence, due queue, retention |
| `src/logic/timer.test.ts` | 31 | Timer state machine and cues |
| `src/logic/voiceParse.test.ts` | 7 | Log-note parser |
| `src/screens/compete/record.test.ts` | 7 | Competition record sums |

Commands: `npm test` (Vitest), `npm run check` (type-check, Vitest, demo validator, contrast check).
The Vitest suite was not run for this document. `npx tsx scripts/check-demos.ts` and `node scripts/contrast.mjs` were run
and both exited 0. There are no component or end-to-end tests in the repository.

## 10. Design decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Plain three.js instead of react-three-fiber | The scene is one imperative object (`Stage`) with on-demand rendering and a worker; React only mounts a container. Fewer dependencies and no reconciler in the render path | Scene code is imperative; React and the stage are kept in step by hand in `StageView.tsx` |
| Procedural athletes instead of imported models | No asset licensing, fully original, small download (no model files are shipped). Body, attire and belt are parameters | Less anatomical detail than a sculpted model; meshing costs time on first use (a worker and a cache soften it); body shapes are limited |
| Poses as IK intentions with anchors | A grip is "this hand on that sleeve", which survives changes in body size and mirrors cleanly | Needs a pair solver; some poses need care with poles; mechanical validity does not prove technical accuracy |
| Hash routing | Works from any static path (`base: './'`) and offline with a single `index.html`; no server rewrite rules | URLs carry a `#`; no server-side rendering |
| Rules-based coach instead of an LLM | Deterministic, testable, runs on the device, and every recommendation can show its rule, evidence and sample size. Keeps the privacy rule intact | Advice is limited to what the ten rules encode |
| Dexie, local-first | No account or server; works offline; `liveQuery` keeps screens current | Data lives in one browser profile; the user must export backups; no sync between devices |
| Static content in the bundle | Technique records, curriculum and rulesets are versioned with the code and available offline | Content updates need a new build; ids must never change |
| SM-2 style scheduling, not FSRS | Small, well understood, easy to test | Less adaptive than FSRS; named honestly in the UI (`SRS_ALGORITHM`) |
| Self-hosted fonts | No request to a font CDN | Nine woff2 files in the bundle |

## 11. Known mismatches between comments and code

| Where | What |
|---|---|
| `dist/` | The build output present at the time of writing was made at 07:02, one minute before `src/screens/gameplan/GamePlans.tsx` was created. It contains no game-plan chunk, so that build shows "Not in this build" at `/game`. Rebuild before testing game plans |
| `scripts/check-demos.ts` | Does not validate `avatar-idle` (it is not in `ALL_DEMOS`) |
| `Progress.tsx` coach page | Says the external AI coach "stays off unless you set it up in Settings"; Settings offers no way to set it up |
| `CLAUDE.md`, `docs/progress.md` | Point to `docs/testing-report.md`, which did not exist at the time of writing |
| `docs/known-limitations.md` | Says "Only 5 techniques and 5 positions have 3D demos. The other 66 records show 'No 3D animation yet'". By `demoForTechnique`, 9 records have a demo (four of the position demos are linked to position records), so 62 records show the message |
