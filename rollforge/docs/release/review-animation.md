# Animation review, 1 January 2027

Graphics, animation and anatomy pass over every 3D demo. No demo has been reviewed by a qualified instructor. "Pass" below
means the mechanical check found no error; it does not say the technique is taught correctly. Looked at means rendered in
headless Chromium with software WebGL and read by an AI agent; no person and no real phone.

Rule applied (owner): a demo is either good enough to show, or it is taken out of the app with no notice in its place.

## Verdicts

| Demo | Verdict | 11 body pairs |
|---|---|---|
| `pos-stance` | Shown, unchanged | 0 errors |
| `pos-closed-guard` | Shown, **fixed** | 0 errors, 0 warnings |
| `pos-side-control` | Shown, unchanged | 0 errors |
| `pos-mount` | Shown, unchanged | 0 errors, 0 warnings |
| `pos-back-control` | Shown, **rebuilt** | 0 errors, 1 warning |
| `tech-hip-escape` | Shown, unchanged | 0 errors |
| `tech-side-to-mount` | Shown, unchanged | 0 errors |
| `tech-americana-mount` | Shown, **improved** (weakest of those shown) | 0 errors |
| `tech-rnc` | **Removed** | errors on all 11 |
| `tech-scissor-sweep` | **Removed** | errors on 7 |

## Findings and fixes

**Back control was technically wrong, and every check passed it.** Both of the top athlete's arms went under the armpits; the
"over" arm's elbow was 17 cm below the shoulder it was meant to cross. That is not a seatbelt. Rebuilt: the right arm crosses
the right shoulder, the left goes under the left armpit, the hands close on the chest and the head sits on the over-arm side.
The defender's hands no longer pass through those arms (errors on six pairs before). New test in `demos.test.ts`: over arm
above the shoulder, under arm below the armpit, head on the over side, on all eleven pairs.

Sources for the shape: <https://evolve-mma.com/blog/a-beginners-guide-to-the-seat-belt-in-bjj/>,
<https://jitsuiq.com/positions/back/back-control.html>.

