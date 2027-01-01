# BJJ content review (1 January 2027)

Reviewer: an AI agent, not an instructor. **No instructor has reviewed anything here and nothing should be marked verified.**
Read: all 96 technique records, the IBJJF rules book v7.0 and graduation system v3.4 PDFs, `rulesets.json`, `curriculum.ts`,
the belt UI, `coach.ts`, `coachBrief.ts`. Code findings come from reading, not running. 3D animation not reviewed. No source file changed.

Severity: P0 dangerous instruction, P1 wrong technique or wrong current rule, P2 misleading, P3 wording.

**No P0.** Six P1.

| ID | Sev | What |
|---|---|---|
| BJ-01 | P1 | Back control note says a trapped arm earns only an advantage (ruleset) |
| BJ-02 | P1 | Same error on the `back-control-position` record |
| BJ-03 | P1 | Passed-out partner advice has no CPR |
| BJ-04 | P1 | AI coach has no youth limit |
| BJ-05 | P1 | Rules coach tells a hurt or sick person to train |
| BJ-06 | P1 | Bow and arrow grips the other leg from the sources |
| BJ-07..15 | P2 | Below |
| BJ-16..19 | P3 | Below |

## Rules

The official v7.0 PDF is the file already recorded (SHA-256 `fd479add…03f9`):
<https://ibjjf.com/rails/active_storage/blobs/redirect/eyJfcmFpbHMiOnsibWVzc2FnZSI6IkJBaHBBck9KIiwiZXhwIjpudWxsLCJwdXIiOiJibG9iX2lkIn19--2b954bd877c6e0203a2c850ec7e15a5e3923d38c/2026NOV_IBJJF_Rules_EN%20(2).pdf>.
Changes page: <https://ibjjf.com/rule-changes-2027>. Download page: <https://ibjjf.com/books-videos> (it links v7.0; one button is mislabelled "v6.0").

Checked and matching the official text: illegal-moves table (p. 29), art. 6.2.3 I–M, match durations, points, advantages,
penalty ladder, tie-breaks, graduation ages, time in belt, stripes and degrees. No computation error found in `scoring.ts`.

### BJ-01 (P1) `rulesets.json`, IBJJF, `back-control` note
Art. 4.5 allows one opponent arm to be trapped, as long as the leg does not pass above the shoulder line. Art. 5.6.5 gives
only an advantage when **both** arms are trapped. Replace the note with:

> Position must be stabilized for 3 seconds (Rules Book art. 3.1, 2.5.2). Both heels between the thighs, legs not crossed. One arm may be trapped by your leg if the leg does not pass above the shoulder line. Crossed legs, a body triangle, only one heel inside, or both arms trapped earns an advantage at most (art. 4.5, 5.6.5).

Edit `docs/research/rulesets.json`, re-copy to `src/data/rulesets.json`. Fix the same sentence in
`docs/research/rules-and-curriculum.md` section B.1. Source: official PDF, art. 4.5 and 5.6.5. Confidence: high.

### BJ-02 (P1) `back-control-position`, `legality` (`batch1.ts`, near line 21)
Replacement:

> back control scores 4 points with both heels between their thighs and your legs not crossed, held for 3 seconds (art. 4.5). You may trap one of their arms if your leg does not pass above the shoulder line. Crossed legs, a body triangle, only one heel inside, or both arms trapped earns an advantage at most (art. 5.6.5).

Confidence: high.

### BJ-11 (P2) `curriculum.ts`, fact `rules-edition`
Still written as if the change were ahead. Replacement:

> IBJJF Rules Book v7.0 (published November 2026) has been in force since 1 January 2027. It replaced v6.1.

Also the comment near line 32: "v7.0 replaced v6.1 on 1 January 2027." Confidence: high.

### BJ-16 (P3) IBJJF `notes` in `rulesets.json` (shown as "Research notes")
Replace "IBJJF states the changes take effect on 2027-01-01 (…), so v6.1 applied on the access date." with
"In force since 1 January 2027 (https://ibjjf.com/rule-changes-2027)." Delete "The illegal-technique table was read visually
from the page-29 graphic." from this user-facing field (keep it in the research doc).

### BJ-17 (P3) v7.0 changes the app does not mention
Not wrong, only absent. Art. 6.2: double guard pull is stopped at 20 seconds even with a submission in progress (C);
20-second limits for the 50/50 belt or lapel grip (F) and the belt or lapel grip with your own leg wrapped (G).
Also disciplinary disqualification (6.1.7, 6.1.8).

### Rulesets to take out of view
Under the owner's rule (show only what is good enough), remove `naga-nogi`, `naga-gi`, `sjjif` and `sub-only-ebi` from
lists and pickers. Their own data says `verified: false` (current edition not confirmed, or secondary sources only).
Keep the data so stored matches still open.

