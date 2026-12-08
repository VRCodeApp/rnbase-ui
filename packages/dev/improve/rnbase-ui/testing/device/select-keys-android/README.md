# Select keys, focus and mouse drag on installed Android

This replays upstream Select cases on an installed React Native 0.88 Fabric app on an API 36
emulator, with the packed `@rnbase-ui/react`, and closes 15 of them. `receipt.json` holds the package, APK, fixture and
served module hashes, each case's callbacks and focus, and the failing controls.

Keys are injected with `adb shell input keyevent`, and focus is read from the accessibility
snapshot. Mouse presses and drags use `../select-installed/MouseGesture.java`. This is injected
input on an emulator, not a physical keyboard or mouse.

## Hosts

- **stock**: the unmodified template app. It runs popup 96, 1734, 1824, 1848, 1864, 1904, root
  2525, 2906, 3120, 3150, 6459 and trigger 29, 72. Popup 96 also runs here and stays partial.
- **pointer**: the same app with `dispatchPointerEvents`, which stock React Native 0.88 leaves
  off on Android. It runs root 7135, item 956 and filtered root 1259.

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

`--host pointer` runs the other three. Naming cases runs only those. Each control copies the fixed
react tarball, changes one member, reinstalls it and restarts Metro with
`--reset-cache`.

## Not closed

Popup 96 (`boundary`) passes its focus assertions but has no failing control. Sending the port's
boundary focus call to the last item, removing item focusability and making the list focusable
all still passed, so Android's own focus search produces the result.

These were run on the same fixture and do not meet the upstream assertion. The scenes are kept in
the template.

- popup 49 (`toolbar`): a Select without a Portal that is opened from the keyboard leaves focus on
  the trigger. In a Toolbar the next ArrowDown moves focus to the following toolbar button. The
  same happens for an inline popup without a toolbar.
- root 7358 (`growth`): the aligned popup grows from 220 to 300 to 400 points but does not scroll,
  so Item 25 takes focus while off screen.
- root 7419 (`carry`): after an ArrowUp opening, Escape and clearing the value, a mouse reopening
  leaves the popup without focus. A first mouse opening focuses it.
- root 6198 (`deselect`): the highlight on the deselected item is lost when the mouse is released.
- root 7195 (`leave-disabled`): needs mouse hover without a button, which the injector does not
  send.

After Escape in a controlled Select, focus can also move to a hidden option and end on the first
focusable view instead of the trigger. No row here asserts where it lands.
