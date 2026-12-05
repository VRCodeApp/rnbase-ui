# Android Radio focus loop

The retained Pixel 6 Android 16 emulator passed the exact `test/e2e/index.test.ts:169` focus sequence on React Native 0.88.1 Fabric. The three public `Radio.Root` hosts used the pinned Fuji, Gala and Granny Smith values, in that order, with Fuji selected by default. The native fixture associates the original label text with each radio and preserves the original caption and indicators. [Recorded observations](radio-android-observations.json)

| Input         | Android focused radio | Android checked radio | App focus callback |
| ------------- | --------------------- | --------------------- | ------------------ |
| Initial state | None                  | `one`                 | None               |
| Tab           | `one`                 | `one`                 | `one`              |
| ArrowRight    | `two`                 | `two`                 | `two`              |
| ArrowLeft     | `one`                 | `one`                 | `one`              |
| ArrowLeft     | `three`               | `three`               | `three`            |

Android's hardware keyboard input route supplied `KEYCODE_TAB`, `KEYCODE_DPAD_RIGHT`, and the two `KEYCODE_DPAD_LEFT` presses. Agent-device snapshots independently observed the input-focus and checked flags. The first Tab produced a focus callback without a JavaScript key phase. Each arrow produced the corresponding `onKeyDown` on the radio that already held focus and one selection change with reason `none`. Blur and focus callbacks followed the old and new hosts. This run delivered no JavaScript key-up callbacks. A second snapshot with no input and a Shift-only hardware press after the exact sequence produced no focus or selection changes.

The replay used the packed React and Utils archives built from `cfa998ff`. Metro resolved the public native exports, and its source map matched the packed Radio and RadioGroup module bytes and the staged fixture. The installed APK matched the retained `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae` artifact before and after. The retained APK predates the newer Android Dialog, Toast and button bridge code in the trunk archive. The observed Radio route uses the stock APK's existing native view keyboard registration and focus command. No APK build, install, or runtime repair was needed.

## Replay

Reserve a compatible emulator with the retained Debug APK already installed. Capture the installed APK digest, both React Native debug preference files, the default IME and accessibility settings, and the Android reverse mappings before opening the app. Supply the original retained app staging directory and the directory containing both packed archives to the established e2e staging script.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/upstream-e2e"
bash "$fixture/stage.sh" "$RUN/app" "$SEED" "$PACKS" "$COMMIT"
cp "$fixture/RadioAndroidApp.jsx.template" "$RUN/app/App.jsx"
cd "$RUN/app"
stim start --json > "$RUN/metro.json"
python3 "$fixture/radio-android-replay.py" --app "$RUN/app" --metro "$RUN/metro.json" \
  --serial "$SERIAL" --evidence "$RUN/evidence" --no-relaunch
stim logs --errors --json
stim stop
```

Use `--no-relaunch` when the retained app process is already stopped. The session leaves the existing IME in place. The driver writes the complete snapshots, action receipts, callback history and pack verification under the evidence directory. If agent-device's close check times out, verify the app process is stopped and use its isolated daemon state directory to release its claim before handoff. Restore the saved preference files and Android settings and confirm the same APK digest and reverse mappings. The recorded run completed all checkpoints before a close foreground-probe timeout. The app process had stopped, and the claim and Metro port were released after restoration.

This capture adds one exact Android device pass to the Radio declaration. The pinned renderer replay remains partial and independently verifies the focus request path without OS input. Browser key events, other native targets and other keyboard transports remain separate.

The current replay continues to four two-radio cases after the original focus loop. A fixture button focuses the first host through its public ref, then Down and Up exercise accepted selection, cancellation, a read-only group, and a disabled destination. The driver checks Android focus and checked flags, Field state and callback identity at each checkpoint. The new sequences have mounted API 35 Activity evidence. The installed capture above covers the original three-radio loop. [RadioGroup selection audit](../../native-conformance/android-focus-scope/radio-arrow-selection.md)
