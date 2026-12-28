---
name: rollforge-quality-director
description: Quality, release and review procedure for ROLLFORGE. Use before and after any change to the app (3D movements, athletes, screens, data, curriculum, coach), when asked to audit, test, review, polish or release it, and when something "looks wrong" on a phone.
---

# ROLLFORGE quality director

The owner should never be the one who finds a fault that a check or a careful look could have found.
Read `CLAUDE.md` first (hard rules, map, conventions). This file says how to judge the work, how to test it and when it may ship.

## Vision in four lines

1. A training companion for one real person on an Android phone, one-handed, between rounds, offline.
2. Movements that a coach would accept: bodies have weight, never pass through each other, and grips stay where they are.
3. Honest: drafts are called drafts, every number shows its sample size, rank is never awarded.
4. Calm and precise look ("Forge Line"): obsidian, hairlines, condensed type, one red for action. No gradients, cards in cards, emoji.

## Which suite after which change

`npm run dev` must be running for the browser suites. Every suite is `node scripts/quality.mjs <name>` or the npm script.

| Changed | Run | Then look at |
|---|---|---|
| anything | `npm run qa:quick` | the screen you changed at 390 × 844 |
| `src/engine`, `src/demos` | `npm run qa:motion` | `node scripts/qa/motion-views.mjs <id> --every 0.4` (8 views) |
| styles, screens, `src/ui` | `npm run qa:visual` and `npm run qa:mobile` | the pictures in `qa-out/screens` |
| `src/data`, backup, imports | `npm run qa:data` | the import and restore messages |
| lists, charts, 3D player | `npm run qa:perf` (nothing else running) | the budgets below |
| records, curriculum | `npm run qa:curriculum` | the changed records on a phone |
| before showing the owner | `npm run qa:release` | everything above |

Passing is needed, never enough. The first ghost-leg fault passed "0 errors" because nothing compared the two bodies: when a person
sees a fault the checks missed, **extend the check first**, watch it fail, then fix the fault.

## Movements

- Author intentions, not angles: hips, hands, feet, elbow and knee places. `src/engine/motion.ts` plans the whole clip around the
  other body. Do not patch a collision with an extra key before asking what a real athlete would do there.
- A place on a body (`opp:`, `self:`) fits any partner; a place on the mat only fits the size it was written for.
- Contacts the technique depends on go in `src/demos/holds.ts` (choke on the neck, chest on chest). No overlap does not mean contact.
- `npm run check:demos -- <id> --bodies` must have 0 errors on all pairs in `src/demos/bodies.ts`. A tiny change can flip a limb to
  the other side for one body size only.
- Look at every change from all 8 views and at quarter speed. Ask: does the weight move before the limb? Is a hand really gripping?
  Does the cue describe what is on screen? Which camera shows the point of this step?
- Changing the planner's output: raise `PLANNER_VERSION` in `src/engine/clipStore.ts`, or phones keep the old movement.
- Not allowed: raising a limit, adding an exemption or shortening a hold to get a pass without a reason written next to it.

## Content

- Status only moves up with evidence: Draft → Research checked (sources listed) → Animation checked (all suites and a second person's
  look) → Instructor review required → Instructor verified. **Only a real, qualified instructor's review sets the last one.**
- Every requirement says where it comes from (official, legality, suggested, academy, personal). Suggested items never read as rules.
- Children: every youth belt is treated as the youngest age it covers. `src/logic/youth.ts` decides what may be suggested; barred
  moves, throws and guard pulls are never suggested unless the plan for that belt lists them. Tests walk all belts and techniques.
- Technique and curriculum ids are permanent. Moved study items go through `withMovedMarks`.

## Data

- Never test on real data. Browser suites use a fresh profile with made-up sessions (`scripts/qa/seed.mjs`).
- A failed save says so and keeps what was typed. A restore checks the whole file before it touches anything and keeps a copy.
- A change to a table needs a Dexie version, an upgrade, a test that opens the old shape, and a backup test.

