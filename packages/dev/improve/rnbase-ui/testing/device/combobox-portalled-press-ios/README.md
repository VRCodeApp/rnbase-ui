# Combobox portalled content presses on iPhone

A finger tap at `(296, 318)` hit the control that the open Combobox popup rendered into a separate native portal slot. The same list and Apple option remained visible. The public control activated once, with no close, selection, input or highlight callback. On a fresh open mount, the same point hit the unrelated target and dismissed the list once with `outside-press`. [Fixture](App.jsx.template) · [Native hit paths, callbacks and archive hashes](observations.json)

| Pinned registration                                                                      | Native assertion                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `does not dismiss when pressing portalled content inside the popup but outside the list` | The original opens with `defaultOpen`, one Apple option and a child portalled out of the popup. A press must leave the list present. The iPhone replay uses a nested public `Combobox.Portal` and verifies the actual hit and the retained list and option tags. [Line 1198](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L1198-L1219) |
| `dismisses the popup when clicking a plain wrapper around the input`                     | A tap on the public trigger opens the list. The second tap hits the plain wrapper's padding text, removes the list and its options, and reports `outside-press` once. [Line 1167](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L1167-L1196)                                                                                            |

Both assertions have complete native registrations in the ordinary `combobox-pointer-boundaries.native.test.tsx` suite. ReactDOM's portal into `document.body` is the browser setup for 1198. The separately mounted RN portal is the corresponding native setup. The adjacent portalled keyboard case at 1221 retains its own Android evidence and qualification.

## Measured hit and ownership

A passive UIKit observer read each native view's frame, tag and superview path. UIKit's hit test at the measured center named the same tag reported for the delivered React Native touch start and end. The owned control's path ran through `owned-slot` to the shared `PortalHost`. The list's path ran through `popup`, `positioner` and `popup-slot` to that same host. The owned control sat outside the measured list. The underlying unrelated target had exactly the same 128 × 52 point frame as the owned control. While both were mounted, UIKit chose the higher owned slot. With only the unrelated target at that point, the genuine tap activated it and dismissed the list. An additional tap at `(296, 466)` dismissed the still-open owned trial after its successful portal press.

The one-member fault suppresses touch ownership only for a nested slot whose owning store is also its parent portal's store. The same physical tap still hits the owned control and activates it once. The list then closes with `outside-press`. The unrelated hit and plain-wrapper press retain their normal dismissal. The packed renderer also fails only the exact 1198 case in the three fault suites, with 21 other assertions passing. The matched eight renderer suites pass all 58 assertions, including the iOS popup editor Escape and OTP marked-input controls. [Control repack](fault.py)

## Reproduce

Stage the matched packages built from `431a2e192bc5dab58fa00bfbebbe6d0e76b447bb` in an isolated RN 0.88.1 workspace using the retained app. The observer runs only inside the launched app and reads UIKit state through public APIs. The package code and its native input processing run unchanged in the matched lane. Both Metro source maps matched 202 React and 39 utils modules to the corresponding archives, including the fixture.

| Archive                                     | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| Matched React                               | `1f7f8b95a141a5cfd88cc4777437d7fb632b1fcfbd9907e1d362a0efac6c3f90` |
| React with the nested touch ownership fault | `76321c387deb247efb1ae1ba45155ccd1c64b0e350add02e6f3ba850325733ee` |
| Utils in both lanes                         | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

```sh
python3 "$fixture/fault.py" "$run/archives" "$run/fault/archives"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -fobjc-arc -dynamiclib \
  -framework UIKit -framework Foundation -framework CoreGraphics "$fixture/probe.m" -o "$lane/portal-probe.dylib"
codesign -s - "$lane/portal-probe.dylib"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --wait 40 --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$retained_udid"
python3 "$fixture/verify.py"
```

Run the staging, probe, Metro and capture steps once per archive pair, with `$lane` set to `$run` or `$run/fault`. Use the allocated retained iPhone in Shutdown. Both iPhone 17e runs used iOS 27.2 and the original Fabric/Hermes app. They matched the intake app file hashes and eight system preference domains, left the clipboard untouched, and returned the simulator to Shutdown.

The raw captures and packed Jest reports are in `~/Library/Caches/rnbase-ui/ios-combobox-portalled-press-431a2e19`. Use `verify.py --raw-run` with that directory to check both captures against the saved receipt and verify the one-file archive change. The earlier [outside-press replay](../popup-list-outside-ios/README.md) and [marked-input observations](../popup-dropped-ime-ios/README.md) remain independent records.

To regenerate the raw Jest reports, run the packed resolver with the matched suite pattern below. Set `suites` to `combobox-(pointer-boundaries|dismissal|dismiss-topology)` for the fault lane, where the 1198 failure is expected.

```sh
native="$fixture/../../native-conformance"
suites='combobox-(pointer-boundaries|dismissal|dismiss-topology|popup-lifecycle)|select-embedded|popup-editor-escape-ios|otp-(ios-composition|composition)'
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
SELECT_PACKAGE_RESOLUTION="$lane/renderer-resolution.ndjson" \
node "$native/__run.cjs" --resolver "$native/select-aligned-packed-resolver.cjs" \
  --testPathPattern="($suites)\.native\.test\.tsx$" --json --outputFile "$lane/renderer.json"
```
