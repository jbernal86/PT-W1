# Known limitations

Written to be read before trusting the app with anything that matters. Nothing here is hidden elsewhere.

- **AI coach:** on in the private page, but tested here only with a stand-in, never a real Claude answer. It is not in the
  laptop or web build. It sees at most the 30 newest sessions and can be wrong.
- **Moves in 3D:** 8 of 96 records. Simplifying the list did not add any.
- **Small tap targets:** four controls on the Next, Position and Session screens at some widths are under the size the
  checker wants. Older than this round; not fixed.
- **Days before the first record:** the calendar lets any past day be filled in, so it cannot tell "before I used the app"
  from "nothing logged" unless the day is marked.

## Content accuracy

- **No instructor has reviewed anything.** All 96 technique records, the 26-stage curriculum, every coaching cue and every 3D
  animation were written by the developer. 35 records were compared with outside sources and say "Research checked"; 59 say
  "Draft" (34 of them have sources for a part of the text only); 2 say "Instructor review required" because sources disagree or
  are missing. Treat all of it as a study aid to check against your own coach.
- **Open technical questions** are listed per record in `docs/technique-database.md` ("Open questions for instructor review").
- **Alternative names** in Portuguese and Japanese were written from memory and need a native-speaker check.
- **No escape or submission defense has a 3D demo.** The five technique demos are the hip escape drill, side control to
  mount, the Americana, the rear naked choke (withheld) and the scissor sweep.
- **Five demos are known to be wrong somewhere** and say so in their data (`beingCorrected`). The rear naked choke (arms
  pass through both athletes and the choking arm leaves the neck) is the worst, so its animation is withheld in the
  player. The Americana has no check errors on ten of the eleven body pairs, but the arm going under still overlaps the partner's
  arm and chest (visible on close looks), and it goes through the chest with two very big athletes.
  The scissor sweep has hands that sink in or snap round on some body pairs, back control has overlapping arms on several,
  and in closed guard one hand sinks into a forearm when the bottom athlete is much more heavily built than the
  top one. Their tests
  fail where they are wrong, so `npm test` and `npm run check` do not pass. Details: `docs/technique-inventory.md`.
- **The `beingCorrected` sentence shows only after tapping the "Being corrected" tag** on the player.
- **3D demos show the shape of a technique, not its fine detail.** Grips are approximate attachments, not finger-accurate.
  There is no cloth simulation: the gi is part of the body surface, so collar and sleeve grips are shown at anchor points.
  No arm or leg passes more than 2.5 cm (middle of the limb) through the partner on the 11 body pairs; smaller
  pass-throughs are still reported as warnings. Skin and cloth also dent into each other,
  by up to about 7 cm on some body pairs where limbs are tightly entangled (choke, Americana, scissor sweep), and grips
  can sit several centimetres off. Open visual faults are listed in `docs/testing-report.md`, sections 8 and 9.
- **The movement checks use simplified bodies.** They catch passing through, sliding, lost grips, lost contact and joints past
  their limit. They cannot judge whether weight, timing or leverage would convince a coach.
- **The hips are flatter than real in deep bends.** Lying with the knees to the chest, the pelvis curls less than a real one does;
  the drawn seat hides most of it. A coach may notice in closed guard and the sweep.
- **Both partners are shown at the same height in the 3D player**, halfway between the two you set. Build and body type stay as
  chosen. A real size difference changes a technique, and these demos do not teach that. The athlete settings say so next to the height slider.
- **Only 10 demos exist: 5 positions and 5 techniques.** 8 of the 96 encyclopedia records show a 3D movement (a ninth,
  the rear naked choke, is withheld; the standing stance has no record). The rest show "No 3D animation yet".

## Rules and curriculum

- **Competition rules change.** Rulesets were checked against official sources on the date shown in the app
  (`RULES_ACCESSED_ON`). IBJJF rules book v6.1 applies until 31 December 2026 and v7.0 from 1 January 2027; the app notes
  where the two differ on items it models. Always read the organiser's current rules before competing.
- **NAGA, SJJIF and EBI rulesets are marked Unverified.** NAGA and SJJIF numbers were read from rules documents on the
  organisers' own sites, but their current rules pages refused automated access, so it could not be confirmed those
  documents are the current editions. EBI details come from secondary sources only. Each is shown with an Unverified
  label and its reason.
- **Minimum age for black belt (19)** is inferred from the IBJJF graduation table rather than quoted directly.
- **The curriculum is a study suggestion.** Only the items labelled Official come from a federation document, and those are
  minimum time-in-grade and age rules. Everything else is labelled suggested, academy or personal. The app never awards,
  predicts or implies eligibility for a belt or stripe.
