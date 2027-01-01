# ROLLFORGE animation registry

**All animations in this registry are hand-authored drafts. None has been reviewed by a qualified instructor.**
They were written by the development team from widely taught fundamentals. The checks cover mechanics only. They do not say
whether a technique is taught correctly.

Facts below were read from `src/demos/` and from `npm run check:demos` on 1 January 2027. Every record, with errors and
what was seen: `docs/technique-inventory.md` (generated).

**Rule since 1 January 2027 (owner):** a demo that is not good enough is taken out of the app, not labelled. The list and the
reason are `REMOVED_DEMOS` in `src/demos/index.ts`. A demo named there has no player, list entry, count or 3D tag, and the
app shows no notice for it; the movement stays in the source (`AUTHORED_DEMOS`) so that it can be repaired.

## 1. Demos

Duration is the time of the last key. "Paired" means both athletes are shown; "solo" means only athlete A.

### Shown in the app

| id | Name | Linked technique id | Kind | Solo / paired | Check (11 body pairs) |
|---|---|---|---|---|---|
| `pos-stance` | Standing — collar tie | – | position | paired | no errors; 1 warning on one pair |
| `pos-closed-guard` | Closed guard | `closed-guard-position` | position | gi only, paired | clean |
| `pos-side-control` | Side control | `side-control-position` | position | paired | no errors; warnings on 5 pairs |
| `pos-mount` | Mount | `mount-position` | position | paired | clean |
| `pos-back-control` | Back control | `back-control-position` | position | paired | no errors; 1 warning on one pair |
| `tech-hip-escape` | Hip escape (shrimp) | `hip-escape` | technique | solo | no errors, warnings |
| `tech-side-to-mount` | Side control to mount — knee slide | `side-control-to-mount` | technique | paired | no errors, warnings |
| `tech-americana-mount` | Americana from mount | `americana-from-mount` | technique | paired | no errors, warnings (see below) |
| `tech-mount-escape` | Elbow-knee mount escape | `elbow-knee-mount-escape` | technique | paired | no errors, warnings |

All are drafts. All but the closed guard work for gi and no-gi.

The Americana is the weakest of those shown: the threading upper arm still dents into the partner's upper arm and chest under
the attacker's body, the thread is only partly visible and the elbow lift is small on screen
(`scripts/animation-review.json`). It should be the first one a qualified instructor looks at.

### Taken out of the app

| id | Name | Why |
|---|---|---|
| `tech-rnc` | Rear naked choke | Arms pass through the partner and through their own arms, and the choking arm leaves the neck (errors on all 11 pairs) |
| `tech-scissor-sweep` | Scissor sweep | A shin goes through the top player's hips and hands spin or sink as the partner is tipped over (errors on 7 of 11 pairs) |

To repair one: work on it through `AUTHORED_DEMOS`, and remove its line from `REMOVED_DEMOS` only when it has no error on
any body pair and has been looked at. `npm run check:demos` reads the shown demos only.

## 2. Avatar idle

`avatar-idle` ("Standing easy": hands on the belt either side of the knot) is the athlete on the welcome screen, on Home and in
the athlete settings. It is not a technique and is not in `ALL_DEMOS`. The checker and `src/demos/demos.test.ts` cover it: 0 notes.

## 3. What is checked

`src/engine/motion.ts` plans the whole movement before it is shown: limbs are routed around the other body, elbows and knees
stay inside joint limits, and speeds are smoothed. The checker then samples the finished movement 30 times a second.

| Check | Warning from | Error from |
|---|---|---|
| Limb short of its target | 6 cm | 15 cm |
| Two bodies overlap (soft contact is allowed for) | 5 cm | 8.5 cm |
| Own limbs overlap | 5 cm | 8.5 cm |
| A limb passes through another limb or body | – | any time |
| Body part below the mat | 1.5 cm | 3.5 cm |
| Sudden jerk | 70 m/s² | 120 m/s² |
| Planted foot slides | 0.35 m/s | 0.6 m/s |
| Hand leaves its grip | 7 cm | 13 cm |
| Needed contact lost (`src/demos/holds.ts`) | 2 cm gap | 4.5 cm gap |
| Elbow, knee or hip past its limit | near the limit | – |

Since 28 December 2026 joint ranges are those of `src/engine/anatomy.ts`, and spinning limbs and contacts that skate are
also errors. `npm run check:demos` runs the default pair of athletes; `npm run check:demos -- <id> --bodies` runs the 11
pairs in `src/demos/bodies.ts`. Not all demos pass: see the table above and the testing report, section 10.

The limits compare simplified bodies (capsules), so small surface contact in the picture is still possible.

## 4. Coverage

| Measure | Value |
|---|---|
| Demos shown | 9 (5 position, 4 technique) |
| Demos authored but taken out | 2 technique |
| Encyclopedia records with a demo | 8 of 162 |
| Demos without a linked record | 1 (`pos-stance`) |
| Demos marked `instructor-reviewed` | 0 |

Records with a demo: `closed-guard-position`, `side-control-position`, `mount-position`, `back-control-position`,
`hip-escape`, `side-control-to-mount`, `americana-from-mount`, `elbow-knee-mount-escape`.

A record without a demo shows its written steps. No placeholder animation is generated.

Demos made in the editor are stored on the device in the `customDemos` table and listed under "My demos" in the Lab.
They are not part of this registry.

