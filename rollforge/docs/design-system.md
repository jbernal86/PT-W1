# ROLLFORGE design system: Forge Line

Source of truth: `src/styles/app.css` (tokens and classes), `src/ui/kit.tsx` (components), `src/ui/icons.tsx` (icons and logo).
Working rules for anyone adding a screen: `docs/ui-guide.md`.

## 1. How the direction was chosen

Three concepts were drawn on the same two screens (a 3D technique step and the home dashboard) and scored against the brief.
The board is `docs/design/concepts.html` (rendered copy: `docs/design/concepts.png`).

| Concept | Idea | Score (of 40) | Outcome |
|---|---|---|---|
| A. Forge Line | Machined instrument: obsidian, hairlines, one red accent, tick ruler | 39 | Selected |
| B. Sumi | Ink on washi paper, serif type, hanko seal | 25 | Rejected: a light ground flattens the 3D and reads "book" |
| C. Arena HUD | Tournament broadcast: skewed italics, red v blue, glow | 19 | Rejected: reads as esports/gamification, competes with belt colours |

Carried over from the rejected concepts: Sumi's restraint and seal (the cut-corner mark, generous spacing, a single accent) and
Arena HUD's very large condensed numerals, used only on the round timer and scoring simulator.

## 2. Principles

1. **The athletes are the brightest thing on screen.** Chrome is matte and dark so the 3D carries the page.
2. **One accent.** Electric red means "act" or "you". Nothing else is red. Status colours appear only on status.
3. **Hairlines, not shadows.** Depth comes from surface steps and 1 px lines. No drop shadows, no glow, no gradients on controls.
4. **Squared and cut.** 2 px corners. The primary action and the logo have one 10 px cut corner. No pills, no large radii.
5. **Belt colours carry meaning.** They appear only on belts and belt-related marks, never as decoration.
6. **Measured.** The tick ruler (a row of 1 px marks) is the motif for time and progress: scrubber, meters, loaders.
7. **Honest.** Screens carry no draft or work-in-progress notes: what is not good enough to show is left out. Every statistic shows its sample size. Empty states say what to do next.

## 3. Tokens

### Colour
| Token | Value | Use |
|---|---|---|
| `--ob-0` | `#07080a` | App background, 3D viewport |
| `--ob-1` | `#0c0d10` | Bars, sheets |
| `--ob-2` | `#121418` | Panels, inputs |
| `--ob-3` | `#1a1d22` | Raised / selected rows |
| `--ob-4` | `#24282f` | Tracks, empty meter |
| `--line`, `--line-2` | `#262a31`, `#363b44` | Hairlines and dividers only |
| `--line-ctl` | `#6b7280` | The border that tells you something is a control (3:1 or better on every surface) |
| `--st-*` | see `app.css` | Study states. One set, used by the pips, the bars and the charts |
| `--ti-1..3` | `#7f858e`, `#aab0b8`, `#d5d8dd` | Brushed titanium: icons, chart marks |
| `--text`, `--text-2`, `--text-3` | `#f3f4f5`, `#b3b8c0`, `#868c96` | Primary, secondary, tertiary text |
| `--red` | `#ff2a3c` | Accent on dark: marks, active indicators, large numerals, charts |
| `--red-hi` | `#ff5564` | Red text on dark surfaces |
| `--red-fill` | `#e61c30` | Filled controls carrying white text |
| `--red-lo` | `#c4162a` | Pressed / hover fill |
| `--ok`, `--warn`, `--info` | `#3ccf91`, `#f0b23a`, `#6aaeff` | Status only (verified, draft/unverified, official) |
| `--belt-*` | white `#ecebe6`, blue `#2a63e0`, purple `#7d42d6`, brown `#7a4a2a`, black `#17181b`, grey, yellow, orange, green; bar `#d91a2c` | Belts only |

