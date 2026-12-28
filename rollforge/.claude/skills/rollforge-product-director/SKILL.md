---
name: rollforge-product-director
description: What ROLLFORGE is for, what its owner has said, what was already tried, and where every standard lives. Read at the start of any ROLLFORGE session, before planning a feature, redesign or research, and whenever the owner gives feedback or a mistake is found.
---

# ROLLFORGE product director

This file is the index. Each topic has one home; update that home and do not copy it here.
Judging, testing and shipping are in `rollforge-quality-director`. Movement work also follows
`rollforge-animation-validator`. Hard rules are in `CLAUDE.md`.

## Vision

One grappler, one Android phone, between classes. In under a minute they can see what to work on tonight, watch a movement
from the side that explains it, and write down what went wrong. It is honest about being a study aid: drilling builds the
skill, content is draft until a qualified instructor reviews it, and rank comes only from a real coach.

Order of importance: correct movements and honest words, then usefulness before and after class, then looks, then features.

## Before a session

1. Read `docs/owner-feedback.md`. An open item there outranks your own ideas.
2. Read `docs/progress.md` (newest first) and `docs/known-limitations.md`.
3. Read `docs/rejected-solutions.md` before proposing a fix or a redesign.
4. Check `git log` and the running app. Documents record what was true when written.

## Where each topic lives

| Topic | Home |
|---|---|
| Product vision, who it is for | this file, `docs/product-requirements.md` |
| User feedback (the owner's) | `docs/owner-feedback.md` |
| Practitioner feedback (public) | `docs/research/practitioner-research.md` |
| Competitor research | `docs/research/competitive-analysis.md` |
| BJJ research | `docs/research/technique-mechanics.md`, `docs/research/americana-from-mount.md`, `docs/technique-database.md` |
| Curriculum standards | `docs/research/rules-and-curriculum.md`, `src/data/curriculum.ts`, `src/data/studyNotes.ts` |
| Design system | `docs/design-system.md`, `docs/ui-guide.md`, `src/styles/app.css` |
| Technical architecture | `docs/architecture.md`, `docs/animation-architecture.md` |
| Animation standards, anatomy requirements | `rollforge-animation-validator`, `docs/animation-architecture.md` |
| Known defects | `docs/known-limitations.md`, `docs/testing-report.md` |
| Previous mistakes | the faults table in `rollforge-quality-director` |
| Rejected solutions | `docs/rejected-solutions.md` |
| Testing procedures, quality benchmarks | `rollforge-quality-director` (suites, budgets, release classes) |
| Decisions and why | `docs/decisions.md` |
| Development priorities, future opportunities | below |

## Quality benchmarks beyond the budgets

- On a phone the 3D scene gets about 55–70 % of the usable height while studying a movement.
- A session can be logged in under 30 seconds with nothing typed. Not yet timed with a person.
- Each step's own camera shows what its cue says. Look; do not assume.
- No control smaller than 44 px; one filled primary action per screen.

## Development priorities

1. Movements a coach would accept. Every technique animation is looked at from all views before it is called better.
2. A qualified instructor's review of the movements and study text. Nothing else can raise those statuses.
3. A test on the owner's real phone: touch, frame rate, heat, the on-screen keyboard.
4. A new name before any public release: an iOS app "RollForge: BJJ Journal & Coach" already exists
   (`docs/research/practitioner-research.md`). No trademark search has been done.
5. More movements for the techniques a beginner meets first, only at the standard of item 1.

## Future opportunities (evidence in the practitioner research; none is promised)

- Right-way and common-mistake playback beside each other, once a mistake can be animated truthfully.
- Logging a move that is not in the library (stored ids are permanent: design first).
- Short sessions with training partners and one instructor, watching them use it before and after class.

## Updating

When the owner corrects something or a fault gets past the checks, record it the same day: the words in
`docs/owner-feedback.md`, the fault and its guard in the faults table, a dead end in `docs/rejected-solutions.md`,
the reason for a choice in `docs/decisions.md`. Never write private details about the owner into these files.
