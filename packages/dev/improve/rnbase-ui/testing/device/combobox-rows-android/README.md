# Combobox and Autocomplete keys and chip removal on installed Android

On an API 36 emulator, a React Native 0.88.1 Fabric app received hardware keys from `adb shell input keyboard` and primary mouse presses from the shared mouse injector. Every scene passed. [Package hashes, served module hashes, steps, callbacks and controls](observations.json)

| Upstream line        | Scene        | Result                                                                                                                                    |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| AutocompleteRoot 626 | `inline-626` | A ref-focused read-only editor highlights `alpha` after two Down presses and stays empty. `inline-626-editable` completes `alpha`.        |
| ComboboxInput 505    | `caret-505`  | After typing `banana`, Home moves the selection to 0–0.                                                                                   |
| ComboboxInput 524    | `caret-524`  | After typing `apple`, End keeps the caret at 5 and returns it there from 3.                                                               |
| ComboboxRoot 1284    | `tab-1284`   | In a modal popup, Tab moves from the editor to the extra control and then back to the editor.                                             |
| ComboboxRoot 10209   | `chip-10209` | Pressing the remove button of the highlighted item's chip clears the highlight, reports no highlighted value and removes only that value. |

## Fixed

Before this change, Tab from the popup editor of a modal Combobox focused the hidden accessibility Dismiss button. The modal Tab loop in `RnbaseDialogKeyboard` now skips controls registered as excluded from keyboard traversal, as the other popup keyboard handlers already did. `TriggerFocusDialogTest.modalTabSkipsAControlExcludedFromKeyboardTraversal` fails without the change.

## Controls

| Control          | Change                                      | Failed scenes        |
| ---------------- | ------------------------------------------- | -------------------- |
| `readonly-fill`  | Inline completion ignores `readOnly`        | inline-626           |
| `claim-home-end` | The key scope claims Home and End           | caret-505, caret-524 |
| `keep-highlight` | Removing the highlighted chip keeps it lit  | chip-10209           |
| `visit-excluded` | The modal Tab loop visits excluded controls | tab-1284             |

`visit-excluded` changes Java, so it needs a rebuilt app.

## Replay

Stage matched tarballs in a React Native 0.88.1 Fabric app as in the [installed Android harness](../upstream-e2e/navigation-hover-android.md), with `App.jsx.template` as `App.jsx` and the collector port from [combobox-keys](../combobox-keys/run.py).

```sh
python3 run.py --app "$APP" --serial "$SERIAL" --metro "$RUN/metro.json" --evidence "$RUN/matched"
python3 make-control.py readonly-fill "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/readonly-fill.tgz"
```
