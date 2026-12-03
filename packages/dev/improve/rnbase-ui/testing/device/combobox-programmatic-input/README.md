# Programmatic Combobox text on iOS

This replay follows `src/combobox/root/ComboboxRoot.test.tsx:5259` with its external editor and the original Darlinghurst and Sydney options. The public Root leaves `inputValue` uncontrolled. One row uses the default stock editor, and the other uses the public render callback to leave the native TextInput without a `value` prop while forwarding the Combobox handlers and ref.

In each row, the focused editor starts empty with the list closed. A `setTextAndSelection` command with event count `-1` tests the rejection path. A count-0 command writes `Darlinghurst` and places the caret at 12 on that same mounted native ref. The replay reads the actual editor text and checks the list remains closed. Agent-device then types `X` into the same editor. The resulting native change must carry `DarlinghurstX`, target the same host and open the list. The trace ties the public input and opening callbacks to that exact native event.

Use the retained React Native 0.88.1 Fabric app and the packed public React Native exports. Copy `App.jsx.template` to `App.jsx` and [the shared command helper](../../native-conformance/combobox-native-text-command.ts) to `nativeTextCommand.ts` in the staged app. Substitute the exact source revision and React tarball hash for `__RNBASE_SOURCE_FINGERPRINT__` and put the same string in `source.txt` beside the app directory.

```sh
(cd "$RUN/app" && stim start --wait 45 --json > "$RUN/metro.json")
python3 -B packages/dev/improve/rnbase-ui/testing/device/combobox-programmatic-input/replay.py "$RUN" \
  --udid "$DEVICE_ID" --app-id "$APP_ID"
(cd "$RUN/app" && stim logs --errors)
(cd "$RUN/app" && stim stop)
```

In React Native 0.88.1, the iOS Fabric command changes the backing text and state while `_comingFromJS` suppresses the editor's change and selection delegates. On Android, `ReactEditText` disables text diffing around its JS-origin replacement and the text watcher returns before dispatching a change. The pinned web case dispatches a synthetic DOM change event without `inputType`. The native command changes the displayed text without supplying a change event for Combobox to classify.

## Verified replay

The iPhone 17e simulator ran iOS 27.2 using the retained React Native 0.88.1 Fabric app. Metro resolved the public native Combobox export from the packed `d046f53b0be8007400116143d002d8f520a1d554` build. The React tarball SHA-256 was `8e38549776aee462e598eca9da252e775305222282e77a83f5ba7bac14938be7`.

| Editor              | Fabric tag | Rejected command                                     | Accepted command                                               | Typed control                                    |
| ------------------- | ---------- | ---------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------ |
| Default stock       | `24`       | Count `-1` left the editor empty and the list closed | Count `0` displayed `Darlinghurst` without a change or opening | `X` produced `DarlinghurstX` and opened the list |
| Native uncontrolled | `74`       | Count `-1` left the editor empty and the list closed | Count `0` displayed `Darlinghurst` without a change or opening | `X` produced `DarlinghurstX` and opened the list |

Both edits reported event count `1` and the original native target. Each trace ties the same native event to the public input-value and list-opening callbacks with the `input-change` reason. The iOS payload contained `eventCount`, `selection`, `target`, `text`, and `timeStamp`. After capture, the simulator returned to shutdown with its app preferences restored and Metro stopped. Android evidence comes from the pinned host source.
