# Release status (owner brief 4, started 1 January 2027)

Read this first after any break. Brief: `docs/briefs/2027-01-brief-4.md`.

## Objective
Take the app to a polished, reliable, honest release state a BJJ practitioner would use several times a week, without
overbuilding. Accuracy over technique count. Android phone first.

## Standing limits
No push, no update of the private page, no publishing, no spending without the owner's yes, each time. Local commits only.
No instructor has reviewed anything; only one can raise that status.

## State
- Start: commit c4fcebf (Build 5, on the owner's private page). 1,058 of 1,073 unit tests; 12 failures from faulty demos.
- Wave 1 (audit, in progress): competitive and UX research; design critic; QA; engineering and performance; BJJ accuracy
  and rules; animation repair (own worktree, owns `src/demos` and `src/engine`).

## Issue register
Filled from the wave 1 reports in this folder (`review-*.md`). Known before the audit:
| ID | Sev | Issue | State |
|---|---|---|---|
| K1 | P1 | Americana, scissor sweep, back control, closed guard demos have movement faults and are still shown | open |
| K2 | P1 | IBJJF v7.0 applies from 1 January 2027; the app was written against 6.1 with notes | open |
| K3 | P2 | `npm run check` does not pass (12 failing demo and fixture tests) | open |
| K4 | P2 | Four controls under 44 px (`next@430`, `position@768`, `session@320`, `session@768`) | open |
| K5 | P3 | First download about 525 KB against a 480 KB budget | open |
| K6 | P3 | `docs/known-limitations.md` still says no AI coach exists | open |

## Release checklist
- [ ] production build succeeds and launches
- [ ] core journeys pass end to end
- [ ] no open P0 or P1
- [ ] meaningful P2 fixed
- [ ] unreliable demonstrations withheld
- [ ] data from the build on the phone opens unchanged
- [ ] unit and browser suites pass
- [ ] screens looked at: 320 to 430 px, tablet, laptop
- [ ] performance measured
- [ ] independent release review done
- [ ] limitations and required human checks written down

## Next action
Collect wave 1 reports, build the register, plan the fix wave by file owner.
