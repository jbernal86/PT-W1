# ROLLFORGE UI guide (for anyone building a screen)

Design language: **Forge Line**. Matte obsidian surfaces, hairline borders, squared 2 px corners, one accent
(electric red `--red`), heavy condensed uppercase display type. It should feel machined and athletic, not like a SaaS
dashboard.

## Hard rules

- No emoji anywhere. No gradients as decoration. No drop shadows. No rounded "pill" cards (radius is `--r-1` 2 px).
- Red is the only accent and is used sparingly: the primary action, the active marker, the current step. Never red text
  blocks. Belt colours (`--belt-*`) are used only to mean a belt.
- Mobile first: design at 390 x 844 first, then make it use the space at 1280 x 800 (`.split`, `.grid-auto`, `.page.wide`).
  Touch targets are at least 44 px. No horizontal page scrolling.
- Every screen has loading, empty and error states (`<Loader>`, `<Empty>`, `<ErrorNote>`).
- Honesty labels are part of the design: content not checked by a qualified instructor shows the `Draft` tag
  (`<ReviewTag status="draft" />`); numbers show their sample size; nothing ever says or implies the app awards a belt.
- Accessibility: real `<button>`/`<a>` elements, `aria-pressed` for toggles, `aria-label` on icon buttons, visible focus
  (already styled), text contrast at least 4.5:1 (use `--text`, `--text-2`, `--text-3` only on `--ob-*` surfaces).
- Respect reduced motion (handled globally in CSS — do not add JS-driven decorative animation).

## Files

| What | Where |
| --- | --- |
| Tokens + every CSS class | `src/styles/app.css` (read it — it is the source of truth) |
| Fonts | `import '../styles/fonts'` once per entry point |
| Primitives | `src/ui/kit.tsx`: `Belt`, `Seg`, `Stepper`, `Dots`, `Chip`, `Field`, `Meter`, `Pip`, `ReviewTag`, `Empty`, `Loader`, `ErrorNote`, `Sheet`, `Confirm`, `ToastHost`/`useToast`, `PageHeader`, `Section`, `Collapsible`, `ActionBar`, `PageSkeleton`, `useMedia`, `fmtDate`, `relDay`, `rankLabel`. Flow pieces (`Notice`, `StepDots`, `AthletePreview`) are in `src/ui/flows/parts.tsx` with styles in `src/styles/flows.css` |
| Icons | `src/ui/icons.tsx` (`IPlus`, `IClose`, `IChevron`, `IBack`, `ITrash`, `IEdit`, `IUndo`, `IRedo`, `ITimer`, `IFlag`, `ITree`, … and the `Mark` logo). Add a new icon there in the same style if you need one (24 px grid, 1.75 stroke, square caps). |
| 3D | `src/ui/StageView.tsx`: `<StageView>` (bare viewport) and `<DemoPlayer demo={…} />` (full instructional player) |
| Router | `src/app/router.ts`: `useRoute()` → `{ path, parts, query }`, `nav('/x')`, `href('/x')` for `<a href>`, `back('/fallback')` |
| Data model | `src/data/types.ts` |
| Storage | `src/data/db.ts`: `db` (Dexie tables), `useLive(query, deps, initial)`, `uid()`, `localIso()`, `localDate()` |
| Techniques | `src/data/techniques/index.ts`: `TECHNIQUES`, `techniqueById`, `techniqueName`, `searchTechniques` |
| Animations | `src/demos/index.ts`: `ALL_DEMOS`, `demoById`, `demoForTechnique` |

## Layout skeleton for a screen

```tsx
<div className="page">            {/* add "wide" for desktop-heavy tools, "has-actionbar" with an ActionBar */}
  <PageHeader
    title="Screen title"
    sub="One short line of orientation."        {/* truncates to one line on phones: keep it short */}
    back={{ label: 'Parent', to: href('/parent') }}
    actions={<a className="btn sm" href={href('/x')}>Action</a>}
  />
  <Section title="Block title" action={<a href={href('/somewhere')}>All</a>}>
    <div className="list">
      <a className="item" href={href('/x')}>
        <div className="grow"><div className="item-t">Title</div><div className="item-s">Secondary</div></div>
        <IChevron className="chev" size={18} />
      </a>
    </div>
  </Section>
  <ActionBar>{/* one primary action that must stay reachable */}</ActionBar>
</div>
```

The app shell (top bar with the brand and the LOG button, bottom navigation HOME / MOVES / COACH / JOURNAL / PROGRESS)
is provided by `src/app/App.tsx`. A screen renders only its own content inside `.app-main`.

Phone first (390 x 800 usable is the reference; check 360 x 640 too):

- One compact header per screen (`PageHeader`). No eyebrow above a title when a back link already says where you are.
- Red means act, you, or alert. Labels, ticks, tags and notes are neutral.
- Technique names are shown with `sentenceCase` / `withShownNames` (`src/ui/names.ts`, `shownNames.ts`). Stored names, ids and search do not change.
- Study plan numbers come from `studyCount` (`src/logic/studyPlan.ts`), never from a second formula.
- One filled red primary action per screen. The top-bar LOG button is outlined so it never competes with it.
- Hierarchy comes from surface steps and spacing. Panels have no border by default (`.panel.outline` brings it back);
  lists are flat with hairlines (`.list.boxed` brings the box back).
- Filters cost one row: `.chips.scroll` with a Filters chip that opens a sheet and shows the active count.
- Long content goes in `Collapsible` sections with the useful ones open by default.
- An action the user must always reach goes in `ActionBar` (sticky above the nav). Multi-step flows use the full-height
  flow layout in `src/styles/flows.css` (`fl-` classes) with a fixed Back / Continue bar.
