# ROLLFORGE UI/UX review (1 January 2027)

Reviewer did not build the app. Based on rendered screens: build at `:4173`, plus the Claude variant at `:4175` with a stubbed `window.claude` for the AI coach states. The AI's answers were stubbed; no real model was tested. Main size 390x844; spot checks at 320x640, 430x932, 768x1024, 844x390 and 1440x900 found no horizontal overflow or console errors on the routes tried. No real phone was used. No source was changed by this review.

**Check before acting:** uncommitted edits to about 20 files under `src/` appeared while this was being written (not by this reviewer, and not reviewed here). Findings, screenshots and line numbers describe the earlier build and source, so some may already be done. A text search after those edits still found: "Animation withheld" (`ui/CorrectionNotice.tsx`), "Working out the movement" (`ui/StageView.tsx`), "Draft study text…" (`data/problems.ts:32`), "…3D so far" (`logic/home.ts:22`, `screens/Home.tsx`), "…a draft to check…" (`logic/coachBrief.ts:72`), "draft technique records" (`logic/positionExplorer.ts:70`), "Not connected yet" (`MyGame.tsx:180`), "Not enough data yet" (`Progress.tsx`), the Coach notice (`Coach.tsx:117`), "Unverified" / "Not confirmed" (`screens/compete/`), and the "draft" toasts (`QuickLog.tsx:161`).

Screenshot paths: `D/` = `/tmp/claude-0/s/032584443123/scratchpad/b4/design/shots/`, `B/` = `/tmp/claude-0/s/032584443123/scratchpad/b4/shots/before/` (temporary storage; copy anything worth keeping). Source paths are under `rollforge/src/`.

## Short answers

- **Would I use it?** For logging, the round timer and "What went wrong": yes. To learn a move, or to decide what to do tonight: not yet. 88 of 96 moves are text only, and Home answers "tonight" with a review chore in scheduler language.
- **Weakest part:** knowing what to do next. The same question is answered in five places and none gives one plain answer.
- **What would make someone uninstall:** opening a move to see it and getting a black "Animation withheld" stage or a wall of text with warning tags; or losing their journal.
- **No P0 found** in the app as it stands. Removing the warning labels without hiding what they warn about would create one (see "Strings to remove").

## Findings

P1 = major usability or serious visual defect. P2 = noticeable friction or inconsistency. P3 = cosmetic.

### P1

**UX-01. Home's "Today's focus" is jargon, cut off, and not a plan for tonight.**
Home with a seeded log. It reads "Review 5 techniques that are due / The spaced-repetition schedule (SM-2 style) says these are at the point where a refresh does the most…", then a second paragraph of statistics. At 320px it fills the screen. `D/j01-home.png`, `D/v320-home.png`
*Why:* someone on the way to class wants one thing to try. "Back breakfall is 10 days past due" is not it.
*Fix:* `logic/coach.ts:471` (and `:1128`): drop "SM-2 style". In the Home focus card show a title and one short line, never truncated; move the counts behind "Why". Lead with the last session's "You meant to" or "Struggled with" when there is one; list reviews second.

**UX-02. "Before class" repeats itself and its main button is wrong.**
Home > Before class. The three review items are listed inside Today's focus and again under "Due for review". "This week" says "Review 5 techniques that are due, in every session this week. 0 of your 3 mat sessions this week included it." The red button is "Watch Side Control", a single still pose. `D/j05-before.png`, `D/j06-before-end.png`
*Fix:* `screens/study/BeforeClass.tsx`: one list, one action ("Start review" or open the focus item); delete the "This week" block when the focus is a review (`logic/training.ts:252`).
*Merge:* Home focus, Before class, Coach "Work on next", Progress "What to work on" and `#/progress/coach` into Before class. Home links to it; Progress shows numbers only.

**UX-03. Home is two screens of blocks, and half the app is hidden at the bottom of it.**
Order: focus, athlete figure, week, backup warning, Work on next, Go to, Study plan, Last session. 3D Lab, Competition, My game, Quiz and Timer are mostly reached from the "Go to" grid below the fold. `D/j02-home-scroll.png`, `B/01-home-full.png`
*Why:* the owner calls the app "very confusing".
*Fix:* `screens/Home.tsx`: focus, Log, this week, then three shortcuts (Before class, 3D moves, Timer). Shrink the athlete card to the belt line. Remove the "Moves" tile (a tab already), "Work on next" (duplicate) and "Study plan" (it is in Moves).

