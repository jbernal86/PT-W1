# ROLLFORGE technique database

Facts in this file were extracted from `src/data/techniques/` on 27 December 2026 by importing the modules and counting.
`validateTechniques()` returned no errors. The record files have not changed since; on the final code
`techniques.test.ts` (5 tests) and `curriculum.test.ts` (27 tests) pass as part of the 348-test suite.

How the encyclopedia was exercised in a browser (`scripts/qa-flow.mjs`, `docs/testing-report.md` section 2): 71 records
listed, a search for "triangle" gives 5, the Submission filter gives 16, a technique is added to "my game" and its
proficiency set. With the network off, the library still lists 71 (`scripts/qa-offline.mjs`). These checks cover the
screens, not the accuracy of the content.

**Every record is a draft.** The text was written by the development team from general knowledge. No record has been
reviewed by a qualified instructor, and no record cites a source. The app says so on every technique page.

## 1. Record schema

The type is `Technique` in `src/data/types.ts`. Records live in batch files (`batch1.ts`: 35 records, `batch2.ts`: 36 records)
and are combined into `TECHNIQUES` in `src/data/techniques/index.ts`.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | string, kebab-case | yes | Permanent. Journal entries, progress rows, game plans and the curriculum reference it |
| `name` | string | yes | Display name |
| `aka` | string[] | no | Other common names, including Portuguese and Japanese names |
| `category` | `TechniqueCategory` | yes | One of 11: `movement`, `position`, `escape`, `guard-retention`, `sweep`, `pass`, `transition`, `control`, `submission`, `defense`, `takedown` |
| `position` | `PositionId` | yes | Where it starts. One of 18 values |
| `endPosition` | `PositionId` | no | Where the performer is if it works. Omitted for submissions and movements |
| `role` | `RolePerspective` | yes | `top`, `bottom`, `neutral`, `attacking-back`, `defending-back` |
| `attire` | `gi`, `nogi`, `both` | yes | |
| `level` | adult belt | yes | Suggested belt at which it is usually introduced. A suggestion, never an official requirement |
| `difficulty` | 1 to 5 | yes | 1 is fundamental, 5 is advanced |
| `submissionType` | `SubmissionType` | submissions only | `blood-choke`, `air-choke`, `elbow-lock`, `shoulder-lock`, `wrist-lock`, `straight-leg-lock`, `twisting-leg-lock`, `compression`, `spine-neck` |
| `summary` | string | yes | What it is and when it is used |
| `objective` | string | yes | What success means |
| `steps` | string[] | yes, at least 3 | Numbered how-to for the performer |
| `keyDetails` | string[] | yes | The details that make it work |
| `commonMistakes` | string[] | yes | |
| `safety` | string[] | submissions and takedowns | Partner-safety notes |
| `grips` | string[] | no | |
| `prerequisites` | technique ids | no | Learn these first |
| `followUps` | technique ids | no | What follows when it works or is defended |
| `commonReactions` | string[] | no | Typical defensive reactions, in plain words |
| `counters` | technique ids | no | What the opponent typically uses against it |
| `drills` | string[] | no | |
| `legality` | `LegalityNote[]` | no | `{ ruleset: 'ibjjf' \| 'adcc' \| 'general', text, verified }` |
| `tags` | string[] | yes | Used by search |
| `sources` | `TechniqueSource[]` | no | `{ title, url?, note? }`. A URL only if it was opened and checked |
| `reviewStatus` | `draft` or `instructor-reviewed` | yes | Honest provenance of the text |
| `reviewedBy` | string | when reviewed | Name of the qualified instructor |

What `validateTechniques()` enforces: unique kebab-case ids; a valid level; at least three steps; a summary and an objective;
`submissionType` and `safety` on every submission; `safety` on every takedown; a reviewer on every reviewed record; a title on
every source; no reference to an unknown id or to the record itself.

## 2. Counts

Total: **71** records.

### By category

| Category | Records |
|---|---|
| Movement | 7 |
| Position | 8 |
| Escape | 6 |
| Defence | 5 |
| Guard retention | 2 |
| Takedown | 7 |
| Sweep | 6 |
| Guard pass | 6 |
| Transition | 5 |
| Control | 3 |
| Submission | 16 |

