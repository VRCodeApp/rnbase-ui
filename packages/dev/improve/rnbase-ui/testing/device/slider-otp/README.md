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

The replay saves the source revision, packed package checksums, Metro resolutions, input actions, native accessibility snapshots and callback logs. It checks that a track press and a thumb drag move the upper thumb's actual bounds and update the public range. The OTP case checks Android input focus before sending text and records the focus result after the consumer cancels the later slot's `onPressIn`. The [renderer fixture](../../native-conformance/otp-input.native.test.tsx) separately verifies that OTPField refrains from issuing its own redirect.

The default replay sends text through `agent-device type`. Pass `--ime-key X Y` with the observed coordinates of a visible letter key to tap the Android keyboard. React Native reports text and event count in `onChange` and exposes supported keys through `onKeyPress`. The resulting notifications have no composition phase marker. The Safari composition and DOM focus assertions retain their exact upstream mappings in the native conformance inventory.

The optional `--mouse-dex` probe uses OS-level mouse injection on Android API 36. Before building the disposable app, enable RN pointer dispatch by putting `com.facebook.react.config.ReactFeatureFlags.dispatchPointerEvents = true` after `super.onCreate()` in its `MainApplication.kt`. Build the shell helper with JDK 17 and the installed Android SDK.

```sh
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
mkdir "$run/mouse"
javac --release 8 -classpath "$sdk/platforms/android-36/android.jar" \
  -d "$run/mouse" "$testing/device/slider-otp/MouseInput.java"
"$sdk/build-tools/36.0.0/d8" --min-api 34 --output "$run/mouse" "$run/mouse/MouseInput.class"
```

Add `--mouse-dex "$run/mouse/classes.dex"` to the replay command. The probe checks that the original secondary pointer reaches both the control and ancestor and leaves the range and commit count unchanged. An emulator or OS that handles the click before it reaches the app fails the delivery assertion. The helper runs in the owned emulator's shell and does not modify the app or installed keyboard.