## Technique records

### BJ-03 (P1) Every choke record: `LIMP_PARTNER` (`techniques/shared.ts`)
The text never says to start CPR, and says "not breathing" where the test is "not breathing normally". Replacement
(it still passes the validator's pattern):

> If your partner goes limp: let go at once, lay them on their back and get your coach. Check that they are breathing normally. If they do not respond, have someone call the emergency number straight away. If they are not breathing normally (gasping is not normal) or you are not sure, start CPR and carry on until help arrives. If they are breathing normally and there is no sign of a neck injury, roll them onto their side. Do not slap them or give them water. No more training for them that day, and have them see a doctor.

Update the code comment and add the source to `CHOKE_SAFETY_SOURCES`. Sources: Resuscitation Council UK 2025 adult basic
life support <https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/adult-basic-life-support-guidelines>;
NHS first aid <https://www.nhs.uk/conditions/first-aid/>; MedlinePlus <https://medlineplus.gov/ency/article/000022.htm>
(it also says to begin CPR if breathing stops). Confidence: high.

### BJ-06 (P1) `bow-and-arrow-choke`: replace the disputed parts, drop `needsInstructor`
The record has the free hand take the leg on the **choking-arm** side. The one source that names the side has it take the
leg on the **free-hand** side, and turns toward the collar hand. Final text:

- **summary:** A collar choke from the back: one hand pulls the collar across the neck, the other holds a trouser leg, and you turn your body side-on like an archer drawing a bow.
- **objective:** Tighten the collar across the neck while you hold their leg and extend your body.
- **grips:** `Collar, thumb inside` · `Trousers at the knee`
- **steps:**
  1. From back control with a seatbelt, use your under-arm hand to open their collar and feed it to your over-arm hand.
  2. Grip deep in the far collar with your thumb inside, your forearm across their neck.
  3. With your free hand, grip the trouser leg at the knee on that hand's side: your left hand takes their left leg.
  4. Lie back toward your collar-hand side and swing your body out until you are roughly side-on to them.
  5. Bring one leg across their upper body and keep the other behind their back.
  6. Pull the collar across their neck while you extend your hips and legs, slowly, and stop at the tap.
- **keyDetails:** A deep collar grip decides the choke. · Turn toward the side of your collar hand. · Holding the leg stops them turning in to face you.
- **commonMistakes:** A shallow collar grip. · Turning away from the collar hand. · Letting go of the leg.
- **safety, counters, followUps:** unchanged.

Sources: <https://thebjjatlas.com/submissions/bow-and-arrow> (leg side, direction),
<https://evolve-mma.com/blog/how-to-complete-the-bow-and-arrow-choke-in-bjj/> (thumb inside, trousers at knee, body to the side),
<https://www.elitesports.com/blogs/news/bow-and-arrow-choke-in-bjj> (one leg across, one behind; it differs on collar depth).
None is an official or strong instructor text. Confidence: medium. `techniques.test.ts` (line ~138) expects the instructor
flag and must change. There is no 3D demo for this record.

### BJ-07 (P2) `toe-hold`, `bicep-slicer`, `calf-slicer`: make them defence only
The summaries say the page is for recognizing and tapping (toe hold: "Learn the finish from your coach"), but the steps
teach the finish. Each rests on one page or none for the finish. These are banned below brown belt and for youth.
Delete "This page is for …" and "Learn the finish from your coach." from the summaries, then:

- `toe-hold` **summary:** "…with force going up to the knee. Recognize it early and tap in time." **objective:** Know the grip and tap early when you are caught. **grips:** none. **commonMistakes:** As the defender, waiting to see whether it is tight.
  **steps:** 1. Recognize it: one hand closes over the toes and the front of the foot, and the other arm goes under the ankle to hold its own wrist. 2. Do not let them close the grip: keep the foot close to you and hold their hands. 3. While the grip is still loose, straighten the leg and pull the foot away. 4. If the grip is closed and the foot starts to turn, tap.
- `bicep-slicer` **commonMistakes:** As the defender, holding the clasp and doing nothing else.
  **steps:** 1. Recognize it: you are defending an armbar with clasped hands, and a shin or forearm slides into the bend of your elbow. 2. Before the edge is in, go back to your armbar defense. 3. When the edge is in and the wrist starts to move, tap.
- `calf-slicer` **commonMistakes:** As the defender, trying to stand up with the shin still behind the knee.
  **steps:** 1. Recognize it: their shin is wedged behind your knee, and their legs are closing around your lower leg. 2. While it is loose, straighten your leg, and do not give up your back to do it. 3. When the calf is squeezed and the foot starts to move, tap.

Keep all safety lines and drills. Basis: the records' own defence text, not a new source. Confidence: high that the current
page contradicts itself; medium on the defence steps.

### BJ-08 (P2) `toreando-pass`: dropping onto the belly, no safety line
Step 5 says to "drop" the knee; `knee-on-belly` forbids that. Replace step 5 with "Lower your nearest knee onto their belly,
or your shoulder onto their chest, before they turn to face you." Add `safety`: "Lower your knee or shoulder onto them with
control; never drop your weight onto the ribs, throat or face." Confidence: high.

### BJ-12 (P2) `shoulder-lock-defense`: cut the disputed half-step, drop `needsInstructor`
Straightening the arm out of an americana invites the armbar and had no good source. Keep the name, summary, keyDetails,
commonMistakes and safety. Change:

- **objective:** Keep your elbow at your ribs and your hand out of the attacker's control.
- **grips:** `Own collar, belt or thigh` (drop "Hands clasped together").
- **steps:** 1. Notice it early: they take your wrist and start threading an arm to make a figure-four. 2. Pull your elbow tight to your ribs straight away. 3. Give the hand something to hold: your own collar, belt or thigh. 4. Turn toward them so the elbow stays in front of you. 5. Kimura from their closed guard: move toward them as their guard opens, push down the leg on the other side, and step over it to take the angle away. 6. When they give up the grip, get your frames back and carry on with your escape. 7. If your elbow is off your ribs and the hand is already turning, tap.

Sources: Kesting <https://www.grapplearts.com/5-kimura-counters/>; Roger Gracie via
<https://www.bjjee.com/articles/master-your-escapes-roger-gracies-kimura-defense-with-game-changing-details/>; americana,
one weak general page only: <https://bjjgraph.org/Submissions/Americana/from-Side-Control/Defender>. Confidence: medium.

### BJ-13 (P2) `north-south-choke`: remove "get yours to check it"
- **summary:** A choke from north-south with one arm wrapped deep around the neck, using your ribs and body weight to close the space.
- **steps:** 1. From side control, wrap your arm deep around their neck as you start to move to north-south. 2. Reach through until your biceps is tight against the side of their neck. 3. Walk your feet round until you are chest to chest with your head toward their hips. 4. Drop your hips to the mat and use the side of your ribs to turn their face up. 5. Clasp your hands and keep the elbow of the choking arm close to your ribs. 6. Slide your body back toward your own feet to tighten, slowly, and stop at the first tap.
- **keyDetails:** Depth matters most: a shallow arm presses on the face or the windpipe. · Moving your body back does more than squeezing your arms. · Do not crank the neck; lower your weight instead.
- **safety, commonMistakes:** unchanged.

Sources: <https://www.grapplearts.com/how-to-do-the-north-south-choke/>,
<https://evolve-mma.com/blog/what-is-the-north-south-choke-in-bjj/> (Marcelo Garcia's version),
<https://thebjjatlas.com/submissions/north-south-choke>. Versions differ on clasping the hands. Confidence: medium.

### BJ-14 (P2) Hedged or disputed sentences: exact replacements
| Record, field | Replace with |
|---|---|
| `double-leg-takedown` step 4 | Keep your head up and pressed against their body, put your shoulder into their midsection, and cup behind both knees. |
| `double-leg-takedown` keyDetails 3 | Head up and tight to their body protects your neck. |
| `x-guard-sweep` step 4 | Lay your other leg across the front of their hips, at the belt line, to complete the X. |
| `x-guard-sweep` keyDetails 4 | delete |
| `tripod-sweep` step 4 | Hook your other foot behind their far knee or ankle. |
| `flower-sweep` keyDetails 5 | Also called the pendulum sweep. |
| `side-control-guard-recovery` commonMistakes 3 | Hugging over their back with nothing against their head, which leaves you flattened. |
| `knee-shield-half-guard` keyDetails 5 | delete |
| `armbar-escape-bottom` keyDetails 4 ("hitchhiker") | delete |
| `armbar-from-mount` step 2 | Scoop their arm at the elbow, hug it to your chest and post your free hand on their chest. |

The last row settles a difference between sources on which arm scoops. Sources:
<https://thebjjatlas.com/sweeps/x-guard-sweep>, <https://jitsuiq.com/takedowns/double-leg-takedown.html>,
<https://thebjjatlas.com/standing/double-leg> (puts the head on the chest centre, so no side is stated above),
<https://thebjjatlas.com/sweeps/flower-sweep>,
<https://www.ultimatejujitsu.com/learn-jujitsu-techniques/brazilian-jiu-jitsu-techniques/arm-locks/arm-bar-from-the-mount/>. Confidence: medium to high.

### BJ-15 (P2) `kimura-from-closed-guard`, `counters`
Remove `forward-roll`: rolling with the shoulder trapped is what `shoulder-lock-defense` warns against. Keep it in
`commonReactions`. Confidence: medium.

### BJ-18 (P3) `mount-to-back-take`, keyDetails 3
Replace with "Let them turn, do not force it; a collar threat or a steady cross-face often causes the turn."
(The current text suggests pressing on the neck.)

### Records to remove from view
None, **if** BJ-06, BJ-07, BJ-12 and BJ-13 are applied. If they are not:

- `bow-and-arrow-choke`: hide (likely wrong leg).
- `toe-hold`, `bicep-slicer`, `calf-slicer`: hide (finishing instruction for dangerous locks, thinly sourced).
- `shoulder-lock-defense`, `north-south-choke`: hide (they tell the reader the content is unsettled).

Technique ids are permanent, so hide them; do not delete.

### What stands on thin ground
25 records list no source (including `ezekiel-choke`, `arm-triangle-choke`, `cross-collar-choke-from-mount`,
`guillotine-defense`, `triangle-defense-posture`, `turtle-position`). I read each and found no wrong mechanics, but did not
compare them sentence by sentence with a source. With the labels gone, nothing on screen tells them apart from sourced ones.
`heel-hook-awareness` is sound as defence only; keep its safety lines.

## Belts and stripes

Colours, order, youth belts, coral/red degrees and the "never awards or predicts rank" wording are correct. No invented
promotion requirement found.

**BJ-19 (P3)** `ui/AthleteCustomizer.tsx` `rankToLook`: the avatar shows a black belt for degrees 7–10 (coral, red) and a solid
base colour for youth striped belts.

## Coach

### BJ-04 (P1) AI coach has no youth limit (`logic/coachBrief.ts`)
The rules coach and quiz restrict youth ranks; the AI brief lists every move, including leg and neck locks, and `COACH_RULES`
says nothing about age. Filter the move list with `suggestGate(profile.rank, CURRICULUM)` and add:

> - If the athlete is on a youth belt, talk only about positions, escapes, defenses and what their instructor teaches. Never coach a submission, slam, neck lock or leg lock.
> - Never explain how to finish a heel hook, neck crank or slam.
> - If a move is not allowed for their belt under IBJJF rules, say so and tell them to check the event rules.

AI output was not tested.

### BJ-05 (P1) Rules coach ignores hurt and sick days (`logic/coach.ts`)
`CoachInput` has no days off, so a day marked hurt or sick can still produce "Train N more times this week" or "Ease back in
with a light session". Pass `daysOff` from `useCoach.ts`. With a hurt or sick mark today or in the last 7 days (my suggested
window), drop the consistency, weekly-target and load-adding cards and show "Get it checked before you train."