- **Youth content** is adult material mapped to youth belts and has not been reviewed for age-appropriateness by an instructor.
  The coach only suggests throws, sweeps, passes and submissions to youth belts when the plan for that belt lists them, and
  never suggests moves barred for the youngest age a belt covers. The library itself still shows every record.

## Coach and analytics

- **The coach is a rules engine, not an AI.** It reads only what you logged and applies a fixed set of rules you can read on the
  "How it works" page. It cannot see technique, it does not know your academy's syllabus, and it does not replace a coach.
- **Small samples.** Strengths and weaknesses stay silent below 5 mat sessions in the window. Everything shows its `n`.
  With a few weeks of data the numbers are descriptive at best.
- **The belt-level heuristics** behind "category gap" suggestions (which categories matter at which belt) are the developer's.
- **Quiz distractors** are other techniques' real details filtered only for exact duplicates, so an answer marked wrong can
  occasionally also be true of the technique in question.
- **External AI coach is not wired.** The app builds a redacted summary (`buildCoachContext`) that such a feature could use,
  but nothing calls it and no network request is ever made.

## Platform

- **Not tested on a real phone.** All testing was in headless desktop Chromium at phone and laptop viewport sizes with
  software WebGL. Real Android performance, touch feel, battery use and thermal behaviour are unmeasured. The graphics
  setting (Auto/Low/Med/High) exists to adapt, but its thresholds are untuned on real hardware.
- **Install needs HTTPS or localhost.** The PWA installs and works offline when served from `localhost` (tested) or any HTTPS
  host. Opening it from another device on your home network over plain `http://192.168…` will run but will not install or
  work offline. Putting it on a phone therefore needs either a private HTTPS host or USB port forwarding from the laptop;
  neither has been set up, because publishing is a decision for the owner.
- **Safari / iOS and Firefox are untested.** Dictation uses the Web Speech API, which Firefox lacks.
- **Dictation may use a cloud service.** In Chrome the browser's speech recognition sends audio to Google. It is therefore
  off by default, explained in Settings, and never starts on its own. "Fill from notes" (typed text) is fully local.
- **Data lives in one browser profile on one device.** Clearing site data deletes it. There is no sync. Export a backup file
  regularly; the app requests persistent storage but the browser may refuse.
- **Backups are plain JSON, not encrypted.** Anyone with the file can read your journal.
- **No video.** There is no video fallback or video attachment yet.
- **The layout is untested on a real phone too.** The on-screen keyboard over the log sheet, safe-area insets, the native
  date picker and one-thumb reach were judged from an emulated phone, not from a device. On a very small screen (320×568) the
  speed row on the technique page is still cut.

## Speed

- **First visit downloads about 525 KB against a budget of 480 KB** (the 3D engine and the athletes are most of it). Text
  and buttons appear after about 2.5 s on a throttled slow 4G connection; the athlete follows.

## Athletes

Judged only in software WebGL on the build machine, never on a phone.

- **Still clearly computer figures, not people.** Eyes, brows and lips look painted on, faces are alike, the bald scalp
  stays very smooth, and braids and longer hair have no strands.
- **Body shape.** The seat juts in side view and bulges at a deep hip bend; fingers look thin and beaded from the side;
  heels are round from behind; the female shins are slender.
- **Cloth does not drape.** The gi is a shell round the body with sculpted folds that do not change as the body moves:
  shoulders look padded and square, lapels are thin, sleeves and trousers stay rather tubular and the jacket skirt reads
  as a flat panel. The side stripe on spats hooks into a J at a deeply bent hip.
- **Anatomy view is a diagram, not anatomy.** It shows bones between joints, joint angles, the shoulder and hip lines and
  movement trails. There are no muscles or ligaments, and in a close grip the two skeletons are busy to read.
- **The athletes cost more to build.** A mesh takes about 40–50 % more processor time than before (about 1.0 s for a gi at
  medium quality on the build machine). On devices with four or more cores the two are built side by side, so the wait for
  both did not grow there; a phone with two or three cores will wait longer. Planning a movement the first time takes about
  10 % longer. If a phone struggles, set graphics to Low in Settings.
- **One old-look case is not upgraded.** A profile that kept the old grey mannequin but had switched to no-gi counts as
  customised and stays grey until a skin tone is chosen.

## Study features from brief 3 (data and logic, added 28 December 2026)

- **Bookmarking an exact moment needs the 3D view**, and works on the library's movements, not on ones you made.
- **The extra quiz kinds draw from the whole library** up to your level; "My techniques" applies to the key-facts quiz only.
- **One "After class" line is offered after logging**, and the questions appear on an entry for three days.
- **A study screen can put a button under the sticky bar before you scroll**, as any long screen with a bar does.
- **All new study text is draft**: the problem list, the position priorities and the guidance per level were written for
  ROLLFORGE and no instructor has reviewed them.
