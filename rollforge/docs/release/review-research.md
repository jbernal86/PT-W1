# Release review: competitive intelligence and UX research (1 January 2027)

Builds on `docs/research/competitive-analysis.md` (27 Dec) and `practitioner-research.md` (28 Dec); new evidence is in the
dated addenda there. Screens judged from `shots/before/` screenshots and source reading; the app was not run in this pass.
No user was interviewed or observed. Reddit was not reachable; no app was installed.

## Verdict
The five tabs and the two-tap log are sound. The weak point is what the app says to do next: suggestions appear in three
places (Home, Coach, Progress > Coach), and the seeded "Today's focus" is an app chore ("Build a game plan"), not
something to do on the mat. Fix that and remove duplicates before adding anything.

## Ranked changes

| # | Change | Effort | Worth it? |
|---|---|---|---|
| 1 | Carry one focus from class to class | M | **Yes**, the main one |
| 2 | Today's focus is always a mat action | S | **Yes** |
| 3 | One list of suggestions | S–M | **Yes**, removes screens |
| 4 | Trim Home; retire the 3D Lab screen | S–M | **Yes**, removes |
| 5 | Say which log values were copied from last time | S | **Yes** |
| 6 | Coach starter questions built from the log | S | **Yes, only while it stays S** |
| 7 | Fold Quiz into Review | S | **Probably**; evidence is the weakest here |

### 1. Carry one focus from class to class
- **Problem:** "Next time: one thing to work on" is what drives Today's focus (your own words outrank anything inferred),
  but it is hidden behind "Add details" in the log sheet (`QuickLog.tsx`). Nothing asks later whether you tried it. Someone
  who has not logged cannot set a focus at all.
- **Evidence:** Jiu-Jitsu Logs 2.0 (5 Oct 2026) was redesigned around "write down what happened, then carry one focus
  into your next class", with "whether it clicked": https://apps.apple.com/us/app/id6740939279 · JitsAI's founder reports
  only about one in four of 20,000+ users ever really logged, and rebuilt around pick one thing, prepare, test, log
  (self-reported, and selling it): https://www.jitsai.com/articles/why-bjj-trackers-fail/
- **Change:** (a) S: move "Next time" to the main log sheet, with chips from this session's moves. (b) S: on the next log,
  list that move first with the existing outcome buttons ("Did you try it?"; skipping is fine and records nothing).
  (c) M: "Work on this" on a technique page and on a "What went wrong" plan, setting the focus without a session.
- **Feature rule:** real problem, used every class, reuses `next`, `nextTechniqueIds` and outcomes. No streak, no reminder.

### 2. Today's focus is always a mat action
- **Problem:** `01-home-full.png` leads with "Build a game plan for Synthetic Open" above a **Before class** button.
  `03-coach-full.png` is four items about using the app (game plan, scoring simulator, ruleset, reviews).
- **Evidence:** Strava's CEO on what users want from its AI: "What should I do next?"
  https://www.t3.com/us/active/strava-athlete-intelligence-replacement-conversational-ai-1226 · Fitbit users wanted "short,
  actionable insights": https://www.techradar.com/ai-platforms-assistants/fitbits-gemini-ai-coach-is-giving-users-unhinged-fitness-advice-heres-why-users-are-saying-they-cannot-wait-for-my-trial-to-end
  (Applying this to app chores is inference.)
- **Change:** in `todaysFocus`, never fall back to competition admin, backup or "use this tool" rules. A saved tournament
  gets its own one-line countdown linking to Compete. With nothing to say, offer the study plan's next move.

### 3. One list of suggestions
- **Problem:** Home "Today's focus" plus "Work on next", the Coach tab's "Work on next", and `/progress/coach` repeat the
  same rules.
- **Evidence:** the Fitbit complaint above (long walls of text); overload is the beginner complaint (practitioner research
  ranks 3 and R3). The duplication itself is read from our screens.
- **Change:** Home keeps one focus. Delete the Home fold. Merge `/progress/coach` ("why" and limits) into Coach, one item
  open and the rest folded. The AI coach stays as it is: on demand.

### 4. Trim Home; retire the 3D Lab screen
- **Problem:** "Go to" tiles repeat the Moves and Journal tabs; the Lab lists the same demos as Moves' "3D demo" filter.
- **Evidence:** Jiu-Jitsu Logs' Today tab is next focus and the week (URL above); Strong sells "the simplest interface of
  any fitness app": https://apps.apple.com/us/app/strong-workout-tracker-gym-log/id464254577 · brief sections 7 and 11.
