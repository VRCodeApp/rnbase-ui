# Combobox active option on installed Android

The Android accessibility client read seven states from the same focused, editable node. ArrowDown opened on Item 0, a second ArrowDown moved to Item 1, and ArrowUp returned to Item 0. Escape cleared the description. Opening the closed list with ArrowUp exposed Item 11, and a second Escape cleared it. The accessible name stayed `Choices`. The public Combobox reported the matching highlights and both dismissals. [Observed states and archive identities](observations.json)

These are the Android counterparts of the Combobox registration at line 275 and the shared popup-list cases at lines 489, 502 and 617. The browser asserts that the focused editor points to the actual option by ID. Android supplies a label that two options can share. That run measured the editor through UI Automator. The keyboard replay below adds the literal browser ID check and TalkBack’s feedback for the same options. [Upstream fixture](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L275) · [Upstream helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L489) · [Mounted Android node and event checks](../../native-conformance/android-focus-scope/combobox-active-option.md)

## Replay

Use the installed React Native 0.88.1 Fabric test app on an Android API 36 emulator with the matching React and Utils packages. Stage `App.jsx.template` as the test app's `App.jsx`, start Metro with Stim and open the app with agent-device. Wait for the editor to appear. The UI Automator client needs the emulator's automation connection, so finish any active snapshot and release its instrumentation before running this probe. The commands use a scratch directory for the test jar. Set `FIXTURE` to this directory, `ANDROID_HOME` to the SDK and `ANDROID_SERIAL` to the emulator.

```sh
platform="$ANDROID_HOME/platforms/android-36"
mkdir -p classes
javac -source 8 -target 8 -classpath "$platform/android.jar:$platform/uiautomator.jar:$platform/optional/android.test.base.jar" -d classes "$FIXTURE/ActiveOptionTest.java"
jar cf classes.jar -C classes .
"$ANDROID_HOME/build-tools/36.0.0/d8" --min-api 30 --lib "$platform/android.jar" --output observer.jar classes.jar
adb push observer.jar /data/local/tmp/rnbase-active-option.jar
adb shell uiautomator runtest /system/framework/android.test.runner.jar /system/framework/android.test.base.jar /data/local/tmp/rnbase-active-option.jar -c 'rnbase.audit.ActiveOptionTest#testEditor'
adb shell rm -f /data/local/tmp/rnbase-active-option.jar
```

The test queries the installed app through Android's UI automation service, requests initial input focus, and sends keyboard events through Android's input command. The assertion compares `AccessibilityNodeInfo` identities across steps. Check for seven `editorNode` records and the final `OK (1 test)` in the runner output.

For the control, replace the `comboboxActiveOption` prop value with `undefined` in the packed `dist/native/combobox/input/ComboboxInput.native.js`, then restart Metro and relaunch the same APK. The editor keeps focus and the public callback reports Item 0. The service reads a null state description on the first ArrowDown.

## Enter, Space, Escape and the list boundaries

With the stock Android key settings, Enter and Space each clicked Item 1 once, committed it once and closed the popup. Escape closed it with neither callback. Moving past either end cleared the highlight and kept the list open. UI Automator received each state-description event from the original focused editor. A control that retained the last option label in the packed Combobox input passed the opening steps and produced the same application callbacks, then missed the clearing event in all five cases. [Installed observations and package hashes](terminal-keys.json)

In a separate run, TalkBack 16 received the changes on the editor named Choices and requested speech for each highlighted option. Clearing the highlight produced an empty speech selection. The paced Down, Down, Up sequence produced completed TTS utterances for Item 0, Item 1 and Item 0. During faster sequences TalkBack sometimes queued a label and moved on before completing it. The emulator ran with audio output disabled. The web export from the same archives exposed the ID of the highlighted option, cleared the attribute at both edges and on close, and kept focus on the original editor. Both boundary declarations (841 and 859) and Escape (958) now have full coverage. Four declarations (489, 502, 617 and 629) remain partial for exact target identity on Android when options have identical labels. The pinned data uses twelve unique labels. [Terminal-key verifier](verify-terminal-keys.py)

For the Android replay, use the build commands above and start each method on a fresh app launch. Replace `testEditor` with `testEnter`, `testSpace`, `testEscape`, `testFirstEdge` or `testLastEdge`. Collect the runner output as `matched-<case>-observer.log` and the app process’s ReactNativeJS logcat as `matched-<case>-app.log`. Repeat with the single-member stale-label control under the prefix `stale`. The control stores the last non-null active option label in a ref and continues to supply it when the current label clears.

For the TalkBack replay, enable verbose output and accessibility event logging in the emulator’s TalkBack developer settings. After releasing UI Automator, start the app with TalkBack bound, press Tab to focus the editor, and deliver the same key sequences. Save the app and TalkBack PID logs for each run under `speech-<case>-app.log` and `speech-<case>-talkback.log`, and save the final accessibility service dump as `speech-final-services.txt`. For `MoveBack`, allow eight seconds after Tab and three seconds between successive arrow keys so the feedback can finish.

For the browser replay, stage the same public React and Utils archives with their peers in a scratch directory. Copy `Web.jsx.template` to `fixture.jsx`, run `bun build fixture.jsx --target browser --outfile bundle.js`, and serve an HTML page on localhost with a div named `app` and the module script `bundle.js`. Open the page in a named headless Camoufox session and run `run-code --filename web-replay.js.template` in that session. Save its result as `web-result.txt`. Run the verifier against all captures to reproduce the receipt.

```sh
python3 verify-terminal-keys.py "$captures" "$react_archive" "$utils_archive" "$stale_react_archive" "$apk"
```