### By starting position

| Position | Records |
|---|---|
| Solo | 7 |
| Closed guard | 15 |
| Half guard | 4 |
| Side control | 7 |
| North-south | 1 |
| Knee on belly | 2 |
| Mount | 9 |
| Back control | 6 |
| Turtle | 2 |
| Open guard | 8 |
| Standing | 7 |
| Butterfly guard | 1 |
| Seated guard | 1 |
| Leg entanglement | 1 |

No record starts from `de-la-riva`, `spider-lasso`, `x-guard-slx` or `front-headlock`.

### By attire

| Attire | Records |
|---|---|
| both | 63 |
| gi | 8 |
| nogi | 0 |

Gi-only records: `collar-drag`, `scissor-sweep`, `toreando-pass`, `collar-sleeve-grips`, `cross-collar-choke-closed-guard`,
`cross-collar-choke-from-mount`, `ezekiel-choke`, `bow-and-arrow-choke`.

### By suggested level

| Level | Records |
|---|---|
| white | 65 |
| blue | 5 |
| purple | 0 |
| brown | 1 |
| black | 0 |

Blue: `over-under-pass`, `leg-drag-pass`, `bow-and-arrow-choke`, `omoplata`, `straight-ankle-lock`. Brown: `kneebar`.

### Other counts

| Measure | Value |
|---|---|
| Difficulty 1 / 2 / 3 / 4 / 5 | 18 / 42 / 10 / 1 / 0 |
| Role: neutral / bottom / top / attacking-back / defending-back | 15 / 24 / 26 / 4 / 2 |
| Submission type: blood-choke / elbow-lock / shoulder-lock / straight-leg-lock | 8 / 2 / 4 / 2 |
| Records with `safety` | 39 (all 16 submissions and all 7 takedowns included) |
| Records with `aka` | 67 |
| Records with `grips` | 32 |
| Records with `prerequisites` | 60 |
| Records with `followUps` | 71 |
| Records with `commonReactions` | 64 |
| Records with `counters` | 58 |
| Records with `drills` | 70 |
| Records with `endPosition` | 37 |
| Records with `legality` | 16 |
| Records with `sources` | 0 |
| Records with a 3D demo | 9 |
| `reviewStatus: 'draft'` | 71 |
| `reviewStatus: 'instructor-reviewed'` | 0 |
| Records with `reviewedBy` | 0 |

## 3. Review status

All 71 records are `draft`. None is `instructor-reviewed` and none has `reviewedBy`. This was checked by counting
`reviewStatus` over `TECHNIQUES`; `techniques.test.ts` asserts the same. The Review column in section 4 shows it per record.

## 4. Records by category

The 3D demo column gives the demo id from `src/demos/`. The legality column gives the number of notes and how many are
flagged `verified` in the data.

### Movement (`movement`, 7)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `hip-escape` | Hip escape (shrimp) | Solo | white | both | `tech-hip-escape` | – | draft |
| `bridge-upa-movement` | Bridge (upa) | Solo | white | both | – | – | draft |
| `technical-stand-up` | Technical stand-up | Solo | white | both | – | – | draft |
| `back-breakfall` | Back breakfall | Solo | white | both | – | – | draft |
| `side-breakfall` | Side breakfall | Solo | white | both | – | – | draft |
| `forward-roll` | Forward roll | Solo | white | both | – | – | draft |
| `sprawl` | Sprawl | Solo | white | both | – | – | draft |

### Position (`position`, 8)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `closed-guard-position` | Closed guard | Closed guard | white | both | `pos-closed-guard` | 1 (1 verified) | draft |
| `half-guard-position` | Half guard | Half guard | white | both | – | – | draft |
| `side-control-position` | Side control | Side control | white | both | `pos-side-control` | – | draft |
| `north-south-position` | North-south | North-south | white | both | – | – | draft |
| `knee-on-belly-position` | Knee on belly | Knee on belly | white | both | – | – | draft |
| `mount-position` | Mount | Mount | white | both | `pos-mount` | – | draft |
| `back-control-position` | Back control | Back control | white | both | `pos-back-control` | – | draft |
| `turtle-position` | Turtle | Turtle | white | both | – | – | draft |