- Toasts dock in a strip above the nav and never cover content. They are announced through an `aria-live` region. A
  strip that already shows the same words (`data-says`, as the line after logging does) is not given a toast on top.
- The 3D player must fit between the top bar and the nav without scrolling (`<DemoPlayer fit />`). On a laptop the
  screen's title goes in `above`, so title, scene and controls share one window height at 768 and at 650 pixels alike.
- Today's focus is the first thing on Home; on a phone the athlete and the week come after it.

## Watching a technique (the player)

The athletes are the screen; everything else waits to be asked for.

- A phone opens the 3D Lab on its list of demonstrations; nothing plays until one is chosen.
- A phone on a demonstration or a technique page is in the study layout (`useImmersive`): no top bar, no tab bar, a compact
  `PageHeader` with Back, the name, the star and the options. Leaving the screen brings the tabs back. A wide screen keeps
  the usual shell.
- On the scene: who is who, the draft label, the camera button and, where it gains room, full screen (not offered on a
  phone held upright). A technique page in the study layout adds "Steps & safety", because a swipe on the scene turns
  the camera and does not scroll. Nothing else unless it is asked for.
- Each name has a key to the athlete it means: what that athlete is wearing (jacket or top, belt, trousers; skin as
  well when both are dressed alike), or in the technical and anatomy views the athlete's own colour.
- Under it: step number and title (opens the step list), the cue, the scrubber with frame steps, then Previous, Play,
  Next, speed and Loop. The frame, step and loop buttons carry those words, since their icons alone look alike.
- Camera views lie over the cue and timeline in a grid, so the athletes stay whole and every choice shows at once (a
  phone on its side shows them over the scene). Speed opens over the foot of the scene. Mirror, overlays, see-through, replay and the room
  are in the "Player options" sheet. A new player control goes there unless it is used on every visit.
- Framing is worked out per step (`src/engine/viewFraming.ts`). A view the user drags stays put until they choose a
  view, reset, or double-tap. Camera glides are cut for people who ask for less motion, and "Auto camera" stops the
  camera following the steps.
- What a step is about is marked with an outline in a colour neither athlete wears (`attentionColor`), never by painting
  the limb. These marking colours belong to the 3D scene only; the interface keeps its one accent.

## Game plans on a narrow screen

Under 960 pixels a plan opens as an outline: the same nodes and connections written top to bottom, each node once, with
the connection that leads to it named above it. "Map" shows the diagram and "List" returns; the choice is kept. A wide
screen shows the map.

The pose and technique editor is a developer tool: Settings is the way in.

## Common classes

`panel` (+ `raised`, `tick`, `cut`), `list` + `item`, `stat` + `num`, `btn` (+ `primary`, `ghost`, `quiet`, `sm`,
`block`, `danger`), `icon-btn`, `chip`/`chips` (+ `scroll`), `seg`, `tag` (+ `draft`, `ok`, `red`, `info`, `solid`),
`field` + `input`/`select`/`textarea`, `stepper`, `dots`, `meter`, `note` (+ `warn`, `red`), `empty`, `label`,
`display d-xl|d-lg|d-md|d-sm`, `num`, `muted`, `dim`, `small`, `tiny`, `cond`, `row` (+ `between`, `wrap`), `stack`
(+ `tight`, `loose`), `grid-2`, `grid-3`, `grid-auto`, `split`, `grow`, `rule`, `ticks`, `hr-label`, `prose`,
`ph*` (page header), `folds`/`fold*` (collapsibles), `actionbar`, `group-h` (sticky group label), `rail`/`rail-card`,
`tiles`/`tile`, `radio-chip`, `toast-dock`, `skel-page`.

Charts are hand-written inline SVG with class `chart` (see the classes at the bottom of `app.css`); no chart library.

## Forms and saving

| Need | Use | Why |
|---|---|---|
| Any write | `useSave()` in `ui/kit.tsx` | Says "saved" only after it is, and shows a lasting error when it is not |
| A form with typing in it | `useDraftState(key, initial)` + `<DraftNote>` | Typing survives a closed tab, an update and a crash |
| Saving an edited row | `putIfUnchanged(table, next, opened)` | An old tab cannot overwrite a newer edit or bring back a deleted row |
| Changing part of a row | a function in `data/actions.ts` that reads and writes in one transaction | Two quick taps must both survive |
| A sheet with a draft of its own | `<Sheet keepsTyping>` | Otherwise a tap outside asks before it throws typing away |
| A typed date | `dateProblem(value, what)` | Catches 31 February and the year 0026 |
| A way back | `<a data-back>` or `back()` | Goes back in history, so Android Back does not loop |
| Restoring a backup | `<RestoreBackup>` | Shows a preview first and offers undo |
| Deleting something the user made | a function in `data/remove.ts`, then `offerUndo(place, …)`, and `<UndoNote place>` on the list | One transaction takes out everything that belongs to it, and Undo (10 minutes) puts back exactly that |
| Back on a screen that no tab owns (timer, competition, game plans, settings) | `useState(() => cameFrom(path, fallback))` | Back goes where the user came from, and says so |
| A date inside a rule text | `readableDates(text)` | One date format on screen; addresses and titles stay as published |
| Any technique search or picker | `searchTechniques` (ranked by `searchRank`) | Exact name first, everywhere |

## Voice

American spelling (a test checks the data). Goal names in stored profiles keep the old spelling; show them with `goalLabel`.

Short, direct, coach-like. Sentence case in body text; uppercase only comes from the display/label styles. Say what
the thing is and what to do next. No exclamation marks, no hype, no gamification language (no "XP", "level up",
"streak freeze").
