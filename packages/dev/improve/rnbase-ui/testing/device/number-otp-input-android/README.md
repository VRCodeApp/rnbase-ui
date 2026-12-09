# NumberField and OTPField input on installed Android

A React Native 0.88.1 Fabric app replays these upstream cases on an API 36 emulator. Keys arrive as `adb input` events and primary mouse presses from [`MouseInput.java`](../slider-otp/MouseInput.java). [`Input.java`](Input.java) injects the wheel with both axes and Shift, and one- or two-finger drags. The app records focus, selection, text and callbacks. The driver reads editor text from the accessibility tree. [Steps, package hashes and controls](observations.json)

| Upstream line                   | Scene                      | Result                                                                                                            |
| ------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| OTPFieldInput 93                | `otp-93`                   | A ref focus on the fifth slot of `12` ends on the third slot, with no value change.                               |
| OTPFieldInput 298               | `otp-298`                  | While the mouse button is held, the first slot's selection is 0–1.                                                |
| OTPFieldInput 672               | `otp-672`                  | Typing `1` moves to the second slot, and Tab moves to the button after the field.                                 |
| NumberFieldRoot 3014            | `number-keys`              | Left, Backspace, forward Delete, Right, Tab and Enter act as in a stock editor (`stock-keys`).                    |
| NumberFieldRoot 3027            | `number-ends`              | Home and End move the caret and leave `5`, as in a stock editor (`stock-ends`).                                   |
| NumberFieldIncrement 34         | `inc-34`                   | With an ancestor stopping pointer-up, a mouse release leaves `1` three seconds later, with one change and commit. |
| NumberFieldIncrement 133        | `inc-133`, `inc-133-digit` | While the button is held, the editor is focused with its caret at the end, also when `9` becomes `10`.            |
| NumberFieldScrubArea 128        | `scrub-128`                | The selection set in `onFocus` stays while the button is held on the scrub area.                                  |
| NumberFieldRoot 1502            | `wheel-1502`               | Wheels with horizontal noise step 5 → 4 → 5 → 4 and the page stays; the same wheel beside the editor scrolls it.  |
| NumberFieldRoot 1474            | `wheel-1474`               | A sideways wheel on the focused editor, also with vertical noise, leaves 5 and moves a horizontal `ScrollView`.   |
| NumberFieldRoot 1519            | `wheel-1519`               | Shift with a horizontal wheel steps by 10 in each direction, also against opposing vertical noise.                |
| NumberFieldScrubArea 641        | `click-641`                | One mouse click calls `onClick` once.                                                                             |
| NumberFieldScrubArea 667        | `click-667`                | One mouse click on a child label calls the label and the area once each.                                          |
| NumberFieldScrubArea 75         | `touch-75`                 | A one-finger drag on the area scrubs and leaves the page still; the same drag beside it scrolls.                  |
| NumberFieldScrubArea 83         | `touch-83`                 | A two-finger drag on the area scrolls the page, with no change or commit.                                         |
| useNumberFieldStepperButton 438 | `step-438`                 | One mouse press and one touch on each of Increment and Decrement each change the value once.                      |
| NumberFieldScrubAreaCursor 64   | `cursor-64`                | The cursor is mounted while a mouse button is held on the area, and unmounted after release.                      |
| NumberFieldScrubAreaCursor 94   | `cursor-94`                | With two areas, only the pressed area's cursor mounts.                                                            |
| NumberFieldRoot 2965            | `paste-readonly`           | The focused, selected read-only editor ignores the paste key. `paste-editable` receives `9` by the same route.    |

## Native equivalents

- Upstream's `focus()` calls are button presses that call the ref's `focus()`.
- Where upstream reads whether `keydown`, `wheel` or `touchstart` was canceled, the replay observes what cancellation controls: the key's effect in the editor, and whether the surrounding `ScrollView` moves.
- Upstream's `select()` in `onFocus` is `setSelection(0, 3)`.
- Upstream's label element in 667 is a `Text` with `onPress`.
- Upstream's synthetic paste is the platform paste key with `9` on the clipboard.