### Escape (`escape`, 6)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `trap-and-roll-mount-escape` | Trap and roll mount escape | Mount | white | both | – | – | draft |
| `elbow-knee-mount-escape` | Elbow-knee mount escape | Mount | white | both | – | – | draft |
| `side-control-guard-recovery` | Side control escape to guard | Side control | white | both | – | – | draft |
| `side-control-underhook-escape` | Side control underhook escape | Side control | white | both | – | – | draft |
| `back-escape` | Back escape | Back control | white | both | – | – | draft |
| `knee-on-belly-escape` | Knee on belly escape | Knee on belly | white | both | – | – | draft |

### Defence (`defense`, 5)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `posture-in-closed-guard` | Posture in closed guard | Closed guard | white | both | – | – | draft |
| `armbar-defense-stack` | Armbar defence (stack) | Closed guard | white | both | – | 2 (2 verified) | draft |
| `triangle-defense-posture` | Triangle defence (posture) | Closed guard | white | both | – | 2 (2 verified) | draft |
| `rnc-defense` | Rear naked choke defence | Back control | white | both | – | – | draft |
| `guillotine-defense` | Guillotine defence | Closed guard | white | both | – | 2 (2 verified) | draft |

### Guard retention (`guard-retention`, 2)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `guard-recovery-frames` | Guard recovery with frames | Open guard | white | both | – | – | draft |
| `knee-shield-half-guard` | Knee shield half guard | Half guard | white | both | – | – | draft |

### Takedown (`takedown`, 7)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `double-leg-takedown` | Double leg takedown | Standing | white | both | – | 1 (1 verified) | draft |
| `single-leg-takedown` | Single leg takedown | Standing | white | both | – | 1 (1 verified) | draft |
| `osoto-gari` | Osoto gari | Standing | white | both | – | – | draft |
| `o-goshi` | O goshi | Standing | white | both | – | – | draft |
| `guard-pull` | Guard pull | Standing | white | both | – | 3 (3 verified) | draft |
| `snap-down` | Snap down | Standing | white | both | – | – | draft |
| `collar-drag` | Collar drag | Standing | white | gi | – | – | draft |

### Sweep (`sweep`, 6)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `scissor-sweep` | Scissor Sweep | Closed guard | white | gi | `tech-scissor-sweep` | – | draft |
| `hip-bump-sweep` | Hip Bump Sweep | Closed guard | white | both | – | – | draft |
| `flower-sweep` | Flower Sweep | Closed guard | white | both | – | – | draft |
| `butterfly-sweep` | Butterfly Sweep | Butterfly guard | white | both | – | – | draft |
| `half-guard-underhook-sweep` | Half Guard Underhook Sweep | Half guard | white | both | – | – | draft |
| `tripod-sweep` | Tripod Sweep | Open guard | white | both | – | – | draft |

### Guard pass (`pass`, 6)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `closed-guard-opening-standing` | Standing Closed Guard Opening | Closed guard | white | both | – | 1 (1 verified) | draft |
| `knee-slice-pass` | Knee Slice Pass | Open guard | white | both | – | – | draft |
| `toreando-pass` | Toreando Pass | Open guard | white | gi | – | – | draft |
| `double-under-pass` | Double Under Pass | Open guard | white | both | – | – | draft |
| `over-under-pass` | Over-Under Pass | Open guard | blue | both | – | – | draft |
| `leg-drag-pass` | Leg Drag Pass | Open guard | blue | both | – | – | draft |

### Transition (`transition`, 5)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `side-control-to-mount` | Side Control to Mount (Knee Slide) | Side control | white | both | `tech-side-to-mount` | – | draft |
| `knee-on-belly-from-side-control` | Knee on Belly from Side Control | Side control | white | both | – | – | draft |
| `mount-to-back-take` | Mount to Back Take | Mount | white | both | – | – | draft |
| `back-take-from-turtle` | Back Take from Turtle | Turtle | white | both | – | – | draft |
| `arm-drag-to-back` | Arm Drag to Back | Seated guard | white | both | – | – | draft |

