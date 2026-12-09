# Parity

This is what remains before every applicable Base UI test has a complete React Native equivalent. Status as of December 9, 2026, on `trunk`, against upstream Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`.

## Summary

7,898 of 9,825 applicable upstream declarations have complete native equivalents (80.4%).

| Package            | Complete | Partial |
| ------------------ | -------: | ------: |
| `@rnbase-ui/react` |    7,730 |   1,920 |
| `@rnbase-ui/utils` |      168 |       7 |

Another 235 declarations are browser-only and 11 do not apply upstream. Neither group is counted.

A declaration is complete when its native test passes. If the behavior depends on the platform, it also needs evidence from an installed app, with a negative control that fails at the step that measures the behavior. The [native conformance guide](packages/dev/improve/rnbase-ui/testing/native-conformance/README.md) explains the mappings and keeps the canonical totals line. To recount, run `node ./__inventory.cjs` in that folder.

## Why rows remain partial

Each partial row records what is still open in its `remaining` text. The categories below sort those texts by keyword, so the counts are approximate.

| Reason                                  | Rows | Can it close?                                                                                                                                                     |
| --------------------------------------- | ---: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Class-name membership                   |  691 | No. The rows assert `classList.contains`. An installed Android app already verifies all 684 shared class-name registrations, but a native host has no class list. |
| CSS presentation                        |  295 | Mostly no. They cover CSS custom properties, keyframes, transitions and inline style strings. Some have a native counterpart in measured layout.                  |
| Installed or physical input evidence    |  255 | Yes. These pass in the renderer or the Android API 35 JVM suite but have no installed-device replay with a failing control.                                       |
| iPhone, VoiceOver or UIKit              |  165 | Yes, mostly. Android evidence exists, but the iPhone pass was not run or behaves differently.                                                                     |
| DOM events and focus internals          |  126 | Rarely. They assert `tabindex`, focus guards, `preventDefault`, iframes or SVG hit testing.                                                                       |
| HTML forms and hidden inputs            |   83 | No. They cover `FormData` serialization, a hidden `<input>` as the subject, and constraint validation messages.                                                   |
| Literal `data-*` or `aria-*` attributes |   55 | Some. Public part state and the Android Expand/Collapse action and `valid` flag already stand in for some attributes.                                             |
| Server rendering and hydration          |   32 | No.                                                                                                                                                               |
| ID relations                            |   20 | No. They assert `aria-activedescendant`, `aria-controls`, or `for` with `id`.                                                                                     |
| Other                                   |  198 | Often. Most mix a closable native part with an open physical-delivery or browser part.                                                                            |

## Partial rows by family

| Family                       | Complete | Partial | Class names | CSS | Device evidence | iPhone | DOM | Forms | Other |
| ---------------------------- | -------: | ------: | ----------: | --: | --------------: | -----: | --: | ----: | ----: |
| menu                         |      912 |     244 |         104 |  45 |              32 |     27 |  21 |     1 |    14 |
| combobox                     |      922 |     159 |          63 |   6 |              24 |     23 |   5 |     8 |    30 |
| select                       |      697 |     151 |          76 |  14 |              18 |     15 |   2 |     2 |    24 |
| utils                        |      370 |     150 |           4 |  14 |              54 |      5 |  18 |     1 |    54 |
| drawer                       |      166 |     133 |          12 |  34 |              16 |     19 |  18 |     0 |    34 |
| navigation-menu              |      218 |      89 |          41 |  31 |               4 |      1 |   0 |     0 |    12 |
| popover                      |      350 |      77 |          34 |  12 |              14 |      8 |   7 |     0 |     2 |
| toast                        |      302 |      77 |          34 |  15 |              14 |      6 |   4 |     0 |     4 |
| slider                       |      256 |      69 |          21 |   5 |              14 |      2 |   3 |     4 |    20 |
| scroll-area                  |      121 |      55 |          18 |  25 |               6 |      1 |   2 |     0 |     3 |
| dialog                       |      278 |      50 |          28 |   5 |               3 |      4 |   6 |     0 |     4 |
| checkbox                     |       83 |      48 |           6 |   4 |               0 |      0 |   1 |    23 |    14 |
| tooltip                      |      216 |      48 |          18 |  10 |               6 |      6 |   3 |     0 |     5 |
| toolbar                      |      100 |      46 |          20 |   0 |               7 |      8 |   7 |     0 |     4 |
| number-field                 |      532 |      45 |          25 |   0 |               5 |      7 |   1 |     4 |     3 |
| tabs                         |      173 |      42 |          17 |  17 |               3 |      1 |   2 |     0 |     2 |
| preview-card                 |      179 |      40 |          21 |  10 |               0 |      6 |   1 |     0 |     2 |
| switch                       |       56 |      37 |           6 |   0 |               1 |      0 |   1 |    19 |    10 |
| field                        |      207 |      35 |          18 |   2 |               1 |      3 |   0 |     5 |     6 |
| radio-group                  |       73 |      28 |           3 |   9 |               1 |      3 |   2 |     3 |     7 |
| collapsible                  |       67 |      27 |          11 |  12 |               0 |      2 |   1 |     0 |     1 |
| otp-field                    |      152 |      27 |           6 |   0 |               8 |      2 |   2 |     2 |     7 |
| accordion                    |       97 |      25 |          17 |   3 |               0 |      2 |   2 |     0 |     1 |
| internals/use-button         |        6 |      24 |           0 |   0 |              10 |      0 |   0 |     0 |    14 |
| avatar                       |       57 |      23 |           9 |   5 |               2 |      4 |   0 |     0 |     3 |
| meter                        |       75 |      17 |          15 |   0 |               0 |      0 |   0 |     0 |     2 |
| progress                     |       75 |      17 |          15 |   0 |               0 |      0 |   0 |     0 |     2 |
| radio                        |       30 |      15 |           6 |   3 |               0 |      0 |   2 |     3 |     1 |
| checkbox-group               |       87 |      14 |           3 |   0 |               0 |      2 |   0 |     3 |     6 |
| internals                    |       16 |      12 |           0 |   8 |               1 |      1 |   0 |     0 |     2 |
| button                       |       11 |      11 |           3 |   1 |               3 |      0 |   1 |     0 |     3 |
| internals/composite          |       74 |      11 |           0 |   1 |               3 |      0 |   4 |     0 |     3 |
| autocomplete                 |       97 |      10 |           0 |   0 |               2 |      3 |   0 |     5 |     0 |
| fieldset                     |       31 |       8 |           6 |   0 |               0 |      0 |   0 |     0 |     2 |
| toggle-group                 |       29 |       7 |           3 |   0 |               0 |      1 |   3 |     0 |     0 |
| alert-dialog                 |       52 |       7 |           0 |   4 |               1 |      1 |   1 |     0 |     0 |
| internals/labelable-provider |        1 |       6 |           0 |   0 |               0 |      0 |   3 |     0 |     3 |
| context-menu                 |       36 |       5 |           3 |   0 |               1 |      0 |   1 |     0 |     0 |
| form                         |       42 |       5 |           3 |   0 |               0 |      1 |   1 |     0 |     0 |
| internals/useRenderElement   |       28 |       5 |           5 |   0 |               0 |      0 |   0 |     0 |     0 |
| menubar                      |       50 |       5 |           3 |   0 |               1 |      0 |   1 |     0 |     0 |
| toggle                       |       26 |       5 |           5 |   0 |               0 |      0 |   0 |     0 |     0 |
| filter-dropdown              |       29 |       4 |           3 |   0 |               0 |      1 |   0 |     0 |     0 |
| separator                    |       11 |       4 |           3 |   0 |               0 |      0 |   0 |     0 |     1 |
| input                        |       10 |       3 |           3 |   0 |               0 |      0 |   0 |     0 |     0 |

"Other" here also includes the attribute, server rendering and ID relation rows.

## Unmerged work on remote branches

Four lane branches on `origin` hold work that has not been reviewed or merged into `trunk`. Together they would complete 32 more rows. Earlier output from the same workers included controls that could not fail, so review each branch before merging. For every row, confirm that each fix has a test that fails without it, and that each installed control fails at the step that measures the row.

| Branch                           | Rows | Contents                                                                                                                                                                             |
| -------------------------------- | ---: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `leonsilicon/rn-sonnet-drawer`   |   22 | Bounds the Drawer keyboard-geometry test loop, then adds ScrollAreaScrollbar 856, nine Toast rows, five PreviewCard lifecycle rows and seven floating utils rows.                    |
| `leonsilicon/rn-sonnet-combobox` |    7 | Adds disabled radio tab stops, Field focus recovery and descriptions, NumberFieldRoot 1474 (sideways wheel) and NavigationMenuRoot 2474 (Tab from a lone trigger).                   |
| `leonsilicon/rn-sonnet-menu`     |    2 | Fixes modal Popover keyboard focus and filterable Menu.List `ref.focus()`, then adds a work-in-progress Popover and Toolbar harness. The branch needs a rebase onto `trunk`.         |
| `leonsilicon/rn-sonnet-select`   |    1 | Keeps Slider thumb Tab order by raising the last used thumb with elevation (SliderThumb 666), fixes the Select viewport margin control, then adds a work-in-progress Slider harness. |

## Known faults in the port

- **Menu hover gap.** A hover-opened Menu closes when the pointer rests in the gap to its popup for more than 500 ms. Upstream's safe polygon keeps it open, but over empty space React Native delivers no pointer moves to measure.
- **Modal Popover from the keyboard.** A modal Popover opened from the keyboard can leave focus on a view behind it, so Escape cannot close it. Escape from a modal Popover could return focus to the page's first view. A fix is on `leonsilicon/rn-sonnet-menu`, unreviewed.
- **Filterable Menu.List focus.** `ref.focus()` on a filterable Menu.List or its items does nothing on installed Android. A fix is on `leonsilicon/rn-sonnet-menu`, unreviewed.
- **Overlapping Slider thumbs.** Focusing one of two overlapping range thumbs raises its `zIndex`. Fabric then reorders the native views, and Tab skips the other thumb. Changing `zIndex` on a focused thumb can also drop its focus. A fix is on `leonsilicon/rn-sonnet-select`, unreviewed.
- **Field.Label `htmlFor`.** Field.Label ignores `htmlFor` outside Field.Root. CheckboxRoot 1750 and 1763, SwitchRoot 139 and 152, and RadioRoot 94 and 109 stay partial.
- **Select alignment.** With `alignItemWithTrigger`, an authored `min-height` is not read; the fallback threshold is fixed at 100 points. A full-height popup is moved to fit where the web shrinks it. SelectPopup 1711's bottom pin is not reproduced.
- **RadioGroup modified arrows.** Android declares no bindings for arrows pressed with Meta, Ctrl or Alt, so RadioGroup 819 stays partial.
- **Android popup focus after removal.** The Java fix for popup focus moved by a closing popup's removal has a JVM test but no installed-device control.

## Gaps in evidence

- **iPhone.** Most rows closed since December 7 rest on Android evidence alone. iOS 27.2 gives stock Views no keyboard focus without a flag, and an iPhone has no hovering mouse, so many keyboard and hover rows have no iPhone pass.
- **VoiceOver.** Screen-reader rows rest on TalkBack. VoiceOver was not run for the Combobox dismiss order.
- **Utils.** `@rnbase-ui/utils` has 7 partial declarations, unchanged since December 7.

## Release gate at 0.2.0

0.2.0 was published on December 9 without a clean `vp run ready`. The last full run passed every native, integration, jsdom and Chromium lane. Two checks failed:

- **Firefox conformance audit.** Firefox focus and animation-timing tests fail in a set that shifts from run to run, in both the generated and the original lanes. Eight failed with three workers in the gate run and seven in a lone rerun. With one worker, two animation-timing tests failed. Run the Firefox lanes as the [web testing guide](packages/dev/improve/rnbase-ui/testing/web/README.md) shows, with `CI=true CIRCLECI=true RNBASE_UI_WEB_WORKERS=1`, and confirm they pass.
- **Version matrix.** The docs fixture could not install `@rnbase-ui/utils`, and the packed utils project's module check watched only `@rnbase-ui/react`. Both are fixed, and the utils lane passes on its own. The full matrix has not been rerun since.

## Resuming the work

- **Lanes.** Work was split into lanes by component family. Each lane had its own `rn-sonnet-<lane>` worktree, emulator port, iPhone simulator and Metro port. Lanes committed on their own branches; a coordinator reviewed each batch, merged it into `trunk`, updated the totals line in the native conformance guide, and pushed.
- **Before pushing a merge that is not a fast-forward,** run `vp run build:rn`, then `vp run test:rn:native-conformance`.
- **Evidence rules:**
  - Android-only evidence closes a row unless the iPhone is known to behave wrongly.
  - Hover and idle-pointer rows may use a test app with `dispatchPointerEvents`.
  - Screen-reader rows may rest on TalkBack.
  - `aria-expanded` maps to the Android Expand/Collapse action, `aria-invalid` to Field `valid`, and `data-*` to public part state.
  - Scroll-lock rows may rest on a measured page offset that stays put on Android and iPhone, with a failing control that removes the lock.
- **Harness pitfalls:**
  - After copying a scratch app, delete `android/build/generated/autolinking`, `android/app/build` and `android/.gradle`.
  - Restart Metro with `--reset-cache` after swapping a packed tarball.
  - Use the mouse injector rather than `adb input mouse tap`, which sends button -1.
  - Start emulators detached.
