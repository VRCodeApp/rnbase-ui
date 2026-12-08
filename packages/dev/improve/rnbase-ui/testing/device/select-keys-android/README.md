# Select keys, focus and mouse drag on installed Android

This replays upstream Select cases on an installed React Native 0.88 Fabric app on an API 36
emulator, with the packed `@rnbase-ui/react`, and closes 21 of them. `receipt.json` holds the package, APK, fixture and
served module hashes, each case's callbacks and focus, and the failing controls.

Keys are injected with `adb shell input keyevent`, and focus is read from the accessibility
snapshot. The `escape_*` cases below use `adb shell input keyboard keyevent`, because the route
for a registered popup answers only a keyboard source, and `input keyevent` reports none. Mouse
presses, drags and buttonless movement use `../select-installed/MouseGesture.java`. This is
injected input on an emulator, not a physical keyboard or mouse.

## Hosts

- **stock**: the unmodified template app. It runs popup 49, 96, 1734, 1824, 1848, 1864, 1904,
  root 2525, 2906, 3120, 3150, 6459, 7358, 7419, trigger 29, 72, `escape_return`, `arrows_*` and
  `escape_*`.
- **pointer**: the same app with `dispatchPointerEvents`, which stock React Native 0.88 leaves
  off on Android. It runs root 6198, 7135, 7195, item 956, filtered root 1259 and
  `press_focus_*`.

## Native equivalents

- A DOM focus assertion is the focused node of the accessibility snapshot.
- `data-highlighted`, `data-side`, `data-instant` and `disabled` are the public state passed to the
  part's `style` function. A disabled trigger is also reported as not enabled.
- Row 2525's `tabindex="-1"` on the retained option is Shift+Tab returning to the trigger and not
  to the option.
- A browser click focuses the button it presses. In row 3150 the toggle button focuses itself in
  `onPressIn` for the same result.
- Rows 29 and 72 request focus on the trigger's ref, as the upstream tests fire a focus event.

## Running

Stage the template as the app's `App.jsx`, serve it with Metro, install the host APK and run:

```sh
python3 -B run.py --target <serial> --session <name> --agent-state <dir> --evidence <dir> \
  --app <app dir with the two tarballs> --work <scratch dir> --port <metro port> --host stock
```

`--host pointer` runs the pointer cases. Naming cases runs only those. Each control copies the fixed
react tarball, changes one member, reinstalls it and restarts Metro with
`--reset-cache`.

## Fixed by this replay

- popup 49 (`toolbar`): a popup without a Portal stays mounted while closed, so the focus request
  reached a view that was not yet shown and was dropped. `RnbaseHardwareKeyScope` now resolves it
  after layout. The control is the same package on an APK without that change.
- root 7358 (`growth`): the popup's limit measured 400.00006 points and its viewport 400, so the
  alignment kept treating the popup as able to grow and never scrolled. The JVM replay measures
  whole numbers, which is why it passed.
- `escape_return`: opening a modal popup made the view around the app content a real native view,
  and closing flattened it again. Re-parenting the content dropped the focus just returned to the
  trigger. `PortalHost` now keeps that view. This check backs no catalog row.

The next three are port behaviour that no catalog row asserts on its own. Each also has a packed
test in `native-conformance/select-list-focus.native.test.tsx`, and the arrow rule has a JVM test,
`PopupListArrowTest`.

- `arrows_portal`, `arrows_inline` (`side-keys`): ArrowRight, ArrowLeft, ArrowUp on the first
  option and ArrowDown on the last moved Android's focus to a neighbour outside the list, which then
  closed with focus-out. The popup now registers with the nearest `RnbaseHardwareKeyScope`, which
  consumes an unmodified arrow whose focus search would leave it. A filterable popup and a focused
  editor are left alone.
- `press_focus_portal`, `press_focus_inline` (`press-focus`): a mouse press put the window in
  touch mode and left no view focused, so the next arrow key closed the list. The option now takes
  focus on a primary mouse down, as a browser does. This needs the pointer host, because the stock
  app gives JavaScript no pointer type.
- `escape_inline`, `escape_toolbar`, `escape_inline_popover`: a popup without a Portal was wrapped
  in a `display: contents` view that bound Escape. The view had no size and no children, so the
  popup was its sibling and Escape never reached it. Inside a Popover the first Escape closed the
  Popover. The inline popup now registers itself as an Escape root, and an inner registered popup
  is asked before a parent's binding. `escape_portal` checks the portaled route still works.

## Rerun on 89e7e3dc

All 30 cases passed again on the package and APKs built from `89e7e3dc`, and every control was
rebuilt on it, including the `no-late-view-focus` APK.

## The Escape root inside a Popover

Inside a Popover the inline list's own Escape root is redundant. Trunk c4026750 gives a parent
Popover's hardware Escape to the popup open inside it, so either route closes the list first:

- without the root (`no-inline-escape-root`), `escape_inline_popover` passes, while
  `escape_inline` and `escape_toolbar` fail;
- without the nested-popup lookup alone, `escape_inline_popover` also passes;
- without both (`no-escape-to-nested`), the first Escape closes the Popover and the case fails.

The root is still the only route for an inline list outside a Popover. The case backs no catalog row.

## Reading the other rows

- root 7419 (`carry`) did not reproduce on this package: the mouse reopening focuses the popup.
- root 6198 (`deselect`) needs the pointer over the row before each press, as a browser click does.
  Without that hover the row is never highlighted.
- popup 96 (`boundary`): inside the popup this host delivers no arrow keydown to JavaScript, so
  Android's focus search makes both moves. The control breaks what the port does own, the highlight
  that stays on `a` while another control has focus.
- root 7195 (`leave-disabled`) moves the buttonless pointer onto `a`, presses ArrowDown and moves
  it off the popup. The option reports `pointerleave` and keeps its highlight. With
  `focusItemOnHover` forced on, the highlight is cleared.

## Limits

- Without `dispatchPointerEvents` a mouse press on an option still leaves no view focused.
- A hardware key from a source other than a keyboard does not reach an inline popup's Escape.
