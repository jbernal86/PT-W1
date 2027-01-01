# Release status (owner brief 4, started 1 January 2027)

Read this first after any break. Brief: `docs/briefs/2027-01-brief-4.md`.

## Objective
Take the app to a polished, reliable, honest release state a BJJ practitioner would use several times a week, without
overbuilding. Accuracy over technique count. Android phone first.

## Standing limits
No push, no update of the private page, no publishing, no spending without the owner's yes, each time. Local commits only.
No instructor has reviewed anything; only one can raise that status.

## State (1 January 2027)
- Start: commit c4fcebf (Build 5, on the owner's private page).
- Wave 1 audits and demo repair: done. Reports in this folder (`review-*.md`), fixes in `fix-content.md`, `fix-screens.md`.
- Fix wave: merged. 1,096 of 1,096 unit tests; acceptance round 3 passed 14 of 14 (`uat.md`).
- Browser suites: being rerun after updating steps that still opened removed demos.
- Still to do: performance figures, testing report, independent release review, final report.
- The private phone page still shows Build 5. Nothing from this round is pushed or deployed.

## Issue register
Filled from the wave 1 reports in this folder (`review-*.md`). Known before the audit:
| ID | Sev | Issue | State |
|---|---|---|---|
| K1 | P1 | Americana, scissor sweep, back control, closed guard demos have movement faults and are still shown | back control and closed guard fixed; scissor sweep and rear naked choke taken out; Americana shown with warnings |
| K2 | P1 | IBJJF v7.0 applies from 1 January 2027; the app was written against 6.1 with notes | handled in the content pass (`fix-content.md`) |
| K3 | P2 | `npm run check` does not pass (12 failing demo and fixture tests) | unit tests pass; other parts of the check rerun with the suites |
| K4 | P2 | Four controls under 44 px (`next@430`, `position@768`, `session@320`, `session@768`) | waiting on the screen suite |
| K5 | P3 | First download about 525 KB against a 480 KB budget | to be measured again |
| K6 | P3 | `docs/known-limitations.md` still says no AI coach exists | fixed |

## Next action
Read the suite results, fix what they find, measure, then a reviewer who built none of it.
