# Progress log

Newest first. Dates are the build dates. "Verified" means a test or an inspected screenshot exists; see `docs/testing-report.md`.

## Study screens for brief 3 — 28 December 2026

- What went wrong, Before class, one focus on Home, after-class questions on recent entries.
- Journal "next time", links, notes, questions, bookmarks at an exact moment of a movement, review collections.
- Position explorer, My game, plan purposes, study guidance per level with your own items and set-aside ones.
- Quiz kinds for positions, reactions, grips and mistakes; grip guide, related techniques, comparison on a record.
- A backup line that can be put off. Verified as in `docs/testing-report.md` section 11; not on a phone, not by an instructor.

## Movement realism — 28 December 2026

- A `pierce` check (a limb into the partner and out the other side) and a `shoulders` body shape, which was missing.
- Contacts can name a place (`self:wristL`, `opp:bicepL`); a locked arm says which arm it goes `under`.
- Standing collar tie, rear naked choke, Americana (a real figure-four) and parts of the scissor sweep written again.
- A clip-planning queue fault, a 28 px "Open the library" link, and two cues that contradicted their records fixed.
- `PLANNER_VERSION` 6. All demos have 0 errors on all body pairs; many warnings and several visual faults remain
  (`docs/testing-report.md`, section 8). Not reviewed by an instructor.

## Build 2 — 27 December 2026 · avatars and layout

Asked for by the owner after using build 1 on a phone: better-looking athletes, and a better layout and setup throughout.

### Athletes — done, verified by rendered contact sheets (headless only)
- Faces: sculpted head (jaw, cheekbones, brow, nose, lips, ears) with eyes, brows, lips and facial hair drawn in the
  shader so they stay crisp at low quality. Seven hair styles with real geometry, seven hair colours, stubble or beard.
- Seven natural skin tones; graphite and titanium remain as stylised finishes.
- Hands with four fingers and a thumb at finer mesh resolution; slimmer gi with stitched lapel, cuffs, skirt vents and a
  tied belt; no-gi kit with a crew neck, waistband and side piping; matte cloth, warmer skin, darker creases.
- Lighting: key, cool fill and a camera-relative rim so figures separate from the dark scene; soft contact shadows;
  neutral tone mapping so colours match the swatches.
- New defaults: you in a white gi, your partner in a blue gi with a different skin tone and hair. A stored profile that
  still had the old grey default is upgraded on read (`upgradeLook`); a look the user customised is never changed.

### Layout and UX — done, verified at 390×844, 360×640 and 1280×800
- Shell: compact page headers, one filled primary per screen, panels without borders, flat lists, docked toasts, clear
  active tab, skeleton loading, scroll position restored on back.
- Home: rank, week against target and one next action on the first screen. Library: one filter row, a rail of the
  techniques that have 3D, results grouped by position. Technique page: player first, collapsible sections, sticky
  Add to my game / Log bar. Study plan: belt and stripe picker with a "You" marker. 3D Lab: the player fits the screen.
- Setup: every step fits a phone with a fixed Back / Continue bar, skip on optional steps, and a "You're set" screen.
- Settings: grouped index with current values and backup status; new Training page; Your data leads with export, shows
  counts, previews a restore before replacing and puts erase behind a second step.
- Log sheet ordered by how often fields change, with a reviewable "Fill from notes" proposal. Journal by month with
  search. Review one card at a time. Quiz with an honest self-study result. Progress leads with consistency, strong and
  needs-work, each with its sample size. Coach disclaimer is a one-line notice that expands.

## Build 1 — 27 December 2026

### Phase 1 · Research and foundations — done
- Competitive analysis of FlowRoll, Submeta, Grapplers Guide, BJJ Fanatics, Jiu Jitsu X, BJJ Mental Models, BeltChecker,
  Marune, BJJ Buddy, Kurobi 3D and others, with verified and inferred claims separated (`docs/research/competitive-analysis.md`).
- Rules and graduation research against official sources, with per-ruleset verification flags
  (`docs/research/rules-and-curriculum.md`, `docs/research/rulesets.json`).
- Stack chosen: Vite + React + TypeScript + three.js used directly, Dexie (IndexedDB), installable PWA. No backend.
- Three visual concepts drawn and scored; "Forge Line" selected (`docs/design/concepts.html`, `docs/design-system.md`).

### Phase 2 · 3D proof of concept — done
- Original procedural athletes: a signed-distance body turned into a skinned mesh in a worker, 31 bones, gi and no-gi,
  belts with stripes, hair options, male and female proportions, three builds, adjustable height.
- Paired-athlete animation engine: authored keyframes of intentions, two-bone IK with poles, hands and feet anchored to the
  mat, to the athlete's own body or to the partner (grips and hooks), reach and forearm-twist limits, mirroring,
  blending, variable speed.
- Six environments and three graphics tiers with an automatic setting.
- Five foundation positions and five technique demonstrations, each with steps, cues, grip labels and contact markers.
- A validator that solves every frame and reports unreachable targets and limbs through the mat.

### Phase 3 · Functional app — done
- Onboarding (name, rank, training habits, athlete), bottom navigation HOME / LEARN / 3D LAB / TRAIN / PROGRESS,
  LOG reachable from every screen.
- Local database with backup export, restore (replace or merge) and erase.
- Journal with a quick-log sheet that remembers your defaults, plus "fill from notes" parsing of typed or dictated text.
- Settings for profile, athletes, graphics, data, coach and about.

### Phase 4 · Content — done, all draft
- 96 technique records across 11 categories with steps, details, common mistakes, safety notes, grips, reactions, drills
  and links. None is instructor reviewed and each says so.
- 26-stage study plan (adult white to black, youth belts) with every item labelled by origin.

### Phase 5 · Intelligence — done
- Proficiency states, spaced repetition with four grades, review queue, quiz.
- Analytics with sample sizes: weekly volume, technique states, category coverage, position exposure, strengths and weaknesses.
- Rules-based coach: 10 documented rules, each suggestion showing its rule, evidence and confidence.

### Phase 6 · Advanced features — see `docs/feature-registry.md` for the status of each
- Game plan tree editor and "What happens next?" mode.
- Competition mode: tournaments, rulesets, match records, scoring simulator, round timer.
- Pose and technique editor.
- Optional dictation (off by default).

### Phase 7 · QA — see `docs/testing-report.md`
- Automated unit tests, demo validation, contrast check, production build.
- Scripted walkthroughs at phone and laptop sizes with screenshots reviewed.
- Offline, persistence and backup round trip tested against the production build.

## Decisions worth remembering

| Decision | Why |
|---|---|
| Procedural athletes rather than downloaded models | Fully original, no asset licences, tiny download, customisable in code |
| three.js directly rather than a React wrapper | One render loop we control; fewer moving parts for skinned meshes and IK |
| Poses stored as intentions (targets and anchors), not bone angles | Grips stay attached when body sizes change; mirroring is trivial |
| Hash routing and relative asset paths | Runs from any folder or static host and offline |
| Rules engine for the coach | Explainable, private, works offline, cannot invent statistics |
| Everything draft until reviewed | Honest about accuracy; a review workflow can flip individual records later |
| Filled red controls use a darker red | White text on the brand red is 3.72:1; the fill red gives 4.59:1 |

## Not done

See `docs/known-limitations.md` and the "next" list in `docs/roadmap.md`.
