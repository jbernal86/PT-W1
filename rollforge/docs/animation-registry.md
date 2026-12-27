# ROLLFORGE animation registry

**All animations in this registry are hand-authored drafts. None has been reviewed by a qualified instructor.**
They were written by the development team from widely taught fundamentals. The validator checks mechanics only (reach,
mat penetration, timing). It does not check whether a technique is shown correctly.

Facts below were read from `src/demos/` and produced by running `npm run check:demos` on the final code of build 1
(27 December 2026).

## 1. Bundled demos

Duration is the time of the last key. "Paired" means both athletes are shown; "solo" means only athlete A.

| id | Name | Linked technique id | Kind | Attire | Solo / paired | Duration (s) | Keys | Steps | Review | Validator result |
|---|---|---|---|---|---|---|---|---|---|---|
| `pos-stance` | Standing — collar tie | – | position | both | paired | 2 | 2 | 1 | draft | 0 notes |
| `pos-closed-guard` | Closed guard | `closed-guard-position` | position | both | paired | 2 | 2 | 1 | draft | 0 notes |
| `pos-side-control` | Side control | `side-control-position` | position | both | paired | 2 | 2 | 1 | draft | 0 notes |
| `pos-mount` | Mount | `mount-position` | position | both | paired | 2 | 2 | 1 | draft | 0 notes |
| `pos-back-control` | Back control | `back-control-position` | position | both | paired | 2 | 2 | 1 | draft | 0 notes |
| `tech-hip-escape` | Hip escape (shrimp) | `hip-escape` | technique | both | solo | 4.6 | 6 | 4 | draft | 0 notes |
| `tech-side-to-mount` | Side control to mount — knee slide | `side-control-to-mount` | technique | both | paired | 6 | 6 | 4 | draft | 0 notes |
| `tech-americana-mount` | Americana from mount | `americana-from-mount` | technique | both | paired | 6 | 6 | 4 | draft | 1 note: `[warn] B forearmR is 5 cm below the mat at 1.5 s.` |
| `tech-rnc` | Rear naked choke | `rear-naked-choke` | technique | both | paired | 6.2 | 7 | 4 | draft | 0 notes |
| `tech-scissor-sweep` | Scissor sweep | `scissor-sweep` | technique | gi | paired | 6.4 | 7 | 5 | draft | 1 note: `[warn] B shinR is 4 cm below the mat at 3.9 s.` |

## 2. Avatar idle

| id | Name | Linked technique id | Kind | Attire | Solo / paired | Duration (s) | Keys | Steps | Review | Validator result |
|---|---|---|---|---|---|---|---|---|---|---|
| `avatar-idle` | Ready stance | – | position | both | solo | 3.4 | 3 | 1 | draft | 0 notes |

`AVATAR_IDLE` is used on the home screen and in onboarding and settings previews. It is exported from `src/demos/index.ts`
and is not in `ALL_DEMOS` (it does not appear in the Lab's lists). `scripts/check-demos.ts` checks it together with
`ALL_DEMOS`, and `src/demos/demos.test.ts` asserts it has no validator errors.

## 3. Validator output

Command: `npm run check:demos`. Exit code 0. 11 demos solved, 0 errors, 2 warnings. Output, exactly:

```
✓ pos-stance  (0 notes)
✓ pos-closed-guard  (0 notes)
✓ pos-side-control  (0 notes)
✓ pos-mount  (0 notes)
✓ pos-back-control  (0 notes)
✓ tech-hip-escape  (0 notes)
✓ tech-side-to-mount  (0 notes)
! tech-americana-mount  (1 notes)
    [warn] B forearmR is 5 cm below the mat at 1.5 s.
✓ tech-rnc  (0 notes)
! tech-scissor-sweep  (1 notes)
    [warn] B shinR is 4 cm below the mat at 3.9 s.
✓ avatar-idle  (0 notes)
```

What the thresholds mean (`src/engine/validate.ts`):

| Check | Warning | Error |
|---|---|---|
| Limb short of its target | 6 cm or more | 15 cm or more |
| Body part below the mat | more than 3.5 cm | more than 8 cm |

The script exits non-zero only on errors. The two warnings above are known and left in: each is a limb a few centimetres
below the mat for a moment (`docs/testing-report.md` section 1, `docs/known-limitations.md`).

## 4. Coverage

| Measure | Value |
|---|---|
| Bundled demos | 10 (5 position, 5 technique) |
| Encyclopedia records with a demo | 9 of 71 |
| Demos without a linked record | 1 (`pos-stance`) |
| Demos marked `instructor-reviewed` | 0 |

Records with a demo: `closed-guard-position`, `side-control-position`, `mount-position`, `back-control-position`,
`hip-escape`, `side-control-to-mount`, `americana-from-mount`, `rear-naked-choke`, `scissor-sweep`.

A record without a demo shows "No 3D animation yet" on its page. No placeholder animation is generated.

Demos made in the editor are stored on the device in the `customDemos` table and listed under "My demos" in the Lab.
They are always tagged Draft and are not part of this registry.

### How the demos were exercised

| Check | Result | Source |
|---|---|---|
| Every demo solves without reach or mat errors; ids and links valid; all draft | 15 tests pass | `src/demos/demos.test.ts`, run for this document |
| A technique demo loads with both athletes and playback advances | Pass | `scripts/qa-flow.mjs` check 5 (testing report section 2) |
| Orbit, 0.5× speed, mirror, step forward | Pass | `scripts/qa-flow.mjs` check 6 |
| A technique demo loads with the network off | Pass | `scripts/qa-offline.mjs` (testing report section 3) |
| Demos start mirrored for a left-dominant user | Pass | Testing report section 2, "Separately verified" |

All of this was headless Chromium with software WebGL. Frame rate and appearance on real hardware: not verified.
Known visual limits (`docs/known-limitations.md`): grips are approximate attachments, there is no cloth simulation, and
bodies can visibly intersect where limbs are tightly entangled.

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

1. Run `npm run check:demos`. Fix errors; read warnings.
2. Watch it at 0.25× in the Lab from at least two cameras. Passing numbers is not enough.
3. Set `review: 'draft'`. Change it only after a qualified instructor has reviewed that demo.
4. Add a row to this file.
