# ROLLFORGE architecture

Written from the final code of build 1 (27 December 2026). Test evidence is in `docs/testing-report.md`.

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
| `src/engine/` | 3D engine: `skeleton.ts` (31 bones, anchors), `bodySdf.ts` (body as a signed distance field), `mesher.ts` (surface nets), `bodyWorker.ts` (mesher in a Web Worker), `athlete.ts` (skinned mesh, looks, highlight), `pose.ts` (pose model, IK, pair solve, blend, mirror), `demo.ts` (demo format, sampling), `motion.ts` (plans a whole clip around both bodies), `collide.ts` (body capsules), `motionCheck.ts` and `validate.ts` (checks on the finished movement), `clips.ts` / `clipStore.ts` (planned clips, kept on the device), `stage.ts` (renderer, camera, playback, overlays), `environments.ts` (six rooms drawn in code) |
| `src/demos/` | Authored content: `positions.ts` (five positions and the avatar idle), `techniques.ts` (five technique demos), `index.ts` (registry and links to encyclopedia ids), `demos.test.ts` |
| `src/data/` | `types.ts` (the data contract), `db.ts` (tables, hooks, backup and restore), `actions.ts` (writes that touch more than one table), `techniques/` (`batch1.ts`, `batch2.ts`, `index.ts`), `curriculum.ts`, `rulesets.ts` and `rulesets.json` |
| `src/logic/` | Pure functions with tests: `srs`, `analytics`, `coach`, `quiz`, `scoring`, `timer`, `gametree`, `editorState`, `voiceParse`, `dates` |
| `src/screens/` | One file per screen (`Home`, `Learn`, `TechniqueDetail`, `Curriculum`, `Lab`, `Train`, `QuickLog`, `Progress`, `Settings`, `Onboarding`) and three feature folders: `gameplan/`, `compete/`, `editor/` |
| `src/ui/` | `kit.tsx` (shared components), `icons.tsx` (inline SVG icons and the logo), `StageView.tsx` (viewport and demo player), `AthleteCustomizer.tsx` |
| `src/app/` | `App.tsx` (shell, tabs, routes, error boundary), `router.ts`, `store.ts`, `useCoach.ts`, `pwa.ts` |
| `src/styles/` | `app.css` (design tokens and classes), `fonts.ts` (self-hosted font imports) |
| `src/dev/` | Entry scripts for harness pages: `harness.ts` (engine, exposes `window.RF`), `compete-harness.tsx`, `editor-harness.tsx`, `gameplan-harness.tsx` |
| `dev/` | Harness HTML pages served only by the dev server: `compete.html`, `editor.html`, `gameplan.html` |
| `scripts/` | `check-demos.ts` (validate every demo and the avatar idle), `contrast.mjs` (WCAG contrast of the tokens), `qa-flow.mjs` (click-through of the core flows against the dev server), `qa-offline.mjs` (service worker, offline, persistence and backup against the production build), `make-icons.mjs` with `icon-any.svg` and `icon-maskable.svg` (renders the PNG app icons), `meshbench.ts` (mesher timing), `shots.mjs` (screenshots of `lab.html`) |
| `docs/` | This documentation, `testing-report.md`, `design-system.md`, `ui-guide.md`, `progress.md`, `known-limitations.md`, `design/` (concept board), `research/` (competitive analysis, rules and curriculum research, `rulesets.json`) |
| `public/` | `favicon.svg`, `icons/` (four PNG app icons) and `licenses/` (the three OFL font licence texts). Nothing else |
| `README.md` | Run, install and Android instructions |

Root HTML entries: `index.html` (the app, `src/main.tsx`) and `lab.html` (engine harness). Both are Rollup inputs.
There is no separate `tests/` folder; tests live beside the code they cover.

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

### Tables (schema version 3)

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
| `kv` | `key` | Small settings: last backup time, dictation toggle, timer and simulator preferences, tournament checklists, game-plan view state (`gameplan-view:<planId>`), editor pose library (`editor.poseLibrary`) |
| `notes` | `id, status, techniqueId, sessionId` | Questions and notes (version 2) |
| `collections` | `id` | Saved review collections (version 2) |
| `daysOff` | `id` | Days not trained and why: rest, hurt, sick, skipped (version 3) |

