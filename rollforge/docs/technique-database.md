# ROLLFORGE technique database

Facts in this file were extracted from `src/data/techniques/` on 27 December 2026 by importing the modules and counting.
`validateTechniques()` and `scripts/check-curriculum.ts` reported no problems on that data.

**No record has been reviewed by a qualified instructor.** The text was written by the development team.
35 records were also compared with public sources that were opened and read; those carry the status "Research checked" and
list their sources. Most of those sources are general reference sites, not instructors. 2 records are marked
"Instructor review required" because the sources disagree or do not cover part of the text. The rest are plain drafts.

## 1. Record schema

The type is `Technique` in `src/data/types.ts`. Records live in batch files (`batch1.ts`: 35 records, `batch2.ts`: 36, `batch3.ts`: 11
fundamentals, `batch4.ts`: 14 later-stage records) and are combined into `TECHNIQUES` in `src/data/techniques/index.ts`. Sources and
check dates live in `research.ts` and are merged in there. Safety and legality wording used by several records is in `shared.ts`.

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
| `level` | adult belt | yes | The belt of the adult curriculum stage that first teaches it (enforced by `scripts/check-curriculum.ts`). A suggestion, never an official requirement |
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
| `sources` | `TechniqueSource[]` | no | `{ title, url?, note?, kind?, accessed?, supports? }`. A URL only if it was opened. `kind` is `official`, `instructor` or `secondary`; `supports` says what the page backs and where it differs |
| `reviewStatus` | `draft` or `instructor-reviewed` | yes | Honest provenance of the text |
| `reviewedBy` | string | when reviewed | Name of the qualified instructor |
| `researchChecked` | ISO date | no | The day the text was compared with every source listed. Needs complete sources |
| `needsInstructor` | string | no | Why a qualified instructor must look at this record |

What `validateTechniques()` enforces: unique kebab-case ids; a valid level; at least three steps; a summary and an objective;
`submissionType` and `safety` on every submission, with the tap mentioned; release advice and limp-partner advice on every choke;
`safety` on every takedown; counters on every record except solo movement; a reviewer on every reviewed record; a title on every
source; no "research checked" date without complete sources from two publishers or one named instructor; no reference to an unknown
id, to the record itself or twice in one list; no prerequisite cycle.

`scripts/check-curriculum.ts` runs that and also checks that prerequisites are taught before the technique (adult and youth paths,
between stages and inside a stage), that `level` matches the adult stage, that no stage lacks a technique (black belt is exempt on
purpose), that every id in a stage exists, and that no published id has gone missing, using `src/data/idLedger.json`. After adding
content, run it with `--record` to add the new ids.

### Content status

`contentStatus(record, demoStatus?)` in `src/data/techniques/status.ts` picks one label. The first row that applies wins.

| Label | When |
|---|---|
| Instructor verified | `reviewStatus` is `instructor-reviewed` and `reviewedBy` names the instructor. No record has this |
| Instructor review required | `needsInstructor` is set |
| Animation checked | The caller says the 3D animation passed its checks. The explanation also says whether the text was sourced |
| Research checked | `researchChecked` has a date and every source is complete. Not an instructor review |
| Draft | Everything else, including records with only one general source |

## 2. Counts

Total: **96** records.

### By category

| Category | Records |
|---|---|
| Movement | 7 |
| Position | 12 |
| Escape | 12 |
| Defence | 7 |
| Guard retention | 3 |
| Takedown | 7 |
| Sweep | 9 |
| Guard pass | 9 |
| Transition | 6 |
| Control | 3 |
| Submission | 21 |

### By starting position

| Position | Records |
|---|---|
| Solo | 7 |
| Closed guard | 16 |
| Half guard | 6 |
| Side control | 10 |
| North-south | 3 |
| Knee on belly | 2 |
| Mount | 11 |
| Back control | 6 |
| Turtle | 4 |
| Open guard | 11 |
| Standing | 8 |
| Butterfly guard | 1 |
| Seated guard | 1 |
| Leg entanglement | 5 |
| De La Riva | 1 |
| Spider and lasso | 2 |
| X-guard and single leg X | 2 |

