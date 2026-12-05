# Toast swipe-ignore on iPhone Fabric

The pinned test `<Toast.Root /> › swipe behavior › does not start swiping from elements with the data-base-ui-swipe-ignore attribute` sends pointer down to a marked div and checks that the root has no `data-swiping` attribute. The implementation queries the hit target's ancestors. The native replay uses a single upward gesture, observes the public root's swipe and direction state through movement and release, and records its close and removal callbacks. [Original line 1454](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L1454)

The existing iOS ScrollView record for line 1414 reported horizontal scrolling with the Toast retained, followed by dismissal on an upward contact. The retained Toast layout recordings separately measured the active native root and its exit, resize and reopen geometry. Those controls establish the prior ordinary gesture and layout scope. Line 1475 covers the legacy marker, and line 1496 covers an anchored Toast. [ScrollView measurement in the existing mapping](../../native-conformance/selection-overlays.cjs) · [Retained Toast layout recordings](../toast-layout/README.md) · [Legacy case at line 1475](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L1475)

## Installed replay

The retained iPhone 17e runs iOS 27.2 (24B8117), RN 0.88.1 Fabric, React 19.3.1 and Hermes. Stim serves the matching package archive to the existing app. Agent-device presses the next control and pans upward 112 logical points over 480 ms after a 160 ms hold. The start is the actual native leaf center at `(141,354)` across the eight cases. UIKit measures the root at `(36,310,210,88)` and the leaf at `(56,330,170,48)`. The UIKit hit path and Fabric event both identify the same leaf tag. The callbacks establish which ancestors actually received the event. A passive UIKit observer samples the window bounds throughout the gesture. [Fixture](App.jsx.template) · [Capture](capture.py) · [UIKit observer](probe.m)

| Case                       | Contact owner and marker                                                         | Baseline           | Candidate          |
| -------------------------- | -------------------------------------------------------------------------------- | ------------------ | ------------------ |
| Declared                   | A raw View ancestor carries the visible marker and receives the bubbled touch    | Retained           | Retained           |
| Unmarked                   | The same native hierarchy and starting point use no marker                       | Swiped and removed | Swiped and removed |
| Declared with opaque child | A marked raw ancestor contains a nested custom child that drops its own props    | Retained           | Retained           |
| Custom forwards            | The custom component forwards the injected event handler through to its raw View | Retained           | Retained           |
| Custom drops               | The custom component drops both the marker and its injected handler              | Swiped and removed | Swiped and removed |
| Internal adapted           | The opaque component puts the current marker on its own RNBase `host("div")`     | Swiped and removed | Retained           |
| Internal unmarked          | The same RNBase host and layout omit the marker                                  | Swiped and removed | Swiped and removed |
| Internal raw               | The opaque component puts the current marker on its own stock React Native View  | Swiped and removed | Swiped and removed |

Each dismissal moved the native root up 110.33 points, reported `swiping` with direction `up`, and produced one close and one removal. Every retained root stayed at zero displacement with neither callback. The candidate changed one of the eight outcomes. The internal adapted marker went from dismissal to zero movement, and the same unmarked adapted host still dismissed after moving 110.33 points. The declared and forwarding handlers each received the native contact once in both archives.

## Native change

Toast still accepts the existing marked event path for declared raw ancestors, forwarding overrides and native control events. It also searches the committed Fabric ancestry for the current marker on an adapted host and verifies that the match is within the owning Toast root. The public host already stores the marker with its selector data. The opaque stock View with an internal data prop supplies no native selector marker, and dropping a marker and its injected handler gives Toast no ignore signal. The legacy marker retains the existing event path.

The baseline passed 23 packed renderer tests across the three adjacent suites. The candidate passed all 419 Toast renderer tests across 32 suites, including ordinary gestures, focus, timers and retained exits. Both native consumer type modes passed.

## Reproduce

The baseline is `57c9080b147d83aa9c36354deaf47ed3278d1edf`. The Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Both lanes use the same retained binary and fixture bytes. The Utils archive is identical. The candidate changes two native runtime modules. The generated web `createElement` outputs differ only in dependency path comments. [Archive and checkpoint receipts](observations.json)

| Archive         | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Baseline React  | `b3f61df79d82fb0935fbfc2e2692d5ae2a390984c6bc5cc7986f3ca3cff310c7` |
| Candidate React | `740c7e465a2ab0d2d2bb7ceea39b04e486fa4bdf6ac678b1bef5a51ebf7b0737` |
| Utils           | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Save the native source diff between the baseline and candidate in `$run/candidate/native.patch`, and the baseline revision in `$run/baseline/source-revision.txt`. Pack each revision with `vp run build:rn` and `pnpm pack --ignore-scripts`. For each lane, stage the same RN 0.88.1 consumer dependencies and fixture. Start with the exclusively allocated simulator in Shutdown. The passive probe is loaded via the launch environment of the retained app.

```sh
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -fobjc-arc -dynamiclib \
  -framework UIKit -framework Foundation -framework CoreGraphics "$fixture/probe.m" -o "$lane/probe.dylib"
codesign -s - "$lane/probe.dylib"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
# Use 'toast-focus-ownership|toast-pointer-swipe|overlay-toast-activity' for the baseline run.
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/jest-resolutions.jsonl" \
  node "$suite/__run.cjs" --testPathPattern toast \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

Raw frames, Stim logs and collected packages are in `~/Library/Caches/rnbase-ui/toast-ignore-57c9080b`. A first baseline attempt stopped at a pre-dispatch device timeout. The complete replays read hit ownership and motion through the passive UIKit observer and advanced with measured coordinates. Both closed their agent-device sessions, stopped their Metro listeners and restored the matching app files and eight saved system preference domains. The iPhone was released in Shutdown. The scope is the retained iOS Fabric touch path. The browser DOM attribute and physical mouse or pen delivery remain outside these measurements.