One exception to "everything is in IndexedDB": when the page is hidden or closed with unsaved edits, the pose editor writes
the current demo to `localStorage` under `rollforge.editor.pending:<demoId>` and finishes that save the next time the demo
is opened (`src/screens/editor/Workspace.tsx`, `Editor.tsx`). It stays on the device and is not part of a backup.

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
| `/lab/editor` | `editor/Editor.tsx` → `EditorList` | Custom demos, built-ins (opened as copies), new, import |
| `/lab/editor/:customDemoId` | `editor/Workspace.tsx` | The editor for one stored custom demo |
| `/lab/editor/new?from=<demoId>` or `?blank=1` | Creates a demo, then opens it | Optional `?q=low\|medium\|high` on every editor route |
| `/train` | `Train.tsx` (journal) | |
| `/train/review` | `Train.tsx` (review queue) | |
| `/train/quiz` | `Train.tsx` (quiz) | |
| `/train/s/:id` | `Train.tsx` (session detail) | |
| `/train/log` | Opens the log sheet, then replaces the route with `/train` | |
| `/progress` | `Progress.tsx` | |
| `/progress/coach` | `CoachPage` in `Progress.tsx` | |
| `/game` | `gameplan/GamePlans.tsx` → `PlanList` | Saved plans |
| `/game/:id` | `gameplan/Editor.tsx` | Tree editor |
| `/game/:id/play` | `gameplan/Play.tsx` | Optional `?from=<nodeId>&mode=study\|recall` |
| `/compete` | `compete/Compete.tsx` hub | Next tournament, tools, record, tournaments, loose matches |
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

**From keys to movement.** Playback does not blend the authored poses directly. `motion.ts` plans the whole clip first: it samples
the keys, routes every limb around the other body, keeps joints inside their limits and grips on their anchors, and smooths the
result over time. The plan is worked out in the browser for the two bodies on screen, reused through `clips.ts` and stored on
the device by `clipStore.ts` (`PLANNER_VERSION` makes old plans invalid). Until a plan is ready the player shows authored poses
only, never the raw blend between them.

`validateDemo` (`src/engine/validate.ts`) checks structure and timing, then `motionCheck.ts` samples the planned movement 30 times
a second for passing through, overlap, mat, jerk, sliding feet, lost grips, lost contact (`src/demos/holds.ts`) and joint stops.
The table of limits is in `docs/animation-registry.md`.

It checks mechanics only. It says nothing about whether the technique is taught correctly.
Run it with `npm run check:demos`. The script covers `ALL_DEMOS` and the avatar idle: 11 demos.

### Stage

`Stage` (`src/engine/stage.ts`) owns the renderer, both athletes, the environment, the camera and playback.

- Construction: `new Stage(container, { quality, environment, lookA, lookB, interactive, solo })`, then await `ready`.
- Content: `loadDemo`, `applyPose`, `setLooks`, `setEnvironment`, `setQuality`.
- Playback: `play`, `pause`, `toggle`, `seek`, `gotoStep`, `frame(±1)` (1/30 s), `setSpeed`, `setMirror`, `setLoopStep`, `state`.
- Camera: `setCamera(preset)`, `setCameraPose`, `cameraFor`, `fitDistance`, `center`.
- Overlays: arrows, grip rings, contact rings, labels; `project` maps a world point to screen.
- Rendering is on demand (`invalidate`), not a permanent loop. `dispose` forces a context loss.

React talks to it only through `StageView` and `DemoPlayer` in `src/ui/StageView.tsx`.

Demos are authored right-sided. `DemoPlayer` takes a `mirror` prop; `TechniqueDetail.tsx` and `Lab.tsx` pass
`profile.dominantSide === 'left'`, so a left-dominant user starts with demos mirrored and can switch back with the mirror button.

### Quality tiers

| Tier | Voxel size (m) | Device pixel ratio cap | Shadow map |
|---|---|---|---|
| low | 0.0115 | 1.25 | 1024 |
| medium | 0.0085 | 1.75 | 2048 |
| high | 0.0065 | 2 | 2048 |

`detectQuality()`: device memory of 2 GB or less, or four cores or fewer, gives low on mobile and medium on desktop;
other mobiles get medium; everything else gets high. The user can override it in Settings or the Lab.
Performance on real hardware: not verified. All testing used software WebGL in headless Chromium.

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