No record starts from `front-headlock`.

### By attire

| Attire | Records |
|---|---|
| both | 88 |
| gi | 8 |
| nogi | 0 |

Gi-only records: `collar-drag`, `collar-sleeve-grips`, `cross-collar-choke-closed-guard`, `cross-collar-choke-from-mount`, `ezekiel-choke`, `bow-and-arrow-choke`, `spider-guard`, `lasso-guard`.

### By suggested level

| Level | Records |
|---|---|
| white | 45 |
| blue | 31 |
| purple | 9 |
| brown | 11 |
| black | 0 |

Black belt has no records of its own on purpose: its stage is about refining and teaching the rest.

### Other counts

| Measure | Value |
|---|---|
| Difficulty 1 / 2 / 3 / 4 / 5 | 19 / 48 / 20 / 7 / 2 |
| Role: neutral / bottom / top / attacking-back / defending-back | 19 / 37 / 34 / 4 / 2 |
| Submission type: blood-choke / elbow-lock / shoulder-lock / straight-leg-lock / twisting-leg-lock / compression | 9 / 2 / 5 / 2 / 1 / 2 |
| Records with `safety` | 64 (all submissions and takedowns included) |
| Records with `aka` | 89 |
| Records with `grips` | 50 |
| Records with `prerequisites` | 85 |
| Records with `followUps` | 96 |
| Records with `commonReactions` | 89 |
| Records with `counters` | 89 |
| Records with `drills` | 95 |
| Records with `endPosition` | 47 |
| Records with `legality` | 33 |
| Records with `sources` | 71 |
| Records with a 3D demo | 9 |
| `reviewStatus: 'draft'` | 96 |
| `reviewStatus: 'instructor-reviewed'` | 0 |
| Records with `reviewedBy` | 0 |

## 3. Review status

All 96 records have `reviewStatus: 'draft'`. None is `instructor-reviewed` and none has `reviewedBy`; `techniques.test.ts` asserts
it. The Status column in section 4 is the label from `contentStatus()` without a demo status.

### Research checked (35)

The pages were opened on 27 December 2026 and the record was compared with them. `research.ts` says what each page backs and where it
differs. This is a comparison by the development team. It is not an instructor's approval, and the reference sites themselves may be wrong.

