# Drawer.Viewport responder and layout coverage

The pinned Base UI source has 31 Drawer.Viewport declarations that previously shared a generic device and layout residual. The catalog now records the coordinates, outcomes and remaining assertions for each declaration. The native renderer drives the shipped Drawer and PortalHost exports with stock React Native ScrollViews and native layout and responder events. [Pinned originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/viewport/DrawerViewport.test.tsx) · [Per-title catalog](../../native-conformance/drawer-coverage.cjs)

## ScrollView geometry and first contact

The iPhone fixture uses a 200 × 200-point popup, a 40 × 40-point ScrollView and 120 points of scroll-axis content. The dismissal rows use the original 140-point movement. A far-edge ScrollView starts at offset 80 through its public `contentOffset` prop. Its native view can reach that offset before React Native emits an `onScroll` event. Drawer previously started with a cached offset of zero. It now honors the explicit offset until the native scroller reports its position. [iPhone fixture](../../native-conformance/drawer-responder-layout-fixture.tsx) · [Renderer assertions](../../native-conformance/drawer-scroll-gestures.native.test.tsx)

The device fixture centers a nonmodal popup so the full pan fits in every direction. It turns off bounce to preserve the measured scroll boundaries and makes the backdrop passive so the trial buttons remain available. The mapped renderer cases use Drawer's default modality.

| Pinned declaration                                                                    | Renderer route    |
| ------------------------------------------------------------------------------------- | ----------------- |
| 2513, dismisses from a top-edge scroll container with a touch swipe down              | Offset 0, +140 Y  |
| 2584, dismisses from a bottom-edge scroll container with a touch swipe up             | Offset 80, −140 Y |
| 2655, dismisses from a left-edge horizontal scroll container with a touch swipe right | Offset 0, +140 X  |
| 2726, dismisses from a right-edge horizontal scroll container with a touch swipe left | Offset 80, −140 X |
| 2898, allows horizontal swipe dismiss from a vertical scroll container                | Offset 20, +20 X  |

The packed baseline fails the bottom and right edge assertions and the supplemental case where a scroll beginning at offset 30 must retain the first contact. Its other 35 cases in the focused ScrollView suite pass. The earlier Android run verified physical scroll offsets in two nested ScrollViews. Its fresh edge attempts did not reach the fixture's touch-start observer, so they did not establish Android edge dismissal. [Android replay](../drawer-android/README.md)

The repaired package passes all 351 Drawer tests across 26 renderer suites, including all 38 ScrollView cases. The remaining browser-specific assertions are recorded at their original titles in the catalog.

All four iPhone edge contacts marked the backdrop swiping, reached 0.69 backdrop progress and closed once with reason `swipe`. The baseline bottom and right contacts reached the stock ScrollView at offset 80 with zero Drawer progress or close requests. The short horizontal contact over a vertical scroller also set the backdrop's swiping state, which is the assertion at line 2898. In the cross-axis cases at lines 3350, 3396, 3442 and 3488, each 20-point pan moved the stock scroll view 9.33 points and left the Drawer stationary. The two interior controls moved from offset 30 to 20.67 while the repaired Drawer stayed stationary. Both contacts marked the baseline Drawer swiping. Five rows now have complete native mappings, and the four cross-axis rows retain their browser touchmove dispatch assertion. [Measured outcomes and package hashes](observations.json)

The earlier iPhone nested receipt verifies positive parent progress and cleanup after child release and dismissal, and separate parent and child ownership. The exact 5- and 20-point samples, reversal before release, and timed diagonal snap-point gestures remain renderer assertions. The tests retain explicit residuals for DOM touchmove dispatch, CSS custom-property serialization, physical mouse routing and the native scroll-to-Drawer handoff after an in-progress scroll. [Earlier iPhone receipt](../../native-conformance/drawer-device-evidence.md)

## Replay

Verify the saved results with `python3 verify.py`. To repeat the device test, build and pack the baseline at `df3081a3` and the repair at `427844f9`. Stage each React and utils package pair in a separate React Native 0.88.1 Metro consumer and use the retained iPhone 17e Fabric app. The capture records actual touch coordinates, native scroll layout and offset, and Drawer backdrop and close callbacks. It verifies the packed native modules against Metro's source map and restores the simulator and app preferences after each run.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" \
  "$PWD/../../native-conformance/drawer-responder-layout-fixture.tsx"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
python3 verify.py "$baseline/capture.json" "$repaired/capture.json"
```
