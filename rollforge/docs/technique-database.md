# ROLLFORGE technique database

Facts in this file were extracted from `src/data/techniques/` on 1 January 2027 by importing the modules and counting.
`validateTechniques()` and `scripts/check-curriculum.ts` reported no problems on that data.

**No record has been reviewed by a qualified instructor.** The text was written by the development team.
119 records were also compared with public sources that were opened and read; those carry the status "Research checked" and
list their sources. Most of those sources are general reference sites, not instructors. The other 43 list sources for only part
of the text.

## 1. Record schema

The type is `Technique` in `src/data/types.ts`. Records live in batch files (`batch1.ts`: 35 records, `batch2.ts`: 36, `batch3.ts`: 11
fundamentals, `batch4.ts`: 14 later-stage records, `batch5.ts`: 66 records added on 1 January 2027 that fill gaps in takedowns, the front headlock, passing, guards, pins and back attacks) and are combined into `TECHNIQUES` in `src/data/techniques/index.ts`. Sources and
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

Total: **162** records.

### By category

| Category | Records |
|---|---|
| Movement | 9 |
| Position | 25 |
| Escape | 17 |
| Defence | 11 |
| Guard retention | 4 |
| Takedown | 17 |
| Sweep | 17 |
| Guard pass | 16 |
| Transition | 8 |
| Control | 5 |
| Submission | 33 |

### By starting position

| Position | Records |
|---|---|
| Solo | 7 |
| Closed guard | 21 |
| Half guard | 15 |
| Side control | 16 |
| North-south | 3 |
| Knee on belly | 3 |
| Mount | 16 |
| Back control | 10 |
| Turtle | 8 |
| Open guard | 18 |
| Standing | 20 |
| Butterfly guard | 2 |
| Seated guard | 1 |
| Leg entanglement | 7 |
| De La Riva | 4 |
| Spider / lasso | 2 |
| X-guard / single-leg X | 4 |
| Front headlock | 5 |

### By attire

| Attire | Records |
|---|---|
| both | 148 |
| gi | 14 |
| nogi | 0 |

Gi-only records: `collar-drag`, `collar-sleeve-grips`, `cross-collar-choke-closed-guard`, `cross-collar-choke-from-mount`, `ezekiel-choke`, `bow-and-arrow-choke`, `spider-guard`, `lasso-guard`, `clock-choke`, `loop-choke`, `lapel-guard`, `baseball-bat-choke`, `bow-and-arrow-escape`, `knee-on-belly-collar-choke`.

### By suggested level

| Level | Records |
|---|---|
| white | 45 |
| blue | 52 |
| purple | 47 |
| brown | 18 |
| black | 0 |

Black belt has no records of its own on purpose: its stage is about refining and teaching the rest.

### Other counts

| Measure | Value |
|---|---|
| Difficulty 1 / 2 / 3 / 4 / 5 | 19 / 64 / 47 / 28 / 4 |
| Role: neutral / bottom / top / attacking-back / defending-back | 32 / 59 / 60 / 6 / 5 |
| Submission type: blood-choke / air-choke / elbow-lock / shoulder-lock / wrist-lock / straight-leg-lock / twisting-leg-lock / compression | 19 / 0 / 3 / 5 / 1 / 2 / 1 / 2 |
| Records with `safety` | 131 (all submissions and takedowns included) |
| Records with `aka` | 154 |
| Records with `grips` | 100 |
| Records with `prerequisites` | 149 |
| Records with `followUps` | 162 |
| Records with `commonReactions` | 155 |
| Records with `counters` | 153 |
| Records with `drills` | 161 |
| Records with `endPosition` | 79 |
| Records with `legality` | 64 |
| Records with `sources` | 162 |
| Records with a 3D demo | 7 |
| `reviewStatus: 'draft'` | 162 |
| `reviewStatus: 'instructor-reviewed'` | 0 |
| Records with `reviewedBy` | 0 |

## 3. Review status

All 162 records have `reviewStatus: 'draft'`. None is `instructor-reviewed` and none has `reviewedBy`; `techniques.test.ts` asserts
it. The Status column in section 4 is the label from `contentStatus()` without a demo status.

### Research checked (119)

The pages were opened on 27 December 2026 or 1 January 2027 (each source in `research.ts` has its date) and the record was compared with them.
`research.ts` says what each page backs and where it differs. This is a comparison by the development team. It is not an instructor's
approval, and the reference sites themselves may be wrong.

