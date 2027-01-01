# Independent release review, 1 January 2027

Reviewer built none of the app. Builds reviewed as served: web `:4173`, phone page `:4175` (AI coach answered by a stand-in).
Headless Chromium, software WebGL, mostly 390x844 and 412x915, fresh profiles, made-up data. I formed the verdict before
reading the other reports in this folder.

## Verdict: not ready to be called finished

**He can use it today** for logging, missed days, reading moves, the round timer, competition records and backup. I found no
crash, no data loss and no console error. **It does not yet meet brief 4** ("no known P0 or P1", "no misleading
instructional content remains exposed"):

1. In the only submission animation, the "tap" is a hand waving in empty air.
2. There are 3 moving demonstrations. His complaint was "I dont see very many moves" and "the movements do not seem real".

Smallest path to ready: fix the tap (or take the Americana out), tell him plainly there are 3 moving moves and let him
accept that or not, then do P2-1 to P2-3.

Screenshots are in `/tmp/claude-0/s/032584443123/scratchpad/b4/review/shots/` (`S/` below). That folder is temporary.

## P0

None found.

## P1

### P1-1. The Americana "tap" touches nothing (verified)

- **Steps:** Moves → Americana from mount → step forward to "The tap" (7.2 to 8.25 s). View from Overhead or Attacker.
- **Seen:** the defender's free hand is raised, palm open, and flaps in mid-air. I measured the posed skeleton through the
  step: the hand's lowest point is 19 to 28 cm above the mat and at least 23 cm (joint centre to joint centre) from the
  nearest attacker joint. It never meets the partner or the mat. It is still raised at 8.4 and 9.4 s, in "Let go safely".
- **Why it matters:** the tap is the one safety signal in the app. The cue says "Two clear taps". A tap the partner cannot
  feel is the wrong thing to show.
- **Screenshots:** `S/big_amer4.png` (7.3 s and 7.6 s rows), `S/big_amer3.png`.
- **Cause:** `src/demos/americanaKeys.ts`, keys `tap` and `tapOff` (about lines 288 to 327): `B.armL` is a world point 25 cm
  and 40 cm above the mat.
- **Fix:** anchor the tapping hand to the attacker (`opp:` thigh or ribs), or tap the mat. Add a contact for it in
  `holds.ts` so the check enforces it.

### P1-2. Very few moves move (verified; a scope gap, and the owner's call)

- **Steps:** Home → 3D moves.
- **Seen:** "Techniques 3": hip escape, side control to mount, Americana. The other five entries are 2 s still positions.
  No escape, no defense, no sweep, no takedown, and one submission. The app's own advice to someone who keeps getting
  mounted is "Read Elbow-knee mount escape", which has text only.
- **Screenshot:** `S/80-0-_lab.png`.
- **Context:** the rear naked choke and scissor sweep were taken out for limbs passing through bodies. That follows the
  owner's rule and I agree with it. `known-limitations.md` says the count, and the brief puts accuracy over number.
  I rank it P1 because it is the first thing he is likely to object to, not because something is broken.
- **Fix:** do not pad. Author the elbow-knee mount escape next (the app sends people to it), and say "3 moving" in the
  hand-over instead of "7 in 3D".

## P2

### P2-1. The AI coach is asked to judge legality without being given the rules (cause verified; wrong answer suspected)

- **Steps:** phone page → Coach → "What the coach is sent"; code: `src/logic/coachBrief.ts` (move list, and rule at line 78).
- **Seen:** the brief lists move names and categories, including Straight Ankle Lock, with no legality per belt, then tells
  the model "If a move is not allowed for their belt under IBJJF rules, say so".
- **Risk:** from today (rules v7.0) the straight foot lock is illegal for white belts. A model relying on older rules could
  tell him it is fine. The app's own record has the right text; the coach never receives it. I could not test a real model.
- **Screenshot:** `S/21-ai-coach.png`.
- **Fix:** compute "not legal for your belt" from the records and mark those moves in the list, or leave them out.

### P2-2. Home and Coach tell him different things to work on (verified)

- **Steps:** log about 8 sessions, two of them "caught by armbar from mount". Compare Home with Coach (web build) and
  Progress → Coach.
- **Seen:** Home: "Work on: getting mounted. Read Elbow-knee mount escape". Coach: "Shore up your defense against Armbar
  from mount", with a different first move. Also, Home tells him to read a move but the card has no link to it; the buttons
  are "Before class" and "What went wrong".
- **Screenshots:** `S/20-web-home.png`, `S/21-web-coach.png`, `S/80-5-_progress_coach.png`.
- **Fix:** one source for "the one thing", shown first on both screens, with the move as a link.
- Related: on the phone page the rule-based "Work on next" list disappears once the AI coach is available
  (`Coach.tsx`, `{!sample && ...}`), so the Coach tab shows no advice until he spends a request.

### P2-3. A new user's focus reads like app housekeeping (verified)

- **Steps:** fresh profile → Home; then log one session.
- **Seen:** first "Log your first session". After one: "Start with the first 3 curriculum items", "0 techniques are marked
  introduced or better.", and on Before class "Start with the first 3 curriculum items, in every session this week".
  The three moves are named on Home but not linked there.
- **Screenshot:** `S/m_home.png`.
- **Fix:** "Practise falling safely: back breakfall, side breakfall, forward roll", each tappable. Drop the "0 techniques"
  line.

### P2-4. The Americana finish can hardly be seen, and the arms merge (verified by measurement and screenshots)

- **Seen:** in the slide and lift, the defender's wrist travels about 10 cm and the elbow rises about 3 cm. The grip is
  hidden behind the attacker's head and chest from overhead and from the attacker's view, and fully hidden behind the
  defender's legs from front and mat level. The two grip rings sit on top of each other. `npm run check:demos -- --bodies`
  reports the attacker's upper arm 5 to 8 cm inside the partner's arm and shoulder, and through the chest by about 1.2 cm
  (warnings, no errors).
- **Screenshots:** `S/big_amer.png`, `S/ghost_am.png`.
- **Fix:** a default camera from the trapped-arm side with the attacker see-through for the thread and finish. If it still
  does not read, the owner's rule says take it out. That leaves 2 moving demos.

### P2-5. Knee slide: reads as a step-over, and a hand flicks (partly judgment)

- **Steps:** Side control to mount, 1 to 4 s, overhead and attacker views.
- **Seen:** the crossing leg travels with the foot held clear of the partner, while the move's own key detail says not to
  swing the leg over through the air. The bottom athlete does nothing. The movement check reports the right forearm and hand
  turning at 1373° and 1188° a second at 3.3 s, visible as a small wrist flip. Spinning hands were one reason the scissor
  sweep was removed.
- **Screenshots:** `S/sheet_side-control-to-mount.png`, `S/spin_ks.png`.
- **Fix:** keep the shin dragging on the belt line; smooth the posting hand between 3.2 and 3.4 s.

## P3 (all verified)

- Coach header: "1 of the last 1 days trained". Progress: "Last 1 day: 0 trained, 0 with nothing logged."
- Straight ankle lock, legality: "illegal for every division that may not use the foot lock" says nothing
  (`batch2.ts`, about line 1565).
- Americana step 1: "with the hand directly above it" is unclear (whose hand, above what).
- Americana and kimura defense, step 5: a closed guard top-position answer dropped into a side control bottom record; it
  reads as spliced (`batch3.ts`, about line 241).
- AI answer: consecutive lines are joined, so a heading runs into its sentence ("Plan Mount escapes are the gap.").
- Round timer: a reload (Android can discard a background page) resets a running timer to Ready, and no other screen shows
  that a timer is running.

## What held up (verified)

- Setup; search; log in two taps; double-tap Save makes one session; future date refused; typed log text survives Back and
  reload.
- "Didn't train today?" and "Missed a day?", and Home's advice after "Hurt" is to get it checked.
- AI stand-in: nothing sent before a tap; error, hang, Stop and leaving the screen all behaved.
- Backup export, restore on a fresh profile, bad file refused with nothing changed. Export through the Claude app's save
  call on `:4175`.
- Offline reload, offline 3D and rulesets (web build). Deep links, bad links, removed demo link.
- Tournament and match entry with sensible validation, scoring simulator, quiz of 12.
- Positions and hip escape looked plausible from several views. No draft or work-in-progress labels seen.
- IBJJF 2027 leg lock statement checked against <https://ibjjf.com/rule-changes-2027>: it matches.

## BJJ content sampled

Read: heel hook awareness, straight ankle lock, toe hold, kneebar, bicep slicer, calf slicer, guillotine, rear naked choke,
armbar from closed guard, triangle, kimura from closed guard, scissor sweep, north-south choke, bow and arrow, Ezekiel,
arm triangle, omoplata, Americana from mount and from side control, side control to mount, both mount escapes, back escape,
osoto gari, o goshi, double leg, back breakfall, forward roll, guard pull, headlock escape, Americana and kimura defense,
posture in closed guard, closed guard opening standing.

No dangerous error found in the text; safety notes are strong. Points such as which side to escape the back to vary by
school. I am not a qualified instructor and none has reviewed any of it (Settings > About says so; that stays true until one
does).

## Suspected, not confirmed

- Americana: the attacker's right elbow joint sits at mat height from about 6.4 s, so it may be half sunk into the mat
  (measured; not seen, because it is hidden).
- The AI coach wrong-legality answer in P2-1.

## Not tested

- A real Android phone: touch, reach, frame rate, heat, sound, vibration, screen staying awake, keyboard, install prompt.
- A real AI model.
- Smoothness of playback in real time (frames were judged by seeking and by short playback in software rendering).
- Upgrading from the data in the Build 5 page now on his phone page. This matters before that page is updated.
- Game plan building and import, the demo editor, voice dictation, 320 px width.

## Against the other reports

Read afterwards: `status.md`, `uat.md` and `review-animation.md` in full; the rest only by keyword search. They already
record the weak Americana and the low demo count. `review-ux.md` and `review-research.md` asked for the several "what to
work on" places to be merged; P2-2 shows they still disagree. I found nothing in them about the tap in the air or the AI
coach lacking the rules.