| Record | Sources |
|---|---|
| `hip-escape` | [Stephan Kesting, Grapplearts: Ultimate guide to hip movement and shrimping](https://www.grapplearts.com/ultimate-guide-developing-bjj-hip-movement-shrimping/) |
| `technical-stand-up` | [Jitsu IQ: Technical stand-up](https://jitsuiq.com/movement-mechanics/technical-stand-up.html); [Ultimate Jujitsu: Standing up in base](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/standing-up-in-base/) |
| `back-breakfall` | [ActiveSG Circle (Sport Singapore): How to do a break fall in judo](https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo); [Evolve MMA: BJJ 101, breakfalls](https://evolve-mma.com/blog/bjj-101-breakfalls/) |
| `side-breakfall` | [AKBAN Academy: Yoko ukemi, side break fall](https://www.akban.org/wiki/new_Yoko_ukemi_-_Side_break_fall); [ActiveSG Circle (Sport Singapore): How to do a break fall in judo](https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo) |
| `closed-guard-position` | [The BJJ Atlas: Closed guard](https://thebjjatlas.com/guard-system/closed-guard); [Ultimate Jujitsu: The guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-guard/) |
| `side-control-position` | [The BJJ Atlas: Side control](https://thebjjatlas.com/immobilizations/side-control); [Ultimate Jujitsu: The side mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-side-mount/) |
| `north-south-position` | [Ultimate Jujitsu: North-south](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/north-south/); [The BJJ Atlas: North-south escapes](https://thebjjatlas.com/escapes/north-south-escapes) |
| `knee-on-belly-position` | [The BJJ Atlas: Knee on belly](https://thebjjatlas.com/immobilizations/knee-on-belly); [Ultimate Jujitsu: Knee on chest or stomach](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/knee-on-chest-stomach/) |
| `mount-position` | [The BJJ Atlas: Front mount](https://thebjjatlas.com/immobilizations/front-mount); [Ultimate Jujitsu: The mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-mount/) |
| `back-control-position` | [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount); [Ultimate Jujitsu: The back mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-back-mount/); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos); [ADCC Rules and Regulations](https://adcc-official.com/rules.html) |
| `trap-and-roll-mount-escape` | [The BJJ Atlas: Mount escapes](https://thebjjatlas.com/escapes/mount-escapes); [Ultimate Jujitsu: Upward lift escape](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/upward-lift-escape/); [Evolve MMA: 10 fundamental BJJ escapes](https://evolve-mma.com/blog/10-fundamental-bjj-escapes-all-grapplers-should-know/) |
| `elbow-knee-mount-escape` | [The BJJ Atlas: Mount escapes](https://thebjjatlas.com/escapes/mount-escapes); [Elite Sports: How to escape the mount](https://www.elitesports.com/blogs/news/how-to-escape-the-mount-in-bjj) |
| `side-control-guard-recovery` | [Stephan Kesting, Grapplearts: How to escape side control](https://www.grapplearts.com/how-to-escape-side-control/); [John Danaher, written up by BJJ Fanatics: framing from bottom side control](https://bjjfanatics.com/blogs/news/effective-framing-options-from-bottom-side-control-with-john-danaher); [The BJJ Atlas: Side control escapes](https://thebjjatlas.com/escapes/side-control-escapes) |
| `side-control-underhook-escape` | [John Danaher, written up by BJJ Fanatics: framing from bottom side control](https://bjjfanatics.com/blogs/news/effective-framing-options-from-bottom-side-control-with-john-danaher); [The BJJ Atlas: Side control escapes](https://thebjjatlas.com/escapes/side-control-escapes) |
| `double-leg-takedown` | [Jitsu IQ: Double leg takedown](https://jitsuiq.com/takedowns/double-leg-takedown.html); [The BJJ Atlas: Double leg](https://thebjjatlas.com/standing/double-leg) |
| `scissor-sweep` | [The BJJ Atlas: Scissor sweep](https://thebjjatlas.com/sweeps/scissor-sweep); [AKBAN Academy: Scissor sweep](https://www.akban.org/wiki/Scissor_sweep); [Ultimate Jujitsu: Scissor sweep](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/scissor-sweep/) |
| `tripod-sweep` | [Evolve MMA: Tripod sweep](https://evolve-mma.com/blog/unlocking-the-secrets-of-the-bjj-tripod-sweep/); [Jitsu IQ: Tripod sweep](https://jitsuiq.com/sweeps/tripod-sweep.html) |
| `seatbelt-control` | [Stephan Kesting, Grapplearts: How to finish the rear naked choke](https://www.grapplearts.com/how-to-finish-rear-naked-choke/); [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `rear-naked-choke` | [Stephan Kesting, Grapplearts: How to finish the rear naked choke](https://www.grapplearts.com/how-to-finish-rear-naked-choke/); [John Danaher, written up by BJJ Fanatics: The rear naked choke](https://bjjfanatics.com/blogs/news/the-perfect-rear-naked-choke-with-john-danaher); [The BJJ Atlas: Rear naked choke](https://thebjjatlas.com/submissions/rear-naked-choke); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `armbar-from-closed-guard` | [Ultimate Jujitsu: Armbar from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/arm-bar-from-the-guard/); [The BJJ Atlas: Armbar](https://thebjjatlas.com/submissions/armbar) |
| `triangle-choke` | [Ultimate Jujitsu: Triangle choke from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/chokes/triangle-choke-from-the-guard/); [The BJJ Atlas: Triangle](https://thebjjatlas.com/submissions/triangle); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `kimura-from-closed-guard` | [Ultimate Jujitsu: Kimura from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/kimura-from-the-guard/); [The BJJ Atlas: Kimura](https://thebjjatlas.com/submissions/kimura) |
| `americana-from-mount` | [The BJJ Atlas: Americana](https://thebjjatlas.com/submissions/americana); [Ultimate Jujitsu: Americana from the mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/americana-from-the-mount/); [Evolve MMA: BJJ 101, the americana](https://evolve-mma.com/blog/bjj-101-the-americana/) |
| `headlock-escape` | [Stephan Kesting, Grapplearts: How to escape kesa gatame and the headlock](https://www.grapplearts.com/how-to-escape-kesa-gatame-and-the-headlock/); [Ultimate Jujitsu: Headlock escape, arm frame](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-arm-frame/); [Ultimate Jujitsu: Headlock escape, hip roll](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-hip-roll/); [Ultimate Jujitsu: Headlock escape, leg hook](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-leg-hook/) |
| `standing-base-and-grips` | [Evolve MMA: How to set up takedowns from the collar tie](https://evolve-mma.com/blog/how-to-set-up-takedowns-from-the-collar-tie-in-bjj/); [Evolve University: How to deal with collar ties](https://evolve-university.com/blog/how-to-deal-with-collar-ties-in-bjj/); [The BJJ Atlas: Grip fighting](https://thebjjatlas.com/standing/grip-fighting) |
| `closed-guard-opening-kneeling` | [Ultimate Jujitsu: Guard escape, push](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/guard-escape-push/); [Stephan Kesting, Grapplearts: Breaking the closed guard](https://www.grapplearts.com/breaking-closed-guard/) |
| `open-guard-basics` | [The BJJ Atlas: Guard retention](https://thebjjatlas.com/guard-system/guard-retention); [Jitsu IQ: Open guard](https://jitsuiq.com/positions/guard/open-guard.html) |
| `turtle-escape` | [Stephan Kesting, Grapplearts: Turtle escapes](https://www.grapplearts.com/the-cheat-code-for-bjj-turtle-escapes/); [Evolve MMA: 5 best turtle escapes](https://evolve-mma.com/blog/5-best-turtle-escapes-in-bjj/); [The BJJ Atlas: Turtle escapes](https://thebjjatlas.com/turtle/turtle-escapes) |
| `americana-from-side-control` | [Ultimate Jujitsu: Americana from side mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/americana-from-side-mount/); [The BJJ Atlas: Americana](https://thebjjatlas.com/submissions/americana) |
| `armbar-escape-bottom` | [Kurt Osiander, written up by BJJ Fanatics: How to escape the armbar](https://bjjfanatics.com/blogs/news/how-to-escape-the-armbar) |
| `double-ankle-sweep` | [Evolve MMA: How to master the double ankle sweep](https://evolve-mma.com/blog/how-to-master-the-double-ankle-sweep-in-bjj/); [Ultimate Jujitsu: Double ankle grab sweep](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/double-ankle-grab-sweep/) |
| `half-guard-pass` | [The BJJ Atlas: Half guard passing](https://thebjjatlas.com/guard-passing/half-guard-passing); [Jitsu IQ: Half guard passing](https://jitsuiq.com/guard-passes/half-guard-passing.html) |
| `de-la-riva-guard` | [The BJJ Atlas: De La Riva](https://thebjjatlas.com/guard-system/de-la-riva); [Jitsu IQ: De La Riva](https://jitsuiq.com/positions/guard/de-la-riva.html) |
| `spider-guard` | [The BJJ Atlas: Spider guard](https://thebjjatlas.com/guard-system/spider-guard); [Jitsu IQ: Spider guard](https://jitsuiq.com/positions/guard/spider-guard.html); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `lasso-guard` | [The BJJ Atlas: Lasso guard](https://thebjjatlas.com/guard-system/lasso-guard); [Jitsu IQ: Lasso guard](https://jitsuiq.com/positions/guard/lasso-guard.html); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |

### Instructor review required (2)

| Record | Why |
|---|---|
| `bow-and-arrow-choke` | Sources disagree about which leg you hold and which way you turn to finish. |
| `shoulder-lock-defense` | The kimura half was compared with named instructors, but we found no good source for the americana half (straightening and hiding the wrist). |

## 4. Records by category

The 3D demo column gives the demo id from `src/demos/`. The legality column gives the number of notes and how many are
flagged `verified` in the data.

### Movement (`movement`, 7)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `hip-escape` | Hip escape (shrimp) | Solo | white | both | `tech-hip-escape` | – | Research checked |
| `bridge-upa-movement` | Bridge (upa) | Solo | white | both | – | – | Draft |
| `technical-stand-up` | Technical stand-up | Solo | white | both | – | – | Research checked |
| `back-breakfall` | Back breakfall | Solo | white | both | – | – | Research checked |
| `side-breakfall` | Side breakfall | Solo | white | both | – | – | Research checked |
| `forward-roll` | Forward roll | Solo | white | both | – | – | Draft |
| `sprawl` | Sprawl | Solo | white | both | – | – | Draft |

### Position (`position`, 12)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `closed-guard-position` | Closed guard | Closed guard | white | both | `pos-closed-guard` | 1 (1 verified) | Research checked |
| `half-guard-position` | Half guard | Half guard | white | both | – | – | Draft |
| `side-control-position` | Side control | Side control | white | both | `pos-side-control` | – | Research checked |
| `north-south-position` | North-south | North-south | blue | both | – | – | Research checked |
| `knee-on-belly-position` | Knee on belly | Knee on belly | blue | both | – | – | Research checked |
| `mount-position` | Mount | Mount | white | both | `pos-mount` | – | Research checked |
| `back-control-position` | Back control | Back control | white | both | `pos-back-control` | 2 (2 verified) | Research checked |
| `turtle-position` | Turtle | Turtle | white | both | – | – | Draft |
| `standing-base-and-grips` | Standing stance, base and grip fighting | Standing | white | both | – | 1 (1 verified) | Research checked |
| `de-la-riva-guard` | De La Riva Guard | De La Riva | purple | both | – | 1 (1 verified) | Research checked |
| `spider-guard` | Spider Guard | Spider and lasso | purple | gi | – | 1 (1 verified) | Research checked |
| `lasso-guard` | Lasso Guard | Spider and lasso | purple | gi | – | 1 (1 verified) | Research checked |

### Escape (`escape`, 12)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `trap-and-roll-mount-escape` | Trap and roll mount escape | Mount | white | both | – | – | Research checked |
| `elbow-knee-mount-escape` | Elbow-knee mount escape | Mount | white | both | – | – | Research checked |
| `side-control-guard-recovery` | Side control escape to guard | Side control | white | both | – | – | Research checked |
| `side-control-underhook-escape` | Side control underhook escape | Side control | blue | both | – | – | Research checked |
| `back-escape` | Back escape | Back control | white | both | – | – | Draft |
| `knee-on-belly-escape` | Knee on belly escape | Knee on belly | blue | both | – | – | Draft |
| `headlock-escape` | Headlock escape (scarf hold) | Side control | white | both | – | – | Research checked |
| `turtle-escape` | Turtle escape to guard or feet | Turtle | blue | both | – | – | Research checked |
| `armbar-escape-bottom` | Armbar escape from the bottom | Mount | blue | both | – | – | Research checked |
| `north-south-escape` | North-south escape | North-south | blue | both | – | – | Draft |
| `straight-ankle-lock-escape` | Straight ankle lock escape | Leg entanglement | blue | both | – | – | Draft |
| `leg-entanglement-escape` | Leg entanglement escape | Leg entanglement | brown | both | – | 1 (1 verified) | Draft |

### Defence (`defense`, 7)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `posture-in-closed-guard` | Posture in closed guard | Closed guard | white | both | – | – | Draft |
| `armbar-defense-stack` | Armbar defence (stack) | Closed guard | white | both | – | 2 (2 verified) | Draft |
| `triangle-defense-posture` | Triangle defence (posture) | Closed guard | white | both | – | 2 (2 verified) | Draft |
| `rnc-defense` | Rear naked choke defence | Back control | white | both | – | – | Draft |
| `guillotine-defense` | Guillotine defence | Closed guard | white | both | – | 2 (2 verified) | Draft |
| `shoulder-lock-defense` | Americana and kimura defence | Side control | white | both | – | – | Instructor review required |
| `heel-hook-awareness` | Heel hook awareness | Leg entanglement | brown | both | – | 2 (1 verified) | Draft |

### Guard retention (`guard-retention`, 3)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `guard-recovery-frames` | Guard recovery with frames | Open guard | white | both | – | – | Draft |
| `knee-shield-half-guard` | Knee shield half guard | Half guard | blue | both | – | – | Draft |
| `open-guard-basics` | Open guard basics | Open guard | white | both | – | 1 (1 verified) | Research checked |

### Takedown (`takedown`, 7)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `double-leg-takedown` | Double leg takedown | Standing | white | both | – | 1 (1 verified) | Research checked |
| `single-leg-takedown` | Single leg takedown | Standing | blue | both | – | 1 (1 verified) | Draft |
| `osoto-gari` | Osoto gari | Standing | blue | both | – | – | Draft |
| `o-goshi` | O goshi | Standing | blue | both | – | – | Draft |
| `guard-pull` | Guard pull | Standing | white | both | – | 3 (3 verified) | Draft |
| `snap-down` | Snap down | Standing | blue | both | – | – | Draft |
| `collar-drag` | Collar drag | Standing | blue | gi | – | – | Draft |

### Sweep (`sweep`, 9)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `scissor-sweep` | Scissor Sweep | Closed guard | white | both | `tech-scissor-sweep` | 1 (1 verified) | Research checked |
| `hip-bump-sweep` | Hip Bump Sweep | Closed guard | white | both | – | – | Draft |
| `flower-sweep` | Flower Sweep | Closed guard | blue | both | – | – | Draft |
| `butterfly-sweep` | Butterfly Sweep | Butterfly guard | blue | both | – | – | Draft |
| `half-guard-underhook-sweep` | Half Guard Underhook Sweep | Half guard | blue | both | – | – | Draft |
| `tripod-sweep` | Tripod Sweep | Open guard | blue | both | – | – | Research checked |
| `double-ankle-sweep` | Double Ankle Sweep | Open guard | blue | both | – | – | Research checked |
| `single-leg-x-guard` | Single Leg X Guard Sweep | X-guard and single leg X | purple | both | – | 1 (1 verified) | Draft |
| `x-guard-sweep` | X-Guard Sweep | X-guard and single leg X | purple | both | – | – | Draft |

### Guard pass (`pass`, 9)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `closed-guard-opening-standing` | Standing Closed Guard Opening | Closed guard | white | both | – | 1 (1 verified) | Draft |
| `knee-slice-pass` | Knee Slice Pass | Open guard | white | both | – | – | Draft |
| `toreando-pass` | Toreando Pass | Open guard | blue | both | – | 1 (1 verified) | Draft |
| `double-under-pass` | Double Under Pass | Open guard | brown | both | – | – | Draft |
| `over-under-pass` | Over-Under Pass | Open guard | brown | both | – | – | Draft |
| `leg-drag-pass` | Leg Drag Pass | Open guard | brown | both | – | 1 (1 verified) | Draft |
| `closed-guard-opening-kneeling` | Kneeling Closed Guard Opening | Closed guard | white | both | – | – | Research checked |
| `half-guard-pass` | Half Guard Pass (Cross-face and Knee Slide) | Half guard | blue | both | – | – | Research checked |
| `body-lock-pass` | Body Lock Pass | Open guard | brown | both | – | – | Draft |

### Transition (`transition`, 6)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `side-control-to-mount` | Side Control to Mount (Knee Slide) | Side control | white | both | `tech-side-to-mount` | – | Draft |
| `knee-on-belly-from-side-control` | Knee on Belly from Side Control | Side control | blue | both | – | – | Draft |
| `mount-to-back-take` | Mount to Back Take | Mount | white | both | – | – | Draft |
| `back-take-from-turtle` | Back Take from Turtle | Turtle | blue | both | – | – | Draft |
| `arm-drag-to-back` | Arm Drag to Back | Seated guard | blue | both | – | – | Draft |
| `half-guard-back-take` | Half Guard Back Take | Half guard | purple | both | – | – | Draft |

### Control (`control`, 3)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `cross-face-and-underhook` | Cross-Face and Underhook | Side control | white | both | – | – | Draft |
| `seatbelt-control` | Seatbelt Control | Back control | white | both | – | 2 (2 verified) | Research checked |
| `collar-sleeve-grips` | Collar and Sleeve Grips | Open guard | white | gi | – | 1 (1 verified) | Draft |

### Submission (`submission`, 21)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `rear-naked-choke` | Rear Naked Choke | Back control | white | both | `tech-rnc` | – | Research checked |
| `cross-collar-choke-closed-guard` | Cross Collar Choke from Closed Guard | Closed guard | white | gi | – | – | Draft |
| `cross-collar-choke-from-mount` | Cross Collar Choke from Mount | Mount | blue | gi | – | – | Draft |
| `armbar-from-closed-guard` | Armbar from Closed Guard | Closed guard | white | both | – | 1 (1 verified) | Research checked |
| `armbar-from-mount` | Armbar from Mount | Mount | blue | both | – | – | Draft |
| `triangle-choke` | Triangle Choke | Closed guard | white | both | – | 2 (2 verified) | Research checked |
| `kimura-from-closed-guard` | Kimura from Closed Guard | Closed guard | white | both | – | – | Research checked |
| `kimura-from-side-control` | Kimura from Side Control | Side control | blue | both | – | – | Draft |
| `americana-from-mount` | Americana from Mount | Mount | white | both | `tech-americana-mount` | – | Research checked |
| `guillotine-choke` | Guillotine Choke | Closed guard | blue | both | – | 2 (2 verified) | Draft |
| `arm-triangle-choke` | Arm Triangle Choke | Mount | blue | both | – | 1 (1 verified) | Draft |
| `ezekiel-choke` | Ezekiel Choke | Mount | purple | gi | – | 1 (1 verified) | Draft |
| `bow-and-arrow-choke` | Bow and Arrow Choke | Back control | purple | gi | – | – | Instructor review required |
| `omoplata` | Omoplata | Closed guard | purple | both | – | 1 (1 verified) | Draft |
| `straight-ankle-lock` | Straight Ankle Lock | Leg entanglement | blue | both | – | 5 (4 verified) | Draft |
| `kneebar` | Kneebar | Half guard | brown | both | – | 3 (2 verified) | Draft |
| `americana-from-side-control` | Americana from Side Control | Side control | blue | both | – | – | Research checked |
| `north-south-choke` | North-South Choke | North-south | brown | both | – | – | Draft |
| `toe-hold` | Toe Hold (awareness) | Leg entanglement | brown | both | – | 3 (2 verified) | Draft |
| `bicep-slicer` | Bicep Slicer (awareness) | Mount | brown | both | – | 2 (1 verified) | Draft |
| `calf-slicer` | Calf Slicer (awareness) | Turtle | brown | both | – | 2 (1 verified) | Draft |

## 5. Records with a 3D demo

9 records: `hip-escape`, `closed-guard-position`, `side-control-position`, `mount-position`, `back-control-position`, `scissor-sweep`, `side-control-to-mount`, `rear-naked-choke`, `americana-from-mount`.

The other 87 show "No 3D animation yet". All demos are draft; see `docs/animation-registry.md`.

## 6. Legality notes

53 notes on 33 records. 47 are flagged `verified: true` and 6 are `verified: false`.

`verified: true` means the note was checked against the official rule book cited in `docs/research/`. Every IBJJF and ADCC note names its
edition: "IBJJF Rules Book v7.0 (November 2026, in force from 1 January 2027)" and "ADCC Rules and Regulations (edition dated
19 October 2026)".

| Record | IBJJF notes | ADCC notes | General notes |
|---|---|---|---|
| `closed-guard-position` | 1 verified | – | – |
| `back-control-position` | 1 verified | 1 verified | – |
| `armbar-defense-stack` | 1 verified | 1 verified | – |
| `triangle-defense-posture` | 1 verified | 1 verified | – |
| `guillotine-defense` | 2 verified | – | – |
| `double-leg-takedown` | 1 verified | – | – |
| `single-leg-takedown` | 1 verified | – | – |
| `guard-pull` | 2 verified | 1 verified | – |
| `scissor-sweep` | 1 verified | – | – |
| `closed-guard-opening-standing` | 1 verified | – | – |
| `toreando-pass` | 1 verified | – | – |
| `leg-drag-pass` | 1 verified | – | – |
| `seatbelt-control` | 1 verified | 1 verified | – |
| `collar-sleeve-grips` | 1 verified | – | – |
| `armbar-from-closed-guard` | 1 verified | – | – |
| `triangle-choke` | 2 verified | – | – |
| `guillotine-choke` | 2 verified | – | – |
| `arm-triangle-choke` | 1 verified | – | – |
| `ezekiel-choke` | 1 verified | – | – |
| `omoplata` | 1 verified | – | – |
| `straight-ankle-lock` | 3 verified | 1 verified | 1 not verified |
| `kneebar` | 1 verified | 1 verified | 1 not verified |
| `standing-base-and-grips` | 1 verified | – | – |
| `open-guard-basics` | 1 verified | – | – |
| `de-la-riva-guard` | 1 verified | – | – |
| `spider-guard` | 1 verified | – | – |
| `lasso-guard` | 1 verified | – | – |
| `single-leg-x-guard` | 1 verified | – | – |
| `leg-entanglement-escape` | 1 verified | – | – |
| `toe-hold` | 2 verified | – | 1 not verified |
| `bicep-slicer` | 1 verified | – | 1 not verified |
| `calf-slicer` | 1 verified | – | 1 not verified |
| `heel-hook-awareness` | 1 verified | – | 1 not verified |

The other 63 records carry no legality note. That is not a statement that they are legal everywhere. The organiser's current
rule book is the authority.

## 7. Rules for adding records

1. **Ids are permanent.** Never rename, renumber or reuse an id. Journals, progress, game plans and the curriculum store them.
2. **Add, do not edit in place.** Put new records in a new batch file and spread it into `TECHNIQUES` in `index.ts`.
3. **No fabricated sources.** Add sources in `research.ts`, only for pages that were opened, and say what each one backs. Set `researchChecked` only after comparing the text with them. No sources is better than an invented one.
4. **No fabricated techniques.** Only widely taught techniques, described in plain words. If a detail is uncertain, keep it generic and add it to the open questions below.
5. **Safety notes are required** for every submission and every takedown, and expected for anything that loads the neck, spine or knee. Submissions also need `submissionType`, and every choke uses `LIMP_PARTNER` from `shared.ts`.
6. **Draft by default.** Set `reviewStatus: 'draft'`. Set `instructor-reviewed` only when a qualified instructor has reviewed that record, and set `reviewedBy`.
7. **Level is a suggestion.** It equals the belt of the adult stage that first teaches the technique. It is never an official requirement and must not be presented as one.
8. **Legality notes** are `verified: true` only when checked against the rule book edition cited in `docs/research/rules-and-curriculum.md`. Otherwise `verified: false`, and the app shows "Unverified".
9. **References must resolve.** `prerequisites`, `followUps` and `counters` hold ids of existing records, never the record itself.
10. **Run the checks.** Run `npx tsx scripts/check-curriculum.ts --record`, then `techniques.test.ts` and `curriculum.test.ts`. All must pass.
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
- bow-and-arrow-choke: which knee the free hand grips and which way the body swings. Sources disagree, so it is marked "Instructor review required".
- shoulder-lock-defense: the americana half (hide the hand, straighten the arm) has no good source. Marked "Instructor review required".
- armbar-escape-bottom: rests on one instructor's write-up. The hitchhiker roll is only named, because sources differ on the thumb direction.
- single-leg-x-guard: one source puts the outside foot on the far hip. Ours says the hip on the same side, which also keeps clear of knee reaping.
- x-guard-sweep: sources place the two hooks on different legs.
- north-south-choke: hand position and which way to walk for the finish.
- half-guard-back-take: how the head and shoulder come out from under the opponent.
- toe-hold, calf-slicer, bicep-slicer, heel-hook-awareness: awareness pages from one general source plus the rule book. A leg-lock coach should read the defender's steps first.
- hip-bump-sweep: one source teaches an underhook version. Ours reaches over the shoulder.
- cross-collar-choke-closed-guard, guillotine-choke, armbar-from-mount: sources differ on finishing details (`research.ts`).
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
