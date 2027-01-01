# ROLLFORGE research: BJJ rules, graduation systems and curriculum frameworks

- **Compiled / all sources accessed on:** 2026-12-27 (UTC)
- **Machine-readable companion:** `docs/research/rulesets.json`
- **How to read this file:** every fact carries a source tag such as `[S1]`. The tag resolves to a URL in the
  [Sources](#sources) table at the end; every source in that table was opened on 2026-12-27.
- **Method:** official PDFs were downloaded and read directly (text extraction plus visual inspection of
  the tables that are drawn as graphics). Where a site refused automated access, or no official document
  exists, the item is marked **UNVERIFIED** and listed in
  [Unverified / could not confirm](#unverified--could-not-confirm).

## Re-verification of belt and stripe requirements, 2026-12-28

Sections A.1 to A.6 were compared again with the official pages and documents. **No requirement had changed since
2026-12-27, and no number in section A needed correcting.** Likewise, the graduation facts the app labels Official
(`src/data/curriculum.ts`: ages, minimum times and their exceptions, stripes at the professor's discretion, black belt
degrees, certificate and signature requirements, youth age ranges and the move to adult belts at 16) match the v3.4 text.

| Checked | Result |
|---|---|
| https://ibjjf.com/graduation-system (HTTP 200) | Still links *General System of Graduation* **v3.4, November 2026** at the `[S5]` URL, plus the three youth stripe posters and a belts poster |
| `[S5]` PDF, downloaded again (20 pages, SHA-256 `8e3eb5c6…21a4f4`) | Belt order, minimum ages (art. 2), minimum times (art. 3), degrees (art. 4), black belt requirements (art. 5–6) and Annex I as recorded |
| https://ibjjf.com/news/ibjjf-minimum-graduation-period-update | The adult world champion exemption at blue, purple and brown, as recorded |
| https://ibjjf.com/books-videos (HTTP 200) | Links the **v7.0** rules PDF `[S1]`, under a button text that still says "(v6.0)". The "Technical Fouls & Illegal Moves" poster linked there is the file dated 2024-01-01, older than the v7.0 changes; use the rule book, not the poster |
| `[S1]` PDF, downloaded again (52 pages, SHA-256 `fd479add…7ab703f9`) | Resolves; v7.0 still takes effect on 2027-01-01 (https://ibjjf.com/rule-changes-2027) |

Two details worth knowing, neither of which changes a requirement:

- **[FRAMEWORK, published by IBJJF as a suggestion]** Annex I also suggests one degree a month at white belt and at
  grey-and-white belt, six degrees each, one year for the two together `[S5 Annex I, 1.4]`.
- **Not covered:** no other federation's graduation system was checked. The app should keep naming IBJJF wherever it
  says "Official".

## Labels used throughout

| Label | Meaning |
|---|---|
| **[OFFICIAL]** | Official federation requirement, read from the federation's own current document. |
| **[CONVENTION]** | Common academy convention. Not regulated by a federation; varies by school. |
| **[FRAMEWORK]** | A suggestion from a published curriculum or coach. Useful input, never a rule. |
| **UNVERIFIED** | Could not be confirmed from an official or primary source. Do not hard-code. |

## How `rulesets.json` maps to this document

- Ruleset ids: `ibjjf`, `adcc`, `grappling-industries`, `agf`, `jjwl`, `naga-nogi`, `naga-gi`, `sjjif`,
  `sub-only-ebi`. NAGA is split in two because it uses advantages in the gi and not in no-gi.
- `verified: true` means the numbers were read from the organisation's own current document.
- `verified: false` is used for `naga-nogi` and `naga-gi` (numbers read from the organisation's own PDF,
  but it could not be confirmed that the PDF is the current edition) and for `sub-only-ebi` (no official
  rulebook found). The app lists only verified rulesets; the rest stay in the file so saved records open.
- Tried again on 2027-01-01: NAGA's home and rules pages still answered 403, and ebiofficial.com redirected
  to a third-party shop blog. SJJIF's rule-book page opened and was used (D.5).
- `null` in a weight limit means "no upper limit". `null` in `minutes` or `minTimeMonths` means "not
  confirmed or not defined"; the `note` or `division` text says which.
- An empty `weightClasses` or `illegal` array means "not collected", not "none".

## Important timing note for the app

The IBJJF published **Rules Book v7.0 (November 2026)** and **General System of Graduation v3.4
(November 2026)**. IBJJF states the rule changes "take effect on January 1, 2027" `[S3][S4]`. On the date
of this research (2026-12-27) the previous Rules Book (v6.1) is therefore still in force for four more
days. This document records **v7.0** as the reference edition and lists the v6.1 differences in
[B.9](#b9-what-changes-on-2027-01-01-v61--v70). The app should store an edition and an effective date
with every ruleset.

---

## A. IBJJF graduation system

Source for everything in section A unless stated otherwise: IBJJF *General System of Graduation*,
Version 3.4, November 2026 `[S5]` (linked from `[S6]`).

### A.1 Adult belt order (age 16 and up) — [OFFICIAL]

White → Blue → Purple → Brown → Black → Red and Black (7th degree) → Red and White (8th degree) →
Red (9th and 10th degree). `[S5 art. 1.2, 4.1.2]`

### A.2 Minimum age per belt — [OFFICIAL] `[S5 art. 2.1.2]`

| Belt | Minimum age | Note |
|---|---|---|
| White | any age | |
| Blue | 16 | Juvenile 1 and up |
| Purple | 16 | Juvenile 1 and up |
| Brown | 18 | Adult and Masters |
| Black | 19 (18 in one case) | The text reads "18 years old or older*" with the footnote "18 years only for athletes who have won the Adult World Champion title at Brown Belt". 19 for everyone else is the reading of that footnote; v3.4's introduction names the 18-year-old route as its one change to the regulations (it also adds the Master 8 age division). |
| Red and Black | 49 | |
| Red and White | 56 | |
| Red | 66 | |

Age is counted by calendar year: `current year − birth year = age` `[S5 art. 2.2.1]`.

### A.3 Minimum time at each belt — [OFFICIAL] `[S5 art. 3.1]`

| Belt held | Minimum time before the next belt | Exceptions stated by IBJJF |
|---|---|---|
| Any youth belt (ages 4–15) | none | |
| White (16+) | none | |
| Blue (juvenile, 16–17) | none | |
| Purple (juvenile) | — | Brown is only available in the Adult division |
| Blue (18+) | **2 years** | 1 year if previously registered as grey, yellow or orange belt; none if previously a green belt, a juvenile blue belt, or the Adult Blue Belt World Champion |
| Purple (18+) | **1 year and a half** | 1 year if previously a juvenile blue belt; none if previously orange/green belt **and** juvenile blue belt, if previously a juvenile purple belt, or if Adult Purple Belt World Champion |
| Brown (18+) | **1 year** | none if Adult Brown Belt World Champion |
| Black | **31 years** (fixed, not a minimum) | |
| Red and Black | **7 years** (fixed) | |
| Red and White | **10 years** (fixed) | |
| Red | undefined | |

- Times count from the day the belt is registered with IBJJF `[S5 art. 3.2.1]`.
- "The time taken to graduate the athlete from White Belt to Black Belt is at the professor's discretion.
  However, IBJJF will only recognize the graduation if it meets the mandatory minimum times" `[S5 art. 3.2.2]`.
- The world-champion exemptions were announced separately by IBJJF and apply to athletes 18 and up `[S7]`.
- Summed minimum for an adult who starts at white belt with no exemptions: 2 + 1.5 + 1 = **4.5 years
  from blue belt registration to black belt eligibility** (white belt has no minimum). This sum is
  arithmetic on the table above, not a figure IBJJF prints.

### A.4 Stripes and degrees

- **[OFFICIAL]** White, blue, purple and brown belts "are divided into single color belts and by 4
  degrees" `[S5 art. 4.1.2]`.
- **[OFFICIAL, but optional]** "Up until the Brown Belt, the adoption of the IBJJF Degree System is at the
  professor's discretion" `[S5 art. 4.1.3]`. So stripes below black belt are not federation-regulated:
  IBJJF sets no time or test per stripe.
- **[CONVENTION]** How a stripe is earned below black belt (attendance count, time, a technique test,
  coach's judgement) is decided by each academy. Published examples: Alliance awards one degree per fixed
  number of classes `[S27]`; Gracie University awards stripes after technique tests and requires at least
  8 months between stripes for in-person students from blue to black `[S22]`.
- **[OFFICIAL]** Black belt degrees are regulated: "IBJJF will only recognize degrees on the Black Belt
  that are in accordance with the IBJJF Degree System" `[S5 art. 4.1.4]`.

Black belt degree timing — [OFFICIAL] `[S5 art. 4.1.5]`

| Degree | Belt | Minimum years since previous graduation | Or total years of proven black belt activity |
|---|---|---|---|
| 1st | Black | 3 (as a black belt) | 3 |
| 2nd | Black | 3 | 6 |
| 3rd | Black | 3 | 9 |
| 4th | Black | 5 | 14 |
| 5th | Black | 5 | 19 |
| 6th | Black | 5 | 24 |
| 7th | Red and Black (coral) | 7 | 31 |
| 8th | Red and White (coral) | 7 | 38 |
| 9th | Red | 10 | 48 |
| 10th | Red | — | "given only to the pioneers of Brazilian Jiu-Jitsu: Carlos, Oswaldo, George, Gastão e Helio" |

Other official requirements for a black belt certificate or degree: current IBJJF membership, no
provisional graduation, a First Aid or CPR certificate, and an IBJJF referee/rules course certificate from
the previous 12 months `[S5 art. 5.1]`. A black belt promotion must be signed by a black belt with at
least 2 IBJJF-certified degrees `[S5 art. 6.2]`.

### A.5 Youth belt system (ages 4–15) — [OFFICIAL] `[S5 art. 1.1, 2.1.1]`

Thirteen ranks. Each colour group has three variants: with a white centre stripe, solid, and with a black
centre stripe.

| Order | Belt | Age range |
|---|---|---|
| 1 | White | any age |
| 2–4 | Grey and White, Grey, Grey and Black | 4–15 |
| 5–7 | Yellow and White, Yellow, Yellow and Black | 7–15 |
| 8–10 | Orange and White, Orange, Orange and Black | 10–15 |
| 11–13 | Green and White, Green, Green and Black | 13–15 |

- No minimum period in any youth belt `[S5 art. 3.1.1]`.
- **[FRAMEWORK, published by IBJJF as a suggestion]** IBJJF "suggests" three optional stripe schedules for
  ages 4–15: monthly (11 degrees per belt, the 12th promotes), triannual (2 degrees per belt), quarterly
  (3 degrees per belt). "Adoption of any of the following methods is at the discretion of each
  professor" `[S5 Annex I]`.

### A.6 Transition to adult belts at 16 — [OFFICIAL] `[S5 art. 2.2.3]`

In the year an athlete turns 16 (Juvenile 1) they move to the adult belt system:

| Youth belt held | Adult belt |
|---|---|
| White | may remain white |
| Grey, Yellow or Orange (any variant) | must become blue |
| Green (any variant) | blue or purple, at the professor's decision |

---

## B. IBJJF competition rules

Reference edition: **IBJJF Rules Book, Version 7.0, dated NOV 2026** (PDF metadata title "IBJJF Rules Book
2026", 52 pages, containing the Rules Book, General Competition Guidelines and Competition Format
Manual) `[S1]`, linked from `[S2]`. Effective 2027-01-01 `[S3][S4]`.

### B.1 Point values — [OFFICIAL] `[S1 art. 2.5.2, art. 4]`

| Position | Points |
|---|---|
| Takedown | 2 |
| Sweep | 2 |
| Knee on belly | 2 |
| Guard pass | 3 |
| Mount | 4 |
| Back mount | 4 |
| Back control | 4 |

- Points require the position to be stabilised for 3 seconds `[S1 art. 3.1]`.
- Back control needs both heels between the opponent's thighs with the legs not crossed `[S1 art. 4.5]`. One arm
  may be trapped by your leg if the leg does not pass above the shoulder line. Crossed legs, a body triangle, only
  one heel inside, or both arms trapped earns an advantage at most `[S1 art. 4.5, 5.6.5]`. ADCC differs: see C.2.
- Points are cumulative across a sequence, for example guard pass then mount = 7 `[S1 art. 3.4]`.
- No points for giving up a position and retaking it `[S1 art. 3.2]`.
- 2 points to the attacker when a submission defence takes the match out of bounds `[S1 art. 3.1.1]`, and
  (new in v7.0) 2 points when a match is interrupted with a submission locked in for reasons neither
  athlete caused `[S3]`.

### B.2 Advantages — [OFFICIAL] `[S1 art. 2.5.3, art. 5]`

- Advantages exist and are the first tie-break after points; penalties are the second `[S1 art. 2.5.3–2.5.4]`.
- An advantage is given for a near-completed scoring position (reached but not held 3 seconds) or a
  submission attempt that put the opponent in real danger `[S1 art. 5.1–5.3]`.
- If points, advantages and penalties are all level, the referee(s) decide `[S1 art. 2.6]`. There is no
  overtime.

### B.3 Penalties and progression — [OFFICIAL] `[S1 art. 6, 7]`

Three classes of technical foul:

| Class | Consequence |
|---|---|
| Severe foul | Immediate disqualification from the match `[S1 art. 7.1]` |
| Disciplinary foul | Disqualification from the match and the competition `[S1 art. 7.1]` |
| Serious foul and lack of combativeness (stalling) | Shared cumulative ladder below `[S1 art. 7.2, 7.3]` |

Ladder for serious fouls and stalling (they add together) `[S1 art. 7.2.1–7.2.3]`:

| Penalty | Result |
|---|---|
| 1st | Penalty marked |
| 2nd | Advantage to the opponent |
| 3rd | 2 points to the opponent |
| 4th | Disqualification |

- Under-15 divisions: the 4th and 5th fouls each give 2 points to the opponent; disqualification comes
  on the 6th `[S1 art. 7.2.4]`.
- Stalling is called after the referee counts 20 consecutive seconds `[S1 art. 7.3.1]`.
- Double guard pull: 20-second countdown; if nobody comes on top or scores, both are penalised and
  restarted standing, even if a submission is locked `[S1 art. 6.2.1 C]`.

### B.4 Match durations — [OFFICIAL] `[S1 General Competition Guidelines art. 1.3]`

| Division | Age (current year − birth year) | Duration |
|---|---|---|
| Mighty Mite I–III | 4, 5, 6 | 2 min |
| Pee Wee I–III | 7, 8, 9 | 3 min |
| Junior I–III | 10, 11, 12 | 4 min |
| Teen I–III | 13, 14, 15 | 4 min |
| Juvenile I–II | 16, 17 | 5 min |
| Adult | 18+ | White 5 · Blue 6 · Purple 7 · Brown 8 · Black 10 min |
| Master 1 | 30+ | White/Blue 5 · Purple/Brown/Black 6 min |
| Master 2 | 36+ | 5 min |
| Master 3 | 41+ | 5 min |
| Master 4 | 46+ | 5 min |
| Master 5 | 51+ | 5 min |
| Master 6 | 56+ | 5 min |
| Master 7 | 61+ (61–65 `[S5]`) | 5 min |
| Master 8 | 66+ | 4 min (new in v7.0) |

Minimum rest between matches equals one match length, and double that before a final `[S1 GCG art. 1.4]`.

### B.5 Adult weight classes — [OFFICIAL figures, taken from IBJJF event pages]

The Rules Book v7.0 contains no weight table. The limits below are the division labels IBJJF publishes on
its own event pages: pounds from US events, kilograms from European events. They are the same for Adult
and Master divisions on the pages checked.

**Gi** — lb from Pan IBJJF 2027 division list `[S8]`; kg from European IBJJF Jiu-Jitsu Championship 2026
results `[S9]`

| Class | Male kg | Male lb | Female kg | Female lb |
|---|---|---|---|---|
| Rooster | 57.5 | 127.0 | 48.5 | 107.0 |
| Light Feather | 64.0 | 141.6 | 53.5 | 118.0 |
| Feather | 70.0 | 154.6 | 58.5 | 129.0 |
| Light | 76.0 | 168.0 | 64.0 | 141.6 |
| Middle | 82.3 | 181.6 | 69.0 | 152.6 |
| Medium Heavy | 88.3 | 195.0 | 74.0 | 163.6 |
| Heavy | 94.3 | 208.0 | 79.3 | 175.0 |
| Super Heavy | 100.5 | 222.0 | no limit | no limit |
| Ultra Heavy | no limit | no limit | — | — |
| Open Class | no limit | no limit | no limit | no limit |

**No-Gi** — lb from World IBJJF Jiu-Jitsu No-Gi Championship 2026 results `[S10]`; kg from European IBJJF
Jiu-Jitsu No-Gi Championship 2026 results `[S11]`

| Class | Male kg | Male lb | Female kg | Female lb |
|---|---|---|---|---|
| Rooster | 55.5 | 122.6 | 46.5 | 103.0 |
| Light Feather | 61.5 | 136.0 | 51.5 | 114.0 |
| Feather | 67.5 | 149.0 | 56.5 | 125.0 |
| Light | 73.5 | 162.6 | 61.5 | 136.0 |
| Middle | 79.5 | 175.6 | 66.5 | 147.0 |
| Medium Heavy | 85.5 | 188.6 | 71.5 | 158.0 |
| Heavy | 91.5 | 202.0 | 76.5 | 169.0 |
| Super Heavy | 97.5 | 215.0 | no limit | no limit |
| Ultra Heavy | no limit | no limit | — | — |
| Open Class | no limit | no limit | no limit | no limit |

Weigh-in: each athlete steps on the official scale once only, wearing nothing "besides his/her regular
uniform and equipment permitted for use during matches" `[S1 art. 8.3.1, 8.3.3]`. Gi limits therefore
include the gi (inference from 8.3.3).

### B.6 Illegal techniques by age and belt — [OFFICIAL] `[S1 art. 6.2.3 N, table "Technical Fouls – Illegal Moves", p. 29]`

Read from the table graphic in v7.0. Columns: **A** = ages 4–12; **B** = ages 13–15; **C** = ages 16–17
(all ranks) **and** white belts Adult to Master 8; **D** = blue and purple belts Adult to Master 8;
**E** = brown and black belts Adult to Master 8 *except Adult No-Gi*; **F** = Adult brown and black belts
No-Gi. ✗ = illegal for that column.

| # | Technique | A | B | C | D | E | F |
|---|---|---|---|---|---|---|---|
| 1 | Submission techniques stretching legs apart | ✗ | | | | | |
| 2 | Choke with spinal lock | ✗ | ✗ | | | | |
| 3 | Forearm choke using the sleeve (Ezequiel choke) | ✗ | ✗ | | | | |
| 4 | Frontal guillotine choke | ✗ | ✗ | | | | |
| 5 | Omoplata | ✗ | ✗ | | | | |
| 6 | Triangle (pulling head) | ✗ | ✗ | | | | |
| 7 | Arm triangle | ✗ | ✗ | | | | |
| 8 | Straight foot lock | ✗ | ✗ | ✗ | | | |
| 9 | Lock inside the closed guard with legs compressing kidneys or ribs | ✗ | ✗ | ✗ | | | |
| 10 | Wrist lock | ✗ | ✗ | ✗ | | | |
| 11 | Single leg takedown with the attacker's head outside the opponent's body (prohibited but not penalised) | ✗ | ✗ | ✗ | | | |
| 12 | In straight foot lock, turning in the direction of the foot not under attack | ✗ | ✗ | ✗ | | | |
| 13 | Bicep slicer | ✗ | ✗ | ✗ | ✗ | | |
| 14 | Calf slicer | ✗ | ✗ | ✗ | ✗ | | |
| 15 | Knee bar | ✗ | ✗ | ✗ | ✗ | | |
| 16 | Toe hold | ✗ | ✗ | ✗ | ✗ | | |
| 17 | Heel hook | ✗ | ✗ | ✗ | ✗ | ✗ | |
| 18 | Locks twisting the knees | ✗ | ✗ | ✗ | ✗ | ✗ | |
| 19 | Knee reaping | ✗ | ✗ | ✗ | ✗ | ✗ | |
| 20 | In toe hold, applying outward pressure on the foot | ✗ | ✗ | ✗ | ✗ | ✗ | |
| 21 | Slam | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| 22 | Spinal lock without choke (neck cranks fall here) | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| 23 | Scissor takedown | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| 24 | Bending fingers backwards | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| 25 | Grabbing the belt and throwing the opponent on their head when defending a single leg | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| 26 | Suplex landing the opponent's head or neck on the ground | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

Applying a hold prohibited for the athlete's division is a **severe foul** (disqualification)
`[S1 art. 6.2.3 N, 7.1]`. IBJJF notes the list "do[es] not represent the full array of prohibited
technical situations and variations" `[S1 p. 29]`.

Related fouls outside the table:

- **Jumping closed guard** (including flying triangles and flying armbars) on a standing opponent is a
  severe foul "in all age divisions up to and including Teen 3 (for all belts), and in all age divisions
  for white belts" `[S1 art. 6.2.3 M]`.
- Strangling with the hands around the neck without using the gi, pressing the windpipe with the thumb,
  and blocking the nose or mouth with the hands are severe fouls for everyone `[S1 art. 6.2.3 I, J]`.
- Knee reaping has graded handling: foot across the vertical midline is a serious foul (penalty); foot
  across the far limit of the body, or reaping with a submission in place, is a severe foul
  `[S1 pp. 32–33]`.
- Pulling guard or sitting without a grip is a serious foul `[S1 art. 6.2.2 A]`.
- Putting the fingers inside the opening of the opponent's sleeve or trouser leg is a serious foul, even while
  sweeping `[S1 art. 6.2.2 H]`. Gripping the inside of the gi top or trousers is one too `[S1 art. 6.2.2 I]`.

### B.7 The no-gi heel hook / knee reaping rule for adult brown and black belts — [OFFICIAL]

- IBJJF announced that "Heel Hooks and Knee Reaping for Black and Brown Belt adult NoGi Divisions ...
  will be valid starting on January 1st, 2021" `[S12]`.
- In v7.0 this is column F above: rows 17–20 (heel hook, locks twisting the knees, knee reaping, toe hold
  with outward pressure) are **not** marked illegal for "Adult (brown & black belts) No Gi" `[S1 p. 29]`.
- The exemption is narrow. It does **not** cover Master divisions (column E is "Adult to Master 8 ...
  except Adult No Gi"), any gi division, or blue/purple belts `[S1 p. 29]`.

### B.8 Youth-specific referee duties — [OFFICIAL]

- In under-12 divisions the referee must protect the child's spine by standing behind a child who is
  lifted off the ground, for example in a triangle or closed guard `[S1 art. 1.3.8]`.
- Head-outside single leg: for juveniles and younger and for white belts, the referee stops and restarts
  standing with no penalty `[S1 art. 1.3.10]`.

### B.9 What changes on 2027-01-01 (v6.1 → v7.0) — [OFFICIAL] `[S3]`

| Topic | Until 2026-12-31 (v6.1) | From 2027-01-01 (v7.0) |
|---|---|---|
| Jumping closed guard (up to age 15, and all white belts) | Serious foul; referee stands both athletes up | Severe foul; immediate disqualification |
| Straight foot lock | Illegal only for ages 4–12 and 13–15 | Also illegal for juveniles 16–17 (all belts) and white belts Adult to Master 8 |
| Turning away (toward the free foot) in a straight foot lock | Illegal up to blue and purple | Legal for blue and purple; still illegal for anyone who may not foot lock |
| Double guard pull | Stopped at 20 s unless a submission was locked or a score was imminent | Stopped at 20 s regardless |
| Lapel/belt grip with own leg wrapped | — | 20 s to progress, then a stalling penalty |
| Closed guard pulled and opponent left hanging | Had to put the back on the ground within 3 s | 3-second limit removed |
| Disciplinary disqualification for intent or reckless risk of injury | — | New (6.1.7, 6.1.8) |
| Match interrupted with a submission locked | — | Restart standing, 2 points to the attacker |
| Master 8 (66+), 4-minute matches | Master 7 was 61+ | Master 7 becomes 61–65; Master 8 added |
| No-gi uniform | 10% rank colour on shirts for all | White belts mostly white shirt; coloured belts 10% rank colour; black belts mostly black |

---

## C. ADCC rules

Sources: *ADCC Rules and Regulations* PDF (file dated 2026-10-19, 16 pages) `[S13]`; *Legal/Illegal
Techniques* chart (file created 2026-12-09) `[S14]`; *Weight Classes, Divisions, Categories and
Advancement Rules* (revised 2026-11-14) `[S15]`; all linked from the ADCC rules page `[S16]`.

### C.1 Match durations — [OFFICIAL] `[S13 "Time Limits"]`

| Event | Round | Regulation | Overtime | Points start |
|---|---|---|---|---|
| World Championship | Qualifying rounds | 10 min | 5 min | After 5 min |
| World Championship | Finals, absolute finals, superfight | 20 min | up to two × 10 min | After 10 min |
| Trials | Qualifying rounds | 6 min | 3 min | After 3 min |
| Trials | Finals | 8 min | 4 min | After 4 min |
| Opens (North and South America) | Adults, all rounds | 6 min | 3 min | After 3 min |
| Opens | Masters | 5 min | 2:30 | After 2:30 |
| Opens | Youth 13 and over | 5 min | 2:30 | After 2:30 |
| Opens | Youth 12 and under | 4 min | 2 min | After 2 min |

### C.2 Scoring — [OFFICIAL] `[S13 "Positive Points", "Penalties (Negative Points)"]`

**When points count.** The first half of regulation is a no-points period. Positive points count in the
second half and all of overtime. Negative points also count only in the second half and overtime, **except
in finals**, where "The NEGATIVE POINTS start even during no points time."

| Action | Points |
|---|---|
| Guard pass | 3 |
| Knee on belly | 2 |
| Mount | 2 |
| Back mount (both hooks or body triangle) | 3 |
| Takedown ending in guard or half guard | 2 |
| Clean takedown (ending outside the guard) | 4 |
| Sweep ending in guard or half guard | 2 |
| Clean sweep (ending outside the guard) | 4 |
| Reversal (treated as a sweep) | 2 to guard, 4 clean |
| Negative point: pulling or jumping guard, or going from standing to non-standing and staying down 3 s | −1 |
| Negative point: disengaging and backing away | −1 |
| Negative point: passivity | −1 after two "WARNING PASSIVITY" calls; then with no further warning |

- Every score needs 3 continuous seconds of control, and the 3 seconds must start after points time
  begins `[S13]`.
- No chaining: "you pass your opponent's guard and go straight to mount, you will only get 3 points for the
  pass" unless 3 seconds separate the positions `[S13 "Various topics"]`.
- No advantages. Ties after overtime go to the judges, whose first criterion is "who is the aggressor and
  is initiating the action" `[S13 "Judging Criteria"]`.
- Illegal technique handling at Opens is discretionary in three levels: restart, negative point,
  disqualification `[S14]`.

### C.3 Legal submissions — [OFFICIAL]

Base rules (World Championship and Trials level) `[S13 "Legal Techniques", "Illegal Techniques"]`:

- Legal: any choke except closing the windpipe with the hand; any arm bar, shoulder lock or wrist lock;
  any leg lock or ankle lock (this includes heel hooks); can opener; twister.
- Illegal: neck cranks that trap both shoulders and push the neck down (example given: full nelson);
  spiking on the head; strikes; eye gouging and fish hooking; holding fewer than 4 fingers or 5 toes;
  hands, knees or elbows on the face; "crossface guillotine twisting the chin"; holding the shirt or
  shorts; rolling forward when the opponent has a body triangle or both hooks.
- Slams: allowed only to escape a locked submission, and "only legal in ADCC Adult Trials and ADCC World
  Championships". Banned at all Opens.

ADCC Open adult restrictions by skill level `[S13 "ADCC Open ... rules modification"] [S14]`:

| Division | Illegal |
|---|---|
| Adults beginner and intermediate | Scissor takedown, slams |
| Adults advanced | Slams |
| Masters 30+ beginner and intermediate | Heel hooks, jumping closed guard, scissor takedown, slams |
| Masters 30+ advanced | Jumping closed guard, scissor takedown, slams |

ADCC Open skill levels: beginner = white belt or 0–2 years; intermediate = blue and purple or 2–4 years;
advanced = brown and black or 4+ years. A white belt with 2+ years of another grappling art must enter
intermediate `[S13]`.

### C.4 Weight classes

**ADCC Opens, adults and masters** — [OFFICIAL] `[S15]`

| Male | Female |
|---|---|
| −55 kg (121 lb) | −50 kg (110 lb) |
| −60 kg (132 lb) | −55 kg (121 lb) |
| −65 kg (143 lb) | −60 kg (132 lb) |
| −70 kg (154 lb) | −65 kg (143 lb) |
| −76 kg (168 lb) | −70 kg (154 lb) |
| −83 kg (183 lb) | −75 kg (165 lb) |
| −91 kg (201 lb) | −80 kg (176 lb) |
| −100 kg (220 lb) | +80 kg |
| +100 kg | |

Absolute is offered in the Adult category only, age 18+ unless the organiser approves `[S15]`.

**ADCC World Championship** — **UNVERIFIED against an official ADCC document.** A FloGrappling article
dated 2024-08-16 lists men −66, −77, −88, −99, +99 kg and women −55, −65, +65 kg `[S17]`. The official
rules PDF `[S13]` does not list Worlds weight classes, and `adcombat.com` refused automated access.

---

## D. Other rulesets a hobbyist meets

### D.1 Grappling Industries — [OFFICIAL] `[S18]` (Rulebook dated 2026-02-09)

- Format: round robin; brackets of 2 are best of three; absolutes are single elimination `[S19]`.
- Durations: Adult, Master, Senior 5 min; ages 14–17 4 min; 13 and under 3 min `[S18 §5]`.
- Points: takedown 2, sweep 2, knee on belly 2, submission attempt stopped out of bounds 2, guard pass 3,
  mount 4, back control 4; 3-second hold `[S18 §6.2]`. Back body triangle does not score `[S18 §6.4]`.
- **No advantages** `[S18 §6.18]`.
- Penalties: 1st warning, 2nd gives the opponent 2 points, 3rd is disqualification; major fouls are
  immediate disqualification; stalling after 20 s `[S18 §6.22–6.23]`.
- Tie: fewer penalties, then referee decision. No overtime `[S18 §6.25]`.
- Legal-techniques chart `[S18 "Legal Techniques", p. 23]`. The four columns are headed "UNDER 18" and then
  by coloured belt icons with no text. Read from the icons: column 2 = white; column 3 = blue, plus purple
  marked "GI"; column 4 = purple marked "NO GI", brown and black. The icon reading is an interpretation.

| Technique group | Under 18 | White | Blue (and purple gi) | Purple no-gi, brown, black |
|---|---|---|---|---|
| Arm locks, shoulder locks, gi chokes, rear naked choke, arm triangle, ground guillotine, triangle pulling head | legal | legal | legal | legal |
| Ezequiel and punch chokes, paper cutter, gogoplata, no-arm triangle, kidney compression, groin stretch, straight/rotational ankle lock, wrist lock, standing guillotine, hand smothering | illegal | legal | legal | legal |
| Jumping attacks, knee bar, toe hold, knee reap, bicep/calf slicer, cloverleaf | illegal | illegal | legal | legal |
| Neck/spinal crank | illegal | illegal | illegal | legal |
| Z-lock/hip-lock, scissor takedown, heel hook | illegal | illegal | illegal | no-gi only |
| Attacks to the trachea, slam | illegal | illegal | illegal | illegal |

### D.2 AGF (American Grappling Federation) — [OFFICIAL] `[S20]` ("Last Update: November 2026")

- Durations: Tiny Kids and Little Kids 2 min; Kids, Pre-Teen and Juniors 3 min; Teens 4 min; Juvenile,
  Adult, Master, Veteran and Executive 5 min.
- Points: takedown 2; reversal 2; knee on belly 2; guard pass 3; back 4; mount 4; submission stopped out of
  bounds 2; strong submission attack 1; conceding a takedown 1 to the top athlete; high elevation +1; step
  out 1; takedown or reversal landing in side control +1.
- No advantages appear in the rulebook. Tie-breaks in order: fewest penalties, highest single point value
  scored, last to score.
- Penalties: 1st verbal warning, 2nd 2 points to the opponent, 3rd disqualification.
- Gi: heel hooks, knee reaping, jumping guard, slams, neck cranks illegal at every rank; kneebar, toe hold
  and slicers from purple up. No-gi: heel hooks, reaping, kneebars, toe holds, slicers and neck cranks legal
  from purple up; illegal for white and blue.

### D.3 JJWL (Jiu Jitsu World League) — [OFFICIAL] `[S21]` (PDF titled "2023 Rules - Revised 02/01/24")

- Durations: Toddler 2 min; Kindergarten, Youth and Pre Teen 3 min; Jr. Teen and Teen 4 min; Juvenile,
  Adult white to brown, and all Masters 5 min; Adult black belt 6 min. All adult and master no-gi divisions
  are 5 min.
- Points: takedown 2, sweep 2, knee on belly 2, guard pass 3, mount 4, back mount 4, back control 4;
  3-second control.
- No advantages. A draw goes to the last athlete to score; with no points, or a tie caused by penalties,
  the referee decides.
- Penalties: 1st and 2nd are signals only, 3rd gives the opponent 2 points, 4th is disqualification.
- Heel hooks and knee reaping ("knee ripping") are legal only in Advanced no-gi for adult and master brown
  and black belts.

### D.4 NAGA — [OFFICIAL document, currency not confirmed] `[S23]`

Read from the rules PDF hosted at NAGA's own site (copyright line 2023; file last modified 2024-07). The
NAGA rules web pages refused automated access, so whether a newer edition exists is **UNVERIFIED**.

- Durations, gi and no-gi: Kids and Teens novice to advanced 3 min; Kids and Teens expert 4 min; Adult
  novice and beginner (white belt) 4 min; Adult intermediate (blue belt) 5 min; Adult expert (purple, brown,
  black) 6 min; Masters (30–39), Directors (40–49) and Executives (50+) 4 min at all levels.
- No-gi points: takedown 1 or 2; submission attempt 1 or 2; sweep 2; side control variations 2; mount 2;
  back grab/control 2; knee on belly 2. **No advantages in no-gi.**
- Gi points follow the BJJ pattern: takedown 2, sweep 2, knee on belly 2, guard pass 3, mount/back mount 4,
  back grab/control 4, with advantages.
- Penalty ladder: verbal warning, optional second warning, 1 point to the opponent, 1 point to the opponent,
  disqualification on the fifth offence.
- Overtime: one period only if still tied after referee criteria; 2 minutes for adults, 1 minute for kids
  and teens; highest score wins, not sudden death.
- No-gi heel hooks: illegal for novice and beginner adults; legal for intermediate and expert adults.
  Slams illegal.

### D.5 SJJIF — [OFFICIAL document, current] `[S24]`

Read on 2027-01-01 from the "2026 SJJIF Rulebook, June version" linked on sjjif.com/rule-book.

- Durations (art. 33.2): Kids 1–2 2 min, Kids 3 3 min, Kids 4–6 4 min; Juvenile 5 min; Adult white 5, blue 6,
  purple 7, brown 8, black 8; Master 30 white/blue 5, purple/brown/black 6; Master 36+ 5 min.
- Points (art. 42.5, 43.7): takedown 2, sweep 2, knee on belly 2, guard pass 3, mount 4, back mount/back
  control 4, unintentional out of bounds during a submission 2; penalty −1.
- **No advantages.** Ties go to "sudden death" overtime of unregulated length: the first athlete to score
  or submit wins, and a negative point ends it for the opponent (art. 42.4, 46.2).
- Fouls and stalling are counted together; a third penalty point disqualifies (art. 43).
- Illegal techniques by age and level: the art. 44 table, copied into `rulesets.json`.

### D.6 Submission-only with EBI overtime — **UNVERIFIED (no official rulebook found)**

No official written EBI rulebook could be located; a 10th Planet forum thread says none exists. Secondary
descriptions agree on the core format:

- Regulation is submission-only with no points; 10 minutes is the commonly reported length `[S25]`.
- Overtime: the attacker chooses back control (seat belt and hooks) or the armbar ("spider web") position;
  athletes alternate; up to three rounds; a submission in a round the opponent cannot answer wins; if still
  level, the faster total escape time wins `[S25][S26]`.
- Sources conflict on a per-round time limit: Sherdog (2015) says "no time limit in each of the overtime
  rounds" `[S26]`; other sites report 2 minutes. Local sub-only events set their own values.

**App implication:** treat "sub-only / EBI overtime" as a user-configurable template, not a fixed ruleset.

---

## E. Curriculum and development frameworks

There is no universal BJJ curriculum. Everything in this section is **[FRAMEWORK]** unless marked
otherwise. Only public outlines and structures are described; no paid lesson content is reproduced.

### E.1 What each framework says

**Gracie Barra (GB1 / GB2 / GB3)** `[S28][S29][S30]`

- GB1 Fundamentals is "designed specifically for beginners"; it "focuses on drills, technique, and
  controlled training before introducing sparring" and teaches "core techniques, self-defence skills"
  `[S28]`.
- "Students typically train for a minimum of 4 months in GB1 before advancing to GB2" `[S28]`.
- GB2 requires "at least 3 stripes on a white belt", adds advanced technique, positional work, live
  sparring and no-gi `[S29]`. GB3 is the advanced level.
- A Gracie Barra school article describes GB1 as "a structured 16-week program" in which "each class
  begins with practical self-defence scenarios before progressing into groundwork and positional
  training" `[S30]`. The 16-week figure comes from a school page, not the central program page.

**Gracie University (Gracie Combatives → blue belt → Master Cycle)** `[S22][S31]`

- First step: "the 36 techniques that are covered in the Gracie Combatives course" `[S22]`, taught across
  lessons numbered 1 to 23 `[S31]`.
- The public test sheet groups them by position: Mount, Guard, Side Mount, Standing, plus a freestyle
  fight-simulation drill. Within each position the categories are escapes, control strategies,
  submissions, sweeps or takedowns, and submission counters `[S31]`.
- Emphasis is street self-defence against a larger, striking opponent `[S31]`.
- Passing the test (score 90+) earns the Combatives belt, which "has replaced the blue belt" as the first
  milestone; blue belt needs at least six further months `[S22]`.
- After blue: four stripe courses per belt; in-person students need at least 8 months between stripes
  `[S22]`.
- Stated timeline: about 8–12 months to the Combatives belt, 6–12 more to blue, then 3–4 years per belt;
  "8-14 years" to black `[S22]`.

**Alliance** `[S27]`

- Techniques are divided into modules matched to belt level; three private introductory lessons, then
  group classes by level.
- Beginner module runs to white belt with two degrees (60 classes) and uses synchronised drilling rather
  than sparring; then Intermediate and Advanced programs.
- Attendance-based degrees: white 150 classes (one degree per 30), blue 325 (per 65), purple 375 (per 75),
  brown 425 (per 85); 1,275 classes from white to black. Black belt "follows IBJJF rules".

**Roy Dean, *Blue Belt Requirements*** `[S32]`

- A published list of what one academy expects for blue belt (77 techniques in the 2.0 edition).
- Public chapter categories: falling skills (ukemi), solo movements, takedowns, escapes from mount, headlock,
  side mount and back, armlocks and chokes from guard, armlocks and chokes from mount, knee on belly, back
  attacks, guard passing, leg locks, and combinations.

**Saulo Ribeiro, *Jiu-Jitsu University*** `[S33]`

- One theme per belt: white = survival, blue = escapes, purple = guard, brown = guard passing, black =
  submissions.
- White belt material is about defensive posture in every bad position before any attack.

**Stephan Kesting, *A Roadmap for BJJ*** (free e-book, edition 1.5) `[S34]`

- Organise everything around six positions: guard (closed, open, half), side mount, knee mount, mount,
  rear mount, turtle, each trained top and bottom.
- Learn the positional hierarchy and "position before submission".
- Beginner checklist per position: how to control it, "at least two transitions from each top position",
  "at least two escapes or sweeps from each bottom position", "at least two submissions from each
  position".
- First transitions to learn are those that move you up the hierarchy.

**John Danaher, *Go Further Faster* fundamentals series** `[S35][S36]`

- The escapes volume opens with a chapter titled "Your First goal in Jiu Jitsu: Pin Escapes" `[S35]`.
- A publisher article lists the bottom-position fundamentals as "Escapes from pins, guard retention, guard
  defense, half guard offense, turtle defense" and frames the series on the Pareto principle: a small set
  of core moves produces most results `[S36]`.
- Danaher's own detailed reasoning for "escapes first" was not read from a primary source: **partly
  UNVERIFIED**.

**Rob Biernacki / BJJ Concepts** `[S37]`

- Concept-first: alignment is made of base ("a platform from which to apply and absorb force"), posture
  (a strong spine) and structure ("the most efficient way to use your limbs").
- Strategy: break the opponent's alignment, then attack. Techniques are treated as expressions of "a much
  smaller number of core principles".
- This is described via Stephan Kesting's article quoting Biernacki; Biernacki's own curriculum pages were
  not read: detail **UNVERIFIED**.

**Ecological dynamics / constraints-led approach (Greg Souders, Standard Jiu-Jitsu)** `[S38][S39]`

- Replaces demonstrate-and-drill with task-based games under constraints; the coach designs practice
  instead of prescribing techniques.
- Organised around "invariants and priorities" for guard, pins, submissions, standing and leg
  entanglements `[S38]`.
- Sources here are podcast show notes, not a written curriculum by Souders: detail **UNVERIFIED**.
- Evidence: one randomised study (60 amateur and semi-professional athletes, two groups of 30, four
  90-minute sessions a week for 8 weeks) compared ecological-dynamics training with traditional training
  in BJJ and reported larger gains in rate of force development, reactivity and distress management
  `[S39]`. The outcomes were physical and psychological tests, **not** technical skill or competition
  results. The authors say no earlier study had made this comparison. Treat the evidence base as thin.

### E.2 Time-to-belt figures

| Source | Figure | Quality |
|---|---|---|
| IBJJF `[S5]` **[OFFICIAL]** | Minimum 2 y at blue, 1.5 y at purple, 1 y at brown (adults); no minimum at white | Regulation; a floor, not a typical time |
| Gold BJJ "State of Jiu Jitsu" survey `[S40]` | Average 2.3 y at white, 3.3 y at blue, 3.4 y at purple, 4.4 y at brown; 13.3 y to black | Retailer survey, "nearly 2,000 responses", late 2024/early 2025, self-selected sample, extremes filtered |
| Gracie University FAQ `[S22]` | 8–14 years to black belt | One organisation's stated expectation |
| Alliance `[S27]` | 1,275 classes white to black | One organisation's attendance schedule |

No peer-reviewed study of time-to-belt was found. The survey figures are estimates.

### E.3 Where the frameworks agree

1. **Defence before offence at white belt.** Saulo (survival), Danaher (pin escapes as the first goal),
   Gracie Combatives (the mount trap-and-roll escape is lesson 1; six of the 36 test items are escapes),
   Roy Dean (four escape chapters) and Kesting (two escapes or sweeps from every bottom position in the
   beginner plan) all front-load escapes `[S33][S35][S31][S32][S34]`.
2. **Organise by position, not by a list of moves.** Kesting's six positions, the Gracie Combatives
   four-position test and Roy Dean's chapters all use positional buckets `[S34][S31][S32]`.
3. **Position before submission.** Explicit in Kesting; implied by Saulo placing submissions at black belt
   `[S34][S33]`.
4. **A small, high-percentage core.** 36 techniques (Gracie Combatives), 77 (Roy Dean), Pareto framing
   (Danaher), two-per-position (Kesting) `[S22][S32][S36][S34]`.
5. **Controlled exposure to sparring for beginners.** GB1 and the Alliance beginner module both delay
   free sparring `[S28][S27]`.
6. **The first three stripes of white belt are a recognised threshold.** GB2 opens at three stripes;
   Alliance's beginner module ends at two `[S29][S27]`.

### E.4 Where they disagree

| Question | One view | Another view |
|---|---|---|
| Self-defence or sport first? | Gracie University and Gracie Barra open with self-defence scenarios `[S31][S30]` | Kesting, Danaher, Roy Dean start from sport grappling positions `[S34][S35][S32]` |
| Technique lists or no lists? | Fixed lists and tests (Gracie University, Roy Dean) `[S31][S32]` | Concepts (Biernacki) or constraint games with no prescribed techniques (Souders) `[S37][S38]` |
| What earns a stripe? | Attendance count (Alliance) `[S27]` | Technique test (Gracie University) `[S22]`; professor's discretion (IBJJF) `[S5]` |
| When does live resistance start? | After a fundamentals block (GB1, Alliance) `[S28][S27]` | From the first session, as constrained games (ecological approach) `[S38]` |
| What does blue belt mean? | Escapes (Saulo) `[S33]` | Proven self-defence baseline plus six months (Gracie University) `[S22]` |
| Leg locks | In Roy Dean's blue belt list `[S32]` | IBJJF bars white belts from even the straight foot lock from 2027 `[S1]` |

### E.5 Suggested stripe-by-stripe synthesis for ROLLFORGE — [FRAMEWORK, authored here]

The table is the original synthesis. The shipped stages in `src/data/curriculum.ts` have since moved the knee shield, knee on
belly and the second side control escape to blue belt, and added a headlock escape, stance and grips, open guard and a kneeling
guard opening at white belt. `scripts/check-curriculum.ts` checks that prerequisites come first.

This is a synthesis of E.1–E.4 for the app's default curriculum. It is a suggestion, not any federation's
or academy's requirement. The user's own coach decides promotions.

| Stage | Suggested emphasis | Main supports |
|---|---|---|
| White, 0 stripes | Safety and tapping, breakfalls, solo movement (bridge, shrimp, technical stand-up), posture, naming the six positions and the hierarchy | Roy Dean (ukemi, movements); Kesting (positions); GB1 (movement, posture) |
| White, 1 stripe | Survival posture and one reliable escape from mount, side control, back and headlock | Saulo (survival); Danaher (pin escapes first); Gracie Combatives; Roy Dean |
| White, 2 stripes | Guard basics: closed guard control and posture, guard retention, two sweeps, one guard pass; second escape per pin | Kesting (two per position); Gracie Combatives (sweeps, one pass); Alliance beginner module ends here |
| White, 3 stripes | Top control and moving up the hierarchy (pass → side → mount → back); first high-percentage submissions from mount, back and guard; begin regular sparring | Kesting (transitions up the hierarchy); GB2 opens at 3 stripes |
| White, 4 stripes | Combinations, basic takedown and guard pull, a simple plan for every position | Roy Dean (combinations, takedowns); Gracie University (test with fight simulation) |
| Blue | Deep escapes and guard retention under pressure; begin a personal game; submission defence | Saulo (escapes); Danaher (retention, half guard, turtle); IBJJF minimum 2 years |
| Purple | Guard as an attacking system: sweeps and submissions in chains; open guards | Saulo (guard); IBJJF minimum 1.5 years |
| Brown | Guard passing and top pressure; leg locks that become IBJJF-legal at brown (knee bar, toe hold, slicers) | Saulo (passing); IBJJF table `[S1]`; IBJJF minimum 1 year |
| Black | Finishing mechanics and submission systems; refinement; teaching | Saulo (submissions); IBJJF degree system |

---

## F. Youth considerations

### F.1 Techniques restricted for kids — [OFFICIAL, per federation]

**IBJJF** `[S1 p. 29]` (see the full table in B.6)

- Ages 4–12: everything in rows 1–26 is illegal. That includes leg-spreading submissions, chokes with a
  spinal lock, Ezequiel choke, frontal guillotine, omoplata, triangle while pulling the head, arm triangle,
  straight foot lock, closed-guard body compression, wrist lock, and all leg locks.
- Ages 13–15: same list except row 1 (leg-spreading submissions).
- Ages 16–17: rows 8–26, so no straight foot lock (from 2027), wrist lock, slicers, knee bar, toe hold,
  heel hook, reaping, slam, neck crank or scissor takedown.
- Jumping closed guard is a disqualification up to Teen 3 `[S1 art. 6.2.3 M]`.
- Under-15 penalty ladder is more lenient (disqualification on the 6th) `[S1 art. 7.2.4]`.
- Referee protects the spine of a lifted child in under-12 divisions `[S1 art. 1.3.8]`.

**ADCC Opens** `[S13][S14]`

- Age 12 and under, all levels: no standing guillotine, Ezekiel, muffler, reaping, straight ankle lock, knee
  bar, wrist lock, groin stretch, toe hold, slicers, spinal locks, suplex, heel hook, jumping closed guard,
  scissor takedown, slams, or lifting from guard. Legal: armbar, americana, kimura, omoplata, chokes,
  ground guillotine, head-pulling triangle.
- Ages 13–17: muffler, Ezekiel, reaping and standing guillotine become legal. Straight ankle lock becomes
  legal only for 15–17 advanced. Heel hooks, knee bars, toe holds, slicers, wrist locks, spinal locks,
  jumping closed guard, scissor takedowns and slams stay illegal for all youth.

**JJWL** `[S21]`: toddler-to-teen group may not use Ezekiel, head-pulling triangle, omoplata, guillotines,
arm triangles, straight ankle lock, wrist locks or any leg lock. "In the kids divisions, referees will stop
the fight before the tap out or any situation where a child can get hurt"; crying during a submission
counts as a tap.

**Grappling Industries** `[S18]`: referees "may stop the action at any time (including during legal
submission attacks)" in under-18 divisions; the under-18 column bars ankle locks, wrist locks, standing
guillotine, Ezequiel, leg locks, neck cranks, jumping attacks and slams.

**AGF** `[S20]`: ages 4–15 in the gi may not use ankle or straight foot locks, wrist locks, standing
submissions, flying submissions, slicers, knee bars, toe holds, heel hooks, reaping, jumping guard, slams or
neck cranks.

**NAGA** `[S23]` (no-gi table, "Kids & Teens" column): "Kids Novice Divisions DO NOT ALLOW Submissions".
Kids may not use straight foot locks or straight knee bars (teens may). Not allowed for kids or teens: toe
holds, heel hooks, slicers, rib/neck compression, neck cranks, twisters, groin stretches, wrist locks,
scissor takedowns, no-gi Ezekiel, smothering, slams. Kids 13 and under may not apply guillotines standing.
Jumping guard: not allowed for kids; teens only at expert level. Kids "are likely to receive multiple
Verbal Warnings" before penalties.

### F.2 Common pattern across federations (derived from F.1)

Barred for pre-teens in every ruleset checked: heel hooks, toe holds, knee bars (IBJJF, ADCC, JJWL,
Grappling Industries, AGF, NAGA kids), wrist locks, slicers, neck and spine cranks, slams, jumping closed
guard and scissor takedowns. The rulesets differ on straight ankle locks for teenagers (NAGA allows them
for teens; IBJJF from 2027 bars them through age 17), on guillotines and on the Ezekiel choke. The
strictest published list for under-13s is the IBJJF 4–12 column, which makes it the safest app default.

### F.3 Age-appropriate emphasis

- **[OFFICIAL]** IBJJF sets no minimum time in any youth belt and offers optional monthly, triannual or
  quarterly stripe schedules, which amounts to frequent, attendance-style recognition `[S5 art. 3.1.1,
  Annex I]`.
- **[FRAMEWORK]** Alliance's children's programs use short attendance cycles per degree (8 classes for ages
  4–7, 12 for 8–12, 20 for 13–15) and add "behaviour degrees" for conduct, school and habits `[S27]`.
- **[FRAMEWORK]** Gracie University's children's program awards a stripe per 20 days of training
  regardless of lesson content `[S22]`.
- **[CONVENTION]** Many academies go further than tournament rules in class (for example no submissions
  for the youngest children, positional games instead of free sparring). No single primary source documents
  this; treat as academy-specific.
- **Medical guidance:** the American Academy of Pediatrics clinical report *Youth Participation and Injury
  Risk in Martial Arts* (Pediatrics, 2016, DOI 10.1542/peds.2016-3022) was located only through
  summaries: it advises trained instructors and delaying contact training and competition until a child has
  adequate physical and emotional maturity `[S41]`. The report itself was not read: **UNVERIFIED in
  detail.**

**App implication:** for youth profiles, lock the technique library to the active ruleset's youth column,
default to frequent small milestones, and never display adult time-in-grade minimums.

---

## Unverified / could not confirm

| # | Item | Why | Status |
|---|---|---|---|
| 1 | ADCC World Championship weight classes (men −66/−77/−88/−99/+99 kg; women −55/−65/+65 kg) | Only a 2024 FloGrappling article `[S17]`; official PDF lists Opens classes only; `adcombat.com` returned 403 | Secondary source only |
| 2 | EBI overtime: regulation length, number of rounds, per-round time limit | No official rulebook exists that could be found; secondary sources conflict | UNVERIFIED |
| 3 | NAGA rulebook currency | PDF is on NAGA's site but dated 2023/2024; NAGA rules and "updates for 2025" pages returned 403 | Numbers verified in that PDF; edition currency unverified |
| 4 | SJJIF weight classes | Art. 34 was not transcribed | Points, penalties, match lengths and art. 44 verified in the current edition (2027-01-01) |
| 5 | Grappling Industries technique chart column headings | Columns 2–4 are headed by belt-colour icons, not text | Rows verified; column-to-belt mapping is an icon reading |
| 6 | IBJJF black belt minimum age of 19 for non-champions | v3.4 prints "18 years old or older*" with a champion-only footnote; 19 is the reading of that footnote, not a printed number | Inferred from official text |
| 7 | Gracie Barra GB1 length of 16 weeks | Stated on a GB school page `[S30]`, not on the central GB1 program page `[S28]` | School-level source |
| 8 | Danaher's own reasoning for "escapes first" | Only a chapter title and a publisher blog were read | Partly unverified |
| 9 | Rob Biernacki / BJJ Concepts curriculum detail | Read only through a third-party article quoting him | Partly unverified |
| 10 | Greg Souders' method detail | Podcast show notes only; `bjjdoc.com` returned 403 | Partly unverified |
| 11 | AAP youth martial arts report details | Known only through summaries | UNVERIFIED in detail |
| 12 | BeltChecker "12 years to black belt" dataset | Seen only in a search summary | UNVERIFIED; not used |
| 13 | IBJJF youth and juvenile weight classes; ADCC and other federations' full weight tables | Out of scope or not read | Not researched |
| 14 | White-to-brown stripe mechanics as "common convention" (tape on the black bar, typical months per stripe) | No primary source; only the Alliance and Gracie University examples are documented | Convention; no numbers given |
| 15 | JJWL current edition | PDF title says "2023 Rules - Revised 02/01/24"; no newer edition was found, none was ruled out | Numbers verified in that PDF |

---

## Sources

All accessed 2026-12-27.

| ID | Source | URL |
|---|---|---|
| S1 | IBJJF Rules Book, Version 7.0, NOV 2026 (PDF) | https://ibjjf.com/rails/active_storage/blobs/redirect/eyJfcmFpbHMiOnsibWVzc2FnZSI6IkJBaHBBck9KIiwiZXhwIjpudWxsLCJwdXIiOiJibG9iX2lkIn19--2b954bd877c6e0203a2c850ec7e15a5e3923d38c/2026NOV_IBJJF_Rules_EN%20(2).pdf |
| S2 | IBJJF Books & Videos (links the rule book) | https://ibjjf.com/books-videos |
| S3 | IBJJF Rule Changes 2027 | https://ibjjf.com/rule-changes-2027 |
| S4 | IBJJF news: Official IBJJF Rules Update (2026-11-13) | https://ibjjf.com/news/official-ibjjf-rules-update |
| S5 | IBJJF General System of Graduation, Version 3.4, NOV 2026 (PDF) | https://ibjjf.com/rails/active_storage/blobs/redirect/eyJfcmFpbHMiOnsibWVzc2FnZSI6IkJBaHBBcnFKIiwiZXhwIjpudWxsLCJwdXIiOiJibG9iX2lkIn19--183eb7247911e69ae66b820e4a286d2428473c62/2026NOV_IBJJF_Graduation_EN%20(1).pdf |
| S6 | IBJJF Graduation System page | https://ibjjf.com/graduation-system |
| S7 | IBJJF news: Minimum Graduation Period Update | https://ibjjf.com/news/ibjjf-minimum-graduation-period-update |
| S8 | IBJJF Pan 2027, athletes list by divisions (gi, lb) | https://ibjjf.com/events/3452/athletes-list-by-divisions |
| S9 | IBJJF European Jiu-Jitsu Championship 2026 results (gi, kg) | https://ibjjf.com/events/2926/results |
| S10 | IBJJF World No-Gi Championship 2026 results (no-gi, lb) | https://ibjjf.com/events/3033/results |
| S11 | IBJJF European No-Gi Championship 2026 results (no-gi, kg) | https://ibjjf.com/events/3313/results |
| S12 | IBJJF news: New Rules Updates (heel hooks and reaping, 2021) | https://ibjjf.com/news/new-rules-updates |
| S13 | ADCC Rules and Regulations (PDF, 2026-10-19) | https://cdn.shopify.com/s/files/1/0679/7950/9959/files/ADCC_Rules_2026_10-19.pdf?v=1792419760 |
| S14 | ADCC Legal/Illegal Techniques chart (PDF) | https://cdn.shopify.com/s/files/1/0679/7950/9959/files/ADCC_LEGAL_ILLEGAL_TECHNIQUES.pdf?v=1796840594 |
| S15 | ADCC Weight Classes, Divisions, Categories and Advancement Rules (PDF, revised 2026-11-14) | https://cdn.shopify.com/s/files/1/0679/7950/9959/files/ADCC_WEIGHT_CLASSES_DIVISIONS_CATEGORIES_and_ADAVANCEMENT_RULES_11.14.26.pdf?v=1794706540 |
| S16 | ADCC rules page | https://adcc-official.com/rules.html |
| S17 | FloGrappling: ADCC rules explainer (2024-08-16) — secondary | https://www.flograppling.com/articles/12784957-adcc-rules-heres-what-to-know-about-how-adcc-worlds-works |
| S18 | Grappling Industries Rulebook (PDF, 2026-02-09) | https://grapplingindustries.com/wp-content/uploads/2026/02/G.I-Rulebook-20260209.pdf |
| S19 | Grappling Industries rules page | https://grapplingindustries.com/rules/ |
| S20 | AGF Rules & Competitor Guidelines (PDF, last update November 2026) | https://americangrapplingfederation.com/pdfs/AGF-Rules-and-Competitor-Guidelines.pdf |
| S21 | JJWL Rules and Regulations (PDF, "2023 Rules - Revised 02/01/24") | https://jjworldleague.com/rulebook.pdf |
| S22 | Gracie University FAQ | https://www.gracieuniversity.com/Pages/Public/FAQ |
| S23 | NAGA rules (PDF, © 2023, modified 2024-07) | https://www.nagafighter.com/wp-content/uploads/naga-rules.pdf |
| S24 | SJJIF Rulebook, June 2026 version (PDF, linked from sjjif.com/rule-book; read 2027-01-01) | https://files.sjjif.com/public/assets/2026%20SJJIF%20Rulebook_June%20Version.pdf |
| S25 | Digitsu EBI ruleset page — secondary | https://digitsu.com/rulesets/ebi |
| S26 | Sherdog: Eddie Bravo Invitational 3 (2015-02-18) — secondary | https://www.sherdog.com/news/news/Eddie-Bravo-Invitational-3-Takes-Place-March-22-in-LA-Features-170Pound-Tournament-81999 |
| S27 | Alliance: Nossa Metodologia (Portuguese) | https://www.allianceofficial.com/nossa-metodologia/ |
| S28 | Gracie Barra GB1 program page | https://graciebarra.com/our-programs/gb1-program |
| S29 | Gracie Barra GB2 program page | https://graciebarra.com/our-programs/gb2-program/ |
| S30 | Gracie Barra Sydney: The Gracie Barra Method Explained (2026-06-15) | https://graciebarra.com/oceania/sydney/news/the-gracie-barra-method-explained-structure-curriculum-and-consistency-in-brazilian-jiu-jitsu/ |
| S31 | Gracie Combatives Belt Qualification Requirements (test sheet PDF, © 2018) | https://www.gracieuniversity.com/UploadsFiles/Documents/UploadsConvert/lc59_it2248_93a72020_CombativesTestSheet.pdf |
| S32 | Roy Dean, Blue Belt Requirements 2.0 — public product outline | https://bjjfanatics.com/products/blue-belt-requirements-2-0-by-roy-dean |
| S33 | Saulo Ribeiro, Jiu-Jitsu University — public product outline | https://bjjfanatics.com/products/jiu-jitsu-university-by-saulo-ribeiro |
| S34 | Stephan Kesting, A Roadmap for Brazilian Jiu-jitsu, edition 1.5 (free PDF) | https://www.grapplearts.com/wp-content/uploads/2018/03/Roadmap-for-BJJ-1.5-1.pdf |
| S35 | John Danaher, Pin Escapes & Turtle Escapes: Go Further Faster — public product outline | https://bjjfanatics.com/products/pin-escapes-turtle-escapes-bjj-fundamentals-go-further-faster-by-john-danaher |
| S36 | BJJ Fanatics: Go Far, Go Fast with John Danaher (2019-09-05) | https://bjjfanatics.com/blogs/news/go-far-go-fast-with-john-danaher |
| S37 | Stephan Kesting: Base, Posture and Structure (2016-08-12), quoting Rob Biernacki | https://www.grapplearts.com/base-posture-structure-3-important-concepts-bjj/ |
| S38 | 1-800-BJJ-HELP podcast ep. 91 show notes: Greg Souders (2024-07-14) | https://1800bjjhelp.buzzsprout.com/2073008/15394005-91-greg-souders-what-is-jiu-jitsu-invariants-and-priorities-for-guard-pins-submissions-standing-and-leg-entanglements |
| S39 | Giardullo et al. (2026), Frontiers in Psychology 17:1794709, DOI 10.3389/fpsyg.2026.1794709 | https://iris.univr.it/retrieve/b7445e0b-7b6b-4d43-bb92-c38089000e8e/fpsyg-17-1794709.pdf |
| S40 | Gold BJJ: Jiu Jitsu statistics (State of Jiu Jitsu survey) | https://goldbjj.com/blogs/roll/statistics |
| S41 | AAP report record: Youth Participation and Injury Risk in Martial Arts (summary only) | https://profiles.wustl.edu/en/publications/youth-participation-and-injury-risk-in-martial-arts/ |
