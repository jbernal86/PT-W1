# Engineering and performance review (1 January 2027)

Audited at commit 6f00964. Runtime checks used the built app at `localhost:4173` in headless Chromium with software WebGL,
on a 4-core machine shared with other agents: **timings and frame rates are provisional**. No phone. The AI coach could not
be run (it needs the Claude app). No source was changed.

Severity: P0 data loss or unsafe now · P1 must fix before release · P2 fix if at all possible · P3 tidy.
Effort: XS under 1 hour · S half a day · M one to two days.

## Verdict

The architecture is sound: pure logic apart from storage, one write path, checked backups, on-demand rendering, workers
with main-thread fallbacks. **No rewrite or framework change is justified.** No P0 found. One P1: the app now contradicts
itself about what it sends.

## Check results

| Check | Result |
|---|---|
| `npx tsc -b` | 0 errors |
| `npx vitest run`, run 1 / run 2 | 15 / 13 failed of 1,073. All in `demos.test.ts`, `motion.test.ts`, `motionCheck.test.ts` (K1, K3). At least one run 2 failure was a 5 s timeout under load |
| `npm audit` | 4 moderate, all build-time. `npm audit --omit=dev`: 0 |
| `perf.mjs`, `ONLY=stage`, on the built app | all met: 0 frames paused and scrolled away; 0.43 ms posing; 0.7 MB kept after 10 more player visits (budget 2); no page errors. **No memory leak found** |
| axe (WCAG 2.2 AA), 320/390/430/768 px, 3D off | only the four `target-size` items in EN-07; Coach tab clean at 320/390/1440 |

## P1

