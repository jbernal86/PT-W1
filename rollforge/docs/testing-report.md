# Testing report — owner brief 4 (1 January 2027)

Run in the build environment: Linux, headless Chromium with software WebGL, made-up data only. **Nothing was tried on a
physical phone**, in Safari or in Firefox, and no instructor checked any BJJ content.

| Check | Result |
|---|---|
| Type check | 0 errors |
| Unit tests | 1,096 of 1,096 |
| Curriculum, colour contrast | pass |
| Movement checks on 11 body pairs | 0 errors on every demo offered (warnings remain, see `release/review-animation.md`) |
| Acceptance tests (`release/uat.md`) | round 4: 14 of 14 |
| Core flows | 28 of 28 |
| Production build, offline and update | 20 of 20; update with two tabs passes |
| 3D player, Back/drafts/storage, journal and reviews, ten made-up users | pass |
| Data: failed saves, integrity, import fuzzing, network requests | pass |
| 38 screens at 8 phone and tablet sizes | no problems |
| Same screens with the accessibility checker | 4 flags, all a row partly under the pinned bottom bar before scrolling; each is 44 px or more |

Performance (4x CPU slow-down, 1,000 sessions, software rendering):

| Measure | Result | Budget |
|---|---|---|
| First visit on slow 4G | 2,177 ms | 3,000 ms |
| Returning visit | 521 ms | 1,000 ms |
| First download | **502 KB (over)** | 480 KB |
| Journal opens with 1,000 sessions | 70 ms | 500 ms |
| One search key | 44 ms | 100 ms |
| Posing two athletes | 0.64 ms per frame | 1 ms |
| Frames drawn while paused or scrolled away | 0 | 0 |
| Memory kept after 10 more visits to the player | 0.7 MB | 2 MB |

Before and after: `release/before-after.jpg`.

Older rounds follow.

---

# Testing report — build 2 (27 December 2026)

What was tested, how, and what was not. Everything here was run in the build environment: Linux, Node 22, headless Chromium
driven by Playwright with software WebGL (SwiftShader). **Nothing was tested on a physical phone or laptop, in Safari or in
Firefox.** No BJJ content was checked by an instructor; these tests check that the software behaves, not that the
jiu-jitsu is right.

## 1. Automated checks (`npm run check`)

| Check | Command | Result |
|---|---|---|
| Type check, strict | `tsc --noEmit` | 0 errors |
| Unit tests | `vitest run` | 372 passed, 0 failed, 17 files |
| 3D demo validation | `npm run check:demos` | 11 demos solved (10 demos + avatar idle), 0 errors, 2 warnings |
| Colour contrast | `npm run check:contrast` | 19 of 19 pairs pass (AA or better) |
| Production build | `npm run build` | succeeds; service worker generated |

### Unit tests by file
| File | Tests | Covers |
|---|---|---|
| `src/logic/coach.test.ts` | 45 | Every coach rule, confidence from sample size, no rank claims, redaction of the optional AI context |
| `src/logic/scoring.test.ts` | 43 | Points, advantages, penalties, submission and time endings per ruleset, undo |
| `src/logic/gametree.test.ts` | 42 | Tree model, layout, validation, play-through of branches |
| `src/logic/editorState.test.ts` | 34 | Key and step editing, undo/redo, mirror, import/export validation |
| `src/logic/timer.test.ts` | 31 | Interval timer phases, pause/resume, clock jumps |
| `src/logic/srs.test.ts` | 30 | Review scheduling, lapses, mat evidence, never auto-"reliable" |
| `src/data/curriculum.test.ts` | 27 | Stage ids, technique links, origin labels, research data in sync |
| `src/logic/analytics.test.ts` | 24 | Weekly volume, coverage, strengths and weaknesses with low-data guard |
| `src/logic/quiz.test.ts` | 17 | Deterministic question building, no padding |
| `src/demos/demos.test.ts` | 15 | Every demo solves without reach or mat errors; ids and links valid; all draft |
| `src/logic/dates.test.ts` | 14 | Local date handling (also run under five time zones by its author) |
| `src/data/db.test.ts` | 10 | Profile, session logging, review grading, backup export → erase → restore, merge, bad files; a stored profile with the old default look is upgraded on read, a customised one is not |
| `src/engine/looks.test.ts` | 13 | `upgradeLook` rules (old default A/B → new defaults, belt/stripes/attire/body kept, customised looks untouched, version stamp), palettes |
| `src/engine/mesher.test.ts` | 8 | Surface-nets mesher with the finer head and hand regions |
| `src/logic/voiceParse.test.ts` | 7 | Notes-to-log parsing; invents nothing from unrelated text |
| `src/screens/compete/record.test.ts` | 7 | Win/loss/draw maths |
| `src/data/techniques/techniques.test.ts` | 5 | 71 records valid, all draft, safety notes on submissions and takedowns, search |

### Demo validator output
```
✓ pos-stance  ✓ pos-closed-guard  ✓ pos-side-control  ✓ pos-mount  ✓ pos-back-control
✓ tech-hip-escape  ✓ tech-side-to-mount  ✓ tech-rnc  ✓ avatar-idle
! tech-americana-mount   [warn] B forearmR is 5 cm below the mat at 1.5 s.
! tech-scissor-sweep     [warn] B shinR is 4 cm below the mat at 3.9 s.
```
The two warnings are known and left in; they are small visual intersections with the mat.

## 2. Core flow, clicked through in a browser (`scripts/qa-flow.mjs`)

Phone viewport 390×844, dev server, re-run after the build 2 redesign (the script gained one `Continue` click for the new
"You're set" screen; nothing else changed). **27 of 27 checks passed, no console errors.** Mapped to the definition of done:

