# Keyboard focus after the mouse leaves a popup list

On Android, a Menu could clear the highlight from Item 1 while keeping keyboard focus on it. Pressing Enter then clicked Item 1 and closed the menu. This happened with a scrolling Menu.List, a plain Menu.List and items rendered directly inside Menu.Popup. The repair transfers focus to the list or popup when the pointer leaves the focused item. The plain list can receive that explicit focus while keeping its negative tab index. [Installed observations](observations.json)

The shared upstream declaration opens a popup with the mouse, hovers Item 1, moves to the outside After button and presses Enter. It checks for an empty highlight, the expected focus owner and zero item or value callbacks. MenuRoot line 427, SelectRoot line 464 and ComboboxRoot line 275 register the declaration. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L243)

| Component | Android keyboard focus after leaving Item 1                 | Enter after leaving          | Enter while hovering              |
| --------- | ----------------------------------------------------------- | ---------------------------- | --------------------------------- |
| Menu      | List when present, otherwise popup                          | Zero item clicks             | Clicks Item 1 once                |
| Select    | List inside popup                                           | Zero clicks or value changes | Clicks Item 1 and selects it once |
| Combobox  | Original editor, with its active-option description cleared | Zero clicks or value changes | Clicks Item 1 and selects it once |

The replay reads the highlight from the committed Fabric row and keyboard focus from the Android activity. UI Automator also reads the focused Combobox editor's state description before and after the move. The mouse moves to After's measured screen coordinates in every case. The Menu and Select modal surfaces intercept the destination move, while the departing item receives a mouse leave. The Combobox fixture also receives a move on After itself. [Scene](App.jsx.template) · [Driver](capture.py)

The emulator uses the React Native 0.88.1 Fabric host with pointer dispatch enabled. The stock configuration lacks idle mouse moves on these items. The original and packaged web components also pass the pinned DOM assertions in JSDOM. [Stock pointer measurements](../popup-list-resting-mouse-android/README.md) · [Android 15 window and nested-item checks](../../native-conformance/android-focus-scope/popup-list-mouse-leave.md)

## Reproduce

Stage the public React and Utils tarballs in a React Native 0.88.1 app linked to the Android keyboard module. The driver expects the upstream-e2e layout with both tarballs, a source-commit.txt and Metro's resolution.ndjson. Copy the fixture to App.jsx. Start Metro with `stim start --json` from the staged app and save the output to `$METRO`. Use an emulator with that host installed and pointer dispatch enabled.

```sh
platform="$ANDROID_HOME/platforms/android-36"
mkdir -p "$scratch/classes"
"$JAVA_HOME/bin/javac" --release 8 \
  -cp "$platform/android.jar:$platform/uiautomator.jar:$platform/optional/android.test.base.jar" \
  -d "$scratch/classes" "$fixture/EditorStateTest.java" "$fixture/../slider-otp/MouseInput.java"
"$JAVA_HOME/bin/jar" cf "$scratch/classes.jar" -C "$scratch/classes" .
PATH="$JAVA_HOME/bin:$PATH" "$ANDROID_HOME/build-tools/36.0.0/d8" \
  --min-api 30 --lib "$platform/android.jar" --output "$scratch/driver.jar" "$scratch/classes.jar"
adb -s "$SERIAL" push "$scratch/driver.jar" /data/local/tmp/rnbase-popup-list-leave.jar
python3 "$fixture/capture.py" --app "$STAGE" --metro "$METRO" --evidence "$scratch/results" \
  --serial "$SERIAL" --app-id "$APP_ID" --session popup-leave --jar /data/local/tmp/rnbase-popup-list-leave.jar
```

Run the same fixture on the parent packages to reproduce the three Menu failures. Both runs save the callbacks for the Enter press even when a focus assertion fails. Close the agent-device session, stop the task's Metro and remove the scratch jar from the emulator after the replay.