### Control (`control`, 3)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `cross-face-and-underhook` | Cross-Face and Underhook | Side control | white | both | – | – | draft |
| `seatbelt-control` | Seatbelt Control | Back control | white | both | – | – | draft |
| `collar-sleeve-grips` | Collar and Sleeve Grips | Open guard | white | gi | – | – | draft |

### Submission (`submission`, 16)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Review |
|---|---|---|---|---|---|---|---|
| `rear-naked-choke` | Rear Naked Choke | Back control | white | both | `tech-rnc` | – | draft |
| `cross-collar-choke-closed-guard` | Cross Collar Choke from Closed Guard | Closed guard | white | gi | – | – | draft |
| `cross-collar-choke-from-mount` | Cross Collar Choke from Mount | Mount | white | gi | – | – | draft |
| `armbar-from-closed-guard` | Armbar from Closed Guard | Closed guard | white | both | – | 1 (1 verified) | draft |
| `armbar-from-mount` | Armbar from Mount | Mount | white | both | – | – | draft |
| `triangle-choke` | Triangle Choke | Closed guard | white | both | – | 2 (2 verified) | draft |
| `kimura-from-closed-guard` | Kimura from Closed Guard | Closed guard | white | both | – | – | draft |
| `kimura-from-side-control` | Kimura from Side Control | Side control | white | both | – | – | draft |
| `americana-from-mount` | Americana from Mount | Mount | white | both | `tech-americana-mount` | – | draft |
| `guillotine-choke` | Guillotine Choke | Closed guard | white | both | – | 2 (2 verified) | draft |
| `arm-triangle-choke` | Arm Triangle Choke | Mount | white | both | – | 1 (1 verified) | draft |
| `ezekiel-choke` | Ezekiel Choke | Mount | white | gi | – | 1 (1 verified) | draft |
| `bow-and-arrow-choke` | Bow and Arrow Choke | Back control | blue | gi | – | – | draft |
| `omoplata` | Omoplata | Closed guard | blue | both | – | 1 (1 verified) | draft |
| `straight-ankle-lock` | Straight Ankle Lock | Leg entanglement | blue | both | – | 5 (4 verified) | draft |
| `kneebar` | Kneebar | Half guard | brown | both | – | 3 (2 verified) | draft |

## 5. Records with a 3D demo

Nine records: `closed-guard-position`, `side-control-position`, `mount-position`, `back-control-position`, `hip-escape`,
`side-control-to-mount`, `americana-from-mount`, `rear-naked-choke`, `scissor-sweep`.

The other 62 show "No 3D animation yet". All demos are draft; see `docs/animation-registry.md`.

## 6. Legality notes

29 notes on 16 records. 27 are flagged `verified: true` and 2 are `verified: false`.

`verified: true` is the flag in the data. Per the type's comment it means the note was checked against the official rule book
cited in `docs/research/`. The notes cite "IBJJF Rules Book v7.0 (November 2026, in force from 1 January 2027)" and
"ADCC Rules and Regulations (edition dated 19 October 2026)". The flags were not re-checked against those documents for this file.

| Record | IBJJF notes | ADCC notes | General notes |
|---|---|---|---|
| `closed-guard-position` | 1 verified | – | – |
| `armbar-defense-stack` | 1 verified | 1 verified | – |
| `triangle-defense-posture` | 1 verified | 1 verified | – |
| `guillotine-defense` | 2 verified | – | – |
| `double-leg-takedown` | 1 verified | – | – |
| `single-leg-takedown` | 1 verified | – | – |
| `guard-pull` | 2 verified | 1 verified | – |
| `closed-guard-opening-standing` | 1 verified | – | – |
| `armbar-from-closed-guard` | 1 verified | – | – |
| `triangle-choke` | 2 verified | – | – |
| `guillotine-choke` | 2 verified | – | – |
| `arm-triangle-choke` | 1 verified | – | – |
| `ezekiel-choke` | 1 verified | – | – |
| `omoplata` | 1 verified | – | – |
| `straight-ankle-lock` | 3 verified | 1 verified | 1 not verified |
| `kneebar` | 1 verified | 1 verified | 1 not verified |

