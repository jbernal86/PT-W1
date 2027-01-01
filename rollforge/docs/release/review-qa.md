# QA break-it review (brief 4, 2027-01-01)

**Tested:** the running builds, `:4173` (built 08:18) and `:4175` (built 08:19, "inside Claude"). Playwright, Chromium, made-up data, WebGL off, AI coach replaced by a stub `window.claude.use('sample')`.

**Source moved while testing.** Uncommitted edits in `src/` are newer than both builds. Where an edit appears to address a finding it says so. None of those edits was run. Line numbers are from the working tree at 08:41.

Counts: 1 P0, 2 P1, 5 P2, 9 P3.

## P0

### QA-01 Game plan editor: a second tab silently erases saved nodes, and brings back deleted plans
- **Repro A:** Open `#/game/<id>` in tabs 1 and 2. Tab 1: Add node > Free text > "FROM TAB ONE" > Add. Wait 1.5 s. Tab 2: add "from tab two". Reload tab 1.
- **Observed:** stored nodes are `[Closed guard, Hip escape, from tab two]`. "FROM TAB ONE" is gone, with no warning.
- **Repro B:** Tab 2 has the plan open. Tab 1: My game > Actions > Delete > confirm. Tab 2: add a node.
- **Observed:** the deleted plan is back in storage.
- **Expected:** what sessions do: refuse the stale write and say it changed in another tab.
- **Where:** `src/screens/gameplan/Editor.tsx:135` (`db.gamePlans.put` of the whole in-memory plan).
- **Fix:** in the same transaction, read the row first. If it is missing or its `updatedAt` differs from the last one this editor wrote or loaded, do not put; reload or warn.
- P0 because saved data is lost. It needs the app open twice (for example installed app plus browser tab).

## P1

### QA-02 Back-filling from the calendar can save on the wrong day
- **Repro (clock 2027-01-01):** `#/progress` > LOG > type a note > close with X > tap Dec 29 > "I trained: log it" > Save.
- **Observed:** the date field reads 2027-01-01 and the session is saved on 2027-01-01. Only "This is what you had typed" is shown. Reverse also happens: a draft started from Dec 27 makes the next header LOG open dated Dec 27.
- **Expected:** the tapped day.
- **Where:** `src/app/useDraft.ts:11` (the draft overrides `initial`), `src/screens/QuickLog.tsx:95` (one key, `log:new`), `src/ui/Attendance.tsx:29`.
- **Fix:** when a date is passed, key the draft by it (`log:new:<day>`).

### QA-03 The inside-Claude build says nothing is ever sent
- **Repro (`:4175`):** open Settings > Coach and voice, Settings > Your data, Settings > About, and `#/progress/coach`.
- **Observed:** "Not connected. This version has none. Nothing is sent anywhere", "makes no network requests with your training data", "It is not sent anywhere", "There is no AI coach in ROLLFORGE". The Coach tab in the same build sends the log to Claude.
- **Expected:** true statements in both builds.
- **Status:** `Settings.tsx` is edited in the working tree. **`src/screens/Progress.tsx:150` is still unconditional.**
- **Fix:** branch that line on `IS_ARTIFACT`.

## P2

### QA-04 "Missed a day?" only offers today
- **Repro:** log a session today > Home > "Missed a day?".
- **Observed:** sheet "TODAY. You logged a session this day. LOG ANOTHER SESSION". No earlier day can be picked.
- **Status:** a `MissedDaySheet` is in the working tree. Not run.

### QA-05 Leaving Coach mid-answer loses the answer and leaves an orphan question
- **Repro (`:4175`, slow stub):** Coach me > go to Home > return.
- **Observed:** the question, no answer, no error, no retry, no "Coach me" button. The next request has two `user` turns in a row. Same whether or not the stub honours abort.
- **Status:** new `src/app/coachChat.ts` drops the trailing question. The answer is still lost.
- **Fix:** also put the question back in the box, or let the request finish and keep the answer.

### QA-06 A request that never resolves locks the Coach tab
- **Repro:** stub returns a promise that never settles > Coach me > wait 20 s.
- **Observed:** "Reading your log…", Ask and all chips disabled, no cancel, no timeout.
- **Status:** a Stop button is in the working tree (`Coach.tsx`). It only calls `abort()`, so a promise that ignores abort still hangs.
- **Fix:** race the request against the abort signal and a timeout.

