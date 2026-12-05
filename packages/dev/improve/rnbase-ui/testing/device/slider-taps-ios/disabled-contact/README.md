# Disabling a Slider during a held iPhone contact

A finger landed at 21% of the stock Slider track. The mounted thumb displayed 21 and emitted one `track-press` change. The same contact moved to 30% after the root became disabled. The thumb stayed at 21, and there were no further changes or commits. Removing the guards that stop a retained gesture in one packed member let the same contact change the disabled thumb to 30. [Fixture](App.jsx.template) · [Recorded callbacks, UIKit and accessibility](observations.json)

## Pinned assertions

| Declaration                                                 | Native evidence and remaining scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `should not respond to drag events after becoming disabled` | The original starts from 0, checks value 21 and focus at touch start, checks loss of focus after disable, and checks that a movement of the same contact to 30 leaves value 21. The iPhone verifies the values and actual contact. Its stock thumb never acquires focus in this setup. HTML `aria-valuenow` and DOM focus remain outside the replay. [Line 303](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L303)                                                                                                                                                                                 |
| `should not respond to drag events if disabled`             | The original starts disabled at 21 and checks that the value stays at 21 after start, move and release. The measured iPhone drag verifies this through the stock thumb’s AX value and public value display, with zero changes or commits. [Line 339](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L339)                                                                                                                                                                                                                                                                                            |
| `explicitly blurs the focused thumb when disabled`          | The JSDOM test spies on `blur()` on a focused HTML range input. A focus request to the iPhone thumb did not transfer focus from an already focused stock TextInput. Disabling kept the editor focused, and an explicit editor blur cleared UIKit's first responder and emitted the editor blur event. The existing Android replay observes a real focused thumb lose focus and the explicit native blur command target that same tag. [Line 287](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/slider/root/SliderRoot.test.tsx#L287) · [Android thumb focus](../../../native-conformance/android-focus-scope/slider-thumb-focus.md) |

## Contact and focus controls

Agent-device used one timed finger pan on a measured 200 × 40 point control. On the matched package, the same contact identifier and target remained active from `(92, 210)` down to `(110, 210)` up. The app applied `disabled` about 456 ms after touch start, before the first of 30 measured move events at about 1,336 ms. Release arrived at about 1,817 ms. UIKit sampled the same mounted thumb and value `21%` both before disabling and before the first move with the disabled trait applied. The AX snapshot after release showed `21%`, disabled and unhittable. The same pan on an always-enabled mount reached 30 and committed it once. After re-enabling the frozen mount, a new finger contact from 70% to 90% on the same thumb tag committed 90 once. [Recovery and baseline timelines](observations.json)

UIKit exposed the adjustable thumb as an `RCTViewComponentView`, with `canBecomeFirstResponder=false`. Its `canBecomeFocused` stayed true across the prop update. The scene reported no active focus system or accessibility-focused element with the saved simulator settings, and VoiceOver was off. UIKit and AX focus are distinct from the public focus request and the adjustable view's accessibility traits. The thumb emitted no focus or blur. The editor control independently acquired and relinquished first responder, with both corresponding React Native callbacks.

The matched package passed all 119 scoped packed renderer cases. The one-member control preserved rejection of an initially disabled contact and all enabled controls. While already held, it allowed changes from 21 to 30 after disable, while the separate disabled commit guard still prevented a commit. The renderer rejected line 303 at value 30 and also rejected the neighboring pointer capture cleanup test. The line 303 renderer fixture now feeds the retained move and release directly to their host handlers. The generic testing-library helper checks whether a fresh contact would be accepted and had filtered these calls after the disabled update. [Packed test](../../../native-conformance/slider-behavior.native.test.tsx) · [Control repack](fault.py)

## Reproduce

The unchanged public archives from `c3cf1e150abd734d68bf845418af3cdaf8cd1e02` were freshly built and staged in a standalone consumer. Metro matched 73 React and 25 utils modules in both runs. The retained iPhone 17e ran the original React Native 0.88.1 Fabric/Hermes app on iOS 27.2. A read-only UIKit observer was loaded through the simulator launch environment. The product binary and app preferences matched intake after both runs. Both captures also preserved all eight system preference domains, used no clipboard operations and returned the simulator to Shutdown. [Read-only observer](probe.m) · [Capture driver](capture.py)

Use an allocated retained iPhone in Shutdown. Stage each archive pair with the existing consumer dependencies and the same fixture. Use a new run directory and Stim session per pair. Run the capture command for the original pair and for the control under `$run/fault`.

```sh
python3 "$fixture/fault.py" "$run/archives" "$run/fault/archives"
python3 "$fixture/../../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -fobjc-arc -dynamiclib \
  -framework UIKit -framework Foundation -framework QuartzCore "$fixture/probe.m" -o "$lane/slider-probe.dylib"
codesign -s - "$lane/slider-probe.dylib"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --wait 40 --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$retained_udid"
python3 "$fixture/verify.py"
```

Raw event lists, UIKit timelines, archive and member digests, and packed Jest results are in `~/Library/Caches/rnbase-ui/ios-slider-disable-contact-c3cf1e15`. Use `verify.py --raw-run` with that directory to compare both saved receipts and verify the single changed archive member. The [three earlier center-tap trials for line 909](../observations.json) remain intact and pass their independent verifier.

To regenerate the packed Jest part of the raw receipt, run the same six suites with the resolver pointed at each extracted pair. The control run exits with the two expected assertion failures.

```sh
native="$fixture/../../../native-conformance"
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
SELECT_PACKAGE_RESOLUTION="$lane/verified-resolution.ndjson" \
node "$native/__run.cjs" --resolver "$native/select-aligned-packed-resolver.cjs" \
  --testPathPattern='slider-(behavior|focus|contacts|drag|mouse-capture|measurement-cancellation)\.native\.test\.tsx$' \
  --json --outputFile "$lane/verified.json"
```