These rows rest on Android. The iPhone was not run for them.

## Vetoed press

OTPFieldInput 309 holds on installed Android and on the iPhone simulator. In `otp-309` the consumer's `onPressIn` calls `preventDefault()`, which the recorded event reports as `isDefaultPrevented()`. No slot takes focus, and the public ref still focuses the slot. `otp-309-later` vetoes a later empty slot and focus stays on the first slot. `otp-309-accept` presses with the same handler and no veto, and the slot takes focus.

On Android the replay presses with a held mouse button, its release, and 60 ms and 900 ms touches. The controls `native-release-focus` (Android focuses the editor itself) and `release-refocus` (the `TextInput` press handler focuses it) each fail `otp-309` and `otp-309-later`.

On the iPhone, `ios-run.py` presses with a tap and a 900 ms long press:

```
python3 ios-run.py --udid <udid> --hid-socket <socket> --idb-python <python> --app <app> --metro <stim.json> --evidence <dir>
```

UIKit focuses a touched text field itself, so an unfocused slot with an `onPressIn` handler is mounted with `pointerEvents="box-only"`. The press reaches only React Native, whose handler focuses an accepted slot. The controls `ios-touch-focus` (no `box-only`) and `release-refocus` each fail `otp-309` and `otp-309-later`. Until such a slot is focused, a long press on it does not open UIKit's own edit menu. VoiceOver was not run.

## Controls

`make-control.py` packs the React tarball with one behavior broken. Each failed its own scenes on a behavior check. Three weaker packages still passed, so they are not listed as controls:

- With the slot selection call removed (`no-slot-select`), a caret appears first and the digit ends selected anyway. What selects it was not identified, so 298 rests on the port placing the selection, as `slot-caret` shows, not on the platform being unable to.
- With every slot a tab stop (`no-roving-stop`), Tab still moved from the second slot to the next button. The replay does not show that the roving tab stop matters on Android.
- A release ends the hold by more than one route, so `keep-hold` breaks all of them.

| Control             | Change                                                                     | Failed scenes                |
| ------------------- | -------------------------------------------------------------------------- | ---------------------------- |
| `no-focus-redirect` | A later empty slot keeps focus                                             | otp-93                       |
| `slot-caret`        | The slot gets a caret, not a selection                                     | otp-298                      |
| `trap-focus`        | Focus leaving the field is pulled back                                     | otp-672                      |
| `capture-keys`      | The key scope claims the navigation keys                                   | number-keys, number-ends     |
| `keep-hold`         | A release does not end the hold                                            | inc-34                       |
| `caret-at-start`    | Focusing puts the caret at the start                                       | inc-133, inc-133-digit       |
| `reapply-caret`     | The field restores its caret after `onFocus`                               | scrub-128                    |
| `no-wheel`          | The editor does not register for the wheel                                 | wheel-1502, wheel-1519       |
| `scrub-horizontal`  | A sideways wheel scrubs and the page misses it (Java, needs a rebuilt app) | wheel-1474 at the first step |
| `double-click`      | The area calls `onClick` twice                                             | click-641, click-667         |
| `click-steps`       | The click ending a press steps again                                       | step-438                     |
| `no-cursor`         | The scrub never places a cursor                                            | cursor-64, cursor-94         |
| `all-cursors`       | Every area shows a cursor                                                  | cursor-94                    |
| `no-block`          | The scrub leaves the contact to the scroller                               | touch-75                     |
| `no-handoff`        | A second finger keeps the scrub                                            | touch-83                     |
| `unlock-number`     | Read-only editors stay editable                                            | paste-readonly               |

## Replay

Stage the Android app as for the [key replay](../combobox-keys/README.md#replay), with this directory's `App.jsx.template` and the key replay's `metro.config.cjs.template`.

```sh
python3 "$FIXTURE/run.py" --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android"
python3 "$FIXTURE/make-control.py" no-wheel "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-wheel.tgz"
```