### QA-07 "Erase everything" keeps the old coach conversation and re-sends it
- **Repro:** Coach: ask something containing "BANANA" > Settings > Your data > erase > set up again without reloading > Coach.
- **Observed:** old questions and replies are shown, and the next request includes "BANANA".
- **Status:** `forgetChat()` is now called from `forgetAllUndo` (`src/app/undo.ts:22`). Not run.

### QA-08 Two tabs editing one session: the refused tab's typing is lost, though the app says it was kept
- **Repro:** edit the same session in two tabs and type different notes. Save tab 1. Save tab 2 (correctly refused). Close tab 2's sheet.
- **Observed:** toast "Changes kept as a draft, not saved yet", but no draft exists in localStorage and reopening shows tab 1's text.
- **Where:** both tabs share the key `log:<id>`; tab 1's `d.done()` (`QuickLog.tsx:156`, `useDraft.ts:38`) removes it.
- **Fix:** on a stale refusal or close, write the draft again before showing that toast.

## P3

| ID | Repro | Observed vs expected | Where / fix |
|---|---|---|---|
| QA-09 | Home, last session more than 6 days old | "Thu, Dec 3 · Thu, Dec 3 · 120 min". Date once. | `Home.tsx:237`: `relDay` already returns the date there (`kit.tsx:448`). |
| QA-10 | Restore or seed a session dated 2027-03-15 | It is Home's "Last session" and counts in mat time, not in consistency. Editing its notes is refused until the date changes. | `Home.tsx:144`, `sessionForm.ts:48`. Skip future dates in "last"; flag them. |
| QA-11 | `#/progress` calendar on 1 January | Day numbers only, no month, so "1 2 3" appears twice. | `Attendance.tsx` grid: label month starts. |
| QA-12 | Android/browser Back on setup step 1 or later | Leaves the app instead of going back a step. The draft survives. | `Onboarding.tsx:80`: put steps in history. |
| QA-13 | 619-character name | Accepted; the Settings profile row fills the screen. | `Settings.tsx:95`, `Onboarding.tsx` name field: add `maxLength`. |
| QA-14 | 320x640, double-tap "Set up my profile" (150 ms apart) | The second tap selects 2 stripes on step 1. Not seen at 360x800 or 412x915. | Ignore taps for about 300 ms after a step change. |
| QA-15 | Running timer > Full screen > Back | Goes to Home. Expected: leave full screen only. | `Timer.tsx:74`: give full screen a history entry. |
| QA-16 | Running timer, double-tap Reset | The round is gone: the second tap confirms "Sure?". | `Timer.tsx:153`: ignore a confirm within about 500 ms. |
| QA-17 | `sample` returns empty text, or rejects with `null` (contrived) | Empty reply bubble, and the next request carries an empty assistant turn. `null` leaves the tab busy for good. | `Coach.tsx:78-80`: treat empty as an error; use `e?.code`. |

## Held up

- 32 unknown or malformed routes, including deleted ids: proper "not found" pages.
- Calendar and attendance over 900 days, 4 times of day, 9 time zones with DST and date-line cases: no errors. Year-boundary week counts were right.
- Day off then a session the same day counts as trained.
- Backup keeps days off through erase and restore. A file without `daysOff` restores on replace, undo and merge; an old schema-1 file restores.
- Double Save, LOG and delete confirm each acted once. Quiz double answer recorded one review.
- Reload and Back mid-sheet kept the draft, unicode and HTML included. Offline reload and 13 routes worked.
- A stale session save is refused. Erase in one tab sends the other to setup and leaves no rows.
- Coach: `rate_limited`, `not_granted`, truncated, 3,000-character reply, HTML shown as text. The brief held no name, academy or coach name.
- Empty match, 0-0 points win, seconds over 59 and tournament year 202 were refused. (Minor: match time takes 999 minutes, and "1e9" becomes 19.)
- No horizontal overflow or unreachable primary button at 320x640, 360x380 or 915x412 on the screens checked.
- 1,000 sessions + 300 days off, 4x CPU throttle, loaded machine: Home 0.23 s, Coach 0.17 to 0.32 s, Journal 0.46 s, Progress 0.72 s (longest task 263 ms). Coach brief 10,215 characters.

## Not tested

Real Android phone, real Claude `sample`, anything 3D (WebGL off: Lab, demo editor), dictation, game plan import, notes and collections, chat after restore-replace, and every uncommitted source change.
