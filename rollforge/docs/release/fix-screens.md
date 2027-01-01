# Screen fixes, 1 January 2027

From `review-ux.md`, `review-qa.md` and `fix-content.md`. Nothing was marked reviewed or verified. Not committed.

## Done

| Item | What changed |
|---|---|
| QA-01 | The plan editor compares with the stored row before writing. A stale tab saves nothing and offers the latest; a deleted plan stays deleted. Test: `screens/gameplan/store.test.ts`. |
| QA-02 | A back-filled day has its own draft and opens on the tapped day. |
| QA-03 | `#/progress/coach` says the log goes to Claude when asked, in the inside-Claude build only. |
| QA-08 | A refused or closed edit keeps its own text as a draft. |
| QA-11, UX-16 | Calendar names each month start. The last day-off reason spans both columns. |
| QA-15, QA-16 | Back leaves timer full screen only. A double tap on Reset no longer confirms. |
| UX-02, UX-12, row 14 | Before class leads with last time, shows the date once, does not repeat today's focus, and has one main button. |
| "Next time" | Visible in the quick log without "Add details". |
| UX-09, UX-10 | Standing is Attacking / Defending. Missing guards go to Open guard. Still poses are listed as Positions, with "Switch side" and no playback controls. |
| UX-11, row 15 | Progress hides sections with too little data and no longer has "What to work on". One hit or one catch is not listed as strong or weak. |
| UX-14 | "Logged" shows after saving (measured at 390 and 360). |
| UX-15 | Type, attire, duration and rounds come from the last class or open mat, with one line saying so. |
| UX-17, UX-19 | Study plan drops the empty stripe row and second "You". Journal no longer shows the backup reminder. |
| UX-21 | "Choose" for empty rows, gaps after two choices, no outline swatch. |
| UX-23, UX-25, row 22 | No words over the loading Home stage. Four gi colours in one row. |
| Row 13 | Tournament hides empty facts and the game plan section when none is linked. |
| Rulesets | Lists and pickers offer `VERIFIED_RULESETS`, each with its own `rulesetAccessedOn` date. Rows with no match length are left out. |

## Decisions to check

- The "Research notes" block on a ruleset page is removed: it held working notes ("not researched", "treat as UNVERIFIED").
- A ruleset that is not verified still opens from an older tournament or by its address, and keeps its "Unverified" warning.
- UX-18 was already fixed in `App.tsx`. The Home and Coach part of the UX-02 merge is not in these files.

## Needed outside these folders

- `app/useCoach.ts` does not yet pass `daysOff` into the coach, so BJ-05 does nothing.
- `ui/AthleteCustomizer.tsx` (BJ-19) and the other items listed in `fix-content.md`.

No logic change is needed for the screens above.

## Tested

Dev server on :5191, Playwright, 390x844, made-up data. QA-01 and QA-08 with two tabs; QA-02, QA-15, QA-16 and QA-03 (artifact mode) in the browser;
old tournaments on hidden and unknown rulesets open and save unchanged.

- `tsc -b` clean. `vitest` without `src/engine` and `src/demos`: 959 passed. With them: 14 failures there (other owner).
- Pass: `study-flow`, `training`, `qa-platform` (83/83), `player`, `compete/timer`, `compete/views`.
- `compete/flow`: 126/126 on one run; two other runs each failed one different count read just after a sheet closed.
- `qa-flow` 27/28: it expects the About page to say "not been professionally validated".
- `personas`: E (tournament first), H (status tags) and I (short first review) fail on coach and move-page behaviour outside these files.
- `uat` 11/14 in its summary: U06 fails when yesterday is already trained in its data; U07 needs the inside-Claude build.
- QA scripts updated for the new labels and the 300 ms setup tap guard; `compete/lib.mjs` now reads `BASE`.

Not tested: a real Android phone, a production build, offline use. `docs/testing-report.md` was not updated.
