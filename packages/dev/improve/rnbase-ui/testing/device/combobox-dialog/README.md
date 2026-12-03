# Retained Combobox Dialog focus on iOS

The screen uses the same four single and multiple query rows as the pinned Combobox Root fixture. It records the actual native host targeted by the popup's accessibility focus request alongside the TextInput's imperative focus state, the RN input registry and the focus notification. A button issues a separate TextInput focus command as a positive control.

The verified run used the retained Fabric app `dev.improve.rnbase.fabric21dff9` on iPhone 17e iOS 27.2. Metro served the packed native exports built from `b1402993718d594be4e96956613a0ff1cfd8e493`. The React archive SHA-256 was `770f67ac308d688acce6c91db9599999cb98417ec78eb352b98c3193a9d54d84`. The utils archive SHA-256 was `983b30b9aaad59ee12ec415195c87a00a2eeea5dd61de6c73586aa20f34b03d3`.

Every open and reopen requested accessibility focus on the Dialog popup. At the initial sampling point, all eight editor refs reported unfocused and were outside the TextInput registry. All four positive controls became first responder and emitted editor focus. In one row the imperative sample reported focus before the focus notification reached JavaScript. Each reopen mounted a fresh native TextInput host. The two nonempty rows received real software-keyboard text. Every Dialog open and button close carried the exact native event received by the triggering public component, and each open identified its trigger host.

Copy the template into the retained app as `App.jsx`. Substitute the source commit and React archive hash for `__RNBASE_SOURCE_FINGERPRINT__`, using the exact displayed string as the replay's `--source`. Install both packed dependencies in the app and save the Stim start JSON as `metro.json` beside the app directory.

```sh
(cd "$RUN/app" && stim start --wait 45 --json > "$RUN/metro.json")
python3 packages/dev/improve/rnbase-ui/testing/device/combobox-dialog/replay.py "$RUN" \
  --udid "$DEVICE_ID" --app-id "$APP_ID" --source "$SOURCE_FINGERPRINT"
(cd "$RUN/app" && stim logs --errors)
```

Release the replay's agent-device session and stop the Stim workspace when finished. The original run's resolved package paths, focus samples, raw client records and teardown receipts are in `/tmp/rnbase-combobox-retained-ios.NESRJu`.
