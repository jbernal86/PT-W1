# Content and coaching-logic fixes, 1 January 2027

Nothing was marked instructor-reviewed. No technique record was hidden or removed.

## Done
- **BJ-01 to BJ-18** applied. BJ-19 is UI (below).
- **Rulesets:** SJJIF is now verified against its 2026 rulebook (June version). NAGA gi, NAGA no-gi and EBI stay
  unverified. Screens list `VERIFIED_RULESETS`; `rulesetAccessedOn(r)` gives each one's check date.
- **Sources:** all 96 records now list at least one public source. Small corrections where a source disagreed.
- **Wording:** draft / unreviewed notes removed from data and logic. Origin labels and safety cues kept.
- **Coach:** one short sentence per reason (goal and youth notes moved to `evidence`); no follow-ups above the belt;
  a hurt or sick mark (today or 7 days back) replaces training cards with "Get it checked before you train".
- **Today's focus:** never an app chore; "next time" and "struggled with" come before a due review.
- **Quiz** no longer asks a question that names its answer. **Search:** `splitByName()` separates mentions.
- **EN-06:** the newest three safety copies are kept (`safetyCopies()`, `undoRestore(at)`).
- **EN-13:** removed `useReviews`, `profileOf`, `nodeBox`, `boxesOverlap`, `buildCoachContext` and its tests.

## Not done
- NAGA's current rules pages return 403; ebiofficial.com redirects to a third-party blog.
- Four of the newly sourced records rest on sources that cover only part of the text: `forward-roll`,
  `armbar-defense-stack`, `knee-shield-half-guard`, `snap-down`. An instructor should look at these first.
- No qualified instructor has reviewed any record.

## Needed outside these folders
- `app/useCoach.ts`: load `db.daysOff` and pass `daysOff` into `CoachInput`. **BJ-05 does nothing until then.**
- `compete/shared.tsx`, `compete/Rules.tsx`: `rulesetAccessedOn(r)` instead of `RULES_ACCESSED_ON`.
- `TechniqueDetail.tsx`: do not render an empty `compare.note`; hide unverified ruleset rows; use no status tags.
- `screens/Coach.tsx` list shows only `why`: show `evidence` too, or youth users lose the youth note there.
- `study/BeforeClass.tsx`: do not repeat "Struggled with" when it is already today's focus.
- Settings: list the three copies. Search results: head `mentions` with "Also mentions".
- BJ-19 `ui/AthleteCustomizer.tsx` `rankToLook`: degrees 7 to 10 show a black belt; striped youth belts a plain colour.
- Unused, not mine: `renamePlan`, `MANNEQUIN_TONES`.

## Tests
`npx tsc -b` clean. `npx vitest run`, last run: 1079 passed, 15 failed of 1094 (the run before: 14 failed). All are in
`src/demos` and `src/engine`; `engine/motion.test.ts` passes 8 of 8 when run alone, so part of this depends on load.
`npm run check:curriculum`: no problems. No build and no browser run.
