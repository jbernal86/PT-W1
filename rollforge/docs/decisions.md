# Decision log

Newest first. One line for what, one for why. Older decisions are in `docs/progress.md`.

| Date | Decision | Why |
|---|---|---|
| 2026-12-28 | Home shows one focus; other suggestions are folded under "Work on next" | The brief asks for one thing at a time; a list of equal cards gives no first step |
| 2026-12-28 | No new tab for the study screens: What went wrong and Before class from Home, Notes under Train, Positions under Learn, My game at `/game/mine` | Five tabs already fill a phone; each screen sits where the task starts |
| 2026-12-28 | After logging, a dismissible line offers what comes next; nothing is required | A form after a form feels like homework and gets skipped |
| 2026-12-28 | The backup line appears after 8 new sessions (or 30 days with anything new) and "Not now" lasts another 8 | A device-only journal has one copy; a reminder on every visit would be ignored |
| 2026-12-28 | Mistake comparison is shown as text beside the key details | No mistake is animated, and a made-up one would be fabrication |
| 2026-12-28 | Three ways to draw the athletes (performance, technical, anatomy), a view preference and not part of an athlete's look | It is how you want to watch, not who is on the mat; no look upgrade or new mesh is needed to switch |
| 2026-12-28 | Each athlete keeps one identity colour (orange, blue) over the whole body; grips and focus are marked by outlines and rings | Repainting a limb made it read as the other athlete's |
| 2026-12-28 | Elbows and knees get half-turning skin bones | A bent joint collapsed to a thin tube |
| 2026-12-28 | Loose shorts are pushed out after meshing, not built into the body shape | The planner places hands on the body shape; a kit choice must not move grips |
| 2026-12-28 | The two athletes are built in two workers when the device has four or more cores | The finer bodies cost about half as much again to build; side by side the wait stayed the same |
| 2026-12-28 | Palms are about 24 mm deep, a little slimmer than before, although thicker would look better | Deeper palms made planned hand contacts fail; the planner settles hands on this shape |
| 2026-12-28 | Today's focus is one thing: what you said you would work on next (up to 30 days), else what repeats in your last 6 mat sessions, else the coach | The research ranked one focus above a list; your own words beat anything inferred |
| 2026-12-28 | The weekly aim is chosen from what was known when the week began | An aim that changes after each entry cannot be followed |
| 2026-12-28 | Positional and mistake quizzes take their wrong answers from other positions, or from the same record's key details and steps | A wrong option that is also true teaches the wrong thing |
| 2026-12-28 | "What happens next" asks for the recorded reaction and lists follow-ups without pairing them | No record says which follow-up answers which reaction |
| 2026-12-28 | Asking to review an unrated technique marks it "introduced" | The review queue leaves out "unseen", so the request would otherwise do nothing |
| 2026-12-28 | My Game is one setting (`kv` key `myGame`), not a new table | One row, already covered by backup and restore |
| 2026-12-28 | Stored data version 2 adds `notes` and `collections` tables and optional fields; older backups are read with them empty | Bookmarks, questions and review lists have no home in the old tables |
| 2026-12-28 | Guidance per study level is written apart from the technique list and labelled suggested | It is our own draft text, not a federation's or an academy's syllabus |
| 2026-12-28 | A marked part gets an outline in a color neither athlete wears; the limb keeps its own color | Painted red, one athlete's arm read as part of the other's red trousers. The tint also followed partial skin weights and left a pink patch |
| 2026-12-28 | On phones the Lab and technique pages hide the top and tab bars while the player is on them | The scene had 32–58 % of the screen; Back, the star and the options are all that watching needs |
| 2026-12-28 | The camera is framed on each step's grips, marked parts and both trunks, and turned a little from the authored angle only where something hides them | A fixed angle and distance left the athletes small. Turning far from the authored side would lose the point of the step |
| 2026-12-28 | Attacker and Defender views look from behind and above that athlete | Through their own eyes the screen was one face at arm's length |
| 2026-12-28 | The traditional dojo is 1 m x 2 m tatami in turned pairs inside dark boards | One ruled grid of tatami read as graph paper |
| 2026-12-28 | The instruction under the scene keeps three lines of height on phones | A scene that changes size at every step makes the camera jump |