### BJ-09 (P2) `ruleChain` has no belt gate
`followUps` are offered without a level check (live `straight-ankle-lock` → `kneebar`, brown belt). Add
`isAtOrBelowLevel(ctx.techniqueById.get(id)!.level, ctx.level)` to the `listed` filter.

### BJ-10 (P2) `COACH_RULES` has no red-flag rule
Add:

> - If they describe a knock to the head, being choked unconscious, neck pain with numbness or weakness, or a joint that popped or swelled, tell them to stop training and see a doctor today. Worsening headache, repeated vomiting, a seizure or passing out is an emergency.

## Other draft notes in content (owner's rule)
- `coachBrief.ts`: replace "Technique advice is a draft to check with their instructor." with "Tell them to check technique advice with their instructor."
- `data/problems.ts` `PROBLEM_NOTICE`: "Agree drills with your instructor or partner, and listen to your instructor where they differ."
- `screens/TechniqueDetail.tsx` status line: remove the review wording ("Your coach's version wins." can stay).

## Not confirmed or not checked
- ADCC and other non-IBJJF rulesets, and weight classes, were not re-checked today. Do not move their access date.
- Whether art. 7.2.4 "under-15-year-old divisions" includes age 15 (the app uses the book's words).
- The black belt minimum age of 19 is an inference in the research doc.
- The Murayama 2020 claim on `osoto-gari` was not re-read (the page did not load). No problem found in the record.
- The study text in `data/problems.ts` and `data/positionGuide.ts` was not reviewed line by line.

## For an instructor, when there is one
Which side to escape toward from the back (`back-escape`, `rnc-defense`, `seatbelt-control`; sources differ, current text
matches <https://www.grapplearts.com/defending-and-escaping-when-someone-is-on-your-back/>); the records changed in BJ-06, 07, 12 and 13; leg-lock and entanglement pages; the 25 records
with no source.