| # | Requirement | What the script did | Result |
|---|---|---|---|
| 1 | Create an athlete | Onboarding with name and look; profile stored | Pass |
| 2 | Select belt and stripes | Blue belt, 3 stripes stored | Pass |
| 3 | Personalised curriculum | Study plan opens on "Blue 3"; notice "not a grading sheet" present; an item checks off | Pass |
| 4 | Browse techniques | 71 listed; search "triangle" gives 5; Submission filter gives 16 | Pass |
| 5 | Watch two 3D athletes | Demo loads with both athletes; playback time advances | Pass |
| 6 | Rotate and study | Drag orbits the camera; 0.5× speed; mirror; step forward | Pass |
| 7 | Save to personal game | "Add to my game" stored; proficiency set; "My game" filter shows it | Pass |
| 8 | Log a session | Typed notes → proposed entry → applied → saved: 90 min, no-gi, 5 rounds, scissor sweep hit, RNC got-caught | Pass |
| 9 | Strengths and weaknesses | With 1 session the screen declines to guess ("needs at least 5") | Pass |
| 10 | Recommendations | Coach lists suggestions with its "rules engine" disclaimer | Pass |
| 11 | Decision tree | New plan from a starter chain, editor, "What happens next?" walkthrough, reload (section 5) | Pass |
| 12 | Long-term tracking | Progress shows totals with `n` | Pass |
| 13 | Offline core | See section 3 | Pass |
| 14 | Export and restore | See section 3 | Pass |

Also checked in the same run: review screen, quiz presents a question, 3D Lab loads, environment change is stored, About
states the content is not professionally validated.

Separately verified: choosing Left as dominant side starts demos mirrored (stage flag and button state read back).

## 3. Installable / offline / data safety (`scripts/qa-offline.mjs`)

Run against the **production build** served by `vite preview` on localhost, re-run after the build 2 redesign.
**20 of 20 checks passed, no console errors.**

- Manifest linked; name, standalone display and three icons present.
- Service worker registers and activates; 52 files precached (2.0 MB).
- Profile and a logged session survive a reload.
- With the network switched off: the app shell reloads, the library lists 71 records, a 3D technique demo loads (three.js,
  the mesh worker and fonts all from cache), the lazily loaded competition screen opens, Settings shows Offline, and a new
  session can be logged.
- Backup: file downloads as valid JSON containing the profile and both sessions; "Erase everything" returns the app to
  first run; restoring the file brings back the profile (name, purple belt) and both sessions; a file that is not a
  ROLLFORGE backup is rejected and changes nothing.

Not tested: the browser's actual install prompt and home-screen launch (needs a real device), and the update prompt when
a new version is deployed.

## 4. Visual review

Scripted walkthroughs (`scripts/qa/walkthrough.mjs`) captured every main screen at 390×844 and 1280×800:
welcome, rank, training, athlete, home, log sheet, library, technique with and without 3D, study plan, 3D Lab, journal,
review, quiz, progress, coach, settings, athletes, data. Screens were also captured with 12 weeks of generated sample
history to check charts and coach output with real numbers. All screenshots were opened and read. Issues found and fixed:

- Welcome headline overlapped the avatar; home name overlapped the avatar's head.
- Athletes were too small in tall phone viewports (camera now fits the pair to the viewport).
- Journal/Review/Quiz tabs were unstyled links; study-plan focus text was clipped.
- Player speed buttons were clipped on phones (transport now wraps).
- Settings highlighted the Home tab.
- White text on the brand red failed AA (3.72:1); filled controls now use a darker red (4.59:1).
- LOG button and inline chips were under the minimum tap size.

### Build 2: avatars and layout (27 December 2026)

The athletes, the app shell and every main screen were reworked. What was looked at, all in headless Chromium with
software WebGL:

- **Athletes.** Contact sheets were rendered and opened for: face straight-on, three-quarter and profile; five skin tones
  plus the two stylised finishes; all seven hair styles front and back; gi and no-gi, male and female, heavy build, back
  views; the pair in closed guard, mount, back control and mid scissor sweep; low quality; all six environments; and the
  app at 390×844. No tearing or smearing was seen in the grappling poses. Still weak, by eye: the nose straight-on, gi
  shoulders (rounded, no drape), the collar edge at the neck (stepped), toes (painted creases, not modelled).
- **Mesh cost** (Node, same 4-core container, best of three, noisy): vertices 1.37–1.45× build 1 at every tier
  (low gi about 34–35 k, medium gi 62–65 k, high gi 107–110 k); worker time 1.1–1.55× on the final run, with one earlier
  run of high no-gi at 2.0×. Not measured on a phone.
- **Screens.** Before/after contact sheets at 390×844, 360×640 and 1280×800 for home, library, technique (with and
  without 3D), study plan, 3D Lab, onboarding, log sheet, journal, review, quiz, progress, coach and every settings page,
  empty and with seeded history. A final walk of every route at 390×844 and 360×640 (including game plans, competition,
  timer, simulator and the editor list) ended with no console errors.
- **Flows.** A scripted first-run → log → edit → review → quiz → export → erase → restore cycle passed 56 of 56 checks at
  each of the three sizes (run by the sub-team that built the flows; not re-run after the last avatar pass). Restore was
  run as Replace only; Merge is covered by the unit tests, not by a browser run.
- **In-app mode** (`IS_ARTIFACT`): checked at 390×844 that the back-up warning shows, and that no dictation control appears.

Found and fixed in this round: the 3D LAB tab icon was always red; toasts covered list rows; the Library needed three rows
of chips before the first result; the player's transport was cut off under the nav on phones; setup buttons scrolled out of
view; the sheet re-focused itself on every render; the "L" shortcut also toggled loop on player screens; the women's
under-gi rash guard was never drawn; "1 session exist".

## 5. Feature areas built by sub-teams, then re-checked in the real app