- **Change:** drop the Moves, 3D Lab and Quiz tiles; keep My game, Competition and Round timer (wanted between rounds) as
  plain rows. Redirect `/lab` to Moves with the 3D filter, after checking that every Lab demo, positions included, has
  another door.
- **Keep:** the athlete on Home. The owner has asked for better athletes; it is not a research call to remove it.

### 5. Say which log values were copied from last time
- **Problem:** the sheet pre-fills type, gi, minutes **and live rounds** from the last session with no sign of it
  (`19-log.png` shows 7 rounds). Two taps can record seven rounds that were never rolled.
- **Evidence:** Hevy shows last values in a separate PREVIOUS column and you tap to copy them:
  https://www.hevyapp.com/features/track-exercises/ · Jiu-Jitsu Logs makes repeating an explicit "Log Again" (URL above).
  The risk of false rounds is inference.
- **Change:** one line, "Filled from your last session, Fri 1 Jan. Check rounds." Keep the two-tap save.

### 6. Coach starter questions built from the log
- **Problem:** the three suggested questions are the same for everyone.
- **Evidence:** a two-week study of WHOOP Coach (n=36) found most underwhelmed, mainly by generic answers; specific
  questions on enough logged data did better, and first impressions decided further use:
  https://dx.doi.org/10.1145/3743718
- **Change:** e.g. "Why can't I finish my sweeps?" from the top "What went wrong" item. Keep what is there:
  nothing sent until a tap, and prompt rules asking for under 220 words, a next step and honesty about a thin log
  (replies not tested in this pass).
  Strava is moving from automatic summaries to ask-when-you-want chat: https://the5krunner.com/2026/12/17/ask-strava-ai-chat/

### 7. Fold Quiz into Review
- **Problem:** Journal has four tabs; Review and Quiz are two kinds of recall practice.
- **Evidence:** weak. No quiz theme appears in the 28 Dec coding of 166 reviews (absence, not dislike), and no
  study shows recall practice improves mat performance (practitioner research, L7 and L8).
- **Change:** "Quiz me" becomes a button on Review; keep the quiz logic and routes.

## Remove or merge (besides 3, 4 and 7)
- **Pose and technique editor in Settings**: an authoring tool, not a practitioner's setting (brief section 11, unrequested
  admin panels). Remove the row, keep the route for development. It also lets hand-made poses look like instruction
  (inference). S.
- **Positions button on Moves**: the list is already grouped by position. Let each group link to its position page
  (which holds "What matters first") and drop the second index. S. Optional; do after 1 to 5.
- **Keep:** no account, backup reminder, Before class, What went wrong, gi/no-gi, group-by category (Kurobi groups by goal:
  https://www.kurobiapp.com/techniques).

## Competitors have it; do not build it
1. **Social feed, leaderboards, partner dashboards** (FlowRoll; Jiu-Jitsu Logs): needs accounts or names other people.
2. **XP, ranks, badges** (BJJXP: https://play.google.com/store/apps/details?id=com.bjjxp.app ; JitsAI's nine ranks): fake
   gamification, and easily read as belt progress.
3. **Voice-to-AI logging as the way in** (JitsAI). Users report recording failing and a month unable to log while stuck on
   "Analyzing": https://apps.apple.com/us/app/jits-ai-bjj-coach-tracker/id6749017903
4. **Automatic AI summaries and nudge notifications.** Strava is replacing its per-activity summary (T3, above); ill-timed,
   insistent reminders cut trust in a six-month trial of AI exercise peers: https://arxiv.org/html/2602.01918v2
5. **A library-size race or video-link collections** (Kurobi's hundreds of 3D moves). Ours are withheld until right;
   practitioner research R10.

## Considered and left alone
- Setup length: rank, training and athlete are skippable after step 1, and restore is on the first screen.
- Sample data for first-run (RollJournal): invented sessions would blur what is the user's own.
- The five tabs.

## Unverified, for QA
- `shots/before/00-first-run.png` is blank white, and `08-technique-no3d*.png` shows "Technique not found". Either the
  capture script (timing, wrong id) or the app. Not checked here.

## Needs the owner
- The name clash found on 28 Dec (an iOS app called "RollForge: BJJ Journal & Coach") still stands before any public release.

## What would change this
Watching the owner use it before and after two or three classes. None of the above replaces that.
