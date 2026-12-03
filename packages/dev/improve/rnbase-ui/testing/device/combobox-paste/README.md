# Combobox clipboard paste on iOS

The fixture replays the pinned `src/combobox/root/ComboboxRoot.test.tsx:5283` with the public React Native Combobox. It uses the original `Darlinghurst` and `Sydney` options and keeps the default input opening behavior. The stock TextInput takes focus through `autoFocus`, before any touch or text change. The separate typed and controlled cases each start with a fresh Combobox.

Stage the built public React and utils package archives in a React Native 0.88.1 app with the `HelloWorld` entry. Use the [native Metro resolver](../collections/metro.config.cjs.template), copy `App.jsx.template` to `App.jsx`, and substitute the source commit and the React archive hash for `__RNBASE_SOURCE_FINGERPRINT__`. Save the same fingerprint in `source.txt` beside the app directory.

```sh
(cd "$RUN/app" && stim start --wait 45 --json > "$RUN/metro.json")
python3 -B packages/dev/improve/rnbase-ui/testing/device/combobox-paste/replay.py "$RUN" \
  --udid "$DEVICE_ID" --app-id "$APP_ID" --menu-gesture 108 260 144 260 180 260
(cd "$RUN/app" && stim logs --errors)
(cd "$RUN/app" && stim stop)
```

Use an exclusively available iPhone simulator with the retained Fabric Debug app. The coordinates above place all three gesture contacts in the blank area below the editor on the iPhone 17e. The replay checks that the editor is still empty and the list is still closed, then identifies and activates the UIKit Paste control from a fresh accessibility snapshot. The typed control uses agent-device text entry and verifies native key and change events. The controlled case updates `inputValue` and verifies that the option remains absent. The replay restores the simulator clipboard and the retained app preferences and releases its session.

The verified run used iPhone 17e on iOS 27.2 with React Native 0.88.1 Fabric and the packed public exports from `05c598b7fe3695e7997cfdafaa3a2e3c3214e66e`. Paste produced one `Darlinghurst` change on native editor tag 30 with event count 1. The query and open callbacks carried that same event with reason `input-change`. The focused editor displayed the committed value and the native list measured 258 × 34 pt. Typing on a fresh editor opened on `D` and produced 12 native text changes. The controlled update displayed the same final value without a change callback or open list.

The system edit menu action establishes paste provenance independently of the native `TextInput` payload. The browser `inputType: 'insertFromPaste'` assertion stays browser-specific. The recorded actions, native callbacks, snapshots, package fingerprints and cleanup receipts are in `/tmp/rnbase-combobox-paste-ios.BPQDsq`.
