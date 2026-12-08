# Combobox and Autocomplete keys on installed Android and iPhone

React Native 0.88.1 Fabric apps replay ten upstream keyboard cases on an API 36 emulator and an iPhone 17e simulator running iOS 27.2. Text, Enter, Tab, Escape, Down and Delete arrive as device key events: `adb input keyboard` on Android and HID keyboard usages on the iPhone. Taps are injected mouse presses on Android and XCTest taps on the iPhone. The driver reads the editor, mounted options and empty message from the accessibility tree, and reads popup phases, highlights, focus and callbacks from records the app posts. [Steps, callbacks, package hashes and controls](observations.json)

The 963, 8065 and 9608 scenes hold the closing phase with a 60 second React Native `Animated` exit and the public `preventUnmountOnClose` detail. Upstream uses a CSS animation. A finished or interrupted callback shows how each exit ended.

| Upstream line        | Scene               | Android                                                                     | iPhone                                                                 |
| -------------------- | ------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| AutocompleteRoot 348 | tab-after-enter     | Enter commits `alpha`, and Tab closes the reopened list.                    | Enter commits `alpha`. Tab inserts a tab character and the list stays. |
| AutocompleteRoot 441 | popup-enter         | Enter commits, focus returns to the trigger, and reopening keeps `alpha`.   | The same values after a tap on the popup editor.                       |
| AutocompleteRoot 488 | popup-escape        | Escape keeps `al`, focuses the trigger, and reopening lists two options.    | The same values after a tap on the popup editor.                       |
| ComboboxRoot 823     | select-restore      | Down and Enter select Banana, focus the trigger, and reopening is blank.    | The same selection and reset. The editor leaves focus.                 |
| ComboboxRoot 963     | reopen-during-close | Reopening stops the exit, with index 1 and Banana as the active descendant. | Passed.                                                                |
| ComboboxRoot 8065    | filtered-exit       | `zz` and the empty message stay painted until the exit finishes.            | Passed.                                                                |
| ComboboxRoot 9608    | async-interrupted   | The late `32` option is never highlighted, before or after reopening.       | Passed.                                                                |
| ComboboxRoot 5547    | read-only-browse    | Two Down presses move through the read-only list.                           | The read-only editor never takes focus.                                |
| ComboboxRoot 5692    | read-only-browse    | The highlight reports the `keyboard` reason.                                | Not reached.                                                           |
| ComboboxRoot 5725    | read-only-enter     | Enter leaves the editor empty and requests no value.                        | Not reached.                                                           |

Upstream closes 9608 with a controlled prop update. A native popup can only be held open for its exit through an event's `preventUnmountOnClose`, so the scene closes with Escape and supplies the late options in the same update as `open: false`.

## iPhone limits

- A hardware Tab inserts `\t` into an iOS text field. The `stock-tab` scene shows the same in a plain `TextInput`, so the library is not the cause. Line 348 stays partial.
- A touch opening leaves the popup editor unfocused, as upstream does for touch. The driver taps the editor before typing.
- A View has no keyboard focus on the iPhone. The driver can only see the editor blur or leave the tree, not the trigger take focus.
- A `TextInput` with `editable={false}` cannot become first responder, so hardware keys never reach a read-only Combobox.

## Product fixes

The iPhone runs found three faults, fixed in the commit before this receipt. The `ios-parent` control is the unfixed package.

- With ordinary autolinking, the popup editor key module never received the surface presenter, so Escape and arrow keys did nothing.
- A Combobox editor inside its popup had no arrow key binding.
- A binding requested in the same commit that mounted the editor was dropped.

## Android kept popup focus

In a `keepMounted` popup, the editor often did not take focus after a mouse open. The focus manager requested focus on the next frame. React Native's JavaScript state reported the editor as focused, but no native focus event arrived. Android's mounting layer runs view commands before pending mount items, so the command can reach a popup that is still hidden. The manager now waits three frames on Android when a Combobox popup was mounted while closed. Menu popups keep the single frame, because their submenus depend on that focus order.

Eight runs of each popup scene compare the package before and after on API 36. Each scene opens the popup twice. [Counts, hashes, callbacks and visible state](observations.json)

| Package | popup-enter                    | popup-escape                   |
| ------- | ------------------------------ | ------------------------------ |
| Parent  | 6 of 8 stopped at editor focus | 7 of 8 stopped at editor focus |
| Fixed   | 8 of 8 passed                  | 8 of 8 passed                  |

All nine Android scenes also passed in one run of the fixed package. After the wait was limited to Combobox popups and the branch was rebased, all nine passed again and each popup scene passed eight more runs. Lines 441 and 488 are complete: Android shows the whole case, and the iPhone reproduces the values after a tap on the popup editor.

An earlier experiment with the three-frame wait had two `popup-escape` runs where the second typed letter did not arrive after focus had passed. The fixed package runs above did not repeat it.

## Controls

Each broken package failed the same checks.

| Control                  | Change                                         | Failed scenes                                                                                    |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `no-enter`               | Enter selects nothing                          | tab-after-enter, popup-enter, select-restore                                                     |
| `no-read-only-keys`      | The read-only editor requests no keys          | read-only-browse, read-only-enter                                                                |
| `no-release`             | An interrupted reopen is ignored               | reopen-during-close                                                                              |
| `unfiltered-exit`        | The closing list drops its query               | filtered-exit                                                                                    |
| `keep-highlight-request` | A controlled close keeps the pending highlight | async-interrupted                                                                                |
| `ios-parent`             | The package without the iPhone fixes           | popup-enter, popup-escape, select-restore, reopen-during-close, filtered-exit, async-interrupted |

The first four controls ran before the last rewrite of the async-interrupted scene, so their fixture hash differs. The rewrite changed no other scene.

## Replay

Stage the Android app as for the [autofill replay](../combobox-autofill-android/README.md). Copy `App.jsx.template` to `App.jsx` and `metro.config.cjs.template` to `metro.config.cjs`, which records served modules per platform.

```sh
(cd "$APP" && stim start --json > "$RUN/metro.json")
python3 "$FIXTURE/run.py" --platform android --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android"
```

For the iPhone, build a React Native 0.88.1 community template app with the packed packages installed, run `pod install`, and build with `RCT_METRO_PORT` set to the Metro port. Start `idb_companion` for the simulator as described for the [dialog Tab replay](../dialog-ios-trap-tab/README.md).

```sh
python3 "$FIXTURE/run.py" --platform ios --udid "$UDID" --hid-socket "$SOCKET" --idb-python "$IDB_PYTHON" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/ios"
```

For a control, pack it, stage it, restart Metro and run its scenes.

```sh
python3 "$FIXTURE/make-control.py" no-release "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-release.tgz"
sh "$FIXTURE/../combobox-autofill-android/stage-control.sh" "$APP" "$RUN/no-release.tgz"
```
