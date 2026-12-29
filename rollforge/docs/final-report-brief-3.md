# ROLLFORGE: final report for brief 3 (28 December 2026)

## Verdict

**Ready to put on your private phone page. Not finished to your brief.** Missing: five of ten 3D demos still have faults
(the choke is hidden), no escape or submission-defense demo exists, no instructor has reviewed anything, nothing was
tested on a real phone, and there is no home-screen install (that needs web hosting, which needs your yes).

## Animation numbers

| | Count |
|---|---|
| Demos inspected | 10 (5 positions, 5 techniques) |
| Found wrong by the new checks | 7 |
| Fully fixed (no errors on all 11 body pairs) | 2: side control, side control to mount |
| Still wrong somewhere | 5: Americana, rear naked choke (hidden), scissor sweep, back control, closed guard |
| No errors on all 11 body pairs | 5: standing, side control, mount, hip escape, side control to mount |
| Need a qualified instructor | all 10, and all 96 written records |
| Technique records with no 3D | 87 (plus the hidden choke) |

With the default athletes, only the choke has errors. Others still show warnings (small overlaps you can see up close).

## Americana

Rebuilt: wrist pin, palm up, figure-four on the attacker's own wrist, slide before lift, taps, ordered release, seven
steps with their own camera angles. No errors on 10 of 11 body pairs. Still true: the arm going under overlaps the
partner's arm and chest, and on two very big athletes it goes through the chest. Draft until an instructor reviews it.

## Scores (mine; not re-checked by an independent reviewer after the last fixes)

| Area | /10 | Why |
|---|---|---|
| Anatomical accuracy | 4 | Joint limits and pass-through are checked; bodies still overlap, simplified collision shapes |
| Instructional accuracy | 4 | Compared with published sources for part of the library; no instructor |
| Animation realism | 3 | Hand-built keyframes; no weight or pressure; five demos faulty |
| Visual quality | 6 | Far better rooms and framing; software-rendered only |
| Avatar quality | 5 | Clearly computer figures; cloth does not drape |
| User experience | 6 | Daily questions have screens; some are crowded |
| Mobile usability | 7 | Scene is about 62% of the screen; never held on a real phone |
| Training usefulness | 5 | Journal, review and "what went wrong" work; no escape demos |
| Curriculum quality | 5 | Full belt and stripe map; thin above blue; unreviewed |
| Performance | 7 | All budgets met except download size and, marginally, search |
| Reliability | 7 | 1052 of 1064 tests; three browser checks are flaky under load |
| Commercial readiness | 2 | No instructor review, no hosting, name already used by another app |

## Test results

- Tests: 1052 of 1064 pass. The 12 failures are the faulty demos and three engine tests whose fixtures no longer go wrong
  as they expect. No test was weakened. `npm run check` therefore does not pass.
- Release suite: see `testing-report.md`, section 16. Offline 20/20 run alone. Four accessibility warnings (tap target
  size); one is a row partly under the bottom bar, three are unexplained.
- Speed: first screen on throttled slow 4G 3.7 s before the last fix, 2.4 s now. Download 541 KB then, 525 KB now (budget 480).
  Journal with 1,000 sessions 183 ms. Posing 0.5 ms a frame. 0 frames drawn when paused or off screen.
- Not measured: frame rate, frame pacing, GPU, battery, touch feel.

## Your brief, section by section

| § | Asked | State |
|---|---|---|
| 1 | Fix your complaints and the cause behind them | Done for camera, size, crowding, rooms. Arms and grips much better, not solved in every demo |
| 2 | Expert team | Partly: helpers each covered several roles, not 17 separate ones. One independent critic pass |
| 3 | Competitor and practitioner research | Done with limits: 166 store reviews, 4 old forum threads, product pages. Reddit and YouTube could not be read |
| 4 | Animation engine audit | Done: `animation-architecture.md`. Engine kept and extended; it is not motion capture |
| 5 | Americana first | Partly: rebuilt and viewed from eight angles; see above. Not checked at every single frame by eye |
| 6 | Anatomy validator and diagnostic mode | Done: `/lab.html?diag=1`. It cannot judge weight or leverage |
| 7 | Audit every technique, quarantine bad ones | Inventory done: `technique-inventory.md`. Only the choke is withheld; the other four show "Being corrected" |
| 8 | Athletes and three view modes | Modes done. Athlete quality improved, not "impressive" yet |
| 9 | Lab layout | Done. Full screen is not offered on an upright phone; pinch and double-tap untested on a device |
| 10 | Smart camera | Done. Framing can cut off a head in close-ups |
| 11 | Premium design and new environments | Done: five rooms |
| 12 | Answer everyday grappling questions | Done as screens; advice is rule-based |
| 13 | What went wrong | Done; most plans are text only because the demos do not exist |
| 14 | Position explorer | Done; thin where the library has few records |
| 15 | My Game | Done |
| 16 | Belt and stripe curriculum | Done, draft; thin above blue; never awards rank |
| 17 | 30-second journal | Built as quick log; not timed with a real person |
| 18 | Personal recommendations | Done, rule-based, from what you log |
| 19 | Learning features | Mostly done; common mistakes are text, none animated |
| 20 | Professional testing | Partly: browser only, at phone, tablet and laptop sizes on Linux. No real Android or Windows device |
| 21 | Animation validator skill | Done |
| 22 | Product director skill and documents | Done |
| 23 | Eight passes | The work was covered in parallel waves, not eight separate passes each with its own report |
| 24 | Safe autonomy | Followed: nothing spent, deployed or pushed in this work |
| 25 | Deliverables | This report and the pictures sent with it |

## Research-backed changes

Practitioners' most repeated wants were remembering class and seeing patterns, and their complaints were paywalls, bugs
and lost data. So: quick logging, review before class, "what went wrong", question bookmarks on a demo, local data with
backup and restore.

## Launch

- **Phone:** your private ROLLFORGE page in the Claude app, updated to this build on 28 December with your yes (Build 4).
  Export a backup from Settings first.
- **Laptop:** the code is in `rollforge-backup.bundle`.
  `git clone -b claude/lucid-feynman-xrbemo rollforge-backup.bundle pt-w1`, then in `pt-w1/rollforge` run `npm install`,
  `npm run build`, `npm run preview`, and open http://localhost:4173.

## Before any public release

Rename it (an iOS app called "RollForge: BJJ Journal & Coach" exists) and get an instructor to review the content.

Unverified: behaviour on a real Android phone or Windows laptop (no device); technique correctness (no instructor);
whether your existing phone-page data carries over in the Claude app (the upgrade is tested locally only).