The other 55 records carry no legality note. That is not a statement that they are legal everywhere. The organiser's current
rule book is the authority.

## 7. Rules for adding records

1. **Ids are permanent.** Never rename, renumber or reuse an id. Journals, progress, game plans and the curriculum store them.
2. **Add, do not edit in place.** Put new records in a new batch file and spread it into `TECHNIQUES` in `index.ts`.
3. **No fabricated sources.** Add a `sources` entry only for material that was actually read. Add a URL only if it was opened and checked. No sources is better than an invented one.
4. **No fabricated techniques.** Only widely taught techniques, described in plain words. If a detail is uncertain, keep it generic and add it to the open questions below.
5. **Safety notes are required** for every submission and every takedown, and expected for anything that loads the neck, spine or knee. Submissions also need `submissionType`.
6. **Draft by default.** Set `reviewStatus: 'draft'`. Set `instructor-reviewed` only when a qualified instructor has reviewed that record, and set `reviewedBy`.
7. **Level is a suggestion.** It is never an official requirement and must not be presented as one.
8. **Legality notes** are `verified: true` only when checked against the rule book edition cited in `docs/research/rules-and-curriculum.md`. Otherwise `verified: false`, and the app shows "Unverified".
9. **References must resolve.** `prerequisites`, `followUps` and `counters` hold ids of existing records, never the record itself.
10. **Run the checks.** `validateTechniques()` must return no errors and `techniques.test.ts` and `curriculum.test.ts` must pass.
11. **No 3D demo is implied.** A new record shows "No 3D animation yet" until a demo is authored and linked in `src/demos/`.

## Open questions for instructor review

- collar-drag: written with a cross-collar grip; some coaches teach same-side. endPosition 'turtle'.
- side-control-underhook-escape: far arm takes the underhook; endPosition 'turtle'.
- back-escape: escapes toward the underhook side; endPosition 'half-guard' is an approximation.
- back-control-position: head placement left as "tight beside theirs".
- rnc-defense: hand-fighting priorities are generic.
- guillotine-defense: covers the standard guillotine from closed guard only; arm-in variation not covered.
- osoto-gari, o-goshi: grips described as sleeve-side / lapel-side; off-balancing wording needs a judo-literate check.
- guard-pull: foot on the hip on the sleeve-grip side is one convention.
- single-leg-takedown: finish is "run the pipe" in plain words.
- knee-on-belly-escape: frame-and-shrimp version only.
- armbar-defense-stack: elbow-extraction direction kept generic.
- flower-sweep: which leg swings low and wide versus drives into the armpit.
- bow-and-arrow-choke: which knee the free hand grips and which way the body swings (least certain record).
- over-under-pass: head placement and finishing side.
- leg-drag-pass: knee placement behind the thigh and grip details.
- kneebar: backstep entry from top half guard described generically.
- knee-slice-pass: underhook side.
- kimura-from-side-control, kimura-from-closed-guard: which hand takes the wrist; fall-back angle.
- back-take-from-turtle, mount-to-back-take: roll direction left generic.
- tripod-sweep: foot on hip same side as the held ankle.
- double-under-pass: collar and passing side not specified.
- guillotine-choke, ezekiel-choke: typed blood-choke though each often presses the windpipe.
- straight-ankle-lock: level set to blue because IBJJF Rules Book v7.0 bars white belts from it from 1 January 2027.
- Alternative names from memory that need a native-speaker check: quatro apoios, cem quilos, levantada técnica, fuga de quadril, puxar para a guarda, rolamento, uki gatame, kami shiho gatame, tate shiho gatame, mae mawari ukemi, ashi hishigi, ashi sankaku garami, mae hadaka jime, dogfight sweep, knee mount.
- Quiz distractors are other techniques' real details filtered only for exact duplicates; at least one case was seen where a distractor is arguably also true of the quizzed technique.