### How the demos were exercised

| Check | Result | Source |
|---|---|---|
| Every shown demo moves without mechanical errors on the default pair, the technique demos also on the four hardest pairs; back control is checked as a seatbelt on all 11; ids and links valid; all draft | Pass | `src/demos/demos.test.ts` |
| Every shown demo on all 11 body pairs | Pass (0 errors) | `npm run check:demos -- --bodies` |
| Every shown demo authored mirrored, default pair | 0 errors when contact places are mirrored too (`scripts/mirror.ts` has to flip `opp:` places and offsets) | `npm run check:demos -- --mirror` |
| Build 2's ghosting leg is still caught by the checker | Pass | `src/engine/motionCheck.test.ts` |
| Every technique demo watched from 8 views | See the testing report | `scripts/qa/motion-views.mjs` |
| A technique demo loads with both athletes and playback advances | Pass | `scripts/qa-flow.mjs` check 5 (testing report section 2) |
| Orbit, 0.5× speed, mirror, step forward | Pass | `scripts/qa-flow.mjs` check 6 |
| A technique demo loads with the network off | Pass | `scripts/qa-offline.mjs` (testing report section 3) |
| Demos start mirrored for a left-dominant user | Pass | Testing report section 2, "Separately verified" |

All of this was headless Chromium with software WebGL. Frame rate and appearance on real hardware: not verified.
Known visual limits (`docs/known-limitations.md`): grips are approximate attachments, there is no cloth simulation, and
skin and cloth can still touch or dent into each other by a few centimetres in tight positions.

## 5. Authoring notes

### Conventions

- Metres, Y up. An athlete faces +Z. The athlete's LEFT is +X.
- Athlete A and athlete B are named in each demo's `roles`.
- Demos are authored right-sided. The player mirrors them on request, and starts mirrored when the profile's dominant side is Left.
- Supine is root rotation `[0, -90, 0]` (head toward −Z); the `supine()` helper in `src/demos/positions.ts` sets it.

### Anchors

Every IK target is `{ a, p }`, where `a` says what `p` is measured from.

| Anchor | Use it for |
|---|---|
| `world` (or omitted) | Feet and hands planted on the mat; anything that must not move when the partner moves |
| `self:<bone or anchor>` | A hand on the athlete's own body, for example a hand on the own hip |
| `opp:<bone or anchor>` | Contact with the partner. A hand anchored to `opp:sleeveR` is a sleeve grip; a foot anchored to `opp:hipL` is a foot on the hip |

- Anchor names are in `ANCHORS` in `src/engine/skeleton.ts` (collar, lapel, sleeve, wrist, elbow, knee, kneePit, ankle, hip, and so on, per side).
- A root can also be anchored to the partner (mount uses `opp:spine1`). Then the partner's torso is solved first.
- Prefer `opp:` anchors for grips and hooks. They hold when the body size changes and when the demo is mirrored.
- When two adjacent keys use different anchors for the same limb, the blend happens in world space. Check the in-between frames.

### Pole spaces

A pole says which way the elbow or knee points.

- Arm poles are in chest space by default. Leg poles are in pelvis space by default.
- `poleWorld: true` puts the pole in world space instead.
- Use the same pole space on adjacent keys. `blendArm` and `blendLeg` do not interpolate a pole whose `poleWorld` flag differs
  between two keys: the pole switches at the midpoint, which shows as a snap of the elbow or knee.
- This is why the authored demos restate a pose's poles with `poleWorld: true` when the neighbouring key uses world poles
  (the mount end poses in `tech-side-to-mount` and `tech-scissor-sweep` do this).

### Foot modes

| Mode | Behaviour |
|---|---|
| `auto` | Flat if the ankle is low and the knee is high; pointed if the ankle and knee are both low; otherwise free |
| `flat` | Sole on the mat, toes planted, at right angles to the knee hinge |
| `ball` | As flat, with the heel lifted |
| `point` | Toes pointed (62° pitch) |
| `flex` | Toes pulled back (−12° pitch) |
| `free` | Relaxed foot in the air (28° pitch) |

Stepping is separate from foot mode. A world-anchored foot target that is low on both keys (below 16 cm) and moves more
than 5 cm across the mat is lifted in an arc of up to 13 cm between those keys instead of sliding (`blendTarget` in
`src/engine/pose.ts`). Where a slide along the mat is intended, check the in-between frames.

### Hand shapes

`open`, `relaxed`, `grip`, `fist`, `hook`, `flat`. Use `grip` with an `opp:` anchor for a grip, and `flat` for posting on the mat.

### Timing and steps

- Key times must increase. `ease` describes the motion into a key (`io`, `in`, `out`, `lin`, `hold`).
- Steps must lie inside the timeline, in order, without gaps or overlaps, each with a cue. The validator reports all of these.
- Give each step a camera preset if the default view hides the detail the cue describes.

### Before a demo is added

1. List the contacts it depends on in `src/demos/holds.ts`.
2. Run `npm run check:demos -- <id> --bodies`. Fix errors; read warnings.
3. Look at it from all 8 views (`node scripts/qa/motion-views.mjs <id> --every 0.4`) and at 0.25× in the Lab. Passing numbers is not enough.
4. Set `review: 'draft'`. Change it only after a qualified instructor has reviewed that demo.
5. Add a row to this file.
