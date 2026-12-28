# How ROLLFORGE animates two athletes

Audit for section 4 of the owner's third brief, 28 December 2026. Paths are relative to `rollforge/`. Test evidence is in
`docs/testing-report.md`. This describes a mechanical model. None of it knows whether a technique is taught correctly; that
needs a qualified instructor, and every demo stays `draft`.

## Verdict

**Capable, with a part that had to be redesigned, and with one limit that code cannot remove.**

- The rig, the paired pose format, the clip planner and the hand-on-cloth step can produce a readable two-person
  demonstration. Nothing about them forces a wrong picture.
- What was missing was **anatomy**. Arms had no limit on how far the upper arm could roll in the shoulder, how far the
  forearm could turn or how the wrist could bend. The solver satisfied a hand target by twisting whatever was needed. The
  old Americana asked for a shoulder roll of −179° and a forearm turn of 179°. No check looked. This is now a separate layer
  (`src/engine/anatomy.ts`) used by the solver, the planner, the hand step and the checks, and it comes before hitting a
  target.
- The limit that remains: the movements are **authored by hand as key poses**, not captured from people. Weight, pressure,
  cloth tension and timing are approximations. Each technique needs key poses that are anatomically possible and mechanically
  right; software can reject bad ones but cannot invent good ones.

## Item by item

