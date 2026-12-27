# ROLLFORGE licences

Facts in this file were read on 27 December 2026 from `package.json`, from each package's own
`node_modules/<name>/package.json` (`version` and `license` fields) and from the `LICENSE` file inside each
`@fontsource` package. Nothing here is assumed from memory.

This is a record of what the files say. It is not legal advice.

## 1. Summary

| Question | Answer |
|---|---|
| Any paid or subscription dependency? | No. All 19 direct packages are free, open-source packages from the public npm registry |
| Any strong copyleft (GPL, AGPL, LGPL) anywhere in `node_modules`? | No. None found among 385 installed packages |
| Any weak copyleft? | Yes, in two places, neither affecting the app's own code. (1) The three typefaces are under the SIL Open Font License 1.1, which applies to the fonts themselves. (2) `lightningcss`, a build-time dependency of Vite, is MPL-2.0; it is not shipped in the app |
| Any third-party images, 3D models, video or audio bundled? | No. See section 5 |

## 2. Runtime dependencies (`dependencies`)

These are shipped in the built app.

| Package | Range in `package.json` | Installed version | Licence | Used for |
|---|---|---|---|---|
| `@fontsource/barlow` | ^6.0.0 | 6.0.0 | OFL-1.1 | Body text (weights 400, 500, 600; latin subset) |
| `@fontsource/barlow-condensed` | ^6.0.0 | 6.0.0 | OFL-1.1 | Labels and condensed text (weights 500, 600, 700; latin subset) |
| `@fontsource/big-shoulders-display` | ^6.0.0 | 6.0.0 | OFL-1.1 | Display headings and numerals (weights 700, 800, 900; latin subset) |
| `dexie` | ^4.4.7 | 4.4.7 | Apache-2.0 | IndexedDB wrapper |
| `react` | ^19.3.1 | 19.3.1 | MIT | UI |
| `react-dom` | ^19.3.1 | 19.3.1 | MIT | UI |
| `three` | ^0.188.0 | 0.188.0 | MIT | 3D rendering (core, plus `OrbitControls` and `RoomEnvironment` from the package's examples) |
| `zustand` | ^5.1.1 | 5.1.1 | MIT | Small UI state store |

## 3. Development dependencies (`devDependencies`)

These are used to build and test. They are not shipped, with one exception noted below the table.

| Package | Range in `package.json` | Installed version | Licence | Used for |
|---|---|---|---|---|
| `@types/node` | ^26.6.12 | 26.6.12 | MIT | Type definitions |
| `@types/react` | ^19.3.4 | 19.3.4 | MIT | Type definitions |
| `@types/react-dom` | ^19.3.0 | 19.3.0 | MIT | Type definitions |
| `@types/three` | ^0.188.0 | 0.188.0 | MIT | Type definitions |
| `@vitejs/plugin-react` | ^6.4.0 | 6.4.0 | MIT | React support in Vite |
| `fake-indexeddb` | ^6.2.9 | 6.2.9 | Apache-2.0 | IndexedDB in unit tests |
| `tsx` | ^4.23.16 | 4.23.16 | MIT | Running TypeScript scripts |
| `typescript` | ^7.1.2 | 7.1.2 | Apache-2.0 | Type-checking |
| `vite` | ^8.4.6 | 8.4.6 | MIT | Dev server and build |
| `vite-plugin-pwa` | ^2.0.0 | 2.0.0 | MIT | Manifest and service worker generation |
| `vitest` | ^5.1.2 | 5.1.2 | MIT | Unit tests |

Exception: `vite-plugin-pwa` generates the service worker with Workbox, and the Workbox runtime ends up in `dist/`
(`workbox-*.js`). The installed Workbox packages (`workbox-build`, `workbox-core`, `workbox-precaching`, `workbox-routing`,
`workbox-window`, all 7.4.1) are MIT.

## 4. Typefaces

Each `@fontsource` package's `package.json` says `OFL-1.1`, and each package's `LICENSE` file confirms it:

| Package | First lines of its `LICENSE` file |
|---|---|
| `@fontsource/barlow` | "Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)" / "This Font Software is licensed under the SIL Open Font License, Version 1.1." |
| `@fontsource/barlow-condensed` | "Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)" / "This Font Software is licensed under the SIL Open Font License, Version 1.1." |
| `@fontsource/big-shoulders-display` | "Copyright 2019 The Big Shoulders Project Authors (https://github.com/xotypeco/big_shoulders)" / "This Font Software is licensed under the SIL Open Font License, Version 1.1." |

So all three typefaces are under the SIL Open Font License, Version 1.1.

- The fonts are self-hosted: `src/styles/fonts.ts` imports nine latin-subset CSS files, and the build emits nine `woff2` files.
  No font is fetched from a CDN.
- The OFL allows bundling and redistribution with software. Its conditions apply to the fonts: they may not be sold on their
  own, and a modified font must stay under the OFL. The app does not modify the fonts.
- The three OFL licence texts ship with the app: `public/licenses/OFL-barlow.txt`, `OFL-barlow-condensed.txt` and
  `OFL-big-shoulders-display.txt`. Each is byte-identical to the `LICENSE` file of its `@fontsource` package (compared with
  `cmp` for this document). Vite copies `public/` into the build, and the three files are present in `dist/licenses/`.
- The files are served at `licenses/<name>.txt` beside the app, are in the service worker's precache list (so they are
  available offline), and are linked from Settings → About → Open source used.

