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

## Hover, Escape and nested popups

[hover.json](hover.json) records the hover cases and a few focus and dismissal cases on the same
host, with `ReactFeatureFlags.dispatchPointerEvents = true`. `receipt_hover.py` assembles it and
refuses a receipt in which any case lacks a control that fails it.

- The mouse comes from the injector's `hover` tool, which sends `ACTION_HOVER_MOVE` with no button
  and can press and release at exact times in the same run.
- `keyboard-key` sends `input keyboard keyevent`. Plain `input keyevent` sends no source, and a
  hover popup only listens for keys from a keyboard. An earlier lane report said a default-open
  Tooltip and PreviewCard got no Escape with nothing focused. That was this harness mistake: both
  close with `escape-key` and the port needed no change.
- One nested Popover case found a port bug. A hardware Escape names the popup whose window holds
  focus, so Escape from a parent's button closed the parent past its open child.
  `dismissNativeKeyboardEscape` now starts at the popup open on top of it in the same popup tree.
  `popover-mouse-popup-focus.native.test.tsx` covers it.
- `virtual-click` (detached-triggers 468) found another. Every activatable Button offers Android an
  `activate` accessibility action, so an accessibility service ran an outside Button without a
  click reaching the portal host, and the Popover stayed open. The Button now hands that activation
  to the host. `popover-accessibility-outside.native.test.tsx` covers it. The replay's `a11y-click`
  sends `ACTION_CLICK` to the node.
- TalkBack itself makes the same dismissal ([talkback.json](talkback.json), `talkback.py` and
  `receipt_talkback.py`): swipes move its focus, a double tap opens the Popover, and another on the
  outside Button runs it and closes with `outside-press`. With the handoff removed the Popover
  stays open. The gestures go to the emulator's virtual touchscreen with `adb emu event send`,
  because `adb shell input` events skip TalkBack's touch explorer.

## The leave React Native sends from a release

An earlier report said a mouse that had not moved since before a hover popup mounted ended its next
press with a `pointerleave`. The popup was not the cause. React Native's `JSPointerDispatcher`
counts a pointer as hovering only after `ACTION_HOVER_MOVE` (`hoveringPointerIds`), and forgets it at
every release. For a pointer it does not count, a press sends `pointerover` and `pointerenter` again
and the release sends `pointerup`, `pointerout` and `pointerleave`, as for a finger.

- The injector's single hover sample arrives as `ACTION_HOVER_ENTER`, which is not counted. A second
  sample at the same point is a move, which is why `click_after` never saw the leave.
- A physical mouse reaches it too. Through a `uinput` mouse on Android 16, which uses the same input
  reader as hardware, each button release is followed by `ACTION_HOVER_ENTER` and no move. So the
  second press of a mouse that has not moved ends in a leave while the pointer is still there. A
  hover-opened PreviewCard closed that way when its popup was pressed twice.
- The leave carries the same sample as the `pointerup` before it. The portal host records each mouse
  release, and the hover handlers of popups, submenus, NavigationMenu and the Toast viewport ignore a
  leave that repeats it (`nativeReleaseLeave.native.ts`). A leave from a later or different sample
  still counts, and so does a pen's. `release-leave.native.test.tsx` covers it, and
  [release-leave.json](release-leave.json) records the installed card with a failing control.

The guard cannot restore the repeated `pointerenter` at the press, and it does not cover leave
handlers an app puts on its own views. Those need a change in React Native: count
`ACTION_HOVER_ENTER`, and keep a mouse counted after its release.

## Wrapped PreviewCard triggers (Positioner 237, 721, 771)

[lines.json](lines.json) (`receipt_lines.py`) measures a trigger wrapped onto four lines. A copy of
the label under `pointerEvents="none"` reports the line boxes; without that wrapper it takes the
injected hover. 237 (hover on the second line after a scroll) and 771 (an ignored hover, then Tab)
pass and each has a failing control. 721 passes but stays open: `top-takes-last-line` changes only
the width of the anchor rect, not the y the row checks. A control that anchors a top card to the
last line's own box should fail it.

## Pixel rounding

The first run on a 420 dpi emulator found that an open Popover never settled. Android rounds a
view's edges to whole pixels, so the Positioner reported a width one pixel apart each time it moved,
and every report moved it again. `useNativeAnchoredLayout` now keeps its size when a report differs
by at most one physical pixel. `popover-positioning-rounding.native.test.tsx` covers it.

## Hidden press recovery

Fabric can run a view command before it mounts the commit of the same frame. The command that
recovers focus from a button hidden by its own press then saw the button still visible and gave up.
`RnbasePopoverFocus` now looks again for up to two frames. `PopoverHiddenFocusTest` covers it.