- **Typed or dictated notes are read by simple English phrase matching**, both for problems and for "next time". It misses
  other wordings and can misread one; screens should show what was picked up before saving it.
- **"Before the next session" means whenever it is opened.** The app does not know your class times and sends no reminder.
- **The position explorer and related techniques show what the records hold.** A position with few records shows little,
  and there is no dedicated record for several butterfly-guard movements.
- **Quizzes**: a wrong option taken from another position can still be partly true of this one (grips and reactions).
  No mistake is animated.
- **Counts are of what was logged**, not of what happened on the mat. Fewer than 5 sessions is marked too little to judge.
- **Links are not cleaned up**: a note or session that pointed at a deleted session or plan keeps the link.
- **Merging a backup keeps this device's My Game choices**, as with other settings.

## 3D player and camera

- **Framing uses joints and body capsules, not the drawn mesh.** A sleeve, hair or a stretched-out foot can reach the edge
  of the picture. In "Grip close-up" a head can be cut off.
- **"Best angle" keeps both bodies' trunks in view.** A step that is only about a grip is not zoomed to the hands; "Grip
  close-up" is one tap further.
- **See-through fades a whole athlete**, not only the part in the way, and two faded bodies on top of each other are hard
  to read.
- **Scene share on technique pages** is 56–59 % on phones 820 px or taller (the page below is left showing), and about
  48 % at 200 % text.
- **The study layout has no Log button on the Lab.** Back, or the technique notes, lead to it.
- **Full screen is not offered where the browser has none** (iPhone Safari).
- **Touch was tested with a mouse and emulated taps only.** Pinch, two-finger pan and double-tap need a real phone.

## Editor, game plans and competition

- **The pose editor is a developer tool.** It edits joint targets and keyframes with numeric fields and drag handles; it is not
  a full animation package (no curve editor, no inverse-kinematics ragdoll dragging of the whole body).
- **Dragging in the game tree and editor has no keyboard-only equivalent** for free positioning.
- **The two starter game plans** ("Closed guard attack chain", "Escape first") are developer-written suggestions, like the
  rest of the content. They are starting points to edit, not a recommended game.
- **Very wide game plans** (a single root with 100+ nodes) are unreadable when fitted to a phone screen. Focus, find,
  overview and the minimap are the tools for that; there is no compact layout.
- **The editor keeps an unsaved-edit safety copy in the browser's localStorage** for a moment if the page is closed
  mid-save. It stays on the device and is not included in backup files.
- **A running round timer or simulator match does not survive a full page reload.** Settings and presets do.
- **The scoring simulator applies the points tables** of the selected ruleset. It does not judge whether a position was held
  for the required three seconds; you tell it what happened.
- **Timer audio** depends on the browser allowing sound after a user gesture; the screen may sleep on some phones if the
  wake-lock API is unavailable.

## Accessibility

- Contrast is checked by script (AA or better for all text pairs). A real screen-reader pass has not been done.
- Page zoom, focus order and 200 % text were checked in headless Chromium only, not with Android's own font size setting.
- The 3D view is described by step text, but the motion itself has no non-visual equivalent.

## Library search and position 3D

- Plain questions are matched by written rules (`src/logic/librarySearch.ts`), not understood. An unusual wording can find
  nothing, or list every escape or submission instead of the one meant.
- Typing corrections cover one or two wrong letters in words the library already uses, keeping the first letter.
- Stopping a sweep, pain and injury have no records; the search says so.
- Position holds with a cue written for the top player have no version for the bottom player. Where the bottom player has no
  movement of their own to show (back control), there is no "See it in 3D" button.
- The "What went wrong" plans and the 3D Lab still list those holds without saying whom the cue is for.

## Process

- The build environment could not fetch several competitor and federation websites directly; where a claim could not be
  checked it is marked "inferred" in `docs/research/competitive-analysis.md` or "unverified" in the rules data.

## In-app build (private page inside the Claude app)

- Needs a connection to load; no offline use and no home-screen install from there.
- Training data sits in the Claude app's page storage on that device. The app can clear it, and it does not sync to other
  devices. Export a backup file regularly.
- Dictation is hidden (the frame refuses the microphone). Round-timer vibration and screen wake lock may be refused.
- Tested only in a local copy of the viewer on a desktop-size window: start-up, 3D, onboarding (so storage works there) and
  navigation. Not tested on a phone, and the save prompt for backups was not exercised.