### Contrast (WCAG 2.x, computed by `npm run check:contrast`)
| Pair | Ratio | Requirement |
|---|---|---|
| `--text` on `--ob-0` / `--ob-2` / `--ob-3` | 18.19 / 16.74 / 15.34 | AAA |
| `--text-2` on `--ob-0` / `--ob-2` / `--ob-3` | 10.05 / 9.25 / 8.48 | AAA |
| `--text-3` on `--ob-0` / `--ob-2` / `--ob-3` | 5.92 / 5.45 / 4.99 | AA |
| White on `--red-fill` | 4.59 | AA |
| `--red-hi` on `--ob-0` / `--ob-2` | 6.43 / 5.91 | AA |
| `--red` on `--ob-0` (graphics, large numerals) | 5.39 | AA |
| `--ok` / `--warn` / `--info` on `--ob-2` | 9.24 / 9.78 / 8.00 | AAA |

White on `--red` itself is 3.72:1, which is why filled buttons use `--red-fill`.

### Type
| Role | Family | Use |
|---|---|---|
| Display | Big Shoulders Display 700/800/900, uppercase | Screen titles, section heads, numerals (`.display`, `.num`) |
| Label | Barlow Condensed 500/600/700, uppercase, tracked 0.1–0.16em | Buttons, tabs, tags, field labels (`.label`, `.cond`) |
| Body | Barlow 400/500/600 | Everything you read; 16 px base, 1.5 line height |

Sizes: `.d-xl` clamp to 64 px, `.d-lg` 34–40 px, `.d-md` 24–26 px; body 16; `.small` 14; `.tiny` 12.5. Nothing below 12 px.
Sizes are written in `rem`, so the browser's own font size setting works. `@media (max-width: 19rem)` is a phone with enlarged text.
Fonts are self-hosted from `@fontsource` (latin subsets) so they work offline.

### Geometry and motion
Corners `--r-1` 2 px. Cut corner `--cut` 10 px. Spacing scale 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48.
Bottom nav 64 px, top bar 52 px, minimum tap target 44 px, chips and small buttons included. Primary buttons are at most 360 px wide from 960 px.
Motion: 120 ms for state, 220 ms for sheets, ease `cubic-bezier(.2,.7,.2,1)`. `prefers-reduced-motion` and the in-app
Reduced setting remove interface transitions and idle camera movement; technique playback still runs on demand.

## 4. Logo and app icon

The mark (`Mark` in `src/ui/icons.tsx`, `public/favicon.svg`) is a red square with one cut corner holding a knotted belt drawn as
negative space, with a single red rank-bar stripe on the belt tail. It works as a hanko-style seal at 16 px and as the app icon.
Wordmark: `ROLL` in white and `FORGE` in red, Big Shoulders Display 900.
App icons in `public/icons/`: 192 and 512 px, a maskable 512 px with safe-zone padding, and a 180 px touch icon. All are generated
from the same vector; nothing is traced or borrowed.

Icons: 49 original 24 px line icons, 1.75 px stroke, square caps, drawn in code. No icon library, no emoji anywhere in the interface.

## 5. Components (`src/ui/kit.tsx` + classes)