Each area was built and tested in its own harness by a separate agent, then opened inside the real app shell by the main
session at both viewport sizes with no console errors. The agents' scripts are kept in `scripts/qa/`; the pass counts
below are from their original runs and were not re-run from that location.

### Competition mode
Agent-reported Playwright results: flow 126/126, timer 40/40 (real time), views 21/21 (desktop and landscape).
Covers tournament create/edit/delete with persistence, match records and totals, checklist, all 9 rulesets with the
correct verified/unverified label and source link, simulator scoring (for example IBJJF takedown + pass + mount = 9, undo,
penalties, submission ends the match, time expiry), timer phases, pause, skip, presets, clock jumps and full screen.
Main-session check: hub, timer, simulator, rulesets and tournament screens render in the app shell; screenshots read.
Not verified: audible beeps, vibration and wake lock on a real phone. The scoring engine was tested against the data
file, not independently against the rule books.

### Pose and technique editor
Agent-reported Playwright results: desktop 97/97, mobile 26/26, extra handle drags 14/14.
Covers copy-on-open of built-in demos, slider and handle editing, reach warnings, keys (add, retime, duplicate, delete,
mirror, ease, copy pose), steps and annotations, undo/redo, pose library, autosave and reload, export/import with
rejection of bad files, list actions, preview in the player.
Main-session check: Lab → Editor link works; a copy of the scissor sweep opens in the app shell at 390×844 and 1280×800
with no page overflow; the copy survives reload and appears in the Lab. The reach indicator in the viewport was aligned
with the validator's 6 cm threshold.
Not exercised in a browser: solo mode, spine/head/pole/hand-shape controls, numeric editing of arrows and contacts.

### Game plan tree
Agent-reported Playwright results: 170 checks, all passing on the final run — editor and list on desktop 55/55, on a
touch phone viewport 27/27, a 120-node plan 32/32, the walkthrough 48/48, inside the app shell 8/8.
Covers creating a blank plan and both starter chains, adding nodes from the encyclopedia or as free text, connecting with
"then / if it works / if they defend / they counter", drag to move (mouse and touch) with positions saved, automatic
layout without overlaps, zoom, pan, pinch, find, focus, collapse, minimap, undo/redo, rename, duplicate, export, import,
rejection of bad files, delete, and the "What happens next?" walkthrough in Study and Recall modes with a self-assessed
tally that is not saved. A drag on a 120-node plan redraws only the dragged node (median frame 16.7 ms in the test).
Main-session check (definition of done item 11): in the real app at 390×844 and 1280×800, New plan → "Closed guard attack
chain" creates a stored plan of 16 nodes and 15 connections, the editor renders with no page overflow, Play opens the
walkthrough with the three first branches, and the plan is listed after a reload. No console errors. **Pass.**
Not exercised: some keyboard shortcuts, editor-side export/duplicate/delete, the multi-root start chooser. A very wide
single-root plan is unreadable when fitted to a phone screen; focus, find, overview and the minimap are the tools for that.
The two starter chains are developer-written suggestions, like the rest of the content.

## 5b. In-app build (`npm run build:artifact`)

Checked in a local copy of the Claude viewer at 1200x800: the page starts with no errors, the 3D athlete renders (WebGL and
the mesh worker run), onboarding completes (browser storage works in the frame) and the hash routes navigate (Library lists
71 techniques). Not checked: a real phone, the backup save prompt, the round timer's sound in the frame.

## 5c. Shell, storage and backup checks

Headless Chromium on the development machine, made-up data only. Results of the last run:

| Command | Result |
|---|---|
| `npx tsx scripts/qa-platform.mjs` | 78 of 78: Back and sheets, typing kept, two tabs, dates, first-run restore, restore and undo, three ways storage can fail to open, full storage, no sideways scroll at 320 and 360 px, landscape at 740x360 and 915x412 |
| `npx tsx scripts/qa/integrity.mjs` | 45 of 45 |
| `npx tsx scripts/qa/import-fuzz.mjs` | 30 of 30: 29 broken or hostile files and one of 40 MB with 10,000 sessions |
| `npx tsx scripts/qa/failure.mjs` | 7 of 7 on the dev server; 8 of 8 on a build (adds offline) |
| `npx tsx scripts/qa/network.mjs` | 4 of 4 on the dev server; 7 of 7 on a build (adds the content security policy) |
| `npx tsx scripts/qa/sw-update.mjs` | 3 of 3 on a build |
| `node scripts/qa-offline.mjs` | 20 of 20 on a build |
| `node scripts/qa/compete/flow.mjs`, `timer.mjs` | 126 and 40, none failed |

The content security policy is only in the normal build. The dev server and the in-app build do not have it, and the in-app
build was built but not opened after these changes. Not tested: the Back gesture, storage limits, rotation and a backup
file from the file picker on a real phone.

## 5d. Design defects round (27 December 2026)

Headless Chromium with software WebGL on the development machine, made-up data only.

| Check | Result |
|---|---|
| `npx vitest run src/app src/screens src/ui src/logic/studyPlan.test.ts` | 59 of 59 |
| `node scripts/contrast.mjs` | 23 of 23 pairs |
| `npx tsx scripts/qa/screens.mjs --axe`, 28 screens at 320, 390 and 1440 px | no problems |
| The same without axe at 360, 768 and 844 px, with the behaviour part at 360 px | no problems |
| `node scripts/qa-flow.mjs` | 27 of 27, no console errors |

The behaviour part checks: a focus ring you can see, the skip link, focus on the heading after a change of screen, arrow
keys on tabs, a journal search kept after opening a result, the same study plan count on Home and in the plan, Play not covered at 360x640, 390x800 and 844x390, and no
sideways scroll with 200 % text. Pictures at 320, 360x640, 390x844, 844x390, 820 and 1440 px were opened and read.

