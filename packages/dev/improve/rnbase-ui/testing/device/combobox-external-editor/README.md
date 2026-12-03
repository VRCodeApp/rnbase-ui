# External-editor Combobox on iOS

This is the native replay of `src/combobox/root/ComboboxRoot.test.tsx:1343`. It keeps the Outside control, stock external TextInput, trigger, and Apple and Banana list in their original order.

The iPhone 17e running iOS 27.2 and React Native 0.88.1 Fabric loaded the public packages built from `6531b6c1af9d99e4c988a1987770cc55021a7d41`. The React tarball SHA-256 was `4d7d6bfa50d62217452ab582f1c90600f11859dadc2aa4a2e209e5fb5fcfc0dc`.

Before open, the trigger and Outside were accessible. Tapping the editor made native tag 8 first responder and opened a list containing Apple and Banana. The iOS accessibility tree omitted the trigger and retained the focused editor, both options, and Outside. Typing `Ap` left Apple available. Selecting Apple closed the list, restored the trigger, and left the same editor focused with `Apple` displayed. On a second opening, tapping Outside invoked its own handler and dismissed the list with `outside-press`.

The standalone native fixture replaces the `App.jsx` entry of the retained app. Install the packed public packages in its app directory and substitute the commit and React archive hash for `__RNBASE_SOURCE_FINGERPRINT__`. Record the same fingerprint in `source.txt` beside the app directory.

```sh
(cd "$RUN/app" && stim start --wait 45 --json > "$RUN/metro.json")
python3 -B packages/dev/improve/rnbase-ui/testing/device/combobox-external-editor/replay.py "$RUN" \
  --udid "$DEVICE_ID" --app-id "$APP_ID"
(cd "$RUN/app" && stim logs --errors)
(cd "$RUN/app" && stim stop)
```

The replay restores the prior simulator boot state and retained app preferences. The verified focus events, accessibility snapshots, Metro resolution and cleanup receipts are in `/tmp/rnbase-combobox-external-ios.IVn7T0`. The original includes browser inertness for an unrelated outside control. On this native surface that control remains accessible and actionable while the external editor is reachable.
