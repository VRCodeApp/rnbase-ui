# UIKit selection ownership inside and outside Drawer

The pinned line 204, “does not clear text selection on touch swipe start,” starts with a noncollapsed document range in regular text and checks the range count after touch start. Line 2150, “does not start swiping when adjusting regular text selection handles,” starts with a regular-text range and checks the touch-move dispatch result and backdrop swiping state. Both are renderer gaps with existing Android platform receipts. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/viewport/DrawerViewport.test.tsx#L204) · [Pinned handle case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/viewport/DrawerViewport.test.tsx#L2150) · [Android receipt](../../drawer-android-selection/cec2d652.md)

The earlier iPhone replay found whole-paragraph Copy and no visible handles in Drawer or an ordinary View. The current fixture checks the actual mounted UIKit objects, recording the paragraph's interactions during agent-device touches and measuring its containing panel in window coordinates. Stock read-only and editable TextInputs provide separate controls for native text ranges. [Earlier iPhone report](../report.md) · [Current fixture](App.jsx.template)

The installed React Native 0.88.1 Fabric paragraph implements `selectable` with a `UILongPressGestureRecognizer` and `UIEditMenuInteraction`. Its Copy handler writes the entire attributed string. The observer reports whether that paragraph has a UIKit `UITextInput` host independently of the edit menu and gesture recognizer. [Runtime observer](probe.m)

| Route on the iPhone 17e simulator                        | Observed result                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stock selectable Text in Drawer and the ordinary View    | Both `RCTParagraphComponentView` instances exposed `UIEditMenuInteraction` and active long-press recognition at the same coordinates, with no `UITextInput` host below either paragraph. Copy returned the whole paragraph. A held surface contact reached the Drawer viewport and left its y position at 399 pt. |
| Stock paragraph drag and ordinary Drawer pan             | The word drag moved the Drawer 61.33 pt and left the ordinary panel in place. A fresh pan from the Drawer surface moved it 106.33 pt. Both Drawer pans entered swiping.                                                                                                                                           |
| Stock Text with `selectable={false}`                     | At the same word coordinates the edit menu stayed absent and the Copy sentinel stayed unchanged.                                                                                                                                                                                                                  |
| Read-only `RCTUITextView` held-contact control in Drawer | Tapping selected `bravo` at offsets 6–11. The same first responder, range, and panel position persisted before, during and after a hold at the ordinary-surface coordinates. UIKit kept the contact from reaching the viewport.                                                                                   |
| Editable `RCTUITextField` handle control in Drawer       | The end-handle drag from `(171, 767)` extended 6–11 to 6–18 (`bravo charli`) during the gesture. The same `UIFieldEditor` reflected the change and the viewport logged a start and an end. The Drawer stayed at y=399 with no swiping or backdrop progress.                                                       |

The stock paragraph's whole-string Copy supplies no regular-text range to hold or adjust. The range and handle controls establish those operations on separate UIKit text-input hosts. The stock iOS cases therefore remain observations alongside the Android receipts. The browser document range count, touch dispatch boolean and DOM swiping attribute stay outside the iOS replay. [Observed ranges, view identities and native frames](observations.json)

| Matched archive | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| React           | `a8a6ad12493c146c96b20bcc3e57d516f052d0cf484522b298ffd5af2c59caeb` |
| Utils           | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Both existing Android receipts and all 17 Android receipt controls verified offline. The fresh package pair passed 86 focused Drawer renderer tests across six suites. The two pinned renderer gaps keep their Android platform classification.

The stock run captured the paired text routes and the read-only held range before the next fixture reset was intercepted by the edit menu. The isolated handle replay used the same staged fixture, Metro URL, archives, and retained binary. Its source map matched the staged fixture and 149 React and 33 Utils native modules. Both captures checked the app file hashes, restored the original pasteboard and eight preference domains, and released the simulator in `Shutdown`.

## Reproduce

Use private source `14d88b422777722e8de99447cb084add4221ad2c`, Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, and the allocated retained iOS simulator. Set `evidence` to this directory, `testing` to the testing root, `seed_modules` to the retained consumer's dependencies, and `run` and `control` to separate empty directories.

```sh
mkdir -p "$run/archives"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/selection-probe.dylib"
python3 "$testing/device/select-ios-page-scroll/stage.py" \
  "$seed_modules" "$run/archives" "$run/app" "$evidence/App.jsx.template"
(cd "$run/app" && STIM_METRO_PORT="$port" STIM_METRO_CACHE="$run/metro-cache" \
  stim start --wait 40 --json) > "$run/metro.json"
python3 "$evidence/capture.py" "$run" --udid "$udid"

mkdir -p "$control"
cp -R "$run/archives" "$control/"
cp "$run/selection-probe.dylib" "$control/"
python3 "$testing/device/select-ios-page-scroll/stage.py" \
  "$seed_modules" "$control/archives" "$control/app" "$evidence/App.jsx.template"
(cd "$control/app" && STIM_METRO_PORT="$control_port" STIM_METRO_CACHE="$control/metro-cache" \
  stim start --wait 40 --json) > "$control/metro.json"
RNBASE_DRAWER_EDITABLE_ONLY=1 python3 "$evidence/capture.py" "$control" --udid "$udid"

python3 "$evidence/verify.py" --record "$control" --stock-run "$run"
python3 "$evidence/verify.py" --raw-run "$control" --stock-run "$run"
```

The observer loads only into the retained development process. The native trace captures motion and selection changes around each gesture. The capture verifies the actively served fixture and packed modules, archives the original clipboard items before Copy, restores them after the gestures, and releases the app, Metro and simulator. [Capture driver](capture.py)
