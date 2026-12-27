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
  "No 3D animation yet". Every analytic shows its sample size.
- **Draft until reviewed:** all technique records and animations are `draft`. Never set `instructor-reviewed` or claim professional
  validation unless a qualified instructor actually reviewed that item (then set `reviewedBy`).
- **Label requirement origins separately:** official federation rule / competition legality / suggested milestone / academy / personal.
- **Do not claim a feature works unless it was tested.** Record what was and was not tested in `docs/testing-report.md`.
- Git: work on the branch you are given; do not open a pull request unless asked.

## Commands

```
npm run dev            # Vite dev server on :5173 (app at /, engine harness at /lab.html, feature harnesses at /dev/*.html)
npm run check          # tsc + vitest + demo validator + contrast check
npm test               # vitest
npm run check:demos    # solve every 3D demo; fails on reach or below-mat errors
npm run build          # type-check then production build with service worker (dist/)
npm run preview        # serve dist/ on :4173 (use this to test install and offline)
```

Headless screenshots: Playwright with Chromium is preinstalled (`createRequire('/opt/node-tools/node_modules/')('playwright')`).
WebGL needs `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. Software rendering is
slow: wait for `window.__stage` and for `.viewport .loader` to disappear.

## Map

- `src/engine/` — 3D: skeleton, body SDF, surface-nets mesher (worker), pose model + IK (`pose.ts`), athlete (material and
  face/hair/cloth shader), `looks.ts` (look type, palettes, defaults, `upgradeLook`), `contactShadow.ts`, environments,
  `Stage` (render, camera, playback), demo format (`demo.ts`), `validate.ts`.
- `src/demos/` — authored positions and technique demos. `index.ts` links demos to encyclopedia ids.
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
