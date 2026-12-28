---
name: rollforge-animation-validator
description: ROLLFORGE ANIMATION VALIDATOR. Checks the 3D demonstrations for what a person would see wrong (joints, grips, contacts, bodies through each other or the mat, jerks, mirroring), makes contact sheets from many views, compares before and after, and records each demo's review status. Use after any change to src/demos or src/engine motion code, when a pose "looks wrong", when auditing animations, or before calling a demo good.
---

# ROLLFORGE animation validator

Passing numbers is needed and never enough. A demo has been looked at only when somebody looked at the pictures of every
step from several sides. Everything stays `draft`: no command here can make a demo instructor-verified.

All commands run in `rollforge/`. Picture commands need the dev server (`npm run dev`); they use the engine harness `/lab.html`.

## The commands

| Need | Command |
|---|---|
| Inventory of every technique record and demo, with status | `npx tsx scripts/technique-inventory.ts` writes `docs/technique-inventory.md` |
| Skeleton, joint limits, grips, contacts, collisions, mat, continuity, on the planned movement | `npm run check:demos -- <id part>` |
| The same on all body pairs | `npm run check:demos -- <id part> --bodies` (`--part 1/3` to split it) |
| Mirroring: the same movement with left and right swapped | `npm run check:demos -- <id part> --mirror` |
| Worst angle of every joint outside its range | `npx tsx scripts/anatomy-report.ts <id part>` |
| Speed, snaps, sliding (`--raw` compares with the unplanned pose) | `npx tsx scripts/motion-report.ts <id part>` |
| Contact sheets: eight views, both athletes' eyes, grip close-up | `node scripts/anim-sheets.mjs <id part> --out <dir> [--look nogi] [--mirror] [--per-view] [--size 384x673]` |
| Denser filmstrip of one stretch | `node scripts/qa/motion-views.mjs <id> --every 0.2 --from 2 --to 5` |
| Regression comparison | `npx tsx scripts/anim-regression.ts --save` before the change, without `--save` after |
| Skeleton, joint axes and angles, grip anchors, contacts, collisions, ground plane, labels, frame stepping, faults lit | `/lab.html`, the diagnostics layers |

## Procedure

1. `anim-regression.ts --save`, and `anim-sheets.mjs <id> --out <before dir>`.
2. Read the research for the technique (`docs/research/`). Write down, per step, what must be visible and true.
3. When a person reports a fault the checks missed, extend the check first and watch it fail on the bad pose
   (`src/engine/anatomy.test.ts`, `anatomyCheck.test.ts`, `motionCheck.test.ts`). Then fix the pose.
4. Fix shared causes (engine, a position that several demos start from) before single demos.
5. `check:demos` with `--bodies` and `--mirror`, then `anim-regression.ts`.
6. Look: every step, its start, middle and end, gi and no-gi, at phone size (384x673) and from the sides the player uses.
   Ask of each picture: whose arm is that; which way do palm, thumb and elbow point; could a person do this; is the point of
   the step visible. Never hide a fault with a camera.
7. Record what was seen in `scripts/animation-review.json` (date, views looked at, defects still open, corrections needed,
   research file), then rerun the inventory.
8. A demo that is still visibly or mechanically wrong gets `beingCorrected: '<one plain sentence>'` on its `TechniqueDemo`,
   so the app can say so instead of presenting it as a lesson. Remove it only after step 6 finds nothing.

## Limits of the checks

Bodies are capsules and the drawn surface is sampled: a finger through a sleeve or an ugly crease can pass. Ranges are one
adult's comfortable ranges, not this user's. Nothing here knows whether a technique is correct jiu-jitsu: that needs a
qualified instructor.