- `exportBackup()` returns a `BackupFile`: `{ app: 'rollforge', schema: SCHEMA_VERSION, exportedAt, data: { …every table } }`.
  Settings downloads it as `rollforge-backup-YYYY-MM-DD.json` and records the time in `kv` (`backup.last`).
- `validateBackup(x)` rejects a file that is not a ROLLFORGE backup, has `schema` greater than `SCHEMA_VERSION`
  ("made by a newer version"), has no `data`, or has a table that is not an array. It returns row counts for the confirm dialog.
- `importBackup(file, mode)` runs in one read-write transaction. `replace` clears each table and writes the file's rows.
  `merge` writes the file's rows over existing keys and leaves other rows alone.
- `wipeAll()` clears every table. `requestPersistence()` asks the browser for persistent storage after onboarding.
- `SCHEMA_VERSION` is 3. Versions 2 and 3 only added tables, so there is no upgrade function yet. Changing a table shape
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

`scripts/qa-offline.mjs` exercises this against the production build served by `vite preview`: 20 of 20 checks passed
(`docs/testing-report.md` section 3). The worker registers and activates, 48 files are precached, and with the network off
the shell reloads, the library lists every record, a 3D demo loads from cache, the lazily loaded competition screen opens and
a session can be logged. The `dist/` on disk contains the `GamePlans`, `Editor` and `Compete` chunks and `licenses/`, and its
`sw.js` lists 48 precache entries (counted for this document). The build and the browser script were not re-run for this document.

Not tested: the browser's install prompt, home-screen launch, the update prompt, and anything on a physical device.
Install and offline use need `localhost` or HTTPS; `README.md` describes the USB port-forwarding route for Android.

## 9. Tests

Unit tests are Vitest files beside the code. Counts are from `npx vitest run --reporter=verbose`, run for this document:
**348 passed, 0 failed, 15 files**.

| File | Tests | Covers |
|---|---|---|
| `src/logic/coach.test.ts` | 45 | Each rule, ordering, confidence from sample size, the external-AI context seam |
| `src/logic/scoring.test.ts` | 43 | Points, advantages, penalties, endings per ruleset, undo; also fails if `src/data/rulesets.json` and `docs/research/rulesets.json` differ |
| `src/logic/gametree.test.ts` | 42 | Graph helpers, layout, collapse, validation and repair, file parsing, templates, branch grouping for the walkthrough |
| `src/logic/editorState.test.ts` | 34 | History, key and step edits, mirror, anchor re-expression, import validation |
| `src/logic/timer.test.ts` | 31 | Timer phases, pause and resume, skip, cues, large clock jumps |
| `src/logic/srs.test.ts` | 30 | Scheduling, mat evidence, due queue, retention |
| `src/data/curriculum.test.ts` | 27 | Stage structure, items and origins, youth stages, agreement with the graduation data, promotion wording, stage helpers |
| `src/logic/analytics.test.ts` | 24 | Aggregations and sample sizes |
| `src/logic/quiz.test.ts` | 17 | Question building and distractors |
| `src/demos/demos.test.ts` | 15 | Demo set, unique ids, links resolve, all draft, no validator errors |
| `src/logic/dates.test.ts` | 14 | Local-time date helpers |
| `src/data/db.test.ts` | 7 | Profile save, session to mat evidence, review grading, backup round trip, merge restore, rejection of foreign files |
| `src/logic/voiceParse.test.ts` | 7 | Log-note parser |
| `src/screens/compete/record.test.ts` | 7 | Competition record sums, tournament buckets, days out |
| `src/data/techniques/techniques.test.ts` | 5 | Record count, `validateTechniques`, all draft, safety notes, search |

| Command | What it does | Result when run for this document |
|---|---|---|
| `npx tsc --noEmit` | Strict type check | 0 errors |
| `npx vitest run` (`npm test`) | Unit tests | 348 passed, 15 files |
| `npm run check:demos` | Solves every demo | 11 demos, 0 errors, 2 warnings |
| `node scripts/contrast.mjs` | Contrast of the design tokens | 19 of 19 pairs pass |
| `npm run check` | All four of the above | Not run as one command; each part was run |

