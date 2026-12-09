# @rnbase-ui/testing-device-slider-android

Slider focus, pointer and range behaviour replayed on an installed Android Fabric app (API 36, React Native 0.88.1).

`run.py` reuses the device driver in `../select-keys-android`. `App.jsx.template` is the app; it logs `SELECT_SAMPLE` records to logcat, and each case reads those records and the accessibility tree. `Contact.java` injects one finger, stylus or mouse contact from the shell, with a primary or secondary button, an up or cancel ending, and moves with the button released. Case names are the upstream file and line (`root_` SliderRoot, `control_` SliderControl, `thumb_` SliderThumb).

```sh
JAVA_HOME=<jdk 17> python3 -B run.py --target <serial> --session <name> --agent-state <dir> --evidence <dir> \
  --app <installed app> --work <dir> --port <metro port> --host stock|pointer [cases...]
```

The `pointer` host is the same app built with `dispatchPointerEvents`. `controls.json` lists the broken packages, and `receipt.json` holds the passing records, the package and APK hashes, and each control's failure.

## Native equivalents

- DOM focus: the focused accessibility node.
- `data-focused` on `Field.Root`: the public `focused` state passed to its `style` function.
- `blur()` on a disabled thumb (`root_287`): the thumb no longer holds accessibility focus.
- Track coordinates: fractions of the measured width of a 300 point control, where upstream mocks a 100 pixel rectangle.
- `root_146`: a drag from the right end moves the upper thumb to `[20, 24]`; the same drag from the left end gives upstream's `[24, 40]`.
- `root_1734`: a one point thumb, so that the press is a track press as with upstream's unsized thumb.

## Limits

- Contacts are injected into the emulator. No physical finger, stylus or mouse was used, and nothing here ran on iOS.
- `root_1959`, `root_990`, `root_1780`, `root_2119`, `root_2181`, `root_1734` and `thumb_300` ran on the `pointer` host only.

## Known failure

`thumb_666` fails and is not part of the default run. Two range thumbs with the same value overlap. Focusing the first raises its `zIndex`, Fabric reorders the native views, and the second Tab moves past the other thumb to the next control.

Related: changing `zIndex` while a thumb is focused can take focus away from it. Upstream's `zIndex` values (2 for the active thumb, 1 for the last used) were tried and reverted, because `root_1780` and `thumb_300` then lost focus. In `root_2119` the same reorder moves focus to the swapped thumb even without the explicit focus request, so its control breaks both.
