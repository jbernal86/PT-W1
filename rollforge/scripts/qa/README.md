# Feature QA scripts

Playwright scripts used to test each feature area in a headless browser. They are kept as evidence and for re-running;
they are not part of `npm run check`.

| Folder / file | Target | Needs |
|---|---|---|
| `../qa-flow.mjs` | Core flows in the real app (definition of done) | `npm run dev` |
| `../qa-offline.mjs` | Offline, persistence, backup round trip | `npm run build && npm run preview` |
| `../qa-platform.mjs` | Back and sheets, unsaved typing, two tabs, dates, restore and undo, storage failure, 320/360 px, landscape (env `ONLY`, `SHOTS`) | `npm run dev` or preview; run with `npx tsx` |
| `integrity.mjs`, `import-fuzz.mjs`, `failure.mjs`, `network.mjs` | Stored data after edits, interrupted saves, two tabs and restores; hostile backup files; failing storage; outgoing requests | `npm run dev` or preview; run with `npx tsx`. Offline and the content security policy are checked only on a built app |
| `sw-update.mjs` | Accepting an update in one tab keeps the other tab's typing | `npm run build` (env `DIST`); run with `npx tsx` |
| `personas.mjs` | Ten synthetic people (new white belt to nine years of history) read their screens and log a session; checks that suggestions, study plan and progress fit each (args: letters, env `SAY=1` prints what they read) | `npm run dev` or preview; run with `npx tsx` |
| `walkthrough.mjs` | Screenshots of every main screen (env `W`, `H`, `TAG`) | `npm run dev` |
| `screens.mjs` | Every main screen at every width: overflow, targets, names, axe; and behaviour that broke before (`--only-behaviour`) | `npm run dev` or preview; run with `npx tsx` |
| `player.mjs` | The 3D player: planning, frame steps, keys beside a list, label overlap (software WebGL, slow) | `npm run dev`; run with `npx tsx` |
| `training.mjs` | Onboarding, log sheet, journal, review, quiz, My Game, youth rules, loading (env `ONLY`, `SHOTS`) | `npm run dev` or preview; run with `npx tsx` |
| `compete/` | Competition mode: `flow.mjs`, `timer.mjs`, `views.mjs`, `realapp.mjs` | `npm run dev` (uses `/dev/compete.html`) |
| `editor/` | Pose editor: `desktop.mjs`, `mobile.mjs`, `extra.mjs` | `npm run dev` (uses `/dev/editor.html`) |
| `gameplan/` | Game plans: `desktop.mjs`, `mobile.mjs`, `big.mjs`, `play.mjs`, `shell.mjs` | `npm run dev` (uses `/dev/gameplan.html`) |

Output goes to `$QA_OUT` (default `qa-out/`, git-ignored). Create the sub-folders the scripts write to first, for example
`mkdir -p qa-out/compete/shots qa-out/editor/shots qa-out/gameplan/shots qa-out/app`.

The folder scripts were written in a scratch directory during the build and moved here afterwards; only their output
paths were changed. The pass counts in `docs/testing-report.md` section 5 come from the original runs, not from a re-run
at this location.

Playwright and Chromium are expected at `/opt/node-tools/node_modules/playwright` (the build environment). On another
machine, install Playwright and change the `createRequire` line at the top of each script.
