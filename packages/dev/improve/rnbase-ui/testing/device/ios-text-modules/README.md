# NumberField and OTP iOS modules with ordinary autolinking

React Native 0.88.1 creates an interop module registered at build time with a bare `new`, so `setSurfacePresenter:` is never called. Three package modules depended on it. On an iPhone 17e simulator running iOS 27.2, an ordinarily autolinked app ran the same scenes with the parent package and with each module declared a TurboModule. [Steps, callbacks, hashes and controls](observations.json)

| Module                   | Parent package                                                                   | Fixed package                           |
| ------------------------ | -------------------------------------------------------------------------------- | --------------------------------------- |
| `RnbaseNumberFieldPaste` | A `classifyNativePaste` field reported a paste as `input-change`.                | The paste reports `input-paste`.        |
| `RnbaseOtpMarkedText`    | Every marked keystroke committed. All six OTP composition scenes failed.         | The six scenes pass.                    |
| `RnbaseOtpPaste`         | Both paste scenes passed, but the probe read no surface presenter on the module. | The scenes pass with the presenter set. |

`RnbaseOtpPaste` binds editors from UIKit focus notifications. Its presenter only serves an editor already focused when it registers, and no scene reached that case, so no visible failure is claimed for it.

## Upstream cases

| Upstream line        | iPhone, fixed package                                                                        | Android API 36                              |
| -------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------- |
| NumberFieldRoot 2686 | Persian, Arabic-Indic, fullwidth and Han glyphs stay, with 123 reported as `input-paste`.    | The same four through the system clipboard. |
| OTPFieldInput 174    | `d`, `dd`, `ddd` stay in slot one with no callback. Unmarking commits once and focuses four. | Not run on an installed app.                |
| OTPFieldInput 206    | `1a` reports one invalid value and one change of `1` after unmarking.                        | Not run.                                    |
| OTPFieldInput 235    | A HID Backspace deletes the mark with no callback and keeps slot three focused.              | Not run.                                    |
| OTPFieldInput 270    | Finishing after `disabled` or `readOnly` leaves six empty slots and no callback.             | Not run.                                    |

The OTP composition cases use `setMarkedText` and `unmarkText` from the probe, not an installed input method, so they stay partial.

## Controls

The parent package is the iPhone control. On Android, `make-control.py` removes the NumberField clipboard boundary handler, and the same replay reports `input-change`.

## Native code correction

Until 2026-12-08 the Android app here compiled the library's Java from a different scratch app, because a copied autolinking cache named it. The JavaScript was the recorded package. The Android number paste scene passed again on a correctly linked app. See `relinkedNative` in `observations.json`. The Android controls were also rebuilt on that app, and each failed on a behavior check. See `rebuiltControls`.

## Replay

Build a React Native 0.88.1 community template app with the packed packages, run `pod install`, and build it. Copy `App.jsx.template` to `App.jsx` and `metro.config.cjs.template` to `metro.config.cjs`. Start `idb_companion` as for the [dialog Tab replay](../dialog-ios-trap-tab/README.md).

```sh
xcrun -sdk iphonesimulator clang -dynamiclib -arch arm64 -mios-simulator-version-min=17.0 -fobjc-arc \
  -framework UIKit -framework Foundation -o "$RUN/probe.dylib" "$FIXTURE/probe.m"
(cd "$APP" && stim start --reset-cache --json > "$RUN/metro.json")
python3 "$FIXTURE/run.py" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/ios" --probe "$RUN/probe.dylib" \
  --udid "$UDID" --hid-socket "$SOCKET" --idb-python "$IDB_PYTHON"
```

For Android, copy `NumberPasteAndroid.jsx.template` to the staged app's `App.jsx`.

```sh
python3 "$FIXTURE/run-android.py" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android" --serial "$SERIAL"
```