**UX-04. The 3D Lab lists a move that opens an empty black stage.**
3D Lab > Rear naked choke, or the move's page. A black area says "Animation withheld" and why, with "Being corrected" on top, while play, step, speed and loop still run captions over nothing. `D/u1-lab.png`, `D/u2-rnc.png`, `D/u320-rnc.png`
*Why:* looks broken, on one of the best-known moves.
*Fix:* `screens/Lab.tsx:37`: filter out `withheld`. `screens/TechniqueDetail.tsx`: treat a withheld demo as "no demo" (no player, written page only). Also make `#/lab/d/tech-rnc` redirect to the written page.

**UX-05. A move page puts the steps last.**
Moves > search "triangle" > open. Before "Steps" come: title, tags, seven "Where I am with this" chips (they run off the side) with an explanation, summary, goal, other names and a long safety box. `D/j11-triangle.png`, `D/j12-triangle2.png`; 3D pages `D/u320-amer.png`; desktop gives the seven state cards the best column, `D/u1440-amer.png`
*Why:* after class you look up the detail you forgot.
*Fix:* `screens/TechniqueDetail.tsx` (around `:393`): summary, Steps, key details, then safety, then self-rating. Collapse the rating to one row ("Mark as: Drilling ▾") below the content. Keep every tap and release cue; the short ones may stay above Steps.

**UX-07. AI coach answers show raw markdown, and a slow answer cannot be stopped.**
`:4175`, ask a question with a reply containing `**bold**`: the asterisks show. With no reply, "Reading your log…" stays with no Cancel; idea chips are disabled but look the same. `D/c-ok-2.png`, `D/c-hang-2.png`
*Why:* looks unfinished, and a hung request is a dead end. (A stubbed reply was used; `logic/coachBrief.ts` asks for plain text, but nothing enforces it.)
*Fix:* `screens/Coach.tsx:101`: strip `**`, `#` and backticks and render `-` lines as a list. Next to `:102` add "Stop" calling `stop.current?.abort()`. Dim disabled chips.

**UX-08. Status labels shout on every content screen.**
"Draft", "Draft animation", "Being corrected", "Research checked", "Instructor review required", "Not yet reviewed". A crawl found "Draft" on 59 of 96 move pages and "Research checked" on 34. `B/06-technique-sweep.png`, `D/u1-lab.png`, `D/t4-sidepos.png`
*Why:* the screens read as a test build. The owner wants them gone.
*Fix:* see "Strings to remove".

### P2