Not tested: a real phone, Android's own font size setting, a real screen reader. The approved pictures for
`npm run qa:visual` were not renewed, so that command will report differences.

## 5e. Second screen review (28 December 2026)

An independent reviewer listed 17 faults. Each got a check that fails on the code before the fix: the new browser checks were run
against commit `840f871` and reported 29 problems, and none on the fixed code. Headless Chromium, software WebGL, made-up data.

| Check | Result |
|---|---|
| `npx vitest run src/data src/logic src/screens src/ui src/app` | 715 of 716. The one failure, "round-trips every built-in demo", is a negative zero in the side-control-to-mount demo that came with the hands commit of the same day (`6d374a3`), not with this round |
| `npx tsx scripts/qa/screens.mjs --axe`, 28 screens at 320, 360, 390, 430, 768, 844 and 1440 px, with the behaviour part | no problems |
| `npx tsx scripts/qa/player.mjs` (now also: keys beside a list, labels at 360 px, the lab's title) | 15 of 15 |
| `node scripts/qa-flow.mjs` | 27 of 27, no console errors |
| `npx tsx scripts/qa-platform.mjs` | 83 of 83 |
| `npx tsx scripts/qa/training.mjs` | all ok |
| `scripts/qa/compete/flow.mjs` | 126 of 126 |
| `scripts/qa/gameplan/desktop.mjs` | 31 of 35; the same 4 steps fail on the code before this round |
| `scripts/qa/editor/desktop.mjs` | 83 of 98; the script expects an older scissor sweep with 7 keys, and the code before this round fails there too. The 15 failures were not looked into one by one |

Not tested: a real phone, a real screen reader, a browser that really has no 3D (it was switched off for the test). There are no
approved pictures in `tests/visual`, so `npm run qa:visual` compares nothing.

## 6. Privacy checks

- No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource` anywhere in `src/` (searched).
- The only code that prepares data for an external model (`buildCoachContext`) has no caller outside its test, and its
  test asserts that name, academy, notes and tournament details are stripped.
- Dictation is the one feature that can send audio off the device (the browser's speech service). It is off by default,
  explained in Settings, and never starts by itself.
- No third-party images, models, fonts from a CDN, video or audio. Fonts are bundled under the SIL Open Font License;
  the licence texts ship in `public/licenses/`.

## 7. Not tested

- Any physical device: touch feel, frame rate, heat, battery, real install, real audio, wake lock. Build 2 raises the
  athlete mesh by about 40% in vertices; its cost on a real phone GPU is unmeasured.
- The on-screen keyboard over the log sheet, safe-area insets and the native date picker on Android.
- Fullscreen on a real device, and screen-reader output after the build 2 layout changes.
- The old-look upgrade in a real browser with a real stored profile (unit-tested against fake IndexedDB only).
- Safari/iOS and Firefox.
- Screen readers; keyboard-only use of the tree canvas and pose handles.
- Long-term data volumes (thousands of sessions).
- BJJ accuracy of any record, cue, curriculum item or animation.
- Competition rules beyond what `docs/research/rules-and-curriculum.md` cites; four rulesets are marked unverified.

## 8. Movement realism work (28 December 2026)

The owner saw a leg pass through the partner and said the movements did not look real. Same build environment as above:
headless, software WebGL. **No physical device, no instructor.**

| Check | Result |
|---|---|
| `npm run check` | exit 0; 813 tests passed in 43 files; 0 demo errors; curriculum and contrast pass |
| All 10 demos on all 11 body pairs (110 runs) | 0 errors; 51 runs clean, 59 with warnings |
| `npm run build` | succeeds |
| `scripts/qa/player.mjs` | all passed |
| `scripts/qa/editor/desktop.mjs` | 98 of 98 |
| `scripts/qa/gameplan/desktop.mjs` | 56 of 56, no control under 44 px |

Runs with warnings, of 11 body pairs: side control 3, back control 4, hip escape 8, side control to mount 11, Americana 11,
rear naked choke 11, scissor sweep 11.

**0 errors does not mean nothing touches wrongly.** The largest warnings left, on the worst body pair:

- Small pass-throughs under the 2.5 cm error limit remain in several demos (for example the Americana upper arm in the
  chest, 1.9 cm).
- Americana: threading forearm 6 cm inside the partner's upper arm (body-shape measure), upper arm 5 cm inside the chest,
  left hand 8 cm off the wrist it pins on the way there, right hand up to 11 cm from the own wrist it should close on.
- Rear naked choke: upper arm 7 cm inside the neck, hands up to 11 cm off their grips, fast hand turns (1,100° a second).
- Scissor sweep: an arm target missed by 13 cm at 5.5 s, hands up to 12 cm off their grips, chest 7 cm into the own shin.
- Side control to mount: hands sink up to 4 cm, a foot or hand up to 4 cm above the mat.

### Looked at (default body pair only)
- Americana: whole movement from three angles, the figure-four in close-up from several. The forearm goes under the upper
  arm and the right hand hooks under the own left wrist; from some angles it reads as hooking more than a closed hand. The
  partner's lapel shows through the top player's sleeve from one low angle.
- Scissor sweep and rear naked choke from two or more angles; closed guard grips with the new camera; side control to mount.
- **Not done:** all 8 views at quarter speed, the other body pairs in pictures, a real phone.

### Seen in review and still open
- Choke and back control: the defender's hands lie near or over their own mouth and do not clearly pull the arm. Lowered
  about 4 cm in the choke demo only.
- Cross-collar fist holds no cloth; sleeve grip with straight fingers; cross-face hand makes a ring in the air.
- Side control to mount: the top player's hands are off the partner around 6 s. Two fixes were tried and undone because
  they made the hands pass through an arm.
- The choking player's free arm swings wide around 3.4 s; elbow snaps; stiff, spread resting hands.

## 9. Back-control hooks and scissor sweep (28 December 2026)

A reviewer found two movements that did not show what their words said: in back control and the rear naked choke both of
the attacker's feet rested on the defender's lower belly, toes toward each other; the scissor sweep did not read as one, a
leg stuck straight up around 5 s, and the technique page opened behind the bottom player's head. Same environment as above:
headless, software WebGL. **No physical device, no instructor.**

| Check | Result |
|---|---|
| All 10 demos on all 11 body pairs (110 runs) | 0 errors; 51 runs clean, 59 with warnings |
| `npm run check` | exit 0; 841 tests passed in 43 files |
| New hook holds run against the old pose | fail (toes 10 cm further than allowed from the thigh) |
| New sweep holds run against the old movement | fail (bottom shin 13 cm and top foot 30 cm off the mat) |

Default body pair warnings: rear naked choke 7 (was 8), scissor sweep 9 (was 10).

**Looked at (default body pair only):** back control and the whole choke from several angles: each foot is down inside the
thigh on its own side, apart and uncrossed. Scissor sweep from the side, front-above and top: closed guard, shin across the
belt line, bottom leg flat outside the knee, pull, chop, roll to mount; no leg left in the air. The technique page at
390×800 for the sweep and the choke. **Not done:** the other body pairs in pictures, 8 views at quarter speed, a real phone.

**Still open in the sweep:** the top leg drives its knee across and does not straighten into a visible kick; the collar and
sleeve hands come up to 13 cm off their grips on some body pairs; an arm target is missed by up to 15 cm as the attacker
comes up; a hand or forearm turns faster than a real one (up to about 1,200° a second).


## 10. Study features for brief 3, data and logic (28 December 2026)

What was added is listed in `docs/brief-3-features.md`. No screen calls it yet, so none of it was tried in a browser as a
feature; it is covered by unit tests with made-up data.

| Check | Result |
|---|---|
| Unit tests in the full `npm run check` | 975 of 978 passed. The 3 failures were time-outs in `src/engine/motion.test.ts` and `motionCheck.test.ts` while other work loaded the machine; those files were not changed |
| The two engine test files run again alone | 24 of 24 passed |
| `check-demos`, `check-curriculum`, `contrast`, type check | pass |
| Old data: a version 1 database and a version 1 backup opened by version 2 | pass (`src/data/schema2.test.ts`) |
| `qa:data` integrity and import fuzz (dev server) | pass |
| `qa:data` failure (8 of 8) and network (7 of 7), on the production build under `vite preview` | pass. These two hang against a dev server on any port but 5173 |
| Start-up and LOG sheet downloads, compared with the starting commit by reading the build | within 2 KB |

**Not tested:** any of the new functions in a running screen or on a phone; `qa:perf`, `qa:visual`, `qa:mobile`; an independent
review (the author is the only reviewer so far); whether the study text is right jiu-jitsu (no instructor has read it).

## 10b. Player, camera, rooms and marking (28 December 2026)

Headless Chromium, software WebGL, made-up data. **No physical phone, no screen reader.**

Share of the screen's height given to the 3D view, before (commit `3267075`) and after. The landscape rows are share of
the screen's area.

| Size | Lab before | Lab after | Technique before | Technique after |
|---|---|---|---|---|
| 360×740 | 49 % | 65 % | 32 % | 65 % |
| 384×673 | 44 % | 62 % | 37 % | 62 % |
| 390×844 | 55 % | 69 % | 36 % | 56 % |
| 412×915 | 58 % | 72 % | 41 % | 59 % |
| 844×390 | 45 % | 66 % | 50 % | 66 % |
| 915×412 | 49 % | 69 % | 54 % | 69 % |

| Check | Result |
|---|---|
| `npm run check` | exit 0; 853 tests in 44 files. One earlier run had a planner test pass its 5 s limit while the machine was loaded; it passed alone and on the rerun |
| `scripts/qa/player.mjs` (now also: share and targets at four phone sizes, camera views, Escape and focus, drag, double-click, options, skeleton, "Auto camera" off, no extra WebGL contexts) | all pass |
| `scripts/qa/screens.mjs --axe --compare`, 28 screens at 7 sizes, without WebGL | no problems on the last run. An earlier run under load had two timing failures (library pane, a heading) |
| `node scripts/quality.mjs mobile` | 1 of 1 |
| `scripts/qa-flow.mjs` | 27 of 27, no console errors |
| `scripts/qa-platform.mjs` | 83 of 83 |
| axe on the study layout with WebGL: main, camera, options, speed and step panels | no violations |
| `scripts/qa/editor/mobile.mjs` (pointed at this server) | 19 of 25; the same six fail on `3267075` |
| `scripts/qa/editor/desktop.mjs` (same) | 76 of 83; `3267075` gives 75 of 83, and these seven are among its failures |

Looked at in pictures: the four portrait and two landscape sizes on both screens, 1280×800 and 768×1024, the editor
preview, 200 % text, the first-run screen, Home and the two athlete previews with the new rooms, every camera view on the Americana, "Best angle" on every step of the five technique demos, all six
rooms, and each panel. `npm run qa:visual` has no approved pictures to compare with.

Not tested: pinch and two-finger pan, full screen on a device, TalkBack or VoiceOver, safe-area insets, frame rate with
the outline pass on a phone GPU, and a kit in each of the other two marking colors on screen (unit-tested only).

## 11. Study screens for brief 3, sections 12-19 (28 December 2026)

Headless Chromium against the dev server and, where noted, the production build. Made-up data only. **No physical phone, no
screen reader, no instructor, and no second reviewer: the author is the only one who has looked.** Nobody has been timed
logging a session; the scripted log in `qa-flow.mjs` takes 1.7 s including waits, which says nothing about a person.

| Check | Result |
|---|---|
| Type check, `check-curriculum`, `contrast` | pass |
| `vitest run` (all) | 988 passed, 24 failed. The 24 are `src/demos/demos.test.ts` (20) and `src/engine/motion*.test.ts` (4), from demo work still in progress; they failed before these screens were written |
| `scripts/qa/study-flow.mjs` (new): empty profile, logging, focus and before class, journal, backup line, positions, technique notes and review, collections, My game, set aside, quiz kinds, progress; 384×673 | 37 of 37, no page errors |
| `scripts/qa/screens.mjs --axe`, 37 screens (9 new) at 320, 360, 390, 430, 844, 768 and 1440 | 4 axe `target-size` findings, each a row or button that the sticky bar happens to half cover before scrolling (`next`, `position`, `session`); nothing else |
| `screens.mjs --only-behaviour` | pass |
| `training`, `personas`, `qa-flow` (27/27), `qa-platform` (83/83), `walkthrough`, `player`, `integrity` (49/49), `import-fuzz` (30/30) | pass |
| On the production build under `vite preview`: `failure` (8/8), `network` (7/7), `qa-offline` (20/20) | pass |
| Bookmark at an exact moment, then "Play this moment" (WebGL) | the player reopened on the saved time and step, paused |
| `scripts/qa/perf.mjs` | 1 over budget: 3 frames drawn while the player is scrolled away. The same with the player as it was before this work |
| `scripts/qa/gameplan/desktop.mjs` (pointed at this server) | 56 of 56 |
| `scripts/qa/gameplan/mobile.mjs` (same) | 1 of 10: it asks for a starter plan without creating a profile, and starters are only offered once a rank is known |

Changed in the checks themselves: `personas.mjs` reads Home's "Today's focus" card (the first suggestion moved there) and
accepts its wording "stuck in side control"; `import-fuzz.mjs` no longer takes the button "What went wrong" for an error
screen; `lib.mjs` dumps the two new tables; the game plan check clicks "Name and purpose" where it clicked "Rename".

Looked at in pictures at 384×673 and 1440×900, with a made-up history and with nothing logged, and for a youth profile: Home,
What went wrong, a problem, Before class, Notes, the journal and an entry, the log sheet, quiz, positions, My game, the study
plan, a technique page, a collection and Progress.

Faults found this way and fixed: today's focus showed one letter instead of its sentence; "1 times" in two counts; a journal
entry wider than a 320 px screen; position buttons whose spoken name did not contain the visible word; the backup line
arriving late and pushing a restored scroll position down by its own height.
## 12. Athlete graphics and visual modes (28 December 2026)

Headless Chromium with software WebGL on the build machine, shared with other work. **No physical device, no instructor.**

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `vitest run` | 986 of 1011 pass. 24 failures were there before this change (20 demo tests, 4 planner and movement-check tests, all from unfinished movement work). The 25th is a planner test that passed its 5 s limit under load; it passes alone |
| `check-demos.ts` (default pair) | same demos fail as before; `pos-back-control` goes from clean to one warning (partner's right hand 8 cm off its grip) |
| `check-demos.ts --bodies` (121 runs) | clean / failing / warnings 46 / 51 / 24 before, 44 / 51 / 26 after; notes 1583 → 1450. 6 runs got worse (worst: closed guard, big on small, now 1 error: a hand 5 cm into the partner's forearm), 5 got better |
| curriculum, contrast | pass |
| `npm run build` | succeeds. JS and CSS gzipped 713.8 → 728.2 KB |
| `scripts/qa/player.mjs` | all 42 pass |
| `scripts/qa/screens.mjs --axe --compare` | no problems. A first run beside other heavy work gave 7 timing failures; the rerun alone was clean |
| `scripts/qa/perf.mjs` (stage, cold), old and new | posing 0.51 → 0.49 ms (limit 1). Three budgets fail both before and after: first visit 3437 → 3399 ms (limit 3000), first download 509 → 519 KB (limit 480), 3 frames drawn while scrolled away |
| Mesh build per body, medium | gi 670 → 1016 ms, no-gi 430 → 606 ms of processor time; both athletes ready 4054 → 4010 ms (two workers, four cores) |
| Visual mode choice | set in the player options and in Settings, kept after a reload (browser script); stored preferences unit-tested |

Looked at in pictures: both athletes from front, side, back and three-quarter; head, hands, feet, knees, shoulders and torso
close up; bent joints; gi; female, heavy and lean bodies; hair and beards; all positions and three technique moments in all
three modes. **Not done:** every technique at every step, a real phone (frame rate with the extra outline pass in technical
mode, which draws about half as many triangles again, is unmeasured), and a device with fewer than four cores.

## 13. Anatomy checks, Americana rebuild and body pairs (28 December 2026)

The owner showed that the Americana looked wrong on a phone although an earlier review and every check had passed it. New
checks were added first (joint ranges as a physiotherapist names them, forearm twist, spins, skating contacts, `src/engine/anatomy.ts`,
`anatomyCheck.test.ts`), shown to fail on bad poses, and they then found faults in demos that had passed before. Environment:
headless Chromium with software WebGL, cloud container. **No physical device, no instructor.**

**The demo tests do not all pass.** The Americana and the rear naked choke still have errors, and three engine tests that
use those two demos as fixtures fail with them. No limit was raised and no exemption added. The demos carry
`beingCorrected`, a sentence saying what is wrong, for the player to show.

| Demo | Reference bodies | Body pairs with errors (of 11) | `beingCorrected` |
|---|---|---|---|
| five positions | 0 errors | back control: 7; the others: 0 | back control |
| hip escape | 0 errors | 0 | no |
| side control to mount | 0 errors | 0 | no |
| Americana from mount | 1 error | 10 | yes |
| rear naked choke | 25 errors | 11 | yes |
| scissor sweep | 0 errors | 1 (one error) | yes |

The choke's fitted key poses lower the errors on the reference bodies (31 to 25) and raise them over all eleven pairs
(322 to 540): they were fitted on one pair. New in `src/demos/americana.test.ts` (4 tests, all pass): palm up and elbow
near a right angle from the pin to the tap, both grips of the figure-four on, slide before a small lift, no elbow of the
trapped athlete bent backward.

Looked at: the Americana over twelve moments from eight views with grip close-ups, gi and no-gi, and in the rebuilt phone
player (from the `integration-brief3` branch with these files laid over it and three small changes to its `stage.ts`);
the other demos on contact sheets. What was seen is in `scripts/animation-review.json` and `docs/technique-inventory.md`.
**Not done:** pictures of the other body pairs, a real phone, the phone player for demos other than the Americana.



## Library questions and the position 3D button (28 December 2026)

Headless Chromium at 390 and 320 px on the build machine. **No phone, no instructor, no new users.**


## 14. Layout findings from the release review (28 December 2026)

Eleven findings: laptop controls cut off, no key to who is who, written steps hidden under the phone player, an
unreadable game plan on a phone, unlabelled frame and step buttons, the camera panel shrinking the scene, the Lab opening
inside a demo, the after-logging strip, Home burying today's focus, the editor link on technique pages, and full screen
doing nothing when held upright. Headless Chromium with software WebGL on a shared build machine. **No physical phone or
laptop, no screen reader, no instructor.**

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `vitest run`, without `demos.test.ts` and `engine/motion*` | 995 of 995 pass (the excluded files were not run) |
| Name search compared with the old code on 3,341 names, other names, prefixes, tags and name words | ranking identical. The Library screen differs on 2: the hyphenated tags `takedown-defense` and `guard-passing` now list the whole group, not one record |
| Question routing | unit tests for the release review's nine searches, further everyday questions, typos, names still being typed, filters, youth belts, and links only to screens that exist |
| Links offered by answers | each opened in the browser and showed a screen; browser Back returned to the same search |
| Keystroke to next paint, production build, 4x processor slowdown | p95 about 60 ms before and after; slowest 76 to 95 ms (before: 68 to 72) |
| `scripts/qa/screens.mjs --axe` for Library, Positions, one position and the study plan, 320 and 390 px | no problems (no approved pictures to compare with) |
| 3D button | unit-tested for every position and side; side control bottom and closed guard top opened in 3D with software WebGL |

Found and fixed on the way: the study plan crashed ("This screen could not be shown") when opened at another stage while
already on screen.

| `vitest run`, without the demo and motion tests (engine untouched) | 962 of 962 pass, 55 files |
| `contrast.mjs` | pass |
| `npm run build` | succeeds |
| `qa/screens.mjs`, 37 screens at 7 sizes | no problems |
| `qa/player.mjs` | 42 of 42 pass. One of three runs failed one check ("a new step does not move the camera"): the camera's x sits near 0.015 m and rounded differently; read to four places in a separate probe it did not move |
| `qa-flow.mjs`, `qa-platform.mjs` | 28 of 28, 83 of 83 |
| `qa/study-flow.mjs`, `qa/training.mjs` | pass |
| `qa/network.mjs` and `qa-offline.mjs`, on the built app | 7 of 7, 20 of 20 |
| `qa/gameplan/desktop.mjs`, `big.mjs` | 56 of 56, 32 of 32 |
| `qa/gameplan/mobile.mjs` | 30 of 30 with a profile added by a throwaway copy of `lib.mjs`; as committed it stops at the starter template, which is offered only once a profile exists (it did before this change) |
| `qa/gameplan/shell.mjs` | 6 of 8, as before: it looks for a link name the app no longer uses |
| `qa/gameplan/play.mjs`, `smoke.mjs` | do not finish, for the same two reasons; `play.mjs` did not finish before either |
| `qa/screens.mjs --axe --compare`, `qa/perf.mjs` | **not run**; the approved pictures predate these layouts |

Changes to checks: `qa-flow.mjs` and `qa-platform.mjs` open a demonstration by its address, since a phone's `#/lab` is now
the list (and `qa-flow.mjs` checks that); the game plan checks that are about the map choose the map, `mobile.mjs` also
checks the outline, and it uses the Layout button's present name.

Looked at in pictures at 384x673, 390x800, 1366x768 and 1366x650: Home, after logging, a technique page, its camera panel
and full screen, the Lab, a technique without 3D, a game plan, and the technical and anatomy views. The last change, the
vertical position of the clothing key inside its label, came after the suite runs; its position was measured and pictured.

## 16. Final release run of the merged build (28 December 2026)

Build machine only (headless Chromium, software WebGL). Nothing here was tested on a real phone or laptop.

**`npx vitest run`: 1052 of 1064 pass, 12 fail.** All 12 are movement checks on demos that are marked as being corrected
(rear naked choke, scissor sweep, Americana on two big builds) and three engine tests in `motionCheck.test.ts` whose
fixtures no longer go wrong in the way they expect. No test was weakened.

**Release suite, second full run:** passed: curriculum, contrast, types, hip escape and side-control-to-mount demos,
journal and coach, ten synthetic users, 3D player, data integrity, failure, fuzz and network, production build, two-tab
update. Failed: the four demo groups above and the unit tests; plus:

- *Core flows*, *back and storage* and *phone sizes* each failed one check under load (the suite runs three steps at once).
  Run alone they pass: core flows 28/28 twice, platform 83/83, the Home screen with no problems. Treat these three checks
  as flaky.
- *All screens*: four accessibility warnings (`target-size`) on Before class, a position page and a session entry. The one
  reproduced is a row partly under the sticky bottom bar before scrolling; the other three did not reproduce with the data
  used to probe them, so they are **not explained**.
- *Offline* did not run in either full run (first a runner crash, fixed; then a preview server left running blocked its
  port). Run alone afterwards: 20/20.

**Speed, run alone:** journal with 1,000 sessions 183 ms; longest task 100 ms; posing 0.52 ms a frame; 0 frames paused or
off screen; 0.8 MB kept after ten player visits; first visit on throttled slow 4G 2,432 ms; returning visit 530 ms.
**Over budget:** first-visit download 525 KB (budget 480); one search key 99 to 109 ms across runs (budget 100).
Frame rate, GPU load and battery were **not measured**: software rendering says nothing about them.

**Phone build** (`npm run build:artifact`), served locally at 384×673: setup, the Americana with its correction note, the
withheld choke and Before class render with no console errors.

## 15. Simpler navigation, days off and the AI coach (29 December 2026)

Run in the build environment only (headless Chromium, software WebGL). **Not tested on a phone. The AI coach was never run
against the real Claude**: the page has not been given that capability, so only a stand-in reply was used.

| Check | Result |
|---|---|
| `tsc -b` | 0 errors |
| `vitest run` | 1,058 of 1,073 pass. 12 failures are the known faulty demos and fixtures, unchanged (`src/engine` and `src/demos` were not touched). 3 more timed out at 5 s only when run beside other jobs; `motion.test.ts` alone passes 8 of 8, as it did before |
| New unit tests | `attendance.test.ts`, `coachBrief.test.ts` (the text sent leaves out name, academy, instructor, notes and tags; a blank day is never called skipped) |
| Journal, reviews, coach (`qa/training.mjs`) | pass |
| Study flows (`qa/study-flow.mjs`) | 37 checks, 0 failed |
| Back, drafts, storage (`qa-platform.mjs`) | 83 of 83 |
| Ten synthetic users (`qa/personas.mjs`) | pass |
| Data: integrity 49/49, import fuzz 30/30, failure 7/7, network 4/4 | pass |
| Production build, offline and update (`qa-offline.mjs`) | 20 of 20 |
| Core flows (`qa-flow.mjs`) | 27 of 28. "Playback advances" fails on the dev server before and after today: the software renderer needs more than the 1.5 s the script allows. On the built app the clock moved 0.27 s after 1.5 s and 2.12 s after 10 s |
| All screens, 7 sizes, with axe (`qa/screens.mjs`) | 4 tap-size findings that were there before today (`next@430`, `position@768`, `session@320`, `session@768`); not fixed. "Home has no main heading" appears at random sizes on the dev server, old code and new alike; on the built app Home passed 3 runs of 7 sizes for both |
| Upgrade from the build on the phone | Profile and one session made in the previous in-app build (database version 20) opened in today's (version 30) in the same browser profile: session still in the Journal, calendar shows the day, a rest day saved and survived a reload, no page errors |
| In-app build in the real viewer | loads, no errors. 3D not shown there (WebGL is off in that check) |
| Coach with a stand-in for Claude | "Coach me" sent one message of 4,753 characters holding the log and the day marked hurt, and showed the reply. With no capability the tab shows the rule-based suggestions and says the AI coach is not on |

Scripts changed to follow the new layout, with no assertion removed: `training.mjs` and `study-flow.mjs` open "Add details"
first; `qa-flow.mjs` picks the category in the Filters sheet; `qa-platform.mjs` opens a position before tapping a move and
looks for "Moves" on the back link; `screens.mjs` has the Coach screen and the new names; `failure.mjs` opens the database at
version 1000 for its "newer version" case, because 20 is now older than the app's own.

On 1 January 2027 the private page was updated to this build with `sample` declared (owner's approval). 82 files are listed
on the page; the hashes of `index.html`, the main script and styles, and the Coach, Progress, Home, Learn and log scripts
match the local build. Not opened on a phone from here.

## 16. Batch 5 technique records (1 January 2027)

66 written records added (96 to 162). Run in the build environment only. **No instructor has read them, and nothing was tried
on a phone.** No 3D demo was added.

| Check | Result |
|---|---|
| `tsc -b` | 0 errors |
| `vitest run` | 1,105 of 1,105 pass |
| `check:curriculum` | no problems (162 techniques, 26 stages; research checked 119, draft 43) |
| `technique-inventory.ts` | regenerated; 162 records, 8 demos, every demo 0 errors |
| Production build, headless Chromium 390x800 | 162 moves listed after setup; searches for "darce", "50/50" and "leg locks" answered; five new record pages opened with no page errors and no sideways overflow. One screen (D'Arce choke) was looked at |
| Not run | `qa-flow.mjs`, `qa-offline.mjs`, the other `qa:` suites |

Test expectation lists changed because the library's content changed (no check was removed): `coach.test.ts` lists three more
youth-barred submissions (mounted triangle, side control triangle, wrist lock); `librarySearch.test.ts` expects four triangle
finishes instead of two, and its examples of moves the library lacks are now gogoplata and twister instead of uchi mata and
berimbolo. `voiceParse.ts` now reads five spoken forms of the new names (d arce, wristlock, fireman carry, k guard, fifty fifty).

## 17. Second independent review: escape demo pulled, corrections (1 January 2027)

`docs/release/review-release-2.md`. Software rendering; no real phone, no instructor.

- The elbow-knee mount escape demo was built, passed the movement checker, and was then removed: the elbow never meets
  the knee and the arms straighten, which the record lists as a mistake. A passing checker did not show this.
- Corrected in the text: clock choke, loop choke, side control triangle (bottom leg, checked against the cited page),
  standing guillotine defence, mounted triangle, body triangle, crucifix (limp-partner warning), seoi nage.
- The weekly objective no longer counts being caught in a position as working on the techniques for it (new test; one
  existing test now logs a focus technique in the session it expects to count, assertions unchanged).
- Left open: the other P3 items in that review.