Browser checks are Playwright scripts, not part of `npm run check`. They were not re-run for this document; results are
from `docs/testing-report.md`.

| Script | Target | Result in the testing report |
|---|---|---|
| `scripts/qa-flow.mjs` | Dev server, 390×844 | 27 of 27, no console errors |
| `scripts/qa-offline.mjs` | Production build under `vite preview` | 20 of 20, no console errors |
| Per-area agent Playwright runs (harness pages in `dev/`) | Competition, editor, game plans | Counts in testing report section 5; those scripts are not in the repository |

There are no component tests in the repository. Nothing was tested on a physical device, in Safari or in Firefox.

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

## 11. Remaining mismatches

Checked against the final code. Items found earlier and since fixed (the missing game-plan route entry, the demo check
script skipping the avatar idle, the coach page copy about an external AI coach, the demo count in
`docs/known-limitations.md`, the missing testing report) are no longer listed.

| Where | What |
|---|---|
| `docs/progress.md`, Phase 2 | Resolved: it now says "reach and forearm-twist limits". `src/engine/pose.ts` clamps reach and forearm twist (±150°) and keeps hands and feet above the mat; elbow, knee and hip limits are applied when a clip is planned (`src/engine/motion.ts`) |

## 12. Feature areas

Each area keeps its rules in a pure module under `src/logic/` and its screens in a folder under `src/screens/`.
The app shell loads each folder through `import.meta.glob`. Test evidence for all three is in `docs/testing-report.md` section 5.

### Game plans (`src/logic/gametree.ts`, `src/screens/gameplan/`)

| File | Role |
|---|---|
| `gametree.ts` | Graph index and traversal, roots and depth, collapse and visibility, a deterministic layered layout (top-down or left-to-right), free-spot placement, edge routing, text wrapping, plan validation and repair, plan file format, two starter templates, a seeded plan generator used by the tests and the dev harness |
| `GamePlans.tsx` | Route entry: `/game`, `/game/:id`, `/game/:id/play` |
| `PlanList.tsx` | Saved plans with a thumbnail of each tree; new plan (blank or from a template), import, rename, duplicate, export, delete |
| `Editor.tsx` | Toolbar (add, auto layout, focus, find, play), zoom controls, selection dock on phones and side panel on desktop, node and connection forms, plan options (notes, layout direction, collapse and expand all, minimap, export, duplicate, delete), undo and redo, debounced autosave with a "Saved" indicator |
| `Canvas.tsx` | SVG canvas. Pan, zoom and node drag write straight to the DOM inside an animation frame and update React state once at the end of the gesture |
| `AddNodeSheet.tsx` | Add a node from the encyclopedia or as free text, attached to the selected node with an edge kind |
| `Play.tsx` | "What happens next?" walkthrough |
| `store.ts` | Dexie helpers, per-plan view settings in `kv`, the undo history reducer (limit 100, edits to the same field within 1.2 s merge) |
| `measure.ts` | Text measuring for SVG labels, re-measured when the web fonts load |

- A plan is `{ nodes, edges }`. Node kinds: `position`, `technique`, `reaction`, `goal`, `note`. Edge kinds: `then`, `if-success`, `if-defended`, `counter`. A technique or position node can link to an encyclopedia record.
- A stored plan is repaired on load, so the canvas never sees a dangling connection. An imported file is validated and repaired and the plan gets a new id (a full backup file or a file from a newer version is refused); the list reports how many broken items were left out.
- Moving a node by hand turns auto layout off; the Layout button turns it back on.
- The walkthrough has Study mode (branches shown) and Recall mode (think, reveal, mark yourself). The tally is self-assessed and is never stored.
- Stated limits: free positioning by drag has no keyboard-only equivalent; a very wide single-root plan is unreadable when fitted to a phone screen (focus, find, collapse and the minimap are the tools for that); the two templates are developer-written suggestions. Not exercised in the browser runs: some keyboard shortcuts, editor-side export, duplicate and delete, the multi-root start chooser.

### Pose and technique editor (`src/logic/editorState.ts`, `src/screens/editor/`)