| Item | How it works today | Where | Can it be accurate? |
|---|---|---|---|
| Skeleton | 31 bones per athlete: pelvis, two spine, neck, head, clavicle to fingers, thigh to toe. One rig built from height, sex and build. Every rest orientation is identity, so a bone's posed quaternion is its turn from the rest pose. | `src/engine/skeleton.ts` (`BONES`, `PARENT`, `buildRig`) | Yes. No forearm twist bone: the forearm carries half of the hand's turn instead (`forearmFor`). Each hand has one finger chain of three segments, standing for all four fingers, and a two-segment thumb. |
| Bones and lengths | Lengths come from the rig's rest offsets and are never scaled during a movement. The IK places child joints at those distances. | `skeleton.ts`, `twoBone` in `pose.ts` | Yes. `attachment` in `anatomy.ts` now verifies every joint of every planned frame is within 8 mm of where its parent puts it. |
| Joint rotations | World quaternion per bone in the clip. Poses are intentions (targets and bend directions), not stored joint angles. | `pose.ts` (`solveTorso`, `solveArm`, `solveLeg`) | Yes, with the limits below. |
| Joint limits | **New.** Elbow, knee, shoulder roll and extension, forearm pronation/supination, wrist flexion and deviation, hip, ankle and spine ranges. Enforced in the solver (minimum reach at full flexion, hand brought to the nearest a real wrist can make), priced in the planner, applied again after the hand step, and checked. | `anatomy.ts` (`RANGES`, `limitHand`, `rebuildArm`, `anatomizeArm`, `limitAnkle`), `pose.ts`, `motion.ts`, `motionCheck.ts` | Yes for single joints. It does not model how one joint's range depends on another (for example shoulder roll with arm elevation), so a pose can pass and still be uncomfortable. |
| Coordinate spaces | Meters, Y up, athlete faces +Z, athlete's left is +X. A hand or foot target is in world space, on the athlete's own bone or anchor (`self:`) or on the partner's (`opp:`). Elbow and knee hints are in chest/pelvis space unless marked world. | `pose.ts` (`Target`, `targetWorld`), `skeleton.ts` (`ANCHORS`) | Yes, with a known trap: two neighboring keys with different pole spaces switch at the midpoint instead of blending. |
| Parent and child transforms | Plain forward chain: child position = parent position + parent rotation × rest offset. The Three.js skeleton is written from the solved world values each frame. | `pose.ts`, `athlete.ts` | Yes. |
| Mesh deformation | A body generated as a signed distance field, meshed with surface nets, skinned with linear blend skinning (4 weights). Two extra "half-turn" bones at the hips stop the seat collapsing. | `bodySdf.ts`, `mesher.ts`, `athlete.ts`, `SKIN_HELPERS` | Good enough to read. Linear blending still thins a strongly twisted shoulder or forearm; the joint limits now keep twists in the range where that is small. |
| Forward kinematics | Torso, neck and head from angles; limbs from the IK result; fingers from curl angles. | `pose.ts` | Yes. |
| Inverse kinematics | Analytic two-bone solve per limb with a bend direction (pole) or an authored elbow/knee position. No full-body solver: the torso is authored. | `twoBone`, `solveArm`, `solveLeg` | Yes for limbs. A hand target does not move the trunk, so an author must place the trunk so the hand can get there. The checks report an unreachable target. |
| Interpolation | Keys are blended in pose space (positions, angles, targets), then solved. Flow easing through keys, rest where a pose is held. The finished clip is 30 frames a second, slerped between frames. Smoothing by Gaussian filters in the planner. | `demo.ts` (`samplePose`), `pose.ts` (`blendPair`), `motion.ts`, `sampleClip` | Yes where keys are close. Between keys that are far apart the straight blend can take a limb through a body; the planner tries to go round, and where it cannot, the author adds a key. |
| Hand positioning | The arm target is where the end of the palm goes. After planning, each hand is turned to face what it holds, rested on the drawn cloth, moved off anything it would sink into, and its fingers closed until they touch. | `hands.ts` (`settleHands`), `surface.ts` | Mostly. Fingers are simple and a grip through cloth (collar, sleeve) is shown as a closed hand on the surface, not fabric gathered in the fist. |
| Grip positioning | A grip is a hand anchored to the partner's body (`opp:sleeveR`). Its spot is re-attached after planning so it rides with the body. Contacts that a technique depends on are listed per demo and checked. | `pose.ts`, `reattach` in `motion.ts`, `src/demos/holds.ts` | Yes for where. Grip force, and which fingers go where in the gi, are not modeled. |
| Body contact | Each athlete is 19 capsules for planning and checking; hands and forearms also against the drawn surface. | `collide.ts`, `surface.ts` | Approximate. Soft tissue does not deform, so weight resting on a chest either shows a small overlap or a small gap. |
| Foot positioning | Leg targets with foot modes (flat, toes tucked, instep down) and optional pitch and yaw. | `solveLeg` | Yes. The ankle is now limited too. |
| Ground contact | Targets are clamped above the mat, joints are priced against it, the checks report anything below it or sliding on it. A soft contact shadow is drawn. | `motion.ts`, `motionCheck.ts`, `contactShadow.ts` | Yes geometrically. There is no physics: nothing shows weight being carried except the authored hip and chest positions. |
| Mirroring | The pose is mirrored (left and right limbs swapped, lateral values negated) before planning, so a mirrored clip is planned as its own movement. The camera direction mirrors with it. | `mirrorPair` in `pose.ts`, `stage.ts` | Yes. Tested: `anatomyCheck.test.ts`, `motionCheck.test.ts`. |
| Collision detection | Capsule to capsule every frame, plus segment crossing to catch a limb that went clean through between samples, plus drawn-surface depth for hands. | `motionCheck.ts` | Catches what a viewer would see of a limb in a body. Cloth against cloth is not checked. |
| Paired synchronization | One clip holds both athletes on one time line; they are planned together, each as an obstacle to the other. Both are shown at the same height; only build and sex change a movement. | `bakeDemo`, `matchBodies` in `looks.ts` | Yes. |
| Camera | Presets (front, back, left, right, top, low, iso, two points of view) framed on the step's action. A step can now also name a viewing direction (`DemoStep.view`) and the lab harness can look from any direction (`dir:x,y,z`), but the app's stage does not read the field yet (on the rebuilt player it should be the base direction it starts its own search from). | `stage.ts` (`cameraFor`), `demo.ts`; the harness grip close-up is `src/dev/gripView.ts` | A fixed preset per step often hides the grip. Needs the `view` field, or an automatic choice by occlusion, in the app. |