| Component | Class / export | Notes |
|---|---|---|
| App frame | `.app`, `.topbar`, `.nav`, `.app-main`, `.page` | Bottom nav on phones (60 px, 48 px targets; active tab = white label on a raised cell with a red tick, inactive = grey, no permanently red icon); left rail from 960 px. LOG is always in the top bar, outlined |
| Page structure | `PageHeader`, `Section`, `Collapsible`, `ActionBar`, `PageSkeleton` | Compact one-line header on phones; sticky action bar above the nav; skeleton page while a lazy screen loads |
| Panel | `.panel`, `.panel.tick`, `.panel.cut`, `.panel.raised`, `.panel.outline`, `.panel.flat` | A surface step with no border by default; `outline` adds the hairline; `tick` adds the red index mark; `cut` adds the cut corner |
| Buttons | `.btn`, `.primary`, `.ghost`, `.quiet`, `.danger`, `.sm`, `.block`; `.icon-btn` | One primary per view |
| Selection | `Seg`, `Chip`, `Stepper`, `Dots`, `.swatches` | Selected = white fill with dark text (18:1), never colour alone |
| Fields | `Field`, `.input`, `.select`, `.textarea`, `.search` | Labels always visible above the control |
| Lists | `.list`, `.list.boxed`, `.item`, `.item-t`, `.item-s`, `.group-h`, `.rail` | Flat rows with hairlines and a chevron when they navigate; sticky group labels; horizontal rail for featured items |
| Status | `.tag` (`draft`, `ok`, `red`, `info`, `solid`), `Pip`, `ReviewTag` | Proficiency pips differ by fill shape as well as tone |
| Rank | `Belt`, `rankLabel` | Belt bar with rank bar and stripes; youth two-tone belts |
| Data | `.stat`, `Meter`, `.chart` (inline SVG) | Each chart has a text alternative in `aria-label` and prints its `n` |
| Overlays | `Sheet`, `Confirm`, `ToastHost`, `ToastSlot` | Sheets rise from the bottom on phones, centre from 720 px, and trap focus. Toasts dock above the nav and are announced with `aria-live` |
| States | `Loader`, `.skel`, `Empty`, `ErrorNote`, `.note` | See below |
| 3D | `StageView`, `DemoPlayer` (`src/ui/StageView.tsx`) | Viewport, scrubber by steps, transport, camera and view panels |

### Loading, empty and error states
- **Loading:** `Loader` is a tick ruler with a travelling red mark and a label. The 3D viewport shows it while athletes are built.
- **Empty:** `Empty` gives a title, one sentence on what the area is for, and the action that fills it. No illustrations.
- **Error:** `ErrorNote` states what failed and what is unaffected. A screen-level error boundary keeps the nav usable.
- **No WebGL:** the viewport explains that 3D is unavailable and that written records still work.
- **No animation for a technique:** a dashed panel says so plainly. A placeholder animation is never shown.

## 5a. The 3D scene

- **Rooms.** Six, drawn in code (`src/engine/environments.ts`): Dark Academy, Competition Mat, Charcoal Mat, Traditional
  Dojo, Instructional Studio, Day Academy. Thin mat seams, light that falls off from the middle, round walls so every
  camera side sees the same room, and nothing behind the athletes that competes with them. The stored ids are the old
  ones (`washitsu` is the dojo, `contrast` the studio).
- **Athletes keep their colors.** Attention is an outline with a dark edge: yellow, or cyan or green when a kit is close
  to yellow. Grip rings are white.

## 6. Accessibility

- Contrast as tabled above; checked by script.
- Every icon-only control has an `aria-label`; toggles expose `aria-pressed`; radios and tabs use the matching roles.
- Visible focus ring (2 px white) on every interactive element; drawn inside where a parent would cut it off.
- Skip link, a page title per screen, and focus on the new screen's heading after a change of screen (not when a sheet is open).
- Rows of tabs or choices are one Tab stop; arrow keys move inside them (`arrowKeys` in `kit.tsx`). Where choosing writes data, arrows only move.
- State is never carried by colour alone: selection inverts fill, pips change shape, tags carry text.
- Text alternatives on charts; the 3D step card is an `aria-live` region so each step's cue is announced.
- Keyboard: Space play/pause, arrows frame-step, `[` `]` previous/next step, `M` mirror, `R` loop the step, while focus is in the player or, on a screen of its own, while nothing else has focus. In the library on a laptop the keys belong to the list until the player is clicked. `L` opens the log on every screen.
- Respects `prefers-reduced-motion`, plus an in-app Reduced motion setting.
- Not yet done: a full screen-reader pass on a real device, and a keyboard-only alternative to dragging in the game tree and pose editor.

## 7. Voice

Plain, direct, second person. Sentence case in body copy, uppercase only through the display and label styles.
Say what is true: "n = 6", "Nothing logged yet". Never "Draft", "coming soon" or "not yet". No exclamation marks, no hype, no emoji,
no streak guilt, no XP, levels or badges. American spelling (defense, color, organizer); `src/data/spelling.test.ts` checks the data and the screens. The youth belt keeps the federation's name, Grey.
