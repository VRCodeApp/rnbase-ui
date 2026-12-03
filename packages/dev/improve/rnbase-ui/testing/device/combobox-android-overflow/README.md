# Combobox Home and End on retained Android

The packed public `Combobox.Root` and stock `Combobox.Input` revealed both ends of the pinned text `this is a very long combobox value` at width 64 and font size 20. The retained API 36 Fabric app matched a stock React Native 0.88.1 `TextInput`. Android accessibility reported both OS selection endpoints and input focus. React Native independently emitted the same selection and reported the horizontal viewport through `onScroll`. [Pinned Base UI originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/input/ComboboxInput.test.tsx#L505-L575) · [Device observations](viewport-observations.json)

| Checkpoint                                                              | OS selection            | Native horizontal offset |
| ----------------------------------------------------------------------- | ----------------------- | ------------------------ |
| Overflow after typing                                                   | `[34, 34]`              | 639 px                   |
| Overflow after Home                                                     | `[0, 0]`                | 0 px                     |
| Overflow after End                                                      | `[34, 34]`              | 639 px                   |
| Overflow after Left                                                     | `[33, 33]`              | 639 px                   |
| Overflow after Right                                                    | `[34, 34]`              | 639 px                   |
| `banana` after Home                                                     | `[0, 0]`                | Stable                   |
| `apple` after End, first from the typed endpoint and then from offset 4 | `[5, 5]` in both trials | Stable                   |

The short editors emitted no scroll events and their glyph pixels stayed fixed. The overflow editor retained its text, caret and viewport when Home or End went to another focused editor. Each editor kept its text during its own navigation keys. In order from left to right, the image shows the typed overflow, Home, End and Left. The analysis matches dark glyph pixels against an unclipped reference drawn by the same public input with the same font and padding. It excludes the magenta caret from the pixel mask. The best matches agreed with every native offset after conversion from RN device-independent units at a pixel density of 2.625. [Captured editor crops](overflow-viewport.png) · [Pixel registration](check_viewport.py)

The retained keyboard's `qwerty2` evdev `KEY_HOME` opened the launcher in a separate trial. The successful replay sends Android `KEYCODE_MOVE_HOME` and `KEYCODE_MOVE_END` with source `keyboard` through InputDispatcher. Text and arrow keys use the emulator's emulated hardware keyboard. The fixture suppresses the soft keyboard and auto-capitalization so the literal input is comparable across the Combobox and plain TextInput. The installed bridge delivered zero JS `onKeyDown` callbacks for these checkpoints. The Android editor, selection events and screenshots supply the device evidence.

The mounted Android API 35 JVM test read `ReactEditText.getScrollX()` directly. A 168 px wide editor at 53 px font size had a nominal maximum of 638 px from its Android horizontal scroll range minus the inner viewport. Android used 639 px at the final caret and reported that it could scroll no farther right. Home returned to exactly zero with no further leftward scrolling. The short control had a nominal maximum and direct offset of zero. [Mounted JVM fixture](jvm/src/test/java/ComboboxEditorOverflowTest.java) · [JVM observations](android-jvm.txt)

The exact-title renderer partials verify the stock host, retained focus and text, and uncanceled editor defaults for Home and End. The overflow fixture supplies the modeled Home selection notification before dispatching End. The source browser checks for HTML width and `scrollLeft`, and keyboard routes on other platforms, remain separate. The Android replay reproduced stock behavior across controls, so the change adds coverage and leaves the product implementation untouched. [Renderer partials](../../native-conformance/combobox-native-caret.native.test.tsx)

## Replay

Use the released API 36 `stim-app` emulator and the retained React Native 0.88.1 Fabric `com.helloworld` APK. The matching agent-device snapshot helper must already be present. Before booting, confirm the AVD is stopped and unclaimed. Boot it read-only with a free console and controller port.

```sh
agent-device device status --platform android --serial emulator-5556 --json
adb devices -l
"$ANDROID_HOME/emulator/emulator" -avd stim-app -port 5556 -read-only \
  -no-snapshot-load -no-snapshot-save -no-window -no-audio -grpc 8556 -grpc-use-token
```

Set `seed` to a compatible bare RN staging app with its dependencies, `fixture` to this directory, and `run` to a fresh directory. Pack the source revision and stage a dedicated workspace. The example records the source before moving into the staging directory.

```sh
source=$(git rev-parse HEAD)
mkdir "$run/archives"
vp run pack:rn
cp npm/@rnbase-ui/react/rnbase-ui-react-0.1.0.tgz "$run/archives/"
cp npm/@rnbase-ui/utils/rnbase-ui-utils-0.1.0.tgz "$run/archives/"
bash "$fixture/../range-indicators/stage.sh" "$run/app" "$seed" "$run/archives" "$source"
cp "$fixture/../../native-conformance/combobox-android-overflow-fixture.tsx" "$run/app/App.tsx"
rm "$run/app/App.jsx"
cd "$run/app"
stim start --reset-cache --json > "$run/metro.json"
python3 "$fixture/replay.py" --app "$run/app" --metro "$run/metro.json" \
  --serial emulator-5556 --evidence "$run/retained"
python3 "$fixture/check_viewport.py" "$run/retained"
stim logs --errors --json
stim stop
adb -s emulator-5556 emu kill
```

The replay checks the packed public Combobox entry and five runtime and utility modules against the Android source map and resolution trace. The app is stopped, preferences restored, and secure settings, package versions, reverse routes and claims checked against intake. The read-only boot preserves AVD data. [Release checks](release.json)

The JVM uses Gradle 9.4.1 with JDK 17 and the API 35 Android and RN 0.88.1 dependencies listed in the existing [Android wheel harness](../../native-conformance/android-number-field-wheel/README.md). It runs a Java-only test task.

```sh
gradle --offline --no-daemon -p "$fixture/jvm" test \
  -PandroidJar="$ANDROID_HOME/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

## RTL editor caret

The pinned Gecko input test at line 24 sets the direction provider to RTL, focuses an editor containing `apple`, and expects Home at offset 5 and End at 0. On the retained API 36 Fabric emulator, the public Combobox and the RTL stock TextInput both reached Home at 0 and End at 5. Changing the text to `תפוח` yielded Home at 4 and End at 0 in both editors. The LTR Combobox with `apple` reached 0 and 5. A second Home restored each editor's first endpoint. All five retained input focus and the original text throughout their key sequence. [Recorded OS selections and archive hashes](rtl-caret.json)

The replay sends Android editor Home and End through InputDispatcher and reads the collapsed selection from the focused Android accessibility node. Native selection callbacks agreed with the final Home checkpoint in every case. None of the three public editors emitted a JavaScript key callback. The source row remains browser-only for Gecko's treatment of Latin text under RTL. [Public and stock fixture](../../native-conformance/combobox-android-rtl-caret-fixture.tsx)

Use the staging steps above with `combobox-android-rtl-caret-fixture.tsx` as `App.tsx` and pass `--rtl` to `replay.py`. The captured package came from `6b9a90c3`. The replay uses Python with Pillow available to its shared device helpers. The app-close foreground probe timed out during cleanup. The subsequent checks confirmed that the app was stopped and that its preferences, installed packages, settings, APK identity and device claims matched intake. The simulator returned to its initial stopped state.
