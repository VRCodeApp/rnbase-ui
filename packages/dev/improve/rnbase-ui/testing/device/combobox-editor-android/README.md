# Combobox active option on installed Android

The Android accessibility client read seven states from the same focused, editable node. ArrowDown opened on Item 0, a second ArrowDown moved to Item 1, and ArrowUp returned to Item 0. Escape cleared the description. Opening the closed list with ArrowUp exposed Item 11, and a second Escape cleared it. The accessible name stayed `Choices`. The public Combobox reported the matching highlights and both dismissals. [Observed states and archive identities](observations.json)

These are the Android counterparts of the Combobox registration at line 275 and the shared popup-list cases at lines 489, 502 and 617. The browser asserts that the focused editor points to the actual option by ID. Android supplies a label that two options can share. The three registrations retain their partial status. Accessibility-focus following and TalkBack speech remain unmeasured. [Upstream fixture](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L275) · [Upstream helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L489) · [Mounted Android node and event checks](../../native-conformance/android-focus-scope/combobox-active-option.md)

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
