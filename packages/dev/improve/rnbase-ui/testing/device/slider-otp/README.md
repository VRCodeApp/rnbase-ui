# Android Slider and OTPField replay

This fixture uses the built public `@rnbase-ui/react/slider` and `@rnbase-ui/react/otp-field` packages. It reads the measured control and actual Android focus nodes, records input event fields, and checks track and thumb movement against the public range state.

Run from the repository root with a free, owned Android emulator slot, Stim, agent-device, jq and Python 3.

```sh
git submodule update --init
vp install --frozen-lockfile
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-slider-otp.XXXXXX")"
bash "$testing/device/collections/stage.sh" "$run/app" "$testing/device/slider-otp/App.jsx.template"
cd "$run/app"
stim start --json > "$run/metro.json"
stim android --variant debug --json > "$run/android.json"
python3 "$testing/device/slider-otp/replay.py" --app "$PWD" --metro "$run/metro.json" \
  --serial "$(jq -er .serial "$run/android.json")" \
  --bundle-id "$(jq -er .bundleId "$run/android.json")" --evidence "$run/evidence"
stim logs --errors
stim stop
```

The replay saves the source revision, packed package checksums, Metro resolutions, input actions, native accessibility snapshots and callback logs. On the Android 36 emulator, the 240 dp control moved the upper thumb from 50 to 72 on tap and to 91 on drag. Its native bounds moved with the value. Pass `--tab-thumb` to send Tab through the Android keyboard input service and verify native input focus on the lower thumb. The OTP case checks Android input focus before sending text and records the focus result after the consumer cancels the later slot's `onPressIn`. The [renderer fixture](../../native-conformance/otp-input.native.test.tsx) separately verifies that OTPField refrains from issuing its own redirect.

The default replay sends text through `agent-device type`. Pass `--soft-key a` to find and tap the visible Gboard key, or `--ime-key X Y` to tap known coordinates on a different keyboard. On the Android 36 emulator, the Gboard tap delivered `a` through `onChange` with an event count and the same payload as the value callback, emitted `onKeyPress`, and moved native input focus from slot 0 to slot 1. The notifications have no composition phase marker. The canceled native press focused slot 2 briefly and settled at slot 1 through OTPField's separate focus handler. The Safari composition and DOM focus assertions retain their exact upstream mappings in the native conformance inventory.

When reusing an installed Fabric Debug app with separate Metro and emulator ownership, add `--metro-host 10.0.2.2` to use the emulator's host alias. Resume and stop only Metro and device sessions you own.

The optional `--mouse-dex` probe uses OS-level injection of a secondary `SOURCE_MOUSE` event on Android API 36. Build the shell helper with JDK 17 and the installed Android SDK.

```sh
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
mkdir "$run/mouse"
javac --release 8 -classpath "$sdk/platforms/android-36/android.jar" \
  -d "$run/mouse" "$testing/device/slider-otp/MouseInput.java"
"$sdk/build-tools/36.0.0/d8" --min-api 34 --output "$run/mouse" "$run/mouse/MouseInput.class"
```

Add `--mouse-dex "$run/mouse/classes.dex" --compatibility-touch` to reproduce the stock React Native 0.88.1 behavior. The secondary event arrives as a legacy touch without button metadata and moves the lower thumb to 41 with an extra commit.

In a host with RN pointer dispatch enabled, omit `--compatibility-touch` to check the upstream expectation. This strict probe requires the same secondary pointer at the control and its ancestor and an unchanged range and commit count. To enable pointer dispatch in a disposable Debug app, put `com.facebook.react.config.ReactFeatureFlags.dispatchPointerEvents = true` after `super.onCreate()` in its `MainApplication.kt`. The pointer-enabled probe remains unverified. The helper runs in the owned emulator's shell.