**Closed guard crossed the ankles in the air above the middle of the back.** They now cross at the small of the back and lie on
it (source: <https://jitsuiq.com/positions/guard/closed-guard.html>). One hand sinking into a forearm on one pair is gone. The
contacts (ankles at the back, ankles together, sleeve grip) are now in `holds.ts`.

**Americana.** On two very big athletes the threading arm went through the chest, the pinning forearm came off the head and
the hands sank into each other. Arm paths in `americanaKeys.ts` were refitted (same grips, same order, same timing). No errors
on any pair now, and the reference pair's worst pass into the chest went from 2.1 cm to 1.2 cm. Still open, all warnings: the
threading upper arm dents up to 8 cm into the partner's upper arm and shoulder, mostly under the attacker's chest; the thread
is hard to see from most views; the attacker's left foot stops a few centimetres above the mat at 1.8 s. The owner has
complained about this demo before. If it still does not satisfy, removing it is one line in `REMOVED_DEMOS`.

**Removed.** Rear naked choke: arms through the partner and through their own, choking arm off the neck. Scissor sweep: a shin
through the top player's hips while tipping them over (the "ghost" leg), hands spinning at up to 1800°/s. Neither was worth
showing and neither was repaired in this pass. The authored movements and their contacts stay in the source.

**Passing demos looked at again.** Stance, side control, mount, hip escape and side control to mount show nothing a viewer
would read as a body through a body. Side control to mount lifts the posting hand high at about 1.15 s and holds the crossing
foot well above the partner; both are visible but not anatomically impossible, and were left.

## How removal works

`src/demos/index.ts`: `REMOVED_DEMOS` (id and reason). `ALL_DEMOS`, `TECHNIQUE_DEMOS`, `demoById`, `demoForTechnique` and
`DEMO_TECHNIQUE_IDS` leave those out, so lists, counts, badges and links do too. `AUTHORED_DEMOS` holds everything.
`beingCorrected` and `withheld` are no longer set on any bundled demo.

## Engine tests

Three fixtures stopped proving anything or used a demo with faults of its own. No assertion was deleted and no limit raised.

- Lost contact: used the rear naked choke. Now uses side control to mount, asked to keep chest on chest to the end.
- Threading arm kept under: the Americana no longer goes wrong without `under`. Now a still pose built so that it does.
- Every hand out of both bodies: unchanged; it passes because the choke is no longer among the shown demos.

The demo test that asked for five technique demos in the app now asks for five authored, and that the app shows exactly the
ones not removed.

`PLANNER_VERSION` is unchanged: the planner was not touched, and clip ids already hash the keys.

## Not done here (files outside this pass)

1. **Apply the patch** `outside-demos.patch` (path in the hand-over): `LIBRARY_COUNTS.in3D` 8 → 7; `problemPlan` no longer
   returns removed demo ids; tests in `src/logic` that named the scissor sweep demo; `scripts/mirror.ts` now mirrors `opp:`
   places (without it `check:demos -- --mirror` reports false errors). Without the patch seven tests in `src/logic` fail.
2. Screens still carrying a notice: `ui/CorrectionNotice.tsx` ("Draft animation"; its other two texts no longer trigger),
   `screens/Lab.tsx` ("draft" line and "Draft animation" tag), `screens/TechniqueDetail.tsx` ("No 3D animation yet" on the
   pages of removed and unauthored techniques; "Draft content" line), `screens/study/BeforeClass.tsx` and
   `WhatWentWrong.tsx` ("No 3D animation yet", "Draft animations, …"), `logic/learning.ts` (mistake note).
3. A bookmark or link to a removed demo opens the Lab on another demo without saying so.
4. `scripts/qa/editor/extra.mjs` and `scripts/qa/screens.mjs` name the scissor sweep; not run.

## Contact sheets

Session scratchpad `b4/anim/`: `before/` (all nine demos as they were), `after/` (the five positions and the Americana).
These are temporary files.

## Second round: release review findings P1-1, P2-4, P2-5

**P1-1, Americana tap: fixed.** The free hand lies on the top player's right thigh for the whole lock, lifts and strikes it
twice (7.72 s and 8.24 s) and rests there while the lock comes undone. Three contacts in `holds.ts` enforce it and a test in
`americana.test.ts` counts the two strikes; both fail on the old keys.

**P2-4, Americana finish: better, and the lift still reads weakly.** The attacker's right elbow was 2 to 4 cm inside the mat
from 5.9 s to 8.9 s (the joint at mat height or below); it now rests on it. The slide is about 13 cm (was 10) and the lift
about 4 cm (was 3), inside the 10 to 20 cm and 3 to 8 cm in `docs/research/americana-from-mount.md`. The step cameras are
lower, so the attacker's head no longer covers the arms, and the grip rings that sat on both hands are gone from the slide
and lift steps. In the player's default view the pin, the figure-four grip and the slide can be followed. The threading arm
is only partly visible, and the elbow rise is a small movement that is easy to miss. Fading the attacker was tried and made
the lock arms faint, so it was not used.

**P2-5, knee slide: fixed.** The crossing shin rides on the partner's hips at the belt line, the foot stays low by the near
hip until the knee lands and then drags across (ankle height during the slide 26 to 33 cm on the reference pair, was 37 to
42 cm; 22 to 38 cm across body sizes). The right posting hand turns gradually instead
of flipping at 3.3 s. A contact in `holds.ts` and `side-to-mount.test.ts` fail on the old keys. No errors on any of the 11
pairs or mirrored.

**Elbow-knee mount escape: not added.** A first authoring pass of the record's six steps, on the reference pair only, gave
16 errors and 42 findings: both of the bottom player's legs have to travel past the top player's shins, and the hands
collide while framing. It was not looked at, is not in the source tree and is not linked to the technique, which keeps
showing its written steps. Making it would be a piece of work of its own. (Done in the third round, below.)

## Third round: elbow-knee mount escape added

`tech-mount-escape` is linked to `elbow-knee-mount-escape`. Seven steps over 19.8 s: frames and turn, bottom leg flat, hips
away, bottom knee out into half guard, frame on the other side, second knee out, closed guard. The record's fifth step is two
steps here, because from one camera either the second frame or the second knee was hidden. Keys are in
`src/demos/mountEscapeKeys.ts` (fitted by search, not angle by angle by hand), the demo in `mountEscape.ts`, its contacts in
`holds.ts` (frame on the hip, forearm on the knee, frame on the other hip, shins round the waist and hands on the chest at the
end). No engine change, so `PLANNER_VERSION` stays.

**Checks.** No errors on the 11 body pairs, and none authored mirrored. The movement check only warns when one leg goes
through another, which is how a fault got past it: the bottom player's left shin went into the top player's right thigh and
swapped sides at 15.4 to 15.8 s. Fixed, and `mountEscape.test.ts` now fails if a leg goes 5 cm or more into a leg of the
other athlete on any pair (it fails on 10 of 11 pairs with the old keys).

**Looked at.** Ten views over sixteen moments on the reference pair, and the player's default framing at 384 × 673 both in the
lab harness and in the running app (headless Chromium, software WebGL). No limb was seen passing through a body. A few moments
on two other pairs (both big, small on big) and in no-gi. Not looked at: the other body pairs, the mirrored view as a whole, a real phone.

**What reads well and what does not.** The frames, the forearm on the knee, the bottom knee coming out into half guard, the
second knee coming out behind and the ankles crossing can be followed. The turn to the second side is small (chest about 30
degrees, hips about 10), so that step reads mostly from which arm is framing. It is a draft: no instructor has reviewed it.

**Warnings that remain** (`check:demos -- mount-escape --bodies` lists them): the bottom player's hidden forearm turns at about
950 degrees a second at 14.1 s; a hip 96 degrees turned out (limit 100) and 7 degrees past its spread at 14.7 to 15.7 s; elbows
2 to 3 degrees past at 18 s; upper arms 5 to 6 cm into each other at 11.9 s; about 5 cm at the crossed ankles on two big
athletes. The mirrored authoring check also warns of the top player's forearm 5 cm into a thigh at 18.7 s; the app mirrors the
planned movement rather than the authored one, so that plan is not shown to anyone.

**For the owner of `src/logic`:** `mount-escape-logic.patch` raises `LIBRARY_COUNTS.in3D` to 8 and updates two expectations
(the mount escape is now what "mount, bottom" and the getting-mounted problem offer in 3D). Without it three tests fail.
