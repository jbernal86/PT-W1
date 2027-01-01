# User acceptance tests (owner brief 4)

Written from the owner's own complaints and brief 4. Run: `BASE=<url of the built app> OUT=<dir> npx tsx scripts/qa/uat.mjs`.
This is a simulated phone (412 x 915, software 3D). Real acceptance is the owner using it on the real phone.

| ID | Acceptance test | Passes when |
|---|---|---|
| U01 | First launch to the app | Setup finishes, Home appears, no errors |
| U02 | See the moves | Moves shows the full count and a position opens to its moves |
| U03 | Find one move | Search "americana" and open it in 3 taps or fewer after opening Moves |
| U04 | What do I work on tonight | Today's focus is a mat action, not an app chore |
| U05 | Log a session | Saved in 2 taps after Log, and it is in the Journal |
| U06 | Mark a missed day | 3 taps or fewer from Home, still there after reload |
| U07 | Ask the coach (phone version) | "Coach me" shows an answer (stand-in model) |
| U08 | Nothing says unfinished | No screen or tooltip says draft, being corrected, withheld, unverified, not yet reviewed or no animation |
| U09 | Every offered 3D demo works | Each one listed loads, plays and moves, with no cover over it |
| U10 | No dead ends | No "not found" or empty screen reachable by following links |
| U11 | Fits the phone | No sideways scroll at 320, 390 and 430 px on every main screen |
| U12 | Easy to hit | No button or tab under 44 px on the five main screens |
| U13 | Data survives | Log, reload, everything is still there |
| U14 | Missed days visible | Progress shows days trained and not trained |

Also required each round, run separately: unit tests, movement checks on all body pairs, upgrade from the phone's current
data, offline, performance.

## Rounds

| Round | Build tested | Result | What it found | Fixed by |
|---|---|---|---|---|
| 1 | Before the fix wave | 6 of 14 | Work-in-progress labels on screens, chore-style focus, missed days hard to mark, faulty demos offered | Content, screens and 3D fix passes |
| 2 | After the content and screen fixes, before the 3D repair | 13 of 14 | U10 only: the test misread "nothing here goes on your record" on the scoring screen | Test wording corrected |
| 3 | After the 3D repair (commit 04791b7) | 14 of 14 | Nothing open. 8 demos offered and working, 136 screens crawled | Not needed |

All rounds are simulated by the developer on an emulated phone. The owner has not tried these builds on a real phone.
