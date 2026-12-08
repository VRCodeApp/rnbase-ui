# Combobox Field and Form focus on installed Android and iPhone

React Native 0.88.1 Fabric apps replay four upstream cases, plus three Android regression scenes, on an API 36 emulator and an iPhone 17e simulator running iOS 27.2. The app records each `data-focused`, `data-touched`, `data-invalid` and `aria-invalid` value handed to the native host, along with focus events and callbacks. [Steps, package hashes and controls](observations.json)

| Upstream line      | Scene           | Android                                                                                                                 | iPhone                                                     |
| ------------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| ComboboxRoot 13091 | popup-boundary  | Tab focuses the trigger, a mouse press moves focus into the popup, and the field stays focused, untouched, unvalidated. | The popup opens with no validation and an untouched field. |
| ComboboxRoot 13134 | popup-boundary  | A Down key moves focus to the outside button. One validation, touched, not focused, invalid.                            | A tap on the outside button gives the same field state.    |
| ComboboxRoot 12221 | form-trigger    | Submit is blocked, the invalid trigger takes focus, `required` shows, and the reopened editor has no invalid state.     | The same values. The trigger cannot take focus.            |
| ComboboxRoot 14500 | exit-validation | A press outside the default-open popup validates `query` once.                                                          | Passed.                                                    |

A View has no keyboard focus on the iPhone, so trigger and popup focus are shown on Android only. Upstream scripts the move out of the popup in line 13134. Here Android's own focus search makes it, because Tab in this popup moves between the popup and its trigger.

Android primary mouse presses come from [`MouseInput.java`](../slider-otp/MouseInput.java). `adb input mouse tap` reports no pressed button, so it does not dismiss a popup from outside.

## Product fix

A mouse press on a keyboard-focused trigger puts Android into touch mode, which drops the trigger's focus before the popup takes it. The trigger then marked the field touched and validated it on entry. It now leaves that decision to the popup while a popup holding its input is open. The `parent` control is the package without this change. That package also includes the [kept popup focus fix](../combobox-keys/README.md#android-kept-popup-focus), without which the popup itself did not always take focus.

Enter on the focused trigger also left focus on the trigger. Android reports that key as a bare view click, which was classified as touch, and a stock focus command does nothing on a View. The click now counts as keyboard opening and the popup takes focus through the keyboard scope. The `keyboard-entry` scene fails on the parent package.

## Mouse press on an item

A mouse button going down puts Android into touch mode, which blurs the focused popup before the press is delivered. The popup then closed with `focus-out` on the next frame and validated `null` before the value arrived. A press that starts inside the popup now cancels that pending close.

The `item-press` scene holds the button for 150ms. An instant release can hide the race.

| Package                        | Runs passed |
| ------------------------------ | ----------- |
| Parent                         | 0 of 3      |
| Without the press cancellation | 0 of 3      |
| Fixed                          | 3 of 3      |

After the item press the trigger has native focus again and `data-focused` agrees with it, so the earlier suspicion of a stale `data-focused` was not borne out.

## Press on the rest of the popup

A browser keeps a popup focused after a press on a part of it that is not an item. On Android the same touch mode change blurred the popup View, which stayed open without keyboard focus. The popup now focuses itself again when such a press ends. The `popup-press` scene presses a heading, then closes with Escape. The package without the refocus fails it.

## Native code correction

Until 2026-12-08 the Android app here compiled the library's Java from a different scratch app, because a copied autolinking cache named it. The JavaScript was the recorded package. All Android scenes passed again on a correctly linked app. See `relinkedNative` in `observations.json`.

## Controls

| Control                   | Change                                               | Failed scenes                   |
| ------------------------- | ---------------------------------------------------- | ------------------------------- |
| `no-trigger-defer`        | The trigger marks and validates as focus enters      | popup-boundary                  |
| `no-popup-exit`           | Leaving the popup no longer marks or validates       | popup-boundary, exit-validation |
| `no-trigger-registration` | The Form is handed the editor instead of the trigger | form-trigger                    |

All three were rebuilt from the `61918f92` packages on the correctly linked app, and each failed on a behavior check. The earlier `parent` control is the package before the trigger fix.

Five further Android runs of the three original scenes passed. On the rebased package, three more Android runs and one iPhone run passed.

## Replay

Stage the apps as for the [key replay](../combobox-keys/README.md#replay), with this directory's `App.jsx.template` and `metro.config.cjs.template`.

```sh
python3 "$FIXTURE/run.py" --platform android --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android"
python3 "$FIXTURE/run.py" --platform ios --udid "$UDID" --hid-socket "$SOCKET" --idb-python "$IDB_PYTHON" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/ios"
python3 "$FIXTURE/make-control.py" no-popup-exit "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-popup-exit.tgz"
```
