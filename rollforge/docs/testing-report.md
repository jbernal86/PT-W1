# Testing report — build 1 (27 December 2026)

What was tested, how, and what was not. Everything here was run in the build environment: Linux, Node 22, headless Chromium
driven by Playwright with software WebGL (SwiftShader). **Nothing was tested on a physical phone or laptop, in Safari or in
Firefox.** No BJJ content was checked by an instructor; these tests check that the software behaves, not that the
jiu-jitsu is right.

## 1. Automated checks (`npm run check`)

| Check | Command | Result |
|---|---|---|
| Type check, strict | `tsc --noEmit` | 0 errors |
| Unit tests | `vitest run` | 348 passed, 0 failed, 15 files |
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
| `src/data/db.test.ts` | 7 | Profile, session logging, review grading, backup export → erase → restore, merge, bad files |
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

Phone viewport 390×844, dev server. **27 of 27 checks passed, no console errors.** Mapped to the definition of done:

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

Run against the **production build** served by `vite preview` on localhost. **20 of 20 checks passed, no console errors.**

- Manifest linked; name, standalone display and three icons present.
- Service worker registers and activates; 51 files precached (1.9 MB).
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

## 6. Privacy checks

- No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource` anywhere in `src/` (searched).
- The only code that prepares data for an external model (`buildCoachContext`) has no caller outside its test, and its
  test asserts that name, academy, notes and tournament details are stripped.
- Dictation is the one feature that can send audio off the device (the browser's speech service). It is off by default,
  explained in Settings, and never starts by itself.
- No third-party images, models, fonts from a CDN, video or audio. Fonts are bundled under the SIL Open Font License;
  the licence texts ship in `public/licenses/`.

## 7. Not tested

- Any physical device: touch feel, frame rate, heat, battery, real install, real audio, wake lock.
- Safari/iOS and Firefox.
- Screen readers; keyboard-only use of the tree canvas and pose handles.
- Long-term data volumes (thousands of sessions).
- BJJ accuracy of any record, cue, curriculum item or animation.
- Competition rules beyond what `docs/research/rules-and-curriculum.md` cites; four rulesets are marked unverified.
