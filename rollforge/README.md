# ROLLFORGE

A personal Brazilian Jiu-Jitsu training app: interactive 3D technique study with two original articulated athletes, a
belt-by-belt study plan, a technique encyclopedia, a fast training journal, spaced-repetition review, a transparent
rules-based coach, game-plan trees and competition tools.

It is a local-first web app. There is no account, no server and no analytics. Everything you enter stays in the browser on
your device until you export a backup file. The one exception is the AI coach in the private page inside the Claude app: when
you tap Coach me or ask it a question, a summary of your log is sent to Claude.

**Read this first:** every technique record and every 3D animation is a developer-written draft in the data. No qualified
instructor has reviewed any of it, and the app never awards or predicts belts or stripes. See `docs/known-limitations.md`.

## Run it on a Windows laptop

Needs [Node.js](https://nodejs.org) 22 or newer.

```
cd rollforge
npm install
npm run build
npm run preview
```

Open <http://localhost:4173> in Chrome or Edge. Use the install icon in the address bar to install it as an app; after the
first load it works with no connection.

For development with live reload use `npm run dev` and open <http://localhost:5173>.

## Put it on an Android phone without publishing anything

Browsers only allow install and offline use from `localhost` or HTTPS, so opening the laptop's address over home wifi
will not install. Without deploying anywhere, use Chrome's USB port forwarding:

1. On the phone: enable Developer options and USB debugging, then connect it to the laptop by USB.
2. On the laptop run `npm run preview`, open `chrome://inspect/#devices` in Chrome, click **Port forwarding**, add
   port `4173` → `localhost:4173`, tick **Enable port forwarding**.
3. On the phone open Chrome at `http://localhost:4173`, then menu → **Install app**.
4. Once installed and loaded, unplug. The app and your data stay on the phone and work offline.

This route has not been tested on a physical phone from the build environment. Your data on the phone and on the laptop are
separate; move it between them with Settings → Data → export and restore.

A private HTTPS host is the other route. That is a publishing decision and has deliberately not been done.

## Check it

```
npm run check        # type-check, unit tests, 3D demo validation, colour contrast
node scripts/qa-offline.mjs   # with `npm run preview` running: offline, persistence and backup round trip
```

## Where things are

- `docs/product-requirements.md` — what it is and the rules it keeps
- `docs/architecture.md` — how the code is organised
- `docs/design-system.md`, `docs/design/concepts.html` — visual identity and the three concepts considered
- `docs/feature-registry.md`, `docs/animation-registry.md`, `docs/technique-database.md` — what exists
- `docs/testing-report.md` — what was tested and how
- `docs/known-limitations.md` — what is not done or not verified
- `docs/research/` — competitive analysis and rules research with sources
- `CLAUDE.md` — working notes and conventions for future development sessions

## Inside the Claude app (private page)

`npm run build:artifact` makes a second build in `dist-artifact/` that runs as a private page inside the Claude app, which is
the quickest way to use ROLLFORGE on a phone. Differences from the normal build: no service worker (so it needs a connection
to load and cannot be installed to the home screen), dictation is hidden, and backup/export files go through the Claude app's
own save prompt. Data is kept in that app's storage on the device and can be cleared by the app, so export backups.