### EN-01 · P1 · S · In-app privacy statements are false in the private build
The AI coach is on in the private page (owner's yes, `docs/decisions.md:73`) and sends the log. The same build still says:

- `src/screens/Settings.tsx:341-343`: "External AI coach · Not connected. This version has none. Nothing is sent anywhere, and
  there is no switch that could turn one on by accident." Confirmed present in `dist-artifact/assets/Settings-*.js`.
- `Settings.tsx:369`: "It is not sent anywhere" (the in-Claude-app panel, so it is only ever shown where it is wrong).
- `Settings.tsx:288`: "makes no network requests with your training data". `:473` and `Onboarding.tsx:127`: "stays on this device".
- `Settings.tsx:435`: the Coach row says only "Rules coach on".

**Fix:** branch these on `IS_ARTIFACT`. Private build: "AI coach: when you tap Coach me or ask a question, your training
log is sent to Claude. Nothing is sent otherwise." Keep today's wording for the web build. Add one test per build mode.

## P2

### EN-02 · P2 · S · 3D goes black, then stays dim, after the phone drops the graphics context
Reproduced with `WEBGL_lose_context` on `#/lab/d/tech-scissor-sweep`, paused: after restore the canvas stayed black for
6 s; after a forced `invalidate()` it drew, with visibly darker athletes (the white gi turns grey). three.js restores its
own state, but nothing asks `Stage` for a frame, and the environment map made once at `src/engine/stage.ts:183-186` is a
render target that is not rebuilt. Android drops contexts when an app is backgrounded under memory pressure.
**Fix:** in `Stage`, listen for `webglcontextrestored` on the canvas: rebuild `scene.environment`, set
`key.shadow.map = null`, call `invalidate()`; remove the listener in `dispose`. (`src/engine` belongs to the animation
owner.) Add the lose/restore step to `scripts/qa/player.mjs`.

### EN-03 · P2 · S · The default screen draws 3D without pause, also behind the log sheet
Frames drawn over 3 s windows (software rendering, so the rate is simply the most this machine can do):

| Screen | Rate |
|---|---|
| Home, idle | 9.3 fps, playing |
| Home with the log sheet open | 9.3 fps, playing |
| Welcome (orbit) | 7.0 fps |
| Technique in Lab, paused | 0 once settled (budget met) |

The loop (`stage.ts:975-1029`) only stops when off screen; `Home.tsx:117` loops the idle for ever. On a real phone this is
continuous GPU work with 2048 px shadows while someone types a log: battery, heat, input lag. The "0 frames while paused"
budget does not cover it because the avatar counts as playing.
**Fix:** pause the Home avatar while a sheet is open; stop it after two or three loops (restart on touch), or cap idle
drawing at about 20 fps. The welcome orbit should also honour reduced motion (`Onboarding.tsx:116`, `orbit` ignores it).

### EN-04 · P2 · XS · A failed chunk on first run leaves a blank screen
`App.tsx:197` renders `Onboarding` under `Suspense` with no error boundary, and `main.tsx` has none. Aborting the
`Onboarding-*.js` request left `#root` with 0 children: black screen, no message, no retry. The private build loads over
the network, so this is reachable there. Related: with the `QuickLog-*.js` request aborted, tapping LOG showed no sheet and
no message.
**Fix:** wrap `<App />` (or at least the onboarding branch) in the existing `Boundary`; show the log sheet's error inside a sheet.

### EN-05 · P2 · XS · The coach conversation survives "Erase everything" and "Replace my data"
`src/screens/Coach.tsx:45` keeps turns in a module variable. `wipeAll` and replace-restore do not reload the page, so the old
answers (about the erased log) are still on screen and are sent again with the next question. From code; not run.
**Fix:** move `kept` to a tiny module or store and clear it from `forgetAllUndo()` (`backup.ts` already calls it on wipe and
replace). Same change: if the screen is left mid-answer, `kept` retains a question with no reply (`setTurns(turns)` at line 81
runs after unmount), so the next send has two user turns. Store the pair only once the reply arrives.

### EN-06 · P2 · S · A second restore or merge destroys the only copy of the original data
`src/data/backup.ts:356-370` keeps one safety copy: every restore deletes all older ones (line 363). Restore the wrong file,
then restore or merge another, and the data the phone held before the first restore is gone. "Undo the restore" only reaches
the wrong file. From code.
**Fix:** keep the newest three copies and list them under Settings > Your data; test "two restores, original still
recoverable".

## P3

### EN-07 · P3 · XS · The "four sub-44px targets" are not small (K4 is a checker artefact)
All four are 44 px or taller. axe reports `target-size` because at scroll position 0 each is partly under the sticky action
bar. Scrolling frees them, and keyboard focus is already handled (`app.css:488`, `scroll-padding-bottom: 72px`).

| Check | Element | Size | Partly covered by |
|---|---|---|---|
| `next@430` | `button.btn.sm` "Add a question" | 151×44 | "Build a game plan" |
| `position@768` | `summary` "What comes next" | 728×52 | "Hip escape (shrimp) in 3D" |
| `session@320` | `a.item` (4th, "Kneeling closed guard opening") | 288×61 | "Delete session" / "Edit session" |
| `session@768` | `.st-actions` buttons "Yes" and "Not yet" | 73×44, 78×44 | "Delete session" / "Edit session" |

**Fix:** no app change. In `screens.mjs`, call `scrollIntoView({block:'center'})` on each `target-size` node and re-run the
rule before reporting. Correct `known-limitations.md:8-9` and `status.md` K4.

### EN-08 · P3 · XS · Two blind spots in the QA scripts
- `scripts/qa/screens.mjs:13` defines `coach:` twice (`#/coach`, then `#/progress/coach`). The second wins, so the **Coach tab
  is never audited**. Rename the second. (Audited here by hand: clean.)
- `scripts/qa/lib.mjs:16` `TABLES` lacks `daysOff`, so `dump()` based checks (integrity, import fuzz, failure) cannot see
  days off being lost.

### EN-09 · P3 · S · First download: 526 KB against 480 (K5)
Measured, service worker blocked: 468 KB until the welcome text, plus 58 KB of fonts afterwards. Largest: three.js 211
(`stage-*.js` 141 and `idle-*.js` 70, which is mostly three.js despite its name), app entry 122, five fonts about 101.

| Cut | Saves | How |
|---|---|---|
| Goals out of the coach module | ~22 KB | `Onboarding.tsx:7` needs only `GOALS`, `goalLabel` but pulls `coach.ts`, `rulesets`, `youth`. Move them to `logic/goals.ts` |
| One font weight fewer | ~21 KB each | 9 weights ship (`src/styles/fonts.ts`); merge e.g. Barlow 500/600 (designer's call) |
| Player study features out of `StageView` | ~13 KB | split `DemoPlayer` from `StageView` so the welcome does not load `studyNotes`, `problems`, `analytics` |

All three give about 470 KB. The first two give about 483. If not worth it, raise the budget and say why: this is paid
once. Do not try to trim three.js. Note that the service worker then precaches about 1 MB compressed for offline use, which
the budget does not count.

### EN-10 · P3 · XS · Coach screen edges
No Stop button or time limit while "Reading your log…" (only leaving aborts). `Coach.tsx:49-50` uses `useSessions()`, which is
`[]` until read, so "Coach me" can be tapped with an empty log; use `useStoredSessions` and show the skeleton. The line at
`Coach.tsx:96` could say what is included (your "went well / struggled / next time" text, hurt and sick days) and left out.

### EN-11 · P3 · S · Stale documents
- `known-limitations.md:73-74` "External AI coach is not wired… no network request is ever made" contradicts lines 5-6 (K6).
- `architecture.md:61, 267, 274`: schema 1, ten tables, "no migration code yet" (it is 3, thirteen tables, migrations exist);
  `:124` old tab names; routes table lacks `/coach`, `/train/wrong`, `/train/next`, `/learn/positions`, `/game/mine`;
  `:310-333` 348 tests in 15 files (1,073 in 63); `:357` rules coach "instead of an LLM".
- `README.md` opening ("no server… Everything you enter stays in the browser") and its private-page section omit the AI coach.
- `feature-registry.md:39, 196-197, 298` and `product-requirements.md:125`: five old tabs, AI coach "Not built".
- In `architecture.md`, cut test counts and per-run results; point to `testing-report.md` so they cannot rot again.

### EN-12 · P3 · XS · Engine test page ships in the web build
`vite.config.ts:70` builds `lab.html`; `lab-*.js` (14 KB) is precached although `lab.html` is excluded, so it is useless
offline. Drop the input from the production build (the dev server still serves it).

### EN-13 · P3 · XS · Dead code safe to remove (no size gain; tree-shaken)
Only their own definition exists: `useReviews` (`db.ts:165`), `profileOf` (`backup.ts:423`), `ICalendar`, `ISteps`, `ISpeed`
(`ui/icons.tsx`), `ILink`, `IRight`, `IDownArrow` (`gameplan/icons.tsx`), `MANNEQUIN_TONES`, `renamePlan`, `nodeBox`,
`boxesOverlap`, and in engine files `HIGHLIGHT_PARTS`, `clonePose`, `IDENTITY_NAMES`. Also `buildCoachContext`
(`coach.ts:1229` on), replaced by `coachBrief.ts` and used only by its tests: remove both so there is one definition of what
may be sent.

## Privacy: what the AI coach is sent

Read of `coachBrief.ts`, `Coach.tsx` and the log form:

| Sent | Not sent |
|---|---|
| belt and stripes, weekly target, competes, gear, goals (fixed list) | name, academy, instructor |
| per session (newest 30): date, type, gi, length, rounds, ratings, technique names and outcomes, positions, problems | session notes, tags |
| **free text** "went well", "struggled", "next time" (160 characters each) | tournament names, matches, game plans, notes and questions, custom demos |
| days off with reason, including hurt and sick | height, build, sex |

This matches the file's own comment and the "What the coach is sent" fold. There are no user-named techniques; an unknown
id is sent as "a technique not in the library". "Use from your notes" copies note text into "next time" only on a tap.
The free-text fields can name training partners, which the visible text lets the user check. No other network call exists
in `src`; the web build has a strict CSP. "Erase everything" leaves the `rollforge-motion` cache, whose keys hold body sex,
height and build: clear it too (XS).

## State, persistence and dependencies

- Migrations 1→3 are additive and tested from a version 1 database (`schema2.test.ts`) and for old backup files.
- Adding a table means editing `db.version`, `TABLES`, `RULES`, `MIGRATIONS`, `DATA_ROWS` and `lib.mjs` (missed, EN-08).
- Deleting a session keeps its effect on review scheduling (by design, `actions.ts`); say so if users ask.
- **`PLANNER_VERSION` is manual** (`clipStore.ts:8`): the cache key hashes the demo keys, not the planner code. The current
  animation repair must raise it if it touches `motion.ts`, `hands.ts` or anything they use, or phones keep old movements.
- The audit advisories are `glob`/`minimatch` under `vite-plugin-pwa`. The offered fix is a major **downgrade**. Leave it.

## Other section 12 items

- **Sign-in and permissions:** none exist, by design.
- **Input validation:** backup restore checks every row before one transaction; no gap found.
- **Error handling:** writes report failure (`useSave` plus a net for unhandled storage errors) and screens have a boundary.
  The gaps are EN-02 and EN-04.
- **Network:** no request carries data except the coach (EN-01 is about the wording).
- **Duplication:** small only: date keys (`Home.tsx:101` can use `isoDate` from `logic/dates.ts`), `plural` three times,
  `m:ss` formatting three times. Tidy when those files are next edited (P3, XS); not a release item.
- **Existing data:** none of the fixes above changes a table shape, so no migration is needed.

## Not tested

A phone; install, update and offline behaviour; the live AI coach and the private page at runtime; full storage and two
open tabs in a browser (read in code and unit tests only); axe with 3D on; timing budgets on an idle machine.

## Not worth doing

Framework, router or state-library changes; splitting `coach.ts` or `stage.ts` for line count; a react-three-fiber port;
new dependencies for error boundaries or dead-code checks; stopping the idle `requestAnimationFrame` loop in `Stage`;
trimming Dexie or React from the 122 KB entry.