## Budgets (4× CPU slow-down, 1,000 sessions)

First visit on slow 4G 3.0 s · returning 1.0 s · first download 480 KB · journal opens 500 ms · search key 100 ms · longest task 200 ms ·
3,000 elements · posing two athletes 1 ms per frame · 0 frames while paused or off screen · 2 MB kept after 10 more player visits.

## Faults that have happened (look for these first)

| Fault | Cause | Guard |
|---|---|---|
| Leg went through the partner | keys blended straight, no body-to-body check | `motion.ts`, `motionCheck.ts` |
| Forearms crossed through arms | check looked at depth, not at crossing | `through` check |
| Choke sat on top of the head for a tall athlete | nothing said the arm must be on the neck | `holds.ts`, body pairs |
| Half-planned movement shown while loading | player fell back to the blend | `scripts/qa/player.mjs` |
| Hand spun round in two frames | sign flip when smoothing a rotation near a half turn | `spin` check |
| Sleeve wrung like a towel | forearm twist unwrapped without a limit | `WOUND` in `hands.ts`, close-up pictures |
| Hand "held" a sleeve with its back | check asked only whether any part touched | `back` check |
| Hand hopped in the middle of a hold | two slightly different targets for one grip | one constant per grip in the demo |
| "Every technique in 3D" claimed | text written by hand | counts are computed, tested |
| Dictation logged "couldn't finish" as success | parser defaulted to success | `voiceParse.sentences.test.ts` |
| Throws suggested to children | gate only looked at submissions | `coach.test.ts` |
| Double tap counted a session twice | evidence was not idempotent | `actions.test.ts` |
| Journal took 2.6 s with 1,000 sessions | whole list drawn | `perf.mjs` |
| Full journal greeted as empty while loading | loading looked like empty | `training.mjs` |
| A limb passed through the upper chest "like a ghost" | no body shape between the chest and the neck: nothing covered the shoulders | `shoulders` in `collide.ts`, `pierce` check |
| A lock looked wrong while every check passed | checks asked for contact with a limb, never with the named place in the technique | holds on `self:` / `opp:` places in `holds.ts` |
| Figure-four drawn with the arm over instead of under | nothing said which side of the arm it goes | `under` on the arm, `order` check |
| Both hooks rested on the belly, toes together | nothing said where a hooking foot goes | `hooks` in `holds.ts`: foot and toes inside the thigh, knee at the hip |
| Sweep did not read: partner folded over the shin, a leg stuck up in the air, camera behind a head | checks passed; nobody asked whether the step showed what its cue said | mat holds on the bottom shin and top foot; look at every step from its own camera |

Anything new: add a row, and a test that fails without the fix.

## Review passes before a release

1. **Function:** every control on every screen, each user journey, refresh, Back, offline, restore.
2. **Look and movement:** 320 to 1440 px, portrait and landscape, large text, reduced motion, all movements from 8 views, budgets.
3. **Release candidate:** a fresh reviewer who built none of it, on the production build, told to find reasons not to ship.

Whoever built something is never its only reviewer. Fix what a pass finds and repeat that pass.

## Release class

| Class | Needs |
|---|---|
| Not ready | any open critical fault, a core flow untested, or a way to lose data |
| Internal testing | core flows pass; known major faults written down |
| Private beta | all suites pass, three passes done, tried on a real phone |
| Public beta | instructor has reviewed what is shown as instruction; privacy text; support route |
| Production ready | beta feedback handled, several real devices, no open major faults |

Emulated phones do not count as real phones. State plainly what was not tested.

## Shipping (each needs the owner's explicit yes, every time)

Pushing the branch · updating the private page · anything public, paid, sent to others or scheduled. Local commits are fine.
Private page: `npm run build:artifact`, then send all of `dist-artifact/`. Then open it and check the version at the bottom of Settings.

## After the work

Update `docs/testing-report.md` (what ran, result, what was not tested), `docs/known-limitations.md`, `docs/decisions.md` (why, not what).
