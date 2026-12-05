# Disabled Dialog and Popover triggers on iPhone Fabric

| Pinned declaration                                        | Original check                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dialog Trigger · `prop: disabled › disables the dialog`   | The default button has `disabled` and `data-disabled`. A click leaves the dialog closed, and Tab leaves focus off the trigger. [Line 35](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/trigger/DialogTrigger.test.tsx#L35)                                      |
| Dialog Trigger · `prop: disabled › custom element`        | The span override uses `nativeButton={false}`, `data-disabled` and `aria-disabled=true` without a DOM `disabled` attribute. Click and Tab have the same outcomes. [Line 59](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/trigger/DialogTrigger.test.tsx#L59)   |
| Popover Trigger · `prop: disabled › disables the popover` | The default button has `disabled` and `data-disabled`. A click leaves the popover closed, and Tab leaves focus off the trigger. [Line 48](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/trigger/PopoverTrigger.test.tsx#L48)                                   |
| Popover Trigger · `prop: disabled › custom element`       | The span override uses `nativeButton={false}`, `data-disabled` and `aria-disabled=true` without a DOM `disabled` attribute. Click and Tab have the same outcomes. [Line 71](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/trigger/PopoverTrigger.test.tsx#L71) |

The fixture mounts the public Dialog and Popover components. The stock row uses the default trigger. The custom row passes `render={<View />}` and `nativeButton={false}`. Each disablement case has an enabled copy with the same layout. Two stock React Native `TextInput` controls straddle the trigger. An editor-only lane keeps the same coordinates and uses an inert spacer. [Fixture](App.jsx.template)

Agent-device sends the tap at the sampled native trigger center, including the disabled lanes. The passive UIKit observer separately reports hit testing, bounds, `isUserInteractionEnabled`, any `UIControl.enabled` state, accessibility traits, and popup presence. Raw agent-device snapshots record the AX surface. The fixture also logs actual touch delivery and the public popup open callback. Hardware-style Tab and Shift+Tab come from the retained simulator HID companion. UIKit's first responder and scene focused item are sampled independently of the public component's registry. [UIKit observer](probe.m) · [Replay](capture.py)

## Tap and open state

All eight trigger hosts measured `(36,232,200,48)` in UIKit. The touch arrived at `(136,256)` in each lane, and the React Native touch target tag matched the UIKit hit-test result every time. UIKit exposed all eight as interactive `RCTViewComponentView` instances with the button trait. None was a `UIControl` with its own `enabled` property.

| Trigger             | Enabled control at the measured center                                                           | Disabled case at the same center                             |
| ------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Dialog stock        | One `trigger-press` open, UIKit and AX report `expanded`, title present, popup `(46,355,235,84)` | Touch delivered, AX disabled, no open event or mounted popup |
| Dialog custom View  | Same open event, expansion state, title and popup frame                                          | Touch delivered, AX disabled, no open event or mounted popup |
| Popover stock       | One `trigger-press` open, UIKit and AX report `expanded`, title present, popup `(31,292,210,84)` | Touch delivered, AX disabled, no open event or mounted popup |
| Popover custom View | Same open event, expansion state, title and popup frame                                          | Touch delivered, AX disabled, no open event or mounted popup |

The four disabled triggers had UIKit's `UIAccessibilityTraitNotEnabled` set. The raw accessibility snapshots reported `enabled=false` and `hittable=false` for each. Their touch events still reached the fixture. The four enabled controls cleared the disabled trait and reported `enabled=true` and `hittable=true` in AX. Each enabled popup closed through its public Close control, leaving no mounted popup in the following UIKit sample.

The stock Android API 35 window exercises the same four pinned declarations in both keyboard configurations. Each disabled trigger was skipped on Tab and Shift+Tab, and each enabled trigger received Tab and opened after a primary mouse press. [Android window observations](../../native-conformance/android-focus-scope/popup-initial-focus.md#disabled-dialog-and-popover-triggers)

## Keyboard traversal

Under the simulator's original settings with Full Keyboard Access inactive, Tab moved actual first responder from the before editor to the after editor in all nine lanes. Shift+Tab returned it in all nine. The TextInputs held `ac` and `b` at the end of each lane. The scene had no UIFocusSystem throughout the keyboard sequence. All eight generic trigger views reported `canBecomeFocused=true` and `canBecomeFirstResponder=false`. Both directions skipped all eight, including the four enabled ones. This route cannot establish a disablement-specific difference in system Tab eligibility.

## Reproduce

The isolated consumer uses the exact public archives from `227962234452546d3c917e72d94a6c1870d846c6`. The React archive SHA-256 is `6df88c1a36c0f857bb9fa9120cb74f698ff62a7d0d21debf908dcf121c2964e8` and the utils archive SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The retained iPhone 17e runs iOS 27.2 (24B8117), React Native 0.88.1 Fabric, React 19.3.1 and Hermes. Metro's source map matched 177 React modules and 31 utils modules to the archives. [Runtime and measurements](observations.json)

Use a fresh run directory with these archives and a standalone RN 0.88.1 consumer's dependencies. Claim the retained simulator in Shutdown. The compiled observer is loaded into the running process through its temporary launch environment. It leaves the installed binary intact.

```sh
git rev-parse 22796223 > "$run/source-revision.txt"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$run/archives" "$run/app" "$fixture/App.jsx.template"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -fobjc-arc -dynamiclib \
  -framework UIKit -framework Foundation -framework CoreGraphics "$fixture/probe.m" -o "$run/focus-probe.dylib"
codesign -s - "$run/focus-probe.dylib"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json > "$run/metro.json")
python3 "$fixture/capture.py" "$run" --udid "$udid"
python3 "$fixture/summarize.py" "$run" > "$run/observations.json"
```

The raw UIKit, accessibility and layout receipts are in `~/Library/Caches/rnbase-ui/trigger-disabled-22796223`. The capture recorded zero Stim runtime errors. The retained app files and all eight saved system preference domains matched their intake hashes. Metro released port 8082 and the simulator returned to Shutdown.

The pinned DOM attributes, browser tab order, VoiceOver navigation and a physical iPhone keyboard are outside the simulator measurements.
