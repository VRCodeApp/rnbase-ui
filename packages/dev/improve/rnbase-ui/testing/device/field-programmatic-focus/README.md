# Programmatic changes before Field focus

FieldRoot lines 2895 and 2919 start with an uncontrolled Field.Control whose default value is `foo`. A consumer replaces the text through the mounted editor ref and then focuses it. On the iPhone 17e simulator running iOS 27.2, the native accessibility tree reported the following text on the same Fabric editor in each row.

| Upstream line | Initial | After stale command | After accepted command, before focus | After focus | After typing X |
| ------------- | ------- | ------------------- | ------------------------------------ | ----------- | -------------- |
| 2895          | foo     | foo                 | empty                                | empty       | X              |
| 2919          | foo     | foo                 | abc                                  | abc         | abcX           |

The accepted command wrote at event count zero and placed the caret at the end. Both editors remained unfocused until the separate focus request. Each reported one focus event on the original host. Only typing emitted an editor change, followed by a single Field value callback. The renderer tests also count writes across the focus rerender. Introducing an extra clear in the packed Field focus handler failed both tests. [Device observations](traces.json) · [Exact packed source and module hashes](identity.json) · [Renderer tests](../../native-conformance/field-programmatic-focus.native.test.tsx)

## Replay

Stage both archives in a compatible retained React Native 0.88.1 Fabric consumer using the range indicator staging script. Set RUN to a fresh directory, SEED to the retained consumer, ARCHIVES to the two tarballs, SOURCE to the build commit and DEVICE_ID to the simulator identifier. Run these commands from the repository root.

```sh
device=packages/dev/improve/rnbase-ui/testing/device
bash "$device/range-indicators/stage.sh" "$RUN/app" "$SEED" "$ARCHIVES" "$SOURCE"
cp "$device/field-programmatic-focus/App.jsx.template" "$RUN/app/App.jsx"
cp "$device/../native-conformance/combobox-native-text-command.ts" "$RUN/app/nativeTextCommand.ts"
(cd "$RUN/app" && STIM_METRO_PORT=8087 STIM_METRO_CACHE="$RUN/cache" stim start --reset-cache --wait 45 --json > "$RUN/metro.json")
python3 -B "$device/field-programmatic-focus/replay.py" "$RUN" --udid "$DEVICE_ID"
(cd "$RUN/app" && stim stop)
```

The driver verifies the loaded fixture, command helper and public Field modules against the Metro source map and packed archive. It restores the simulator boot state and retained app preferences. To verify the saved values, focus and callbacks offline, run `python3 -B replay.py . --verify` from this directory.
