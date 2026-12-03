# Combobox item URL delivery on Android

The pinned source is `packages/react/src/combobox/item/ComboboxItem.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Its link-handling group runs in JSDOM.

| Declaration | Pinned assertion                                                                                         | Android Fabric observation                                                                                                                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 338         | Clicking an item rendered as an anchor with `/somewhere` leaves the editor empty and the listbox open.   | A stock responder tap and a focused editor's ArrowDown then Enter each launch Chrome once and load their own scheme-qualified loopback URL. The state is open, empty and unselected during activation, at backgrounding and after Android Back. |
| 370         | Clicking `#section` leaves the editor empty and closes the listbox. This is the browser's fragment case. | The bare `#section` native control has no document to navigate. It selects `one` and closes with zero URL intents. Browser hash routing and any actual fragment navigation are outside this replay.                                             |
| 398         | Clicking an anchor without `href` selects `one` and closes the listbox.                                  | The stock tap selects `one`, updates the editor and closes the popup once, with zero URL intents.                                                                                                                                               |

The fixture uses the public `Combobox` and `host("a")` exports. It renders the stock anchor as the option and records its `onPress` and the item's `onClick` without intercepting either event or replacing `Linking`. The two callbacks share one event and the option's current target. For the keyboard trial, Android's stock input transport sends `KEYCODE_DPAD_DOWN` and `KEYCODE_ENTER` to the focused single-line editor with Gboard visible. The app received one `submitEditing`, one Enter, and one item activation. That is emulator key injection through Android and the editor, with the IME in place.

Android's activity log masks the URL path and query. The local server records the full request, and Chrome exposes both the fixture's unique heading and the matching address bar. Together those records identify the destination. The app UID emitted one `ACTION_VIEW` per link trial. Chrome's internal forwarding belongs to Chrome's UID. Each run uses fresh paths and the server returns `Cache-Control: no-store`. [Device evidence](evidence.json)

The installed Debug APK was the retained `com.helloworld` build with React Native 0.88.1, React 19.3.1 and Fabric, on the Pixel 6 AVD `stim-app` with Android 16 API 36. The local APK file and installed APK had matching SHA-256 before and after execution. A fresh pack from `f851f0c4` matched both exercised archives, and all 227 resolved Metro modules matched the staged files and archive entries. The observed URL handoff required no package repair. Physical hardware keys, iOS, browser page and fragment navigation, and third-party destinations remain outside this evidence.

## Replay

Use an exclusive, powered-off retained AVD and a compatible staged React Native app with dependencies already present. Boot the existing emulator with its user data in a disposable copy-on-write session. Pass an unused emulator port and use that serial throughout.

```sh
"$ANDROID_HOME/emulator/emulator" -avd stim-app -port 5556 \
  -read-only -no-snapshot-load -no-snapshot-save -no-window -no-audio
```

From the repository, set `FIXTURE` to the absolute path to this directory, `SEED_APP` to the staged app, and `RETAINED_APK` to the local reference APK. Wait for `adb -s emulator-5556 shell getprop sys.boot_completed` to print `1`.

```sh
vp run pack:rn
trial=$(mktemp -d)
mkdir "$trial/archives"
cp npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz "$trial/archives/"
cp npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz "$trial/archives/"
bash "$FIXTURE/../range-indicators/stage.sh" "$trial/app" "$SEED_APP" "$trial/archives" "$(git rev-parse HEAD)"
cp "$FIXTURE/App.jsx.template" "$trial/app/App.jsx"
mv "$trial/app/metro.config.js" "$trial/app/packed-native.metro.cjs"
cp "$FIXTURE/metro.config.cjs.template" "$trial/app/metro.config.js"
cd "$trial/app"
stim start --reset-cache --json > "$trial/metro.json"
python3 "$FIXTURE/replay.py" --metro "$trial/metro.json" --serial emulator-5556 \
  --retained-apk "$RETAINED_APK" --evidence "$trial/evidence"
stim stop
adb -s emulator-5556 emu kill
```

The Metro middleware serves the HTML on the same isolated host. The replay opens the app with agent-device and preserves the Android IME. It adds a temporary reverse mapping for the loopback URL and removes that mapping on exit. If Chrome shows first-run prompts in the disposable session, the driver chooses **Use without an account** and **No thanks** for notifications. Shutting down the read-only AVD discards the temporary browser and app state. The replay only reads the APK, device identity and archive bytes.
