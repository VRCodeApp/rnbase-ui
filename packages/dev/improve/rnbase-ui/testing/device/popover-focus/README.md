# Installed Popover focus replay

Replays pinned Popover focus declarations, and one PreviewCard declaration, on an installed Android Fabric app and checks where
Android reports input focus.

- `App.jsx.template` is the app. Each scene mounts after a first tap, which puts the window in
  touch mode so Android focuses nothing on its own when the scene appears.
- `cases.py` lists the key and contact steps for each declaration. Keys come from `adb shell input`,
  contacts from the injector in `../drawer-contacts/injector`.
- `run.py OUT.json [case...] --serial SERIAL --injector contact.jar` records the focused and present
  test ids at each mark, plus the app's callbacks.
- `verify.py --report OUT.json` checks a recording.
- `control.py NAME source.tgz output.tgz` packs a tarball with one behavior broken. Each control must
  fail the checks it covers. Restart Metro with `--reset-cache` after every archive swap.
- `receipt.py` assembles `popover-focus.json`.

## Rows this replay does not close

The receipt records these under `unclosedCases` or `defaultFocusLaunches`.

- Popup 210 and 242 behave as pinned. A package with both of the port's toolbar shields removed
  passed the same checks, so the run cannot show that the port keeps those keys from the toolbar.

The tab-order cases run in all three trigger arrangements. Native has no DOM focus guards, and the
pinned tab-order bodies assert only where focus lands and whether the popup is still present.

## Default focus (Popup 111, Root 1853)

[default-focus.json](default-focus.json) repeats `hidden-button` and `pointer-removal` fifteen times
each. Both need a window outside touch mode, because a button takes default focus only there, so
`run.py` sends a Tab key before launching them. Two races made them fail:

- Fabric could run the initial focus command before it attached the views. The command returned
  without a sound and Android's default focus took the trigger. `RnbasePopoverFocus` now retries
  for up to three frames. `PopoverHiddenFocusTest` covers it.
- The recovery frame after a press could run before React committed the removal it caused. It now
  looks again for up to three frames. `overlay-pointer-focus-removal.native.test.tsx` covers it.

`receipt_race.py` assembles that receipt. `popover-focus.json` was recorded before these fixes and
keeps its failing launches as observations.

## Pixel rounding

The first run on a 420 dpi emulator found that an open Popover never settled. Android rounds a
view's edges to whole pixels, so the Positioner reported a width one pixel apart each time it moved,
and every report moved it again. `useNativeAnchoredLayout` now keeps its size when a report differs
by at most one physical pixel. `popover-positioning-rounding.native.test.tsx` covers it.

## Hidden press recovery

Fabric can run a view command before it mounts the commit of the same frame. The command that
recovers focus from a button hidden by its own press then saw the button still visible and gave up.
`RnbasePopoverFocus` now looks again for up to two frames. `PopoverHiddenFocusTest` covers it.