**UX-06. In the normal build, the Coach tab is a notice and a duplicate list.** (P2: `docs/owner-feedback.md` indicates the owner's phone page has the AI coach on, so this mainly hits the normal build.)
Tap Coach: "The AI coach is not on in this version", then suggestions that Home and Progress already show. `D/c-none-1.png`, `D/f3-empty-coach.png`, `B/03-coach.png`
*Fix:* `app/App.tsx:47`: show the Coach tab only when `window.claude` sampling exists. Four tabs otherwise. Remove the notice (`screens/Coach.tsx:117`).

**UX-09. Positions asks for Top or Bottom of "Standing", and disagrees with Moves.**
Moves > Positions. Standing has TOP/BOTTOM (bottom means "you defend"). Moves lists De la Riva, Spider/lasso, X-guard and Seated guard; Positions does not, and `#/learn/positions/de-la-riva` silently shows the list. `D/t5-poslist.png`, `D/t6-standbottom.png`, `D/t8-dlrtop.png`
*Fix:* `screens/study/Positions.tsx:48`: for standing, label "Attacking / Defending". Use `explorerPositionFor` (`logic/positionExplorer.ts:73`) to send the missing ids to Open guard.

**UX-10. Position "demos" are still poses with dead playback controls.**
Side control: "01 / 01", greyed step buttons, Play, speed, loop. Five of the ten demos are like this. `D/t4-sidepos.png`
*Fix:* `ui/StageView.tsx`: when there is one pose, hide the transport and step counter; keep rotate and side switch. List them as "Positions", not as moves in 3D.

**UX-11. Progress is about four phone screens and repeats itself.**
"What to work on" again, strengths and weaknesses on n=1, "N = 0" boxes when empty. `D/j18-progress.png` to `D/j22-progress.png`, `D/f3-empty-progress.png`
*Fix:* `screens/Progress.tsx`: keep weeks, calendar, technique states. Hide a section until it has enough data instead of drawing a "Not enough data yet" box (`:96`). Remove "What to work on".

**UX-12. "Last time" prints the date twice.**
Return after 10 days: "Tue, Dec 22 · Tue, Dec 22". `D/r3-week-before.png`
*Fix:* `screens/study/BeforeClass.tsx:79`, `screens/Home.tsx:246`, `screens/Coach.tsx` "Last time": add `fmtDate` only when `relDay` returned something else (`ui/kit.tsx:445`).

**UX-13. The quiz asks a question that answers itself.**
Journal > Quiz > Start: "Side control starts from which position?" with "Side control" as an option. `D/v5-quiz.png`
*Fix:* `logic/quiz.ts:122`: return null for `start-position` when `t.category === 'position'`.

**UX-14. After saving a session, the confirmation is a lone red tick.**
LOG > Save. The word "Logged" is hidden below 440px, which is every phone. `D/j15-saved.png`
*Fix:* `styles/study.css:36`: keep the word; make room by shortening "What went wrong" or dropping the ×.

**UX-15. The quick log copies an unusual session as the default.**
LOG with seeded data opened as "Private, 120 min" although Home's last session read "Open mat, 60 min". `D/j14-log.png`
*Why:* two-tap logging records the wrong thing.
*Fix:* `screens/QuickLog.tsx:71`: copy from the most recently saved class or open mat, not private lessons or competitions; check same-day ordering.

**UX-16. The missed-day sheet has a literal empty slot.**
Progress > tap a past day: five reasons in a two-column grid; the sixth cell is blank. `D/j23-day.png`
*Why:* very likely what "a slot that is incomplete" looks like (an inference).
*Fix:* `ui/Attendance.tsx:40`: let "Skipped it" span both columns.

**UX-17. The study plan buries the plan.**
Notices and controls first, two "YOU" markers, 2868px tall. Belts with one stage show a dashed box "One stage for this belt" between two dead arrows. `B/13-study-plan.png`, `D/v1-black.png`
*Fix:* `screens/Curriculum.tsx:132-144`: omit the whole row when there is one stage (every youth belt, adult black). Move the grading disclaimer to one line at the bottom.

**UX-18. The highlighted tab and Back labels do not match where you came from.**
Before class and What went wrong, opened from Home, light up JOURNAL; Back reads "Home", "Coach" or "3D Lab" depending on history. `D/j05-before.png`, `B/10-wrong.png`
*Fix:* `app/App.tsx:104-106`: highlight Home for `train/next` and `train/wrong`.

**UX-19. The backup warning follows you around.**
Home (mid-page), Journal, Settings, plus a "Never backed up" tag. `D/j02-home-scroll.png`, `B/04-journal.png`, `D/y-settings.png`
*Why:* the risk is real, so keep one strong place.
*Fix:* keep it in Settings > Your data and one dismissible Home line; remove `BackupReminder` at `screens/Train.tsx:155`.

**UX-20. Settings exposes the workshop.**
"Pose and technique editor", "Rules coach on · in-app dictation off", an "External AI coach: Not connected" panel. `D/y-settings.png`, `D/u4-scoach.png`
*Fix:* `screens/Settings.tsx:439`: remove the editor row (keep the route). `:340-344`: remove the External AI panel. `:435`: subtitle "Voice notes".

**UX-21. My Game and Game plans look like blank forms.**
Six rows of "Not chosen", then "Not connected yet 7" scolding before anything is picked; the plan outline has empty rectangles beside each node that read as missing pictures. `D/t10-mygame.png`, `D/u7-plan.png`
*Fix:* `screens/gameplan/MyGame.tsx:180`: hide gaps until two choices exist. `screens/gameplan/Outline.tsx:51`: remove the swatch.

### P3

**UX-22.** "armbar" returns the four armbar records first, then seven that merely mention it (Flower sweep, Kneebar…) with no divider. `D/j10-search.png`. `data/techniques/index.ts:78-99`: put text-only matches under "Also mentions".
**UX-23.** While Home loads, "Forging athletes" is printed across the belt bar. `D/j01-home.png`. `ui/StageView.tsx:162`: no label on the small Home stage.
**UX-24.** A brand-new user is offered "What went wrong" before logging anything. `D/f20-home-empty.png`. Show only "Log a session".
**UX-25.** "Graphite" wraps alone under the gi colors. `D/z-athlete.png`. Four equal columns.
**UX-26.** Docs are stale: `docs/ui-guide.md` names tabs that do not exist, and `docs/design-system.md` rule 7 (line 28, "Draft content is tagged Draft") and line 142 now conflict with the owner's instruction and `CLAUDE.md`. Update both.

### Remove or merge, in order
1. Coach tab in the normal build. 2. The five "what to work on" surfaces into Before class. 3. Home's "Moves" tile, "Work on next", "Study plan". 4. Withheld demo from every list. 5. Editor row and External AI panel. 6. Transport controls on still poses. 7. Empty and "not enough data" boxes.

What works and should be kept: three-step setup, two-tap logging, "What went wrong", the timer, the visual system itself.

## What looks incomplete

"Slot" in the owner's note is read here as probably a typo for "a lot". Literal empty slots were also checked; rows 1–3 are the ones found.

| # | What the user sees | Screenshot | Do |
|---|---|---|---|
| 1 | Blank sixth cell in the missed-day sheet | `D/j23-day.png` | Finish: span the last button (UX-16) |
| 2 | Dashed "One stage for this belt" box, two dead arrows | `D/v1-black.png` | Remove the row |
| 3 | Empty rectangles in the game-plan outline | `D/u7-plan.png` | Remove |
| 4 | Rear naked choke: black stage, live controls | `D/u2-rnc.png` | Hide the demo; finish the animation |
| 5 | Same move listed in 3D Lab | `D/u1-lab.png` | Hide |
| 6 | "No 3D animation yet" box on 88 move pages, with "See available 3D demos" (`screens/TechniqueDetail.tsx:214`) | `D/j11-triangle.png` | Remove the box. Making more demos is the real finish |
| 7 | "No 3D animation yet" under list rows (`screens/study/BeforeClass.tsx:20`, `WhatWentWrong.tsx:105,117`) | `D/j06-before-end.png` | Remove; the "3D" tag on rows that have one is enough |
| 8 | "With a 3D demo · 8 of 96", "8 techniques in 3D so far" | `B/02-moves.png`, `D/f01-welcome.png` | Remove the counts |
| 9 | Still poses shown as demos, "01 / 01", greyed buttons | `D/t4-sidepos.png` | Hide controls |
| 10 | Categories holding one or two moves: Butterfly 1, De la Riva 1, Seated 1, Spider/lasso 2, X-guard 2 | `B/02-moves-full.png` | Merge into Open guard; write more only with sourced content |
| 11 | Positions screen lacks four guards Moves has | `D/t5-poslist.png` | Redirect to Open guard (UX-09) |
| 12 | My Game: "Not chosen" ×6, "Not connected yet 7" | `D/t10-mygame.png` | Hide gaps; label empty rows "Choose" |
| 13 | Tournament: "Not set" ×3, "Not yet", "No game plan linked" | `D/u3-tourn.png` | Hide empty fields; keep Edit details |
| 14 | "Nothing was noted about how it went." | `D/r3-week-before.png` | Remove (`BeforeClass.tsx:88`) |
| 15 | "Not enough data yet · N = 0" boxes; "x of y sessions so far" | `D/f3-empty-progress.png` | Hide until there is data |
| 16 | "The AI coach is not on in this version" | `D/c-none-1.png` | Remove tab and notice |
| 17 | "External AI coach: Not connected" | `D/u4-scoach.png` | Remove |
| 18 | "Unverified" rulesets and "Not confirmed" durations | `D/t9-rules.png`, `D/u8-sim.png` | Hide those rulesets and rows |
| 19 | Pose and technique editor, with its "Draft" tags | `D/y-settings.png` | Hide the entry |
| 20 | "Version 0.1.0" in Settings (reads as pre-release) | `D/y-about.png` | Drop from the row subtitle (`Settings.tsx:440`) |
| 21 | Tick with no word after saving | `D/j15-saved.png` | Finish (UX-14) |
| 22 | Lone "Graphite" chip | `D/z-athlete.png` | Finish the grid |

Checked and not a problem: the move pages crawled showed no empty section headings (missing safety or sources are simply omitted); the bad-link "Technique not found" page has a way out.

## Strings to remove

Change display only. Keep the stored fields (`reviewStatus`, `review`, `needsInstructor`, `beingCorrected`, `withheld`) and use them to hide things. Keep every tapping and releasing cue, "Your coach's version wins", and "An AI coach can be wrong…". Add no "verified" or "reviewed" wording anywhere.

**Removing a label is not enough for these. Hide or fix them:**
- `tech-rnc` (`demos/techniques.ts:166`): arms pass through bodies and the choking arm leaves the neck. Keep withheld and invisible.
- Americana (`demos/americana.ts:21`), scissor sweep (`demos/techniques.ts:305`), closed guard (`demos/positions.ts:128`), back control (`demos/positions.ts:138`): known clipping on some body shapes. Fix before dropping the tag, above all the Americana (a joint lock), or hide the demo.
- `bow-and-arrow-choke` and `shoulder-lock-defense` (`data/techniques/research.ts:158,293`): the first differs from its source on which side you hold and turn; half of the second has no good source. Hide both records until corrected, rather than showing them without the warning.
- Unverified rulesets: hide them. Unlabelled, a competitor could rely on wrong rules.

| Screen | Exact text | File:line | Show instead |
|---|---|---|---|
| 3D player | "Being corrected" (and its note) | `ui/CorrectionNotice.tsx:12-13` | nothing (see above) |
| 3D player, Lab | "Draft animation"; tooltip "Animation made by the ROLLFORGE team. Not yet checked by a qualified instructor." | `ui/CorrectionNotice.tsx:18` | nothing |
| 3D player | "Animation withheld" + reason | `ui/CorrectionNotice.tsx:25` | no player at all |
| 3D player | "Working out the movement" (load state; reads as unfinished) | `ui/StageView.tsx:444` | nothing |
| 3D Lab | "Every animation here was made by hand and is a draft: no qualified instructor has reviewed it yet." | `screens/Lab.tsx:101` | nothing |
| 3D Lab demo | "Draft animation / Made by hand by the ROLLFORGE team. Not yet reviewed by a qualified instructor." | `screens/Lab.tsx:122-126` | nothing |
| Moves | "Not yet reviewed by an instructor" | `screens/Learn.tsx:187` | nothing |
| Moves | "With a 3D demo · 8 of 96" | `screens/Learn.tsx:162` | "With 3D" |
| Welcome | "…8 of them in rotating 3D so far" | `logic/home.ts:22` | "Moves, a training journal and a timer." |
| Home | "{n} techniques in 3D so far" | `screens/Home.tsx:213` | "Watch moves" |
| Move page | tags "Draft", "Research checked", "Instructor review required" and their explanations | `screens/TechniqueDetail.tsx:179,341`; `data/techniques/status.ts:37-67` | nothing |
| Move page | "About this record" summary falls back to "Draft" | `screens/TechniqueDetail.tsx:340` | "Sources", or hide when none |
| Move page | "Draft content. No instructor has reviewed it yet." / "Text compared with public sources on {date}. No instructor has reviewed it yet." | `screens/TechniqueDetail.tsx:368` | "Your coach's version wins." only |
| Move page | "No 3D animation yet. This one is written only…" | `screens/TechniqueDetail.tsx:214` | nothing |
| Move page, ruleset row | "Unverified" | `screens/TechniqueDetail.tsx:333` | omit the row |
| Before class, What went wrong | "No 3D animation yet" | `screens/study/BeforeClass.tsx:20`; `WhatWentWrong.tsx:105,117` | nothing |
| What went wrong | "Draft study text, not reviewed by an instructor. Agree drills with…" | `data/problems.ts:32` | "Agree drills with your instructor or partner." |
| What went wrong | "Draft animations, not reviewed by an instructor. Each shows only what its title says." | `screens/study/WhatWentWrong.tsx:135` | nothing |
| Positions | "Built from the draft technique records. Where your instructor shows it differently, follow your instructor." | `logic/positionExplorer.ts:70` | "Where your instructor shows it differently, follow your instructor." |
| Study plan | "…and not reviewed by an instructor." | `logic/levelGuide.ts:13` | "Suggested study guidance, not a federation rule or your academy's syllabus." |
| Review card | tag "Draft" | `screens/Train.tsx:319` | nothing |
| Review intro | "Questions quote draft technique records that have not been instructor reviewed." | `screens/Train.tsx:447` | delete that sentence |
| Quiz intro | "…on draft technique records." | `screens/Train.tsx:465` | "This is self-study recall practice. It is not a test result…" |
| Quiz | "Choose an answer. Draft record, not instructor reviewed." | `screens/Train.tsx:527` | "Choose an answer." |
| Progress | "…states across {n} draft records." | `screens/Progress.tsx:272` | "Self-assessed. They describe your study, not your rank." |
| Progress | "Not enough data yet" | `screens/Progress.tsx:96,306,318` | hide the section |
| My game | "Not connected yet" | `screens/gameplan/MyGame.tsx:180` | "Gaps" |
| My game | "From the draft technique records. They are options…" | `screens/gameplan/MyGame.tsx:197` | "They are options, not a style you have to copy." |
| Game plans | "Starter chains link to draft encyclopedia records that have not been checked by a qualified instructor…" | `screens/gameplan/PlanList.tsx:282` | "Change anything that does not match how you were taught." |
| Coach | "The AI coach is not on in this version…" | `screens/Coach.tsx:117` | remove tab |
| Coach, "What the coach is sent" | "Technique advice is a draft to check with their instructor." | `logic/coachBrief.ts:72` | "Technique advice should be checked with their instructor." |
| Settings | "External AI coach / Not connected / This version has none…" | `screens/Settings.tsx:340-344` | nothing |
| About | "Technical accuracy has not been professionally validated." and "None has been reviewed by a qualified instructor yet." | `screens/Settings.tsx:396-397` | "Study support. Your coach's instruction comes first." (see caveat below) |
| About | "…marked verified or unverified." | `screens/Settings.tsx:405` | "Competition rules are quoted from the rule books cited on each ruleset page." |
| Rules | "Unverified — confirm with the organizer", tag "Unverified", explanation | `screens/compete/shared.tsx:92,96`; `Rules.tsx:50` | hide those rulesets |
| Rules | "Not confirmed" | `screens/compete/Rules.tsx:120` | omit the row |
| Simulator, Tournament pickers | " — unverified" | `screens/compete/Simulator.tsx:363`; `Tournament.tsx:324` | omit those options |
| Scoring result | "{name} is unverified…" and "Unverified — check the organizer's rules" | `logic/scoring.ts:270`; `data/rulesets.ts:145` | unreachable once hidden |
| Editor | "Draft", "Authored locally — not instructor reviewed", "…saved as a draft that no instructor has checked" | `screens/editor/EditorList.tsx:91,127,146`; `DemoPanel.tsx:28,69`; `Workspace.tsx:364` | hide the editor |
| Log (user's own unsaved typing) | "Kept as a draft. Tap LOG to finish it" / "Changes kept as a draft, not saved yet" | `screens/QuickLog.tsx:161` | "Kept. Tap LOG to finish it." / "Changes kept, not saved yet." |

**Caveat for the owner, once.** `CLAUDE.md` now says the screens carry no draft notes, and the table follows that. The cost: no screen will say that the joint locks and chokes have not been checked by a qualified instructor. The data and docs stay marked `draft`. If the owner wants one factual sentence about that, Settings > About is the place, off every training screen; that is their call.

Tests that expect these labels (`data/techniques/techniques.test.ts`, and any QA script that reads screen text) will need updating with the change.