## 5. Original material and bundled assets

| Asset | Origin | How checked |
|---|---|---|
| Athlete bodies, gi, belt, hair | Generated in code from a signed distance field (`src/engine/bodySdf.ts`, `mesher.ts`). No model file is loaded | No `.glb`, `.gltf`, `.fbx` or `.obj` import anywhere under `src/` |
| Environments (six rooms) | Geometry and canvas-drawn textures in `src/engine/environments.ts` | No image import anywhere under `src/` |
| Animations | Hand-authored pose data in `src/demos/` | Read |
| UI icons and logo | Inline SVG written in `src/ui/icons.tsx`, `src/screens/compete/shared.tsx`, `src/screens/gameplan/icons.tsx` | Read |
| `public/favicon.svg` | Hand-written SVG of the logo mark (three paths) | Read |
| `public/icons/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png` | PNG renderings of the same logo mark | Rendered by `scripts/make-icons.mjs` from `scripts/icon-any.svg` (192, 512 and the 180 px Apple icon) and `scripts/icon-maskable.svg` (maskable 512). The script screenshots each SVG in headless Chromium. Both SVGs are hand-written paths of the same mark. `icon-512.png` was opened and shows the mark from `favicon.svg`. The script was not re-run for this document |
| Timer sounds | Synthesised at run time with the Web Audio API (`src/screens/compete/audio.ts`). No audio file | No `.mp3`, `.wav` or `.ogg` import anywhere under `src/` |
| Video | None | No `<video>` element and no video import anywhere under `src/` |

`public/` contains only `favicon.svg`, the four PNG icons and the three licence texts in `public/licenses/`. A text search of `src/`, `index.html` and `lab.html` for
references to `png`, `jpg`, `gif`, `webp`, `glb`, `gltf`, `fbx`, `obj`, `mp4`, `webm`, `mp3`, `wav`, `ogg`, `woff` and `woff2`
files found one hit: the `apple-touch-icon.png` link in `index.html`.

No proprietary assets, private APIs, source code or paid instructional content from other products are present in the
repository as far as the files show. Technique text was written by the development team and cites no source
(see `docs/technique-database.md`).

Rule data in `src/data/rulesets.json` paraphrases published competition rules and records the source URL and edition for each
ruleset. It was compiled in `docs/research/`; the wording was not compared against the original documents for this file.

## 6. Transitive packages

A scan of every `package.json` under `node_modules` found 385 packages:

| Licence | Packages |
|---|---|
| MIT | 334 |
| ISC | 13 |
| Apache-2.0 | 12 |
| BlueOak-1.0.0 | 9 |
| BSD-3-Clause | 5 |
| BSD-2-Clause | 4 |
| MPL-2.0 | 3 |
| OFL-1.1 | 3 |
| CC-BY-4.0 | 1 |
| MIT OR CC0-1.0 | 1 |

The ones that are not plain permissive software licences:

| Package | Licence | Role | Shipped in the app? |
|---|---|---|---|
| `lightningcss` 1.33.0 and its two platform binaries | MPL-2.0 | CSS processing; a dependency of Vite | No |
| `caniuse-lite` 1.0.30001835 | CC-BY-4.0 | Browser-support data used by build tools | No |
| The three `@fontsource` packages | OFL-1.1 | Typefaces | Yes (see section 4) |

## 7. Keeping this file current

Re-check when `package.json` changes:

```
npm ls --all --json
```

and read `version` and `license` in `node_modules/<name>/package.json` for every direct package. Update the tables above and
the open-source list on the About screen (`/settings/about`), which points readers to this file.
