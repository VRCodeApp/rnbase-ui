# Combobox reopening during the close on installed Android

On an API 36 emulator, the React Native 0.88.1 Fabric app passed 15 upstream cases that reopen or edit a Combobox while it is closing. Text, Escape and Delete arrive as Android key events, and buttons, the trigger, the editor and options receive injected mouse presses. The driver reads the editor, its focus, the mounted options and the empty message from Android's accessibility tree, and the open and ending phases from the public Popup state. [Steps, callbacks, package hashes and controls](observations.json)

Upstream holds the closing phase with a ten second CSS animation. These scenes hold the same phase with the public `preventUnmountOnClose` detail. No React Native animation runs, so these results say nothing about animation timing or painted frames.

| Upstream line | Scene             | Installed result                                                                                          |
| ------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| 1033          | typed-query       | Typing `b` into the closing editor reopened it with `apb`, the empty message and no option.               |
| 6293          | mirrored-clear    | The controlled reopen kept `apple` and listed all three fruit.                                            |
| 6363          | refetch           | `app` survived the reopen and a replaced `items` array.                                                   |
| 6428          | typing-reopens    | Typing the deleted `e` reopened with `apple` still filtering to one option.                               |
| 6481          | multiple-reclose  | The reopened editor was empty, and closing again emitted no input change.                                 |
| 6541          | sync-refresh      | The keystroke `a` stayed while `items` refreshed synchronously.                                           |
| 6604          | controlled-reopen | The controlled reopen showed an empty editor and all options, and the next close emitted no input change. |
| 6703          | mirrored-blank    | A mirrored selection reopened blank with all options.                                                     |
| 6772          | preset            | `banana`, set in the same batch as the reopen, stayed without an input clear.                             |
| 6855          | selection-reopens | Selection reopened with `apple` and every option.                                                         |
| 7832          | pending-clear     | One empty `input-clear` call arrived with no item-press flag and a `base-ui` event.                       |
| 7917          | outside-release   | The outside editor reopened empty with `banana` listed.                                                   |
| 8153          | stable-content    | Clearing the closing editor left `apple` and `apricot` without `banana`.                                  |
| 8214          | deferred-clear    | The popup editor reopened empty with the full list.                                                       |
| 8296          | controlled-empty  | Reopening an already empty controlled input emitted no input change.                                      |

Two arrangements differ from upstream. The 6293 popup has no trigger or outside input, and without an anchor Android showed nothing, so the scene anchors it to its open button. In 6604 the last Escape follows a press on the editor, because a native key needs a focused target. The 1033 and 8153 scenes focus the closing editor through its ref from a separate button.

## Controls

`make-control.py` breaks one part of the root's close or reopen handling. Each scene failed under at least one control.

- `no-release` ignores an interrupted reopen.
- `no-freeze` stops freezing the query that filters the closing list.
- `clear-always` clears the input on every interrupted reopen.
- `keep-closed-input` keeps an outside editor's text when a multiple Combobox closes.

## Native code correction

Until 2026-12-08 the Android app here compiled the library's Java from a different scratch app, because a copied autolinking cache named it. The JavaScript was the recorded package. All matched scenes passed again on a correctly linked app. See `relinkedNative` in `observations.json`. The Android controls were also rebuilt on that app, and each failed on a behavior check. See `rebuiltControls`.

## Replay

Stage the app as for the [autofill replay](../combobox-autofill-android/README.md), then copy this directory's fixture and run the driver.

```sh
cp "$FIXTURE/App.jsx.template" "$APP/App.jsx"
(cd "$APP" && stim start --json > "$RUN/metro.json")
python3 "$FIXTURE/run.py" --app "$APP" --serial "$SERIAL" --metro "$RUN/metro.json" --evidence "$RUN/matched"
python3 "$FIXTURE/make-control.py" no-release "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-release.tgz"
(cd "$APP" && stim stop)
sh "$FIXTURE/../combobox-autofill-android/stage-control.sh" "$APP" "$RUN/no-release.tgz"
```
