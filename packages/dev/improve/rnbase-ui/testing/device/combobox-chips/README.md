# Combobox chip keys, typeahead, mouse vetoes and Clear motion on installed Android

A React Native 0.88.1 Fabric app replays these upstream cases on an API 36 emulator. Keys arrive as `adb input keyboard` events, and presses are primary mouse presses from [`MouseInput.java`](../slider-otp/MouseInput.java). The app records focus events, callbacks and animation results. The driver reads options and the trigger text from the accessibility tree, and Clear paint from screen pixels. [Steps, package hashes and controls](observations.json)

| Upstream line        | Scene                  | Result                                                                                    |
| -------------------- | ---------------------- | ----------------------------------------------------------------------------------------- |
| ComboboxChips 306    | chips-306              | Left focuses the chip, Down lists `banana`, and Left from the editor focuses it again.    |
| ComboboxInput 611    | input-611              | Two Left presses reach `banana`. From the editor again, Left reaches `cherry`.            |
| ComboboxInput 1114   | input-1114             | Left reaches the last chip, Tab returns to the editor, and Left reaches it again.         |
| ComboboxChip 476     | chip-476               | In RTL, Right walks the chips back to the editor, and Left walks them from the first one. |
| ComboboxTrigger 1058 | trigger-1058-unmounted | Escape returns focus to the trigger, and `a` commits `apricot`.                           |
| ComboboxTrigger 1058 | trigger-1058-mounted   | The same with a kept portal.                                                              |
| ComboboxTrigger 1100 | trigger-1100           | After a reorder, `a` from the selected `apple` commits `apricot`.                         |
| ComboboxChips 96     | chips-96               | A vetoed press on the container never focuses the editor or opens, held or released.      |
| ComboboxChips 134    | chips-134              | The same with the veto on the chip.                                                       |
| ComboboxClear 256    | clear-256              | Selecting an item runs the enter animation to its end, and Clear stays painted.           |
| ComboboxClear 312    | clear-312              | Pressing a kept Clear runs the exit animation to its end, and its paint leaves.           |

`chips-allowed` presses a chip with no veto: the editor takes focus and the list opens.

## Native equivalents

- Where upstream calls `focus()` on the editor or a chip, a button calls the ref's `focus()`.
- Upstream's `onMouseDown` veto is `onPointerDown`, which the app receives with `pointerType: "mouse"`.
- The 1100 reorder runs from a timer after the close, because a press would move focus off the trigger.
- Upstream's CSS transition and `transitionend` are a 6 second React Native `Animated` timing from `onEnter` and `onExit`, so the driver can read paint during it.

A stock View takes no keyboard focus on the iPhone. No iPhone View focus was observed, and these rows rest on Android.

## Controls

Each broken package failed the same checks.

| Control            | Change                                                | Failed scenes                         |
| ------------------ | ----------------------------------------------------- | ------------------------------------- |
| `no-chip-entry`    | Left at the start of the editor goes to no chip       | chips-306, input-611, input-1114, 476 |
| `no-typeahead`     | The closed trigger ignores typing                     | trigger-1058 (both), trigger-1100     |
| `no-release-guard` | A mouse release activates again after its vetoed down | chips-96, chips-134                   |
| `no-motion`        | Clear ignores `onEnter` and `onExit`                  | clear-256, clear-312                  |

## Replay

Stage the Android app as for the [key replay](../combobox-keys/README.md#replay), with this directory's `App.jsx.template` and `metro.config.cjs.template`.

```sh
python3 "$FIXTURE/run.py" --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android"
python3 "$FIXTURE/make-control.py" no-typeahead "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-typeahead.tgz"
```
