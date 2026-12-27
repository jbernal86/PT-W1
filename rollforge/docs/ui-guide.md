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
| Primitives | `src/ui/kit.tsx`: `Belt`, `Seg`, `Stepper`, `Dots`, `Chip`, `Field`, `Meter`, `Pip`, `ReviewTag`, `Empty`, `Loader`, `ErrorNote`, `Sheet`, `Confirm`, `ToastHost`/`useToast`, `fmtDate`, `relDay`, `rankLabel` |
| Icons | `src/ui/icons.tsx` (`IPlus`, `IClose`, `IChevron`, `IBack`, `ITrash`, `IEdit`, `IUndo`, `IRedo`, `ITimer`, `IFlag`, `ITree`, … and the `Mark` logo). Add a new icon there in the same style if you need one (24 px grid, 1.75 stroke, square caps). |
| 3D | `src/ui/StageView.tsx`: `<StageView>` (bare viewport) and `<DemoPlayer demo={…} />` (full instructional player) |
| Router | `src/app/router.ts`: `useRoute()` → `{ path, parts, query }`, `nav('/x')`, `href('/x')` for `<a href>`, `back('/fallback')` |
| Data model | `src/data/types.ts` |
| Storage | `src/data/db.ts`: `db` (Dexie tables), `useLive(query, deps, initial)`, `uid()`, `localIso()`, `localDate()` |
| Techniques | `src/data/techniques/index.ts`: `TECHNIQUES`, `techniqueById`, `techniqueName`, `searchTechniques` |
| Animations | `src/demos/index.ts`: `ALL_DEMOS`, `demoById`, `demoForTechnique` |

## Layout skeleton for a screen

```tsx
<div className="page">            {/* add "wide" for desktop-heavy tools */}
  <header className="stack tight">
    <span className="label red">Section</span>
    <h1 className="display d-lg">Screen title</h1>
    <p className="muted">One sentence of orientation.</p>
  </header>
  <section className="stack">
    <div className="section-h"><h2>Block title</h2><a href={href('/somewhere')}>All</a></div>
    <div className="list">
      <a className="item" href={href('/x')}>
        <div className="grow"><div className="item-t">Title</div><div className="item-s">Secondary</div></div>
        <IChevron className="chev" size={18} />
      </a>
    </div>
  </section>
</div>
```

The app shell (top bar with the brand and the LOG button, bottom navigation HOME / LEARN / 3D LAB / TRAIN / PROGRESS)
is provided by `src/app/App.tsx`. A screen renders only its own content inside `.app-main`. Sub-screens show their own
back link at the top of the page: `<a className="linkish row" href={href('/parent')}><IBack size={16} />Parent</a>`.

## Common classes

`panel` (+ `raised`, `tick`, `cut`), `list` + `item`, `stat` + `num`, `btn` (+ `primary`, `ghost`, `quiet`, `sm`,
`block`, `danger`), `icon-btn`, `chip`/`chips` (+ `scroll`), `seg`, `tag` (+ `draft`, `ok`, `red`, `info`, `solid`),
`field` + `input`/`select`/`textarea`, `stepper`, `dots`, `meter`, `note` (+ `warn`, `red`), `empty`, `label`,
`display d-xl|d-lg|d-md|d-sm`, `num`, `muted`, `dim`, `small`, `tiny`, `cond`, `row` (+ `between`, `wrap`), `stack`
(+ `tight`, `loose`), `grid-2`, `grid-3`, `grid-auto`, `split`, `grow`, `rule`, `ticks`, `hr-label`, `prose`.

Charts are hand-written inline SVG with class `chart` (see the classes at the bottom of `app.css`); no chart library.

## Voice

Short, direct, coach-like. Sentence case in body text; uppercase only comes from the display/label styles. Say what
the thing is and what to do next. No exclamation marks, no hype, no gamification language (no "XP", "level up",
"streak freeze").