| File | Role |
|---|---|
| `editorState.ts` | Undo history with coalescing of continuous gestures (limit 200), immutable key, pose and step edits, anchor re-expression (world position to and from a target's own anchor space), `bakePose` (turn an interpolated pose into a clean authored one), demo import validation, saved-pose library helpers |
| `Editor.tsx` | Route entry; loads a custom demo, or creates one (blank, or a copy of a built-in or custom demo) and opens it |
| `EditorList.tsx` | Start blank or from a position, import JSON, list of the user's demos (rename, duplicate, export, delete), built-in demos (open as a copy) |
| `Workspace.tsx` | Owns the document, playhead and selection; drives the `Stage`; debounced validation (350 ms) and autosave (600 ms); preview in the normal player; keyboard shortcuts |
| `Timeline.tsx` | Transport, time ruler, step band, draggable keys; add, duplicate, delete, mirror, copy pose, easing |
| `Handles.tsx` | Draggable IK handles over the viewport for the selected athlete's four limb targets and root; a drag moves the target in the camera-facing plane and writes it back in the target's own anchor space |
| `PoseInspector.tsx` | Numeric controls for the selected part, anchor pickers, hand shapes, foot modes, saved pose library (in `kv`) |
| `StepsPanel.tsx` | Step titles, cues, time range, camera, highlighted limbs, arrows, grip labels, contact markers |
| `DemoPanel.tsx` | Name, kind, attire, roles, solo flag, linked technique, default camera, notes, export |
| `ChecksPanel.tsx` | `validateDemo` results for the whole timeline and solver issues at the playhead |

- Built-in demos are never modified. Opening one creates a copy in the `customDemos` table.
- Everything made here is tagged Draft. Nothing in the editor can mark a demo as instructor reviewed.
- Pose edits need a key under the playhead; a demo needs at least two keys.
- The reach indicator in the viewport uses the validator's 6 cm warning threshold.
- Stated limits: it is a developer tool, not a full animation package (no curve editor, no whole-body drag); handle dragging has no keyboard-only equivalent. Not exercised in a browser: solo mode, spine, head, pole and hand-shape controls, numeric editing of arrows and contacts.

### Competition (`src/logic/scoring.ts`, `src/logic/timer.ts`, `src/screens/compete/`)

| File | Role |
|---|---|
| `scoring.ts` | A match is a ruleset id, options and a log of events (`score`, `advantage`, `penalty`, `disqualification`, `submission`, `time`). Everything else is derived. Point values, the advantages flag and the verified flag are read from `rulesets.json`; the penalty ladder and tie-break order are parsed from the ruleset's own text. A ruleset that is unverified, or whose text does not support a rule, falls back to points only and says so in `caveat` |
| `timer.ts` | Interval timer as a pure state machine. State holds wall-clock timestamps; `tick(state, nowMs)` derives phase, round and remaining time, so a throttled tab or a sleeping phone lands on the right second. Segments: prep, round, rest; no rest after the last round |
| `Compete.tsx` | Route entry and hub |
| `Tournament.tsx` | Tournament detail and form; prep checklist (nine default items) stored in `kv`; deleting a tournament deletes its matches and checklist |
| `MatchSheet.tsx` | Match record editor and row |
| `record.ts` | Sums over match records, always with `n` |
| `Rules.tsx` | Ruleset browser; shows only what is in `rulesets.json` |
| `Simulator.tsx` | Scoreboard for two sides driven by `scoring.ts`, a one-round match clock from `timer.ts`, undo, timeline, result with reason, saved practice notes in `kv` |
| `Timer.tsx` | Round timer screen: presets and custom settings, skip, full screen |
| `audio.ts` | Web Audio beeps, vibration and Screen Wake Lock. Each call feature-detects and fails quietly; the timer does not depend on it |
| `shared.tsx` | Local icons, provenance and verified labels, the "organiser's current rule book is the authority" note, `kv` keys |

- Simulator runs are practice only. Saved practice notes are kept apart from match records and never count in the record.
- The simulator records what the referee awarded. It does not judge whether a position was held for the required count or whether two scores may be chained.
- Five of the nine rulesets are flagged verified in the data; four (both NAGA rulesets, SJJIF, the EBI format) are shown as Unverified.
- Stated limits: audible beeps, vibration and wake lock were not verified on a real phone; timer sound needs a user gesture first; the scoring engine was tested against the data file, not independently against the rule books.