| 2026-12-28 | Joints are held to anatomical ranges even when a hand then misses its target | A missed target is visible and reportable; a bent-back elbow looks like a broken person |
| 2026-12-28 | A demo that is known to be wrong carries `beingCorrected` and keeps failing its tests | Passing it by raising a limit is how the faulty Americana was accepted |
| 2026-12-28 | Key poses may be fitted numerically (`src/demos/fitted`), over all body pairs | Hand-tuned poses could not satisfy joint ranges and clearance together; a fit on one pair was worse on the others |
| 2026-12-28 | Back-control hooks are held by name: each ankle and toe against the inner side of the thigh on that side, each knee beside that hip, for the whole clip | Both feet sat on the belly and every check passed: nothing said where a hook goes |
| 2026-12-28 | The scissor sweep opens with a side camera and each step picks the side that shows its leg | From behind the bottom player their head filled the frame and hid the guard |
| 2026-12-28 | A locked arm says which of the partner's arms it goes under (`under` on the arm), and both the planner and the checks use it | A figure-four drawn with the forearm over the arm passed every collision check and taught the wrong lock |
| 2026-12-28 | "Under" means the forearm comes within 5 cm of the upper arm's line seen from above, and is lower there | 5 cm is about the upper arm's own radius. 2 cm was tried: the planner lost the threading path on most body pairs |
| 2026-12-28 | Contacts can name a place (`self:wristL`, `opp:throat`), and limbs are checked for passing into the drawn body (`pierce`) | "A hand near a forearm" passed for a lock that closed nowhere in particular, and a leg went through a partner |
| 2026-12-28 | Hands are settled against the shapes the mesh is made from (`surface.ts`, `hands.ts`), not against bones | Sleeves and trousers are up to 3 cm thicker than the bone capsules, so a "clean" hand was drawn inside a sleeve |
| 2026-12-28 | A grip is chosen once per hold and then travels with the bone it holds | Solved frame by frame it flickered; starting from the previous frame it drifted |
| 2026-12-28 | Only feet and `flat` hands count as planted on the mat | A relaxed hand lying near the mat never moved out of the way of a passing shin |
| 2026-12-28 | Two skin-only helper bones turn half as far as the thighs, and the seat hands over to the thigh gradually | Weights by nearest bone caved the seat in from about 90 degrees of hip bend |
| 2026-12-28 | Hard moments of a demo are tuned by a scored search, then watched | Fixing one contact by hand kept breaking another; the search never decides alone, a person or a reviewer looks at the result |
| 2026-12-27 | Technique names are put in sentence case only when drawn | Two styles in the records looked careless; ids, search and saved plans must not change |
| 2026-12-27 | On phones the technique action bar appears after the player, not over it | It covered Play on short screens |
| 2026-12-27 | The Library shows list and technique side by side from 1100 px | A phone column on a laptop wasted the screen and lost your place |
| 2026-12-28 | A hand keeps one grip for a whole hold and shifts it (every 0.6 s) only where that measurably does better | Always shifting made hands creep; never shifting left them inside a sleeve that turned |
| 2026-12-28 | The checks also fail on limbs that spin round and on a grip that holds with the back of the hand | Both were seen in pictures while every check passed |
| 2026-12-28 | The defender lets go when the wrist is taken in the choke | Two hands wrapped round each other for a second could not be drawn without passing through, and nobody holds on there |
| 2026-12-28 | Both partners are shown at one height, planned at 1.80 m and scaled | Replaces the 9 % rule below: stricter hand checks showed grips going wrong at other sizes, and nobody could check every pair |
| 2026-12-27 | Partner heights are kept within 9 % of each other in the 3D player (replaced 2026-12-28) | Grips and chokes are places on a body. At bigger differences they no longer land where the text says. The note is shown next to the height slider |
| 2026-12-27 | Movements are planned for the whole clip and saved on the device | Per-frame correction jumps and cannot choose a way round the partner; planning takes a moment, so it is done once per body pair |
| 2026-12-27 | The player shows only authored poses until the plan is ready | A half-second of limbs passing through each other is worse than a short wait |
| 2026-12-27 | Contacts are declared next to the demos and checked | "No overlap" also passes when a choke has left the neck |
| 2026-12-27 | A hand closed around a limb may turn around it | The centre lines of a palm and the wrist it holds cross in normal grips; forearms are still not exempt |
| 2026-12-27 | Arrows follow the planned path by default | Hand-drawn arrows pointed where the limb did not go |
| 2026-12-27 | Every youth belt is treated as the youngest age it covers | The app does not ask for an age, and the cost of a wrong suggestion to a child is higher than of a missing one |
| 2026-12-27 | Not logging something is never read as a weakness | The coach may only talk about what was logged |
| 2026-12-27 | Old sessions with possibly inflated "submitted" counts are not rewritten | A number typed by hand can look the same; only the user can tell |
| 2026-12-27 | Content status has five steps and only an instructor sets the last | "Checked by us" must never look like "verified" |
| 2026-12-27 | No downloaded models, textures, motion capture or paid services | Original work, small download, private, no licence risk |

## Simpler navigation, days off and the AI coach (29 December 2026)

- Tabs are Home, Moves, Coach, Journal, Progress. The 3D Lab is reached from Home and from a move; its tab is gone.
- Moves shows the positions closed, with counts, so all of them are visible without scrolling through 96 rows.
- The log form shows date, type, gi, duration, rounds, techniques and notes. The rest is behind "Add details".
- Days off are their own table (schema 3). A day with nothing on it is "nothing logged", never "skipped".
- The AI coach uses the page's `sample` capability, so it exists only in the private page inside the Claude app. It sends
  the text shown under "What the coach is sent" (no name, academy, instructor, notes or tags), only when tapped.
  **Not switched on:** it needs the owner's yes. To switch on, declare the whole set first, `downloads`,
  `ui: {claims: "all"}` and `sample`, then update the page. To leave it off, update the page without declaring `sample`:
  the Coach tab then shows the rule-based suggestions.
