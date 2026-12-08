# @rnbase-ui/testing-device-select-state-android

Select highlight, Field, exit, alignment, filter and screen-reader behaviour replayed on an installed Android Fabric app (API 36, React Native 0.88.1).

`run.py` reuses the device driver in `../select-keys-android`. `App.jsx.template` is the app; it logs `SELECT_SAMPLE` records to logcat, and each case reads those records and the accessibility tree. Case names are the upstream file and line (`root_` SelectRoot, `popup_` SelectPopup, `filter_` SelectFilterRoot, `reader_` screenReaderPress).

```sh
python3 -B run.py --target <serial> --session <name> --agent-state <dir> --evidence <dir> \
  --app <installed app> --work <dir> --port <metro port> --host stock|pointer [cases...]
```

The `pointer` host is the same app built with `dispatchPointerEvents`. `receipt.json` holds the passing records, the package and APK hashes, and the failing controls.

## Native equivalents

- DOM focus: the focused accessibility node.
- `data-highlighted`, `data-side`, `data-instant`, `data-focused`, `data-touched`, `data-valid`, scroll-arrow visibility: the public state passed to the part's `style` function.
- The ending animation phase: `transitionStatus === "ending"` while the consumer retains the popup (`preventUnmountOnClose` and `actionsRef.unmount`).
- DOM bounds: `measureInWindow` of the public parts, in points.
- A screen-reader press: TalkBack's swipe and double-tap gestures, sent to the emulator's touchscreen.

## Controls

`controls.json` lists each broken package as exact text replacements in the packed `dist/native` modules. Every listed case fails under its control. `exit-highlight-cleared` backs only half of `root_7611`; see below.

## What this does not show

- `root_7611` (the highlight stays while the popup animates out): the highlight is retained, and the control that removes the guard fails. Mouse movement over another option during the retained exit never reaches the closing list on the installed app, even with the port's own hit-test barriers removed, so that half of the upstream test is unproven here.
- `root_2109`: the upstream computed CSS position is not observed; only the positioner's measured bounds are.
- `root_2201`: the closed-list check still passes when the positioner never hides, so it backs nothing about the hidden state. The `no-side-flip` control backs the side only. The row stays partial.
- `reader_58` and `reader_75`: the filter input's `aria-activedescendant` has no Android accessibility counterpart, so both rows stay partial. `reader_75` is a mouse press, not a screen reader.
- Emulator input only. No physical device, no iOS.

## Observed difference

An aligned popup taller than the space above its trigger is placed at y=0, under the status bar. The upstream layout keeps a 10px margin. This was not changed.

`aria-invalid` on the trigger (`root_4247`, `root_4288`) maps to the public Field `valid` state, as in the earlier Field validation rows.