| Record | Sources |
|---|---|
| `hip-escape` | [Stephan Kesting, Grapplearts: Ultimate guide to hip movement and shrimping](https://www.grapplearts.com/ultimate-guide-developing-bjj-hip-movement-shrimping/) |
| `bridge-upa-movement` | [The BJJ Atlas: Mount escapes](https://thebjjatlas.com/escapes/mount-escapes); [Stephan Kesting, Grapplearts: Develop a powerful bridge](https://www.grapplearts.com/develop-powerful-bridge-bjj/) |
| `technical-stand-up` | [Jitsu IQ: Technical stand-up](https://jitsuiq.com/movement-mechanics/technical-stand-up.html); [Ultimate Jujitsu: Standing up in base](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/standing-up-in-base/) |
| `back-breakfall` | [ActiveSG Circle (Sport Singapore): How to do a break fall in judo](https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo); [Evolve MMA: BJJ 101, breakfalls](https://evolve-mma.com/blog/bjj-101-breakfalls/) |
| `side-breakfall` | [AKBAN Academy: Yoko ukemi, side break fall](https://www.akban.org/wiki/new_Yoko_ukemi_-_Side_break_fall); [ActiveSG Circle (Sport Singapore): How to do a break fall in judo](https://www.activesgcircle.gov.sg/learn/judo/how-to-do-a-break-fall-in-judo) |
| `closed-guard-position` | [The BJJ Atlas: Closed guard](https://thebjjatlas.com/guard-system/closed-guard); [Ultimate Jujitsu: The guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-guard/) |
| `side-control-position` | [The BJJ Atlas: Side control](https://thebjjatlas.com/immobilizations/side-control); [Ultimate Jujitsu: The side mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-side-mount/) |
| `north-south-position` | [Ultimate Jujitsu: North-south](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/north-south/); [The BJJ Atlas: North-south escapes](https://thebjjatlas.com/escapes/north-south-escapes) |
| `knee-on-belly-position` | [The BJJ Atlas: Knee on belly](https://thebjjatlas.com/immobilizations/knee-on-belly); [Ultimate Jujitsu: Knee on chest or stomach](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/knee-on-chest-stomach/) |
| `mount-position` | [The BJJ Atlas: Front mount](https://thebjjatlas.com/immobilizations/front-mount); [Ultimate Jujitsu: The mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-mount/) |
| `back-control-position` | [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount); [Ultimate Jujitsu: The back mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/positions/the-back-mount/); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos); [ADCC Rules and Regulations](https://adcc-official.com/rules.html) |
| `turtle-position` | [The BJJ Atlas: Turtle escapes](https://thebjjatlas.com/turtle/turtle-escapes); [The BJJ Atlas: Turtle attacks](https://thebjjatlas.com/turtle/turtle-attacks); [Evolve MMA: The complete guide to the turtle position](https://evolve-mma.com/blog/the-complete-guide-to-the-bjj-turtle-position/) |
| `trap-and-roll-mount-escape` | [The BJJ Atlas: Mount escapes](https://thebjjatlas.com/escapes/mount-escapes); [Ultimate Jujitsu: Upward lift escape](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/upward-lift-escape/); [Evolve MMA: 10 fundamental BJJ escapes](https://evolve-mma.com/blog/10-fundamental-bjj-escapes-all-grapplers-should-know/) |
| `elbow-knee-mount-escape` | [The BJJ Atlas: Mount escapes](https://thebjjatlas.com/escapes/mount-escapes); [Elite Sports: How to escape the mount](https://www.elitesports.com/blogs/news/how-to-escape-the-mount-in-bjj) |
| `side-control-guard-recovery` | [Stephan Kesting, Grapplearts: How to escape side control](https://www.grapplearts.com/how-to-escape-side-control/); [John Danaher, written up by BJJ Fanatics: framing from bottom side control](https://bjjfanatics.com/blogs/news/effective-framing-options-from-bottom-side-control-with-john-danaher); [The BJJ Atlas: Side control escapes](https://thebjjatlas.com/escapes/side-control-escapes) |
| `side-control-underhook-escape` | [John Danaher, written up by BJJ Fanatics: framing from bottom side control](https://bjjfanatics.com/blogs/news/effective-framing-options-from-bottom-side-control-with-john-danaher); [The BJJ Atlas: Side control escapes](https://thebjjatlas.com/escapes/side-control-escapes) |
| `posture-in-closed-guard` | [Stephan Kesting, Grapplearts: Guard posture mistakes](https://www.grapplearts.com/bjj-guard-posture-mistakes-thatll-get-killed-mats/); [Stephan Kesting, Grapplearts: Breaking the closed guard](https://www.grapplearts.com/breaking-closed-guard/) |
| `guillotine-defense` | [Stephan Kesting, Grapplearts: Strong side and weak side in the guillotine](https://www.grapplearts.com/strong-weak-side-guillotine-choke/); [Evolve MMA: BJJ 101, the guillotine choke](https://evolve-mma.com/blog/bjj-101-the-guillotine-choke/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `guard-recovery-frames` | [The BJJ Atlas: Guard retention](https://thebjjatlas.com/guard-system/guard-retention); [Evolve MMA: 7 guard recovery fundamentals](https://evolve-mma.com/blog/7-guard-recovery-fundamentals-you-should-know-in-bjj/) |
| `double-leg-takedown` | [Jitsu IQ: Double leg takedown](https://jitsuiq.com/takedowns/double-leg-takedown.html); [The BJJ Atlas: Double leg](https://thebjjatlas.com/standing/double-leg) |
| `single-leg-takedown` | [Evolve MMA: Everything about the single leg takedown](https://evolve-mma.com/blog/everything-you-need-to-know-about-the-single-leg-takedown/); [The BJJ Atlas: Single leg](https://thebjjatlas.com/standing/single-leg) |
| `o-goshi` | [Elite Sports: Basic judo throws](https://www.elitesports.com/blogs/news/basic-judo-throws); [Wikipedia: O goshi](https://en.wikipedia.org/wiki/O_goshi) |
| `guard-pull` | [The BJJ Atlas: Guard pulls](https://thebjjatlas.com/standing/guard-pulls); [Jitsu IQ: Guard pull](https://jitsuiq.com/takedowns/guard-pull.html); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `collar-drag` | [Stephan Kesting, Grapplearts: Collar drag from open guard](https://www.grapplearts.com/collar-drag-from-open-guard/); [Jitsu IQ: Collar drag takedown](https://jitsuiq.com/takedowns/collar-drag-takedown.html) |
| `scissor-sweep` | [The BJJ Atlas: Scissor sweep](https://thebjjatlas.com/sweeps/scissor-sweep); [AKBAN Academy: Scissor sweep](https://www.akban.org/wiki/Scissor_sweep); [Ultimate Jujitsu: Scissor sweep](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/scissor-sweep/) |
| `half-guard-underhook-sweep` | [Evolve MMA: The dogfight position](https://evolve-mma.com/blog/understanding-the-dogfight-position-in-bjj/); [The BJJ Atlas: Half guard](https://thebjjatlas.com/guard-system/half-guard) |
| `tripod-sweep` | [Evolve MMA: Tripod sweep](https://evolve-mma.com/blog/unlocking-the-secrets-of-the-bjj-tripod-sweep/); [Jitsu IQ: Tripod sweep](https://jitsuiq.com/sweeps/tripod-sweep.html) |
| `closed-guard-opening-standing` | [Stephan Kesting, Grapplearts: Breaking the closed guard](https://www.grapplearts.com/breaking-closed-guard/); [The BJJ Atlas: Stack pass](https://thebjjatlas.com/guard-passing/stack-pass) |
| `double-under-pass` | [Evolve MMA: The double under pass](https://evolve-mma.com/blog/how-to-properly-utilize-the-double-under-pass-for-bjj/); [The BJJ Atlas: Stack pass](https://thebjjatlas.com/guard-passing/stack-pass) |
| `knee-on-belly-from-side-control` | [The BJJ Atlas: Knee on belly](https://thebjjatlas.com/immobilizations/knee-on-belly); [Evolve MMA: Why knee on belly is so dominant](https://evolve-mma.com/blog/heres-why-the-knee-on-belly-position-is-so-dominant/) |
| `mount-to-back-take` | [Evolve MMA: The technical mount](https://evolve-mma.com/blog/the-technical-mount-in-bjj-explained/); [Digitsu: Technical mount](https://digitsu.com/t/technical-mount); [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount) |
| `back-take-from-turtle` | [The BJJ Atlas: Turtle attacks](https://thebjjatlas.com/turtle/turtle-attacks); [Digitsu: Turtle to back take](https://digitsu.com/t/turtle-to-back-take); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos); [ADCC Rules and Regulations](https://adcc-official.com/rules.html) |
| `arm-drag-to-back` | [Stephan Kesting, Grapplearts: The arm drag](https://www.grapplearts.com/the-bjj-arm-drag/); [Evolve MMA: The arm drag](https://evolve-mma.com/blog/the-arm-drag-bjjs-silent-game-changer/) |
| `cross-face-and-underhook` | [The BJJ Atlas: Side control](https://thebjjatlas.com/immobilizations/side-control); [Evolve MMA: How to do a crossface](https://evolve-mma.com/blog/how-to-perform-a-crossface-in-bjj/) |
| `seatbelt-control` | [Stephan Kesting, Grapplearts: How to finish the rear naked choke](https://www.grapplearts.com/how-to-finish-rear-naked-choke/); [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `rear-naked-choke` | [Stephan Kesting, Grapplearts: How to finish the rear naked choke](https://www.grapplearts.com/how-to-finish-rear-naked-choke/); [John Danaher, written up by BJJ Fanatics: The rear naked choke](https://bjjfanatics.com/blogs/news/the-perfect-rear-naked-choke-with-john-danaher); [The BJJ Atlas: Rear naked choke](https://thebjjatlas.com/submissions/rear-naked-choke); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `cross-collar-choke-from-mount` | [The BJJ Atlas: Cross collar choke](https://thebjjatlas.com/submissions/cross-collar-choke); [Evolve MMA: BJJ 101, the collar choke](https://evolve-mma.com/blog/bjj-101-collar-choke/); [Wikipedia: Kata juji jime](https://en.wikipedia.org/wiki/Kata_juji_jime); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `armbar-from-closed-guard` | [Ultimate Jujitsu: Armbar from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/arm-bar-from-the-guard/); [The BJJ Atlas: Armbar](https://thebjjatlas.com/submissions/armbar) |
| `triangle-choke` | [Ultimate Jujitsu: Triangle choke from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/chokes/triangle-choke-from-the-guard/); [The BJJ Atlas: Triangle](https://thebjjatlas.com/submissions/triangle); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `kimura-from-closed-guard` | [Ultimate Jujitsu: Kimura from the guard](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/kimura-from-the-guard/); [The BJJ Atlas: Kimura](https://thebjjatlas.com/submissions/kimura) |
| `americana-from-mount` | [The BJJ Atlas: Americana](https://thebjjatlas.com/submissions/americana); [Ultimate Jujitsu: Americana from the mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/americana-from-the-mount/); [Evolve MMA: BJJ 101, the americana](https://evolve-mma.com/blog/bjj-101-the-americana/) |
| `arm-triangle-choke` | [The BJJ Atlas: Arm triangle](https://thebjjatlas.com/submissions/arm-triangle); [Stephan Kesting, Grapplearts: How to do the head and arm choke](https://www.grapplearts.com/how-to-do-the-head-and-arm-choke-aka-kata-gatame/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `ezekiel-choke` | [Evolve MMA: BJJ 101, the ezekiel choke](https://evolve-mma.com/blog/bjj-101-ezekiel-choke/); [The BJJ Atlas: Ezekiel](https://thebjjatlas.com/submissions/ezekiel); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `bow-and-arrow-choke` | [The BJJ Atlas: Bow and arrow](https://thebjjatlas.com/submissions/bow-and-arrow); [Evolve MMA: How to complete the bow and arrow choke](https://evolve-mma.com/blog/how-to-complete-the-bow-and-arrow-choke-in-bjj/); [Elite Sports: Bow and arrow choke](https://www.elitesports.com/blogs/news/bow-and-arrow-choke-in-bjj); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `headlock-escape` | [Stephan Kesting, Grapplearts: How to escape kesa gatame and the headlock](https://www.grapplearts.com/how-to-escape-kesa-gatame-and-the-headlock/); [Ultimate Jujitsu: Headlock escape, arm frame](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-arm-frame/); [Ultimate Jujitsu: Headlock escape, hip roll](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-hip-roll/); [Ultimate Jujitsu: Headlock escape, leg hook](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/head-lock-escape-leg-hook/) |
| `standing-base-and-grips` | [Evolve MMA: How to set up takedowns from the collar tie](https://evolve-mma.com/blog/how-to-set-up-takedowns-from-the-collar-tie-in-bjj/); [Evolve University: How to deal with collar ties](https://evolve-university.com/blog/how-to-deal-with-collar-ties-in-bjj/); [The BJJ Atlas: Grip fighting](https://thebjjatlas.com/standing/grip-fighting) |
| `closed-guard-opening-kneeling` | [Ultimate Jujitsu: Guard escape, push](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/escapes/guard-escape-push/); [Stephan Kesting, Grapplearts: Breaking the closed guard](https://www.grapplearts.com/breaking-closed-guard/) |
| `open-guard-basics` | [The BJJ Atlas: Guard retention](https://thebjjatlas.com/guard-system/guard-retention); [Jitsu IQ: Open guard](https://jitsuiq.com/positions/guard/open-guard.html) |
| `shoulder-lock-defense` | [Stephan Kesting, Grapplearts: How to defend and escape the kimura from side control](https://www.grapplearts.com/how-to-defend-and-escape-the-kimura-from-side-control/); [Stephan Kesting, Grapplearts: 5 kimura counters](https://www.grapplearts.com/5-kimura-counters/); [Roger Gracie, written up by BJJEE: kimura defence](https://www.bjjee.com/articles/master-your-escapes-roger-gracies-kimura-defense-with-game-changing-details/); [Igor Gracie, written up by BJJEE: north-south kimura escape](https://www.bjjee.com/articles/escaping-the-worst-position-in-jiu-jitsu-north-south-kimura-with-this-simple-movement/) |
| `turtle-escape` | [Stephan Kesting, Grapplearts: Turtle escapes](https://www.grapplearts.com/the-cheat-code-for-bjj-turtle-escapes/); [Evolve MMA: 5 best turtle escapes](https://evolve-mma.com/blog/5-best-turtle-escapes-in-bjj/); [The BJJ Atlas: Turtle escapes](https://thebjjatlas.com/turtle/turtle-escapes) |
| `americana-from-side-control` | [Ultimate Jujitsu: Americana from side mount](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/americana-from-side-mount/); [The BJJ Atlas: Americana](https://thebjjatlas.com/submissions/americana) |
| `armbar-escape-bottom` | [Kurt Osiander, written up by BJJ Fanatics: How to escape the armbar](https://bjjfanatics.com/blogs/news/how-to-escape-the-armbar) |
| `double-ankle-sweep` | [Evolve MMA: How to master the double ankle sweep](https://evolve-mma.com/blog/how-to-master-the-double-ankle-sweep-in-bjj/); [Ultimate Jujitsu: Double ankle grab sweep](https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/transitions/double-ankle-grab-sweep/) |
| `half-guard-pass` | [The BJJ Atlas: Half guard passing](https://thebjjatlas.com/guard-passing/half-guard-passing); [Jitsu IQ: Half guard passing](https://jitsuiq.com/guard-passes/half-guard-passing.html) |
| `de-la-riva-guard` | [The BJJ Atlas: De La Riva](https://thebjjatlas.com/guard-system/de-la-riva); [Jitsu IQ: De La Riva](https://jitsuiq.com/positions/guard/de-la-riva.html) |
| `spider-guard` | [The BJJ Atlas: Spider guard](https://thebjjatlas.com/guard-system/spider-guard); [Jitsu IQ: Spider guard](https://jitsuiq.com/positions/guard/spider-guard.html); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `lasso-guard` | [The BJJ Atlas: Lasso guard](https://thebjjatlas.com/guard-system/lasso-guard); [Jitsu IQ: Lasso guard](https://jitsuiq.com/positions/guard/lasso-guard.html); [IBJJF Rules Book v7.0 (November 2026)](https://ibjjf.com/books-videos) |
| `north-south-choke` | [Stephan Kesting, Grapplearts: How to do the north-south choke](https://www.grapplearts.com/how-to-do-the-north-south-choke/); [Evolve MMA: What is the north-south choke](https://evolve-mma.com/blog/what-is-the-north-south-choke-in-bjj/); [The BJJ Atlas: North-south choke](https://thebjjatlas.com/submissions/north-south-choke); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `ankle-pick` | [Jitsu IQ: Ankle pick](https://jitsuiq.com/takedowns/ankle-pick.html); [Evolve MMA: How to use ankle picks](https://evolve-mma.com/blog/heres-how-to-utilize-ankle-picks-for-bjj/) |
| `body-lock-takedown` | [Jitsu IQ: Body lock takedown](https://jitsuiq.com/takedowns/body-lock-takedown.html); [Evolve MMA: The body lock takedown](https://evolve-mma.com/blog/how-to-use-the-body-lock-takedown-in-bjj-and-wrestling/) |
| `ouchi-gari` | [Elite Sports (Silvano Costa): Basic judo throws](https://www.elitesports.com/blogs/news/basic-judo-throws); [Wikipedia: O uchi gari](https://en.wikipedia.org/wiki/Ouchi_gari) |
| `seoi-nage` | [Wikipedia: Seoi nage](https://en.wikipedia.org/wiki/Seoi_nage); [Elite Sports (Silvano Costa): Basic judo throws](https://www.elitesports.com/blogs/news/basic-judo-throws); [Evolve MMA: Seoi nage for BJJ](https://evolve-mma.com/blog/what-is-the-seoi-nage-and-how-it-works-for-bjj/) |
| `uchi-mata` | [Jitsu IQ: Uchi mata](https://jitsuiq.com/takedowns/uchi-mata.html); [Evolve MMA: The uchi mata in BJJ](https://evolve-mma.com/blog/how-to-master-the-uchi-mata-in-bjj/); [Wikipedia: Uchi mata](https://en.wikipedia.org/wiki/Uchi_mata) |
| `harai-goshi` | [Evolve MMA: The harai goshi for BJJ](https://evolve-mma.com/blog/understanding-the-harai-goshi-for-bjj/); [Wikipedia: Harai goshi](https://en.wikipedia.org/wiki/Harai_goshi) |
| `deashi-harai` | [Elite Sports (Silvano Costa): Basic judo throws](https://www.elitesports.com/blogs/news/basic-judo-throws); [Evolve MMA: Foot sweeps in BJJ](https://evolve-mma.com/blog/what-you-should-know-about-foot-sweeps-in-bjj/) |
| `tomoe-nage` | [Jitsu IQ: Tomoe nage](https://jitsuiq.com/takedowns/tomoe-nage.html); [Wikipedia: Tomoe nage](https://en.wikipedia.org/wiki/Tomoe_nage) |
| `sumi-gaeshi` | [Wikipedia: Sumi gaeshi](https://en.wikipedia.org/wiki/Sumi_gaeshi); [Evolve MMA: Countering takedowns in no-gi](https://evolve-mma.com/blog/5-ways-to-counter-takedowns-in-no-gi-bjj/) |
| `front-headlock-position` | [Jitsu IQ: Front headlock](https://jitsuiq.com/grips/body-grips/front-headlock.html); [Evolve MMA: Three uses of the front headlock](https://evolve-mma.com/blog/3-ways-to-use-the-front-headlock-in-bjj/) |
| `front-headlock-escape` | [Evolve University: How to escape from the front headlock](https://evolve-university.com/blog/how-to-escape-from-the-front-headlock/); [Jitsu IQ: Front headlock](https://jitsuiq.com/grips/body-grips/front-headlock.html) |
| `darce-choke` | [Evolve MMA: BJJ 101, the anaconda choke](https://evolve-mma.com/blog/bjj-101-anaconda-choke/); [Jitsu IQ: D'Arce choke](https://jitsuiq.com/submissions/chokes/darce-choke.html); [Stephan Kesting, Grapplearts: D'Arce choke against the half guard](https://www.grapplearts.com/step-by-step-darce-choke-vs-the-half-guard/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `anaconda-choke` | [The BJJ Atlas: Anaconda choke](https://thebjjatlas.com/submissions/anaconda); [Jitsu IQ: Anaconda choke](https://jitsuiq.com/submissions/chokes/anaconda.html); [Stephan Kesting, Grapplearts: The anaconda choke](https://www.grapplearts.com/the-anaconda-choke/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `darce-choke-defense` | [Stephan Kesting, Grapplearts: Brabo choke defense](https://www.grapplearts.com/brabo-choke-defense/); [Jitsu IQ: D'Arce choke](https://jitsuiq.com/submissions/chokes/darce-choke.html) |
| `von-flue-choke` | [Stephan Kesting, Grapplearts: The Von Flue choke](https://www.grapplearts.com/how-to-do-the-von-flue-choke/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `clock-choke` | [The BJJ Atlas: Clock choke](https://thebjjatlas.com/submissions/clock-choke); [Evolve MMA: The clock choke](https://evolve-mma.com/blog/how-to-perform-the-clock-choke-in-bjj/); [Stephan Kesting, Grapplearts: Clock choke](https://www.grapplearts.com/clock-choke/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `granby-roll` | [Jitsu IQ: Granby roll](https://jitsuiq.com/movement-mechanics/granby-roll.html); [The BJJ Atlas: Guard retention](https://thebjjatlas.com/guard-system/guard-retention) |
| `sit-out` | [Jitsu IQ: Sit-out](https://jitsuiq.com/movement-mechanics/sit-out.html); [The BJJ Atlas: Turtle escapes](https://thebjjatlas.com/turtle/turtle-escapes) |
| `lumberjack-sweep` | [Jitsu IQ: Lumberjack sweep](https://jitsuiq.com/sweeps/lumberjack-sweep.html); [Evolve MMA: The lumberjack sweep](https://evolve-mma.com/blog/what-is-the-lumberjack-sweep-in-bjj/) |
| `omoplata-sweep` | [Evolve MMA: The omoplata sweep](https://evolve-mma.com/blog/how-to-perform-the-omoplata-sweep-in-bjj/); [The BJJ Atlas: Omoplata](https://thebjjatlas.com/submissions/omoplata) |
| `omoplata-defense` | [Stephan Kesting, Grapplearts: An omoplata escape](https://www.grapplearts.com/my-favourite-omoplata-escape/); [The BJJ Atlas: Omoplata](https://thebjjatlas.com/submissions/omoplata) |
| `loop-choke` | [The BJJ Atlas: Loop choke](https://thebjjatlas.com/submissions/loop-choke); [Evolve MMA: The loop choke](https://evolve-mma.com/blog/how-to-use-the-loop-choke-in-bjj/); [Jitsu IQ: Loop choke](https://jitsuiq.com/submissions/chokes/loop-choke.html); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `wrist-lock` | [The BJJ Atlas: Wrist lock](https://thebjjatlas.com/submissions/wrist-lock); [Jitsu IQ: Wrist lock](https://jitsuiq.com/submissions/locks/joint-locks/wrist-lock.html); [Evolve MMA: Wrist locks in BJJ](https://evolve-mma.com/blog/heres-what-you-need-to-know-about-wrist-locks-in-bjj/) |
| `hitchhiker-escape` | [Evolve MMA: The hitchhiker escape](https://evolve-mma.com/blog/what-is-the-hitchhiker-escape-in-bjj/); [Stephan Kesting, Grapplearts: The fastest armbar escape](https://www.grapplearts.com/the-fastest-armbar-escape/) |
| `stack-pass` | [The BJJ Atlas: Stack pass](https://thebjjatlas.com/guard-passing/stack-pass); [Jitsu IQ: Stack pass](https://jitsuiq.com/guard-passes/stack-pass.html) |
| `x-pass` | [Evolve MMA: The X-pass](https://evolve-mma.com/blog/how-to-do-an-x-pass-in-bjj/); [The BJJ Atlas: Speed passing](https://thebjjatlas.com/guard-passing/speed-passing) |
| `smash-pass` | [The BJJ Atlas: Smash pass](https://thebjjatlas.com/guard-passing/smash-pass); [Jitsu IQ: Crossface smash pass](https://jitsuiq.com/guard-passes/crossface-smash-pass.html); [Evolve MMA: The smash pass](https://evolve-mma.com/blog/what-is-the-smash-pass-in-bjj/) |
| `leg-weave-pass` | [Stephan Kesting, Grapplearts: The leg weave pass](https://www.grapplearts.com/how-to-do-the-leg-weave-guard-pass/); [Evolve MMA: The leg weave pass](https://evolve-mma.com/blog/how-to-perform-the-leg-weave-pass-in-bjj/) |
| `backstep-pass` | [Jitsu IQ: Backstep pass](https://jitsuiq.com/guard-passes/backstep-pass.html); [The BJJ Atlas: Knee cut](https://thebjjatlas.com/guard-passing/knee-cut) |
| `hip-switch-pass` | [Jitsu IQ: Hip switch pass](https://jitsuiq.com/guard-passes/hip-switch-pass.html); [The BJJ Atlas: Half guard passing](https://thebjjatlas.com/guard-passing/half-guard-passing) |
| `headquarters-position` | [Jitsu IQ: Headquarters](https://jitsuiq.com/positions/guard/headquarters.html); [Evolve MMA: Headquarters passing](https://evolve-mma.com/blog/understanding-headquarters-passing-in-bjj/) |
| `deep-half-guard` | [The BJJ Atlas: Deep half guard](https://thebjjatlas.com/guard-system/deep-half-guard); [Jitsu IQ: Deep half guard](https://jitsuiq.com/positions/guard/deep-half-guard.html); [Evolve MMA: Deep half guard](https://evolve-mma.com/blog/bjj-101-deep-half-guard/) |
| `waiter-sweep` | [The BJJ Atlas: Waiter sweep](https://thebjjatlas.com/sweeps/waiter-sweep); [Jitsu IQ: Deep half guard](https://jitsuiq.com/positions/guard/deep-half-guard.html) |
| `half-butterfly-sweep` | [Evolve MMA: The half butterfly guard](https://evolve-mma.com/blog/an-introduction-to-the-half-butterfly-guard-in-bjj/); [Stephan Kesting, Grapplearts: The butterfly sweep from half guard](https://www.grapplearts.com/the-butterfly-sweep-from-half-guard/) |
| `butterfly-guard-position` | [The BJJ Atlas: Butterfly guard](https://thebjjatlas.com/guard-system/butterfly-guard); [Jitsu IQ: Butterfly guard](https://jitsuiq.com/positions/guard/butterfly-guard.html) |
| `reverse-de-la-riva-guard` | [Jitsu IQ: Reverse De la Riva](https://jitsuiq.com/positions/guard/reverse-de-la-riva.html); [Evolve MMA: The reverse De la Riva guard](https://evolve-mma.com/blog/what-is-the-reverse-de-la-riva-guard-in-bjj/) |
| `x-guard-position` | [The BJJ Atlas: X-guard](https://thebjjatlas.com/guard-system/x-guard); [Jitsu IQ: X-guard](https://jitsuiq.com/positions/guard/x-guard.html); [Stephan Kesting, Grapplearts: What is the X-guard](https://www.grapplearts.com/what-is-the-x-guard/) |
| `de-la-riva-sweep` | [The BJJ Atlas: De la Riva sweep](https://thebjjatlas.com/sweeps/dlr-sweep); [Jitsu IQ: De la Riva sweep](https://jitsuiq.com/sweeps/de-la-riva-sweep.html) |
| `berimbolo` | [The BJJ Atlas: Berimbolo](https://thebjjatlas.com/sweeps/berimbolo); [Jitsu IQ: Berimbolo](https://jitsuiq.com/movement-mechanics/berimbolo.html); [Evolve MMA: Using the berimbolo](https://evolve-mma.com/blog/when-and-how-should-i-use-the-berimbolo-in-bjj/) |
| `single-leg-x-sweep` | [The BJJ Atlas: Single-leg X sweep](https://thebjjatlas.com/sweeps/single-leg-x-sweep); [Jitsu IQ: Single-leg X guard](https://jitsuiq.com/positions/guard/single-leg-x-guard.html) |
| `balloon-sweep` | [Jitsu IQ: Balloon sweep](https://jitsuiq.com/sweeps/balloon-sweep.html); [Evolve MMA: The overhead sweep](https://evolve-mma.com/blog/3-reasons-why-you-need-the-overhead-sweep-in-bjj/) |
| `k-guard` | [The BJJ Atlas: K-guard](https://thebjjatlas.com/guard-system/k-guard); [Evolve MMA: The K-guard](https://evolve-mma.com/blog/an-introduction-to-the-k-guard-in-bjj/) |
| `fifty-fifty-guard` | [The BJJ Atlas: 50/50 guard](https://thebjjatlas.com/guard-system/50-50); [Evolve MMA: The 50/50 guard](https://evolve-mma.com/blog/what-is-the-50-50-guard-in-bjj/); [Jitsu IQ: 50/50 guard](https://jitsuiq.com/positions/guard/fifty-fifty-guard.html) |
| `lapel-guard` | [The BJJ Atlas: Lapel guard](https://thebjjatlas.com/guard-system/lapel-guard); [Evolve MMA: BJJ lapel guards](https://evolve-mma.com/blog/ultimate-guide-to-bjj-lapel-guards/) |
| `kesa-gatame` | [Evolve MMA: The kesa gatame pin](https://evolve-mma.com/blog/understanding-the-kesa-gatame-pin-in-bjj/); [Stephan Kesting, Grapplearts: Kesa gatame in BJJ](https://www.grapplearts.com/kesa-gatame-in-bjj-an-unorthodox-position/); [Wikipedia: Kesa gatame](https://en.wikipedia.org/wiki/Kesa-gatame) |
| `baseball-bat-choke` | [The BJJ Atlas: Baseball bat choke](https://thebjjatlas.com/submissions/baseball-bat-choke); [Jitsu IQ: Baseball choke](https://jitsuiq.com/submissions/chokes/baseball-choke.html); [Evolve MMA: The baseball choke](https://evolve-mma.com/blog/bjj-101-baseball-choke/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `armbar-from-side-control` | [Stephan Kesting, Grapplearts: Two armbars from side control](https://www.grapplearts.com/two-powerful-armbars-from-side-control/) |
| `triangle-from-side-control` | [Stephan Kesting, Grapplearts: Triangle choke from side control](https://www.grapplearts.com/triangle-choke-from-side-control/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `buggy-choke` | [The BJJ Atlas: Buggy choke](https://thebjjatlas.com/submissions/buggy-choke); [Jitsu IQ: Buggy choke](https://jitsuiq.com/submissions/chokes/buggy-choke.html); [Evolve MMA: The buggy choke](https://evolve-mma.com/blog/what-is-the-buggy-choke-in-bjj/); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `high-mount` | [Jitsu IQ: High mount](https://jitsuiq.com/positions/mount/high-mount.html); [The BJJ Atlas: Front mount](https://thebjjatlas.com/immobilizations/front-mount) |
| `technical-mount` | [Jitsu IQ: Technical mount](https://jitsuiq.com/positions/mount/technical-mount.html); [Evolve MMA: The technical mount](https://evolve-mma.com/blog/the-technical-mount-in-bjj-explained/) |
| `s-mount` | [Jitsu IQ: S-mount](https://jitsuiq.com/positions/mount/s-mount.html); [Evolve MMA: The S-mount](https://evolve-mma.com/blog/how-to-perform-the-s-mount-in-bjj/); [The BJJ Atlas: Front mount](https://thebjjatlas.com/immobilizations/front-mount) |
| `mounted-triangle` | [The BJJ Atlas: Mounted triangle](https://thebjjatlas.com/submissions/mounted-triangle); [Jitsu IQ: Mounted triangle](https://jitsuiq.com/submissions/chokes/mounted-triangle.html); [MedlinePlus (US National Library of Medicine): Unconsciousness, first aid](https://medlineplus.gov/ency/article/000022.htm) |
| `body-triangle` | [The BJJ Atlas: Body triangle](https://thebjjatlas.com/immobilizations/body-triangle); [The BJJ Atlas: Back mount](https://thebjjatlas.com/immobilizations/back-mount); [Evolve MMA: A stronger body triangle](https://evolve-mma.com/blog/3-ways-to-secure-a-stronger-body-triangle-in-bjj/) |
| `crucifix` | [The BJJ Atlas: Crucifix](https://thebjjatlas.com/submissions/crucifix); [Jitsu IQ: Crucifix](https://jitsuiq.com/positions/back/crucifix.html); [Evolve MMA: The crucifix](https://evolve-mma.com/blog/bjj-101-the-crucifix/) |
| `crucifix-escape` | [Stephan Kesting, Grapplearts: Crucifix defenses](https://www.grapplearts.com/crucifix-defences-bjj/) |
| `bow-and-arrow-escape` | [Stephan Kesting, Grapplearts: A bow and arrow choke escape](https://www.grapplearts.com/bow-arrow-choke-escape/) |
| `backdoor-escape` | [Jitsu IQ: Backdoor escape](https://jitsuiq.com/escapes/backdoor-escape.html); [Evolve MMA: The backdoor escape](https://evolve-mma.com/blog/mastering-the-backdoor-escape-in-bjj/) |
| `toe-hold-defense` | [Evolve MMA: Escaping the toe hold](https://evolve-mma.com/blog/5-ways-to-escape-the-toe-hold-in-bjj/); [The BJJ Atlas: Leg lock defense](https://thebjjatlas.com/leg-locks/leg-lock-defense) |
| `leg-pummeling` | [Jitsu IQ: Leg pummeling](https://jitsuiq.com/movement-mechanics/leg-pummeling.html); [Evolve MMA: Seven guard recovery fundamentals](https://evolve-mma.com/blog/7-guard-recovery-fundamentals-you-should-know-in-bjj/) |
| `standing-guillotine-defense` | [Stephan Kesting, Grapplearts: Standing guillotine choke escapes](https://www.grapplearts.com/standing-guillotine-choke-escapes/) |

### Partly sourced (43)

Sources are listed, but only one general publisher (or not every part of the text) was compared, so these are not marked research checked.

`forward-roll`, `sprawl`, `half-guard-position`, `back-escape`, `knee-on-belly-escape`, `armbar-defense-stack`, `triangle-defense-posture`, `rnc-defense`, `knee-shield-half-guard`, `osoto-gari`, `snap-down`, `hip-bump-sweep`, `flower-sweep`, `butterfly-sweep`, `knee-slice-pass`, `toreando-pass`, `over-under-pass`, `leg-drag-pass`, `side-control-to-mount`, `collar-sleeve-grips`, `cross-collar-choke-closed-guard`, `armbar-from-mount`, `kimura-from-side-control`, `guillotine-choke`, `omoplata`, `straight-ankle-lock`, `kneebar`, `north-south-escape`, `single-leg-x-guard`, `x-guard-sweep`, `half-guard-back-take`, `body-lock-pass`, `straight-ankle-lock-escape`, `leg-entanglement-escape`, `toe-hold`, `bicep-slicer`, `calf-slicer`, `heel-hook-awareness`, `duck-under`, `firemans-carry`, `front-headlock-go-behind`, `deep-half-guard-pass`, `knee-on-belly-collar-choke`.

## 4. Records by category

The 3D demo column gives the demo id from `src/demos/`. The legality column gives the number of notes and how many are
flagged `verified` in the data.

### Movement (`movement`, 9)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `hip-escape` | Hip escape (shrimp) | Solo | white | both | `tech-hip-escape` | – | Research checked |
| `bridge-upa-movement` | Bridge (upa) | Solo | white | both | – | – | Research checked |
| `technical-stand-up` | Technical stand-up | Solo | white | both | – | – | Research checked |
| `back-breakfall` | Back breakfall | Solo | white | both | – | – | Research checked |
| `side-breakfall` | Side breakfall | Solo | white | both | – | – | Research checked |
| `forward-roll` | Forward roll | Solo | white | both | – | – | Draft |
| `sprawl` | Sprawl | Solo | white | both | – | – | Draft |
| `granby-roll` | Granby Roll | Turtle | blue | both | – | – | Research checked |
| `sit-out` | Sit-Out | Turtle | blue | both | – | – | Research checked |

### Position (`position`, 25)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `closed-guard-position` | Closed guard | Closed guard | white | both | `pos-closed-guard` | 1 (1 verified) | Research checked |
| `half-guard-position` | Half guard | Half guard | white | both | – | – | Draft |
| `side-control-position` | Side control | Side control | white | both | `pos-side-control` | – | Research checked |
| `north-south-position` | North-south | North-south | blue | both | – | – | Research checked |
| `knee-on-belly-position` | Knee on belly | Knee on belly | blue | both | – | – | Research checked |
| `mount-position` | Mount | Mount | white | both | `pos-mount` | – | Research checked |
| `back-control-position` | Back control | Back control | white | both | `pos-back-control` | 2 (2 verified) | Research checked |
| `turtle-position` | Turtle | Turtle | white | both | – | – | Research checked |
| `standing-base-and-grips` | Standing stance, base and grip fighting | Standing | white | both | – | 1 (1 verified) | Research checked |
| `de-la-riva-guard` | De La Riva Guard | De La Riva | purple | both | – | 1 (1 verified) | Research checked |
| `spider-guard` | Spider Guard | Spider / lasso | purple | gi | – | 1 (1 verified) | Research checked |
| `lasso-guard` | Lasso Guard | Spider / lasso | purple | gi | – | 1 (1 verified) | Research checked |
| `front-headlock-position` | Front Headlock | Front headlock | blue | both | – | – | Research checked |
| `headquarters-position` | Headquarters Position | Open guard | purple | both | – | 1 (1 verified) | Research checked |
| `deep-half-guard` | Deep Half Guard | Half guard | purple | both | – | 1 (1 verified) | Research checked |
| `butterfly-guard-position` | Butterfly Guard | Butterfly guard | blue | both | – | – | Research checked |
| `reverse-de-la-riva-guard` | Reverse De la Riva Guard | De La Riva | purple | both | – | 1 (1 verified) | Research checked |
| `x-guard-position` | X-Guard | X-guard / single-leg X | purple | both | – | 1 (1 verified) | Research checked |
| `k-guard` | K-Guard | Open guard | brown | both | – | 1 (1 verified) | Research checked |
| `fifty-fifty-guard` | Fifty-Fifty Guard | Leg entanglement | brown | both | – | 2 (1 verified) | Research checked |
| `lapel-guard` | Lapel Guard | Open guard | brown | gi | – | 1 (1 verified) | Research checked |
| `kesa-gatame` | Kesa Gatame | Side control | blue | both | – | – | Research checked |
| `high-mount` | High Mount | Mount | blue | both | – | – | Research checked |
| `technical-mount` | Technical Mount | Mount | blue | both | – | – | Research checked |
| `s-mount` | S-Mount | Mount | purple | both | – | – | Research checked |

### Escape (`escape`, 17)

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
| `front-headlock-escape` | Front Headlock Escape | Front headlock | blue | both | – | – | Research checked |
| `hitchhiker-escape` | Hitchhiker Escape | Closed guard | purple | both | – | – | Research checked |
| `crucifix-escape` | Crucifix Escape | Back control | purple | both | – | – | Research checked |
| `bow-and-arrow-escape` | Bow and Arrow Choke Escape | Back control | blue | gi | – | – | Research checked |
| `backdoor-escape` | Backdoor Escape | Back control | purple | both | – | – | Research checked |

### Defence (`defense`, 11)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `posture-in-closed-guard` | Posture in closed guard | Closed guard | white | both | – | – | Research checked |
| `armbar-defense-stack` | Armbar defense (stack) | Closed guard | white | both | – | 2 (2 verified) | Draft |
| `triangle-defense-posture` | Triangle defense (posture) | Closed guard | white | both | – | 2 (2 verified) | Draft |
| `rnc-defense` | Rear naked choke defense | Back control | white | both | – | – | Draft |
| `guillotine-defense` | Guillotine defense | Closed guard | white | both | – | 2 (2 verified) | Research checked |
| `shoulder-lock-defense` | Americana and kimura defense | Side control | white | both | – | – | Research checked |
| `heel-hook-awareness` | Heel hook awareness | Leg entanglement | brown | both | – | 2 (1 verified) | Draft |
| `darce-choke-defense` | D'Arce Choke Defense | Half guard | blue | both | – | – | Research checked |
| `omoplata-defense` | Omoplata Defense | Closed guard | blue | both | – | – | Research checked |
| `toe-hold-defense` | Toe Hold Defense | Leg entanglement | brown | both | – | 1 (1 verified) | Research checked |
| `standing-guillotine-defense` | Standing Guillotine Defense | Standing | blue | both | – | 1 (1 verified) | Research checked |

### Guard retention (`guard-retention`, 4)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `guard-recovery-frames` | Guard recovery with frames | Open guard | white | both | – | – | Research checked |
| `knee-shield-half-guard` | Knee shield half guard | Half guard | blue | both | – | – | Draft |
| `open-guard-basics` | Open guard basics | Open guard | white | both | – | 1 (1 verified) | Research checked |
| `leg-pummeling` | Leg Pummeling | Open guard | blue | both | – | – | Research checked |

### Takedown (`takedown`, 17)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `double-leg-takedown` | Double leg takedown | Standing | white | both | – | 1 (1 verified) | Research checked |
| `single-leg-takedown` | Single leg takedown | Standing | blue | both | – | 1 (1 verified) | Research checked |
| `osoto-gari` | Osoto gari | Standing | blue | both | – | – | Draft |
| `o-goshi` | O goshi | Standing | blue | both | – | – | Research checked |
| `guard-pull` | Guard pull | Standing | white | both | – | 3 (3 verified) | Research checked |
| `snap-down` | Snap down | Standing | blue | both | – | – | Draft |
| `collar-drag` | Collar drag | Standing | blue | gi | – | – | Research checked |
| `ankle-pick` | Ankle Pick | Standing | blue | both | – | – | Research checked |
| `body-lock-takedown` | Body Lock Takedown | Standing | blue | both | – | – | Research checked |
| `ouchi-gari` | Ouchi gari | Standing | blue | both | – | – | Research checked |
| `seoi-nage` | Seoi nage | Standing | purple | both | – | – | Research checked |
| `uchi-mata` | Uchi mata | Standing | purple | both | – | – | Research checked |
| `harai-goshi` | Harai goshi | Standing | purple | both | – | – | Research checked |
| `deashi-harai` | Deashi harai | Standing | purple | both | – | – | Research checked |
| `firemans-carry` | Fireman's Carry | Standing | purple | both | – | – | Draft |
| `tomoe-nage` | Tomoe nage | Standing | purple | both | – | – | Research checked |
| `sumi-gaeshi` | Sumi gaeshi | Standing | purple | both | – | – | Research checked |

### Sweep (`sweep`, 17)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `scissor-sweep` | Scissor Sweep | Closed guard | white | both | – | 1 (1 verified) | Research checked |
| `hip-bump-sweep` | Hip Bump Sweep | Closed guard | white | both | – | – | Draft |
| `flower-sweep` | Flower Sweep | Closed guard | blue | both | – | – | Draft |
| `butterfly-sweep` | Butterfly Sweep | Butterfly guard | blue | both | – | – | Draft |
| `half-guard-underhook-sweep` | Half Guard Underhook Sweep | Half guard | blue | both | – | – | Research checked |
| `tripod-sweep` | Tripod Sweep | Open guard | blue | both | – | – | Research checked |
| `double-ankle-sweep` | Double Ankle Sweep | Open guard | blue | both | – | – | Research checked |
| `single-leg-x-guard` | Single Leg X Guard Sweep | X-guard / single-leg X | purple | both | – | 1 (1 verified) | Draft |
| `x-guard-sweep` | X-Guard Sweep | X-guard / single-leg X | purple | both | – | – | Draft |
| `lumberjack-sweep` | Lumberjack Sweep | Closed guard | blue | both | – | 1 (1 verified) | Research checked |
| `omoplata-sweep` | Omoplata Sweep | Closed guard | purple | both | – | 2 (1 verified) | Research checked |
| `waiter-sweep` | Waiter Sweep | Half guard | purple | both | – | 1 (1 verified) | Research checked |
| `half-butterfly-sweep` | Half Butterfly Sweep | Half guard | purple | both | – | – | Research checked |
| `de-la-riva-sweep` | De la Riva Sweep | De La Riva | purple | both | – | 1 (1 verified) | Research checked |
| `berimbolo` | Berimbolo | De La Riva | brown | both | – | 1 (1 verified) | Research checked |
| `single-leg-x-sweep` | Single-Leg X Sweep | X-guard / single-leg X | purple | both | – | 2 (2 verified) | Research checked |
| `balloon-sweep` | Balloon Sweep | Open guard | purple | both | – | – | Research checked |

### Guard pass (`pass`, 16)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `closed-guard-opening-standing` | Standing Closed Guard Opening | Closed guard | white | both | – | 1 (1 verified) | Research checked |
| `knee-slice-pass` | Knee Slice Pass | Open guard | white | both | – | – | Draft |
| `toreando-pass` | Toreando Pass | Open guard | blue | both | – | 1 (1 verified) | Draft |
| `double-under-pass` | Double Under Pass | Open guard | brown | both | – | – | Research checked |
| `over-under-pass` | Over-Under Pass | Open guard | brown | both | – | – | Draft |
| `leg-drag-pass` | Leg Drag Pass | Open guard | brown | both | – | 1 (1 verified) | Draft |
| `closed-guard-opening-kneeling` | Kneeling Closed Guard Opening | Closed guard | white | both | – | – | Research checked |
| `half-guard-pass` | Half Guard Pass (Cross-face and Knee Slide) | Half guard | blue | both | – | – | Research checked |
| `body-lock-pass` | Body Lock Pass | Open guard | brown | both | – | – | Draft |
| `stack-pass` | Stack Pass | Open guard | blue | both | – | 1 (1 verified) | Research checked |
| `x-pass` | X-Pass | Open guard | blue | both | – | 1 (1 verified) | Research checked |
| `smash-pass` | Smash Pass | Half guard | purple | both | – | – | Research checked |
| `leg-weave-pass` | Leg Weave Pass | Half guard | purple | both | – | 1 (1 verified) | Research checked |
| `backstep-pass` | Backstep Pass | Half guard | purple | both | – | – | Research checked |
| `hip-switch-pass` | Hip Switch Pass | Half guard | purple | both | – | – | Research checked |
| `deep-half-guard-pass` | Passing Deep Half Guard | Half guard | brown | both | – | – | Draft |

### Transition (`transition`, 8)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `side-control-to-mount` | Side Control to Mount (Knee Slide) | Side control | white | both | `tech-side-to-mount` | – | Draft |
| `knee-on-belly-from-side-control` | Knee on Belly from Side Control | Side control | blue | both | – | – | Research checked |
| `mount-to-back-take` | Mount to Back Take | Mount | white | both | – | – | Research checked |
| `back-take-from-turtle` | Back Take from Turtle | Turtle | blue | both | – | – | Research checked |
| `arm-drag-to-back` | Arm Drag to Back | Seated guard | blue | both | – | – | Research checked |
| `half-guard-back-take` | Half Guard Back Take | Half guard | purple | both | – | – | Draft |
| `duck-under` | Duck Under | Standing | blue | both | – | – | Draft |
| `front-headlock-go-behind` | Go Behind from Front Headlock | Front headlock | blue | both | – | – | Draft |

### Control (`control`, 5)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `cross-face-and-underhook` | Cross-Face and Underhook | Side control | white | both | – | – | Research checked |
| `seatbelt-control` | Seatbelt Control | Back control | white | both | – | 2 (2 verified) | Research checked |
| `collar-sleeve-grips` | Collar and Sleeve Grips | Open guard | white | gi | – | 1 (1 verified) | Draft |
| `body-triangle` | Body Triangle | Back control | purple | both | – | 2 (2 verified) | Research checked |
| `crucifix` | Crucifix | Turtle | purple | both | – | 1 (1 verified) | Research checked |

### Submission (`submission`, 33)

| id | Name | Position | Level | Attire | 3D demo | Legality notes | Status |
|---|---|---|---|---|---|---|---|
| `rear-naked-choke` | Rear Naked Choke | Back control | white | both | – | – | Research checked |
| `cross-collar-choke-closed-guard` | Cross Collar Choke from Closed Guard | Closed guard | white | gi | – | – | Draft |
| `cross-collar-choke-from-mount` | Cross Collar Choke from Mount | Mount | blue | gi | – | – | Research checked |
| `armbar-from-closed-guard` | Armbar from Closed Guard | Closed guard | white | both | – | 1 (1 verified) | Research checked |
| `armbar-from-mount` | Armbar from Mount | Mount | blue | both | – | – | Draft |
| `triangle-choke` | Triangle Choke | Closed guard | white | both | – | 2 (2 verified) | Research checked |
| `kimura-from-closed-guard` | Kimura from Closed Guard | Closed guard | white | both | – | – | Research checked |
| `kimura-from-side-control` | Kimura from Side Control | Side control | blue | both | – | – | Draft |
| `americana-from-mount` | Americana from Mount | Mount | white | both | `tech-americana-mount` | – | Research checked |
| `guillotine-choke` | Guillotine Choke | Closed guard | blue | both | – | 2 (2 verified) | Draft |
| `arm-triangle-choke` | Arm Triangle Choke | Mount | blue | both | – | 1 (1 verified) | Research checked |
| `ezekiel-choke` | Ezekiel Choke | Mount | purple | gi | – | 1 (1 verified) | Research checked |
| `bow-and-arrow-choke` | Bow and Arrow Choke | Back control | purple | gi | – | – | Research checked |
| `omoplata` | Omoplata | Closed guard | purple | both | – | 1 (1 verified) | Draft |
| `straight-ankle-lock` | Straight Ankle Lock | Leg entanglement | blue | both | – | 5 (4 verified) | Draft |
| `kneebar` | Kneebar | Half guard | brown | both | – | 3 (2 verified) | Draft |
| `americana-from-side-control` | Americana from Side Control | Side control | blue | both | – | – | Research checked |
| `north-south-choke` | North-South Choke | North-south | brown | both | – | – | Research checked |
| `toe-hold` | Toe Hold (awareness) | Leg entanglement | brown | both | – | 3 (2 verified) | Draft |
| `bicep-slicer` | Bicep Slicer (awareness) | Mount | brown | both | – | 2 (1 verified) | Draft |
| `calf-slicer` | Calf Slicer (awareness) | Turtle | brown | both | – | 2 (1 verified) | Draft |
| `darce-choke` | D'Arce Choke | Front headlock | purple | both | – | 2 (0 verified) | Research checked |
| `anaconda-choke` | Anaconda Choke | Front headlock | purple | both | – | 2 (0 verified) | Research checked |
| `von-flue-choke` | Von Flue Choke | Side control | purple | both | – | 1 (0 verified) | Research checked |
| `clock-choke` | Clock Choke | Turtle | purple | gi | – | 1 (0 verified) | Research checked |
| `loop-choke` | Loop Choke | Closed guard | purple | gi | – | 1 (0 verified) | Research checked |
| `wrist-lock` | Wrist Lock | Mount | purple | both | – | 1 (1 verified) | Research checked |
| `baseball-bat-choke` | Baseball Bat Choke | Side control | purple | gi | – | 1 (0 verified) | Research checked |
| `armbar-from-side-control` | Armbar from Side Control | Side control | purple | both | – | – | Research checked |
| `triangle-from-side-control` | Side Control Triangle | Side control | purple | both | – | 1 (1 verified) | Research checked |
| `buggy-choke` | Buggy Choke | Side control | brown | both | – | 1 (0 verified) | Research checked |
| `mounted-triangle` | Mounted Triangle | Mount | purple | both | – | 1 (1 verified) | Research checked |
| `knee-on-belly-collar-choke` | Knee on Belly Collar Choke | Knee on belly | purple | gi | – | 1 (0 verified) | Draft |

## 5. Records with a 3D demo

7 records: `hip-escape`, `closed-guard-position`, `side-control-position`, `mount-position`, `back-control-position`, `side-control-to-mount`, `americana-from-mount`.

The other 155 have written steps only. All demos are draft; see `docs/animation-registry.md`.

## 6. Legality notes

90 notes on 64 records. 72 are flagged `verified: true` and 18 are `verified: false`.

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
| `darce-choke` | – | – | 2 not verified |
| `anaconda-choke` | – | – | 2 not verified |
| `von-flue-choke` | – | – | 1 not verified |
| `clock-choke` | – | – | 1 not verified |
| `lumberjack-sweep` | 1 verified | – | – |
| `omoplata-sweep` | 1 verified | – | 1 not verified |
| `loop-choke` | – | – | 1 not verified |
| `wrist-lock` | 1 verified | – | – |
| `stack-pass` | 1 verified | – | – |
| `x-pass` | 1 verified | – | – |
| `leg-weave-pass` | 1 verified | – | – |
| `headquarters-position` | 1 verified | – | – |
| `deep-half-guard` | 1 verified | – | – |
| `waiter-sweep` | 1 verified | – | – |
| `reverse-de-la-riva-guard` | 1 verified | – | – |
| `x-guard-position` | 1 verified | – | – |
| `de-la-riva-sweep` | 1 verified | – | – |
| `berimbolo` | 1 verified | – | – |
| `single-leg-x-sweep` | 2 verified | – | – |
| `k-guard` | 1 verified | – | – |
| `fifty-fifty-guard` | 1 verified | – | 1 not verified |
| `lapel-guard` | 1 verified | – | – |
| `baseball-bat-choke` | – | – | 1 not verified |
| `triangle-from-side-control` | 1 verified | – | – |
| `buggy-choke` | – | – | 1 not verified |
| `mounted-triangle` | 1 verified | – | – |
| `body-triangle` | 1 verified | 1 verified | – |
| `crucifix` | 1 verified | – | – |
| `toe-hold-defense` | 1 verified | – | – |
| `standing-guillotine-defense` | 1 verified | – | – |
| `knee-on-belly-collar-choke` | – | – | 1 not verified |

The other 98 records carry no legality note. That is not a statement that they are legal everywhere. The organiser's current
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
- bow-and-arrow-choke: which knee the free hand grips and which way the body swings. Sources disagree on this.
- shoulder-lock-defense: the americana half (hide the hand, straighten the arm) has no good source.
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
- batch 5, partly sourced: duck-under, firemans-carry and front-headlock-go-behind rest on one publisher; deep-half-guard-pass
  and knee-on-belly-collar-choke rest on pages that show the finishing part only in video, which was not watched.
- batch 5, one instructor's page: von-flue-choke, armbar-from-side-control, triangle-from-side-control, crucifix-escape,
  bow-and-arrow-escape, standing-guillotine-defense.
- Left out of batch 5 for lack of a sound source or because sources disagree: paper cutter choke (air or blood choke), ghost
  escape, foot-drag escape, grapevine control, gift wrap, wrestling switch, long step and float passing.
