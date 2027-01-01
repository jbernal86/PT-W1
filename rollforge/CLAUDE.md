# ROLLFORGE — working notes for Claude

Personal Brazilian Jiu-Jitsu training app with original interactive 3D instruction. Local-first, mobile-first PWA.
Everything for this project lives in this `rollforge/` directory. Keep it separate from every other project and account.

## Hard rules (the owner's, do not relax)

- **Privacy:** no account, no server, no analytics. Training data stays in IndexedDB on the device. Never add a network call that
  carries user data. Never upload training data or video to any service without the owner's explicit approval.
- **No spending, no publishing:** do not buy anything, create paid accounts, deploy publicly, publish or submit the app without
  explicit approval. No paid or subscription dependencies.
- **No borrowed material:** no proprietary assets, private APIs, source code or paid instructional content from other products.
  All geometry, icons and the logo are original and generated in code.
- **Never award rank:** the app never awards, predicts or implies eligibility for a belt or stripe. Rank is entered by the user.
- **No fabrication:** no invented techniques, sources, statistics or animations. A technique without an authored animation shows
  its written steps only. Every analytic shows its sample size.
- **Draft until reviewed:** all technique records and animations are `draft` in the data and docs. The screens carry no draft or
  work-in-progress notes (owner, 1 January 2027): what is not good enough to show is taken out, not labelled. Never set
  `instructor-reviewed` or claim professional validation unless a qualified instructor actually reviewed that item (then set `reviewedBy`).
- **Label requirement origins separately:** official federation rule / competition legality / suggested milestone / academy / personal.
- **Do not claim a feature works unless it was tested.** Record what was and was not tested in `docs/testing-report.md`.
- Git: work on the branch you are given; do not open a pull request unless asked.

## Quality

Start each session with `.claude/skills/rollforge-product-director/SKILL.md` (owner feedback, what was rejected, where
each standard lives). For anything that moves in 3D use `.claude/skills/rollforge-animation-validator/SKILL.md`.
Before and after any change follow `.claude/skills/rollforge-quality-director/SKILL.md`: which suite to run, how to judge movement,
budgets, past faults, review passes and release rules. Why things are as they are: `docs/decisions.md`.

## Commands

```
npm run dev            # Vite dev server on :5173 (app at /, engine harness at /lab.html, feature harnesses at /dev/*.html)
npm run check          # tsc + vitest + demos + curriculum + contrast
npm test               # vitest
npm run check:demos    # plan every 3D demo and check the whole movement (add `-- <id> --bodies` for 11 body pairs)
node scripts/qa/motion-views.mjs <id> --every 0.4   # contact sheet from 8 views in qa-out/motion/
npm run qa:quick       # also qa:motion, qa:visual, qa:mobile, qa:perf, qa:data, qa:curriculum, qa:release
npm run build          # type-check then production build with service worker (dist/)
npm run preview        # serve dist/ on :4173 (use this to test install and offline)
```

Headless screenshots: Playwright with Chromium is preinstalled (`createRequire('/opt/node-tools/node_modules/')('playwright')`).
WebGL needs `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. Software rendering is
slow: wait for `window.__stage` and for `.viewport .loader` to disappear.

## Map

- `src/engine/` — 3D: skeleton, body SDF, surface-nets mesher (worker), pose model + IK (`pose.ts`), athlete (material and
  face/hair/cloth shader), `looks.ts` (look type, palettes, defaults, `upgradeLook`), `contactShadow.ts`, environments,
  `Stage` (render, camera, playback), demo format (`demo.ts`), `motion.ts` (plans a whole clip around both bodies), `collide.ts`
  (body capsules), `surface.ts` (the drawn surface) + `hands.ts` (last planner step: palms and fingers on it), `motionCheck.ts` + `validate.ts` (checks), `clips.ts` / `clipStore.ts` (planned clips, saved on the device).
- `src/demos/` — authored positions and technique demos, `holds.ts` (contacts that must be kept), `bodies.ts` (body pairs to check). `index.ts` links demos to encyclopedia ids.
- `src/data/` — `types.ts` (the data contract), `db.ts` (Dexie tables, hooks, backup/restore), `actions.ts` (writes),
  `techniques/` (records in batch files), `curriculum.ts`, `rulesets.ts` (+ `rulesets.json` copied from `docs/research/`).
- `src/logic/` — pure, tested: `srs`, `analytics`, `coach`, `quiz`, `scoring`, `timer`, `gametree`, `editorState`, `voiceParse`, `dates`.
- `src/screens/` — one file per screen; `gameplan/`, `compete/`, `editor/` are feature folders.
- `src/ui/` — `kit.tsx` (incl. `PageHeader`, `Section`, `Collapsible`, `ActionBar`), `icons.tsx`, `StageView.tsx` (viewport +
  player), `AthleteCustomizer.tsx`, `flows/parts.tsx` (step dots, expandable notice, athlete preview).
- `src/styles/` — `app.css` (tokens and every base class), `flows.css` (`fl-` classes for setup, settings, log, train, progress).
- `src/app/` — `App.tsx` (shell, routes), `router.ts` (hash router), `store.ts`, `useCoach.ts`, `pwa.ts`.
- `docs/` — requirements, architecture, design system, research, registries, testing report, limitations, progress.

## Conventions

- Metres, Y up. An athlete faces +Z; the athlete's LEFT is +X. Supine = root rotation `[0, -90, 0]` (head toward −Z).
- Poses are intentions: limb IK targets anchored to `world`, `self:<bone|anchor>` or `opp:<bone|anchor>`. A hand anchored to
  `opp:sleeveR` is a grip. Keep the pole space the same on adjacent keys (chest/pelvis vs world): mixed spaces switch at the
  midpoint instead of blending.
- `joint` in a demo places the elbow or knee; on a body (`opp:`, `self:`) it is kept as `bend` and fits any size.
- An arrow without `to` follows the planned path. Changing planner output: raise `PLANNER_VERSION` in `clipStore.ts`.
- The stage shows both partners at the same height (`matchBodies`), and a clip is planned at 1.80 m and then scaled (`bakeDemo`): only build and sex change a movement.
- After touching a demo run `npm run check:demos` and look at it in `/lab.html` or the Lab. Numbers passing is not enough.
- UI: read `docs/ui-guide.md` and `docs/design-system.md`. One accent (red). No new colours, radii, shadows, gradients or emoji.
  Phone first (390×800 usable): `PageHeader` on every screen, one filled primary per screen, sticky `ActionBar` for the
  action that must stay reachable, and the 3D player must fit without scrolling. Filled red controls use `--red-fill`
  (white text needs 4.5:1).
- Changing the look format: bump `LOOK_VERSION` and extend `upgradeLook` (tested) so stored profiles keep working; add any
  new outfit field to `bodyKey` or the mesh cache will serve stale meshes.
- Technique ids are permanent (journals and game plans reference them). Add records in a new batch file and spread it in
  `src/data/techniques/index.ts`; `validateTechniques()` must return no errors.
- Curriculum item ids are stored in user data: add ids, never renumber or reuse.
- `src/data/rulesets.json` is a copy of `docs/research/rulesets.json`; a test fails if they drift. Re-copy after editing the research file.
- Changing a Dexie table shape needs a new `db.version(n)` with an upgrade, and `SCHEMA_VERSION` for backups.
- Dates are local ISO strings without a zone (`localIso`).

## Current state

See `docs/progress.md` for what is done, `docs/known-limitations.md` for what is not, and `docs/testing-report.md` for evidence.