## The order of constraints

The brief asks that anatomy come before targets. In the code that order is now:

1. **Bone lengths and joint hierarchy** (always exact: positions are built down the chain).
2. **Joint ranges**: the elbow and knee are hinges; shoulder roll, forearm turn and wrist bends are clamped. A hand target
   that cannot be met this way is missed, visibly, and reported.
3. **The mat.**
4. **The other body** (capsules, then the drawn surface for hands). The planner swings elbows and knees and, for a free
   limb only, detours the hand or foot. A limb marked `pinned` is the authored base or hold and is not moved.
5. **Authored targets, grips and contacts.**
6. **Smoothness.**

## What was redesigned, and what was not

Redesigned: the anatomy layer above, planner costs for shoulder and forearm, the last pass that rebuilds each arm as a hinge,
`pinned` limbs, checks for anatomy, twist, detachment and foot skating (`MOTION_LIMITS` in `validate.ts`), and a diagnostic
view in the engine harness (`/lab.html`: skeleton, joint axes and angles, grips, contacts, collision capsules, mat, limb
labels, frame stepping, out-of-range highlight; `src/dev/diagnostics.ts`).

Not redesigned: the capsule collision model, linear blend skinning, the two-bone IK and the key-pose authoring.

## Alternatives weighed

| Approach | Decision | Why |
|---|---|---|
| Keep the code rig and analytic IK, add joint limits | **Chosen** | Small download, offline, original geometry, testable in Node without a GPU. The faults came from missing limits, not from the solver. |
| Author in Blender (constraints, Blender Python), export glTF/GLB, play with Three.js animation mixer | Not now | It would give an animator better tools for posing. Blender's bone constraints are not part of glTF, so limits would have to be baked and re-checked in code anyway. It also needs a skilled animator, which this project does not have, and it would replace the body generator that lets users change build and outfit. Revisit if an animator joins. |
| Motion capture | No | No open two-person BJJ set was found. Commercial captures exist (sold per clip), which the rules forbid without approval, and two-person grappling capture still needs clean-up for occlusion. |
| Full-body IK (FABRIK and others) | No | Useful for long chains and for a trunk that follows the hands. It has no natural elbow plane, needs the same limits added, and moving the trunk automatically would hide authoring mistakes. |
| Physics-assisted or learned motion | No | Needs training data and a simulator; results are hard to direct to an exact, teachable position and cannot be explained to a student. |
| Interaction-mesh retargeting between body types | Later | The research line that preserves spatial relations between two close bodies would help body-size pairs. Today anchored targets do a simpler version of the same thing. |
| Babylon.js or React Three Fiber instead of plain Three.js | No | They change how the scene is declared, not what the skeleton can do. |

Searches behind this table (28 December 2026) found: joint limits best treated as projections onto the nearest valid rotation
with swing and twist limited separately ([theorangeduck.com/page/joint-limits](https://theorangeduck.com/page/joint-limits));
analytic two-bone IK needs a pole for the bend plane and iterative FABRIK has none
([Unreal forum](https://forums.unrealengine.com/t/two-bone-ik-vs-fabrik/423752),
[Vulkan tutorial on FABRIK](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Procedural_Animation_IK/03_fabrik.html));
interaction meshes for preserving close two-character contact
([Ho and Komura line of work](https://eprints.whiterose.ac.uk/id/eprint/106110/),
[two-person interaction augmentation](https://arxiv.org/html/2404.05490v2)); commercial BJJ motion capture listings only
([claru.ai](https://claru.ai/datasets/rtk-training-bjj-delariva-lesson011-commercial)). These were search summaries, not a
literature review.

Joint ranges are set near published adult averages (forearm turn about 80° each way, elbow flexion 140 to 150°, shoulder
external rotation about 90°; see for example
[the Australian DVA table](https://clik.dva.gov.au/book/export/html/78034)). The exact numbers in `anatomy.ts` are
engineering limits, not clinical ones.
