# Feature QA scripts

Playwright scripts used to test each feature area in a headless browser. They are kept as evidence and for re-running;
they are not part of `npm run check`.

| Folder / file | Target | Needs |
|---|---|---|
| `../qa-flow.mjs` | Core flows in the real app (definition of done) | `npm run dev` |
| `../qa-offline.mjs` | Offline, persistence, backup round trip | `npm run build && npm run preview` |
| `walkthrough.mjs` | Screenshots of every main screen (env `W`, `H`, `TAG`) | `npm run dev` |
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
