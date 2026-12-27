# Progress log

Newest first. Dates are the build dates. "Verified" means a test or an inspected screenshot exists; see `docs/testing-report.md`.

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
- 71 technique records across 11 categories with steps, details, common mistakes, safety notes, grips, reactions, drills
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
