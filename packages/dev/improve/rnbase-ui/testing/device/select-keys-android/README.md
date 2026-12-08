# Select keys, focus and mouse drag on installed Android

This replays upstream Select cases on an installed React Native 0.88 Fabric app on an API 36
emulator, with the packed `@rnbase-ui/react`, and closes 20 of them. `receipt.json` holds the package, APK, fixture and
served module hashes, each case's callbacks and focus, and the failing controls.

Keys are injected with `adb shell input keyevent`, and focus is read from the accessibility
snapshot. Mouse presses and drags use `../select-installed/MouseGesture.java`. This is injected
input on an emulator, not a physical keyboard or mouse.

## Hosts

- **stock**: the unmodified template app. It runs popup 49, 96, 1734, 1824, 1848, 1864, 1904,
  root 2525, 2906, 3120, 3150, 6459, 7358, 7419, trigger 29, 72 and `escape_return`.
- **pointer**: the same app with `dispatchPointerEvents`, which stock React Native 0.88 leaves
  off on Android. It runs root 6198, 7135, item 956 and filtered root 1259.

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

`--host pointer` runs the other four. Naming cases runs only those. Each control copies the fixed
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

## Reading the other rows

- root 7419 (`carry`) did not reproduce on this package: the mouse reopening focuses the popup.
- root 6198 (`deselect`) needs the pointer over the row before each press, as a browser click does.
  Without that hover the row is never highlighted.
- popup 96 (`boundary`): inside the popup this host delivers no arrow keydown to JavaScript, so
  Android's focus search makes both moves. The control breaks what the port does own, the highlight
  that stays on `a` while another control has focus.

## Limits

- ArrowRight on a focused option moves Android's focus out of the popup, which then closes with
  focus-out. Popup 49 asserts only that the Toolbar sees no key and its next button stays unfocused.
- A mouse press on an option leaves no view focused (Android touch mode). A following arrow key
  closes the list. No row here asserts focus after a press.
- root 7195 (`leave-disabled`) was not rerun with the hovering injector and stays partial.
