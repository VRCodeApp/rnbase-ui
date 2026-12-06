# Android Slider keyboard values

On the installed Android API 36 Fabric emulator, Tab focused the sole adjustable thumb in all nine pinned cases. UI Automator retained the original accessibility node. After the arrow key, a fresh lookup and a refresh of the retained node agreed on the value, role and input focus. The thumb remained the same `android.widget.SeekBar`. Each key produced one public `onValueChange` callback with the keyboard reason. [Observations and archive hashes](observations.json)

| Upstream declaration                                    | Keyboard input                        | Value in the Android accessibility service | JavaScript callback             |
| ------------------------------------------------------- | ------------------------------------- | ------------------------------------------ | ------------------------------- |
| SliderRoot 2639, horizontal and vertical in LTR and RTL | Right or Up in LTR, Left or Up in RTL | Float from 0.2 to 0.3 within 0–1           | 0.3 once in each of eight cases |
| SliderRoot 3061, controlled off-step value              | Right                                 | Float 5.4698 to integer 6 within 0–10      | 6 once                          |

The same nine originals passed in JSDOM against the pinned upstream code and the web entry of the matched package. Android exposes single-precision range values. The receipt preserves their full readings. This replay measured keyboard input focus and the range available to an accessibility client. TalkBack speech and physical keyboard transport remain unmeasured. [Fractional-step original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L2639) · [Off-step original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L3061)

The control omitted the linked `sliderAccessibilityRange` prop when registering the thumb. All nine callbacks still reported the correct values. The accessibility client read integer 0 before and after the fractional step and integer 5 before correction to 6. Both runs used the same installed APK, Utils archive and app fixture. Only `dist/native/internals/NativeHardwareKeyScope.native.js` differed between the React archives. [API 35 delegate and action checks](../../native-conformance/android-focus-scope/slider-decimal-range.md)

## Reproduce

Use an emulator with the linked Android consumer. Stage the public packages, copy `App.jsx.template` into the consumer as `App.jsx`, and record the package source commit in `source-commit.txt`. Start Metro through Stim and save its JSON output. The driver checks Metro's resolved Slider modules and its source map against the packed files. [Consumer setup](../upstream-e2e/menu-router-android.md)

Compile the service-side observer in a fresh scratch directory. Run these commands with this fixture directory as the working directory.

```sh
platform="$ANDROID_HOME/platforms/android-36"
mkdir -p "$scratch/classes"
"$JAVA_HOME/bin/javac" --release 8 \
  -cp "$platform/android.jar:$platform/uiautomator.jar:$platform/optional/android.test.base.jar" \
  -d "$scratch/classes" SliderRangeTest.java
"$JAVA_HOME/bin/jar" cf "$scratch/classes.jar" -C "$scratch/classes" .
PATH="$JAVA_HOME/bin:$PATH" "$ANDROID_HOME/build-tools/36.0.0/d8" --min-api 30 \
  --lib "$platform/android.jar" --output "$scratch/slider.jar" "$scratch/classes.jar"
driver="/data/local/tmp/slider-range-$session.jar"
adb -s "$serial" push "$scratch/slider.jar" "$driver"
python3 capture.py --app "$app" --metro "$metro_json" --evidence "$output" \
  --serial "$serial" --app-id "$application_id" --session "$session" --jar "$driver"
adb -s "$serial" shell rm "$driver"
```

For the control, repack a separate React archive with `sliderAccessibilityRange: hasNativeSliderAccessibilityRange || undefined` replaced by `sliderAccessibilityRange: undefined` in that single module. Stage this archive with the matched Utils package, use a separate Metro session, and pass `--stock-range` to the driver.
