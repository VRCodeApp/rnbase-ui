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
- The positioner's computed `position` and `opacity`: the style its host receives, read in a `render` prop (`root_2109`, `root_2201`).
- A label click: a tap on `Field.Label` (`root_4676`, `root_4707`).
- A screen-reader press: TalkBack's swipe and double-tap gestures, sent to the emulator's touchscreen.

## Controls

`controls.json` lists each broken package as exact text replacements in the packed `dist/native` modules. Every listed case fails under its control. `exit-highlight-cleared` backs only half of `root_7611`; see below.

## What this does not show

- `root_7611` (the highlight stays while the popup animates out): the highlight is retained, and the control that removes the guard fails. Mouse movement over another option during the retained exit never reaches the closing list on the installed app, even with the port's own hit-test barriers removed, so that half of the upstream test is unproven here.
- `root_4676`, `root_4707`: the literal HTML `for` and `id` attributes have no native counterpart, so both rows stay partial.
- `reader_58` and `reader_75`: the filter input's `aria-activedescendant` has no Android accessibility counterpart, so both rows stay partial. `reader_75` is a mouse press, not a screen reader.
- Emulator input only. No physical device, no iOS.

## Viewport margin

An aligned popup taller than the space above its trigger stops 10 points below the status bar (`root_7326`, at upstream's trigger position). Without the margin it lands at y=0 and the case fails. Not ported: a bottom safe-area inset.

The `no-viewport-margin` control did not fail when rerun against the alignment fallback package: the broken build measured after the list had scrolled and landed at y=129.9, below the margin, so the check could not tell the two apart. `receipt.json` keeps the earlier failing record, marked `recordedAgainst`. The packed Jest margin tests fail without the margin. `root_7326`'s own control, `hover-scrolls`, fails as before.

## Alignment fallback

`edge_fallback` is a port check with no upstream row. A trigger within 20 points of the top (below the status bar) or of the bottom drops to ordinary positioning (`side` `bottom` and `top`), and an aligned popup at the left edge stays 5 points inside the window. Controls without the fallback and without the padding fail it. The native fallback uses 100 points as the minimum height; it does not read an authored `min-height`.

## Window resize

`popup_1711` changes the display size under an open aligned popup. The list closes with the reason `window-resize`. `SelectPopup` 1711 stays partial: upstream first waits for the popup to be pinned to the window bottom, and this popup is not.

`aria-invalid` on the trigger (`root_4247`, `root_4288`) maps to the public Field `valid` state, as in the earlier Field validation rows.
