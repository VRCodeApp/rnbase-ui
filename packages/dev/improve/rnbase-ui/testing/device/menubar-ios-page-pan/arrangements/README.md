# Menubar page pans in the two pinned render arrangements

The three declarations in Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` construct their own contained triggers under all three outer labels (`contained triggers`, `detached triggers`, `multiple contained triggers`). The first two bodies render File alone. The handoff renders File and Edit. Line 902 also varies whether the closed popup is kept mounted. The twelve exact registrations use these two render arrangements. [Pinned Menubar tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menubar/Menubar.test.tsx#L902-L1011)

| Line | Original title                                                                       | Exact registrations |
| ---- | ------------------------------------------------------------------------------------ | ------------------: |
| 902  | applies scroll lock when a touch-opened submenu $name covers the viewport width      |                   6 |
| 936  | does not apply scroll lock when a touch-opened submenu is narrower than the viewport |                   3 |
| 962  | updates scroll lock when handing off between top-level touch-opened menus            |                   3 |

The original declarations assert the state of the HTML document's scroll-lock styles and, during handoff, the disappearance of File and availability of Edit. The native counterpart uses public `Menubar`, `Menu` and `PortalHost` from the archived packages. It measures the enclosing stock UIKit scroll view, window hits and popup frames. The device evidence is qualified for iOS. The HTML document lock, web rendering and other native input routes stay outside this receipt. The narrow and handoff kept-mounted variants are additional controls.

A read-only observer built against the simulator SDK ran inside the retained app and sampled `UIWindow.hitTest`, its resulting ancestry, and the `contentOffset` of both stock scroll views. Every scored pan was an agent-device one-contact gesture, starting at the measured hit center and moving 105 pt upward over 700 ms. The matching Fabric touch and public callbacks were collected from Stim. The observer was loaded for the captured process and the retained app binary and settings were restored. [Fixture](App.jsx.template) · [Replay](capture.py) · [UIKit observer](probe.m) · [Verified observations](observations.json)

On iOS 27.2 with React Native 0.88.1 Fabric, the measured window was 390 × 844 pt. The File-only fixture hit File at `(65, 310)` and the blank bar cutout at `(240, 310)`. UIKit identified both as descendants of the stock page's `RCTEnhancedScrollView`. All four pans under the 380 pt modal File popup held the page at 0 pt, with one open callback and no change during each pan. The same File and cutout coordinates advanced the page about 94 pt with the 240 pt popup open.

In the File/Edit fixture, a pan starting on Edit at `(155, 310)` also held the page at 0 pt while File owned the 380 pt popup. The stationary press on Edit closed File once with `sibling-open` and opened Edit once with `trigger-press`. The stock page then advanced about 94 pt from Edit or the wider bar's cutout. The 240 pt Edit popup stayed visible and emitted no further open changes during the pan. Actual contacts in the open File and Edit lists scrolled their stock list while holding the page at its existing offset. Pressing the visible item recorded one item callback and one `item-press` close.

The matched wide nonmodal menu let both File-only coordinates pan the stock page by 93.67 pt. With File closed, the same two coordinates each moved the page by 93 pt.

| Archive                         | SHA-256                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| React, matched                  | `bd3897870dc59093d7df26d56189eb621738c53d26b4829fae9a8bd354145c14` |
| React, whole-bar guard disabled | `7291865b2da19ff0ac6c9818fd6821cc2314af8a9b227167673dcf0d47862044` |
| Utils, shared                   | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The guard fault replaces only the enabling expression in the archived native Menubar module. Under the fault, panning from the same File trigger or kept-mounted bar cutout moved the stock page 93.67 pt while File stayed open. The narrow and closed controls still scrolled, and inside-list scrolling and item activation still worked. The matched archives passed all 38 focused renderer cases. The fault failed the six wide cases, the three handoff cases and the inline-menu contract. The other 28 cases passed, including the standalone Menu and Popover checks. The matched iOS bundle's source map contained 254 React and 38 Utils native modules with bytes identical to the packed files.

The replay recorded thirteen matched scenes and four fault scenes. Each run restored the app's preference file, preserved the app's executable, debug library and information property list by hash, verified all eight original system preference domains, and released both its Metro port and the simulator in `Shutdown`.

The earlier Menubar comparison uses File and Edit throughout. The standalone Menu and Popover comparison exercises each component's trigger-sized cutout. Those historical receipts remain separate from this whole-bar and actual-arrangement replay. [Earlier Menubar comparison](../README.md) · [Standalone Menu and Popover comparison](../../menu-popover-ios-page-pan/README.md)

## Reproduce

Use source `5c8a547df56a5c644d084b9d6041553bb21c95f1`, the installed development consumer's dependency seed and the retained iOS development app. Set `evidence` to this directory, `testing` to the testing root, and choose unused Metro ports, an empty `run` directory and the exclusively allocated simulator UDID. The package build must finish before packing.

```sh
mkdir -p "$run/archives" "$run/fault"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
python3 "$evidence/fault.py" "$run/archives" "$run/fault/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/menubar-probe.dylib"
cp "$run/menubar-probe.dylib" "$run/fault/menubar-probe.dylib"

for lane in "$run" "$run/fault"; do
  python3 "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/metro-cache" \
  stim start --wait 40 --json) > "$run/metro.json"
python3 "$evidence/capture.py" "$run" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_MENUBAR_MATRIX_FAULT=1 python3 "$evidence/capture.py" "$run/fault" --udid "$udid"
```

```sh
# Run both focused renderer suites on each prepared archive pair.
fixture="$testing/native-conformance"
for lane in "$run" "$run/fault"; do
  status=0
  SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
    SELECT_PACKAGE_RESOLUTION="$lane/renderer-resolution.ndjson" \
    node "$fixture/__run.cjs" --runInBand \
    --testPathPattern='(menubar-touch-scroll|anchored-touch-scroll-lock)\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" \
    --json --outputFile="$lane/renderer.json" || status=$?
  if [ "$lane" = "$run" ]; then test "$status" = 0; else test "$status" = 1; fi
done

# Validate checked-in observations offline.
python3 "$evidence/verify.py"
# Record fresh results, then compare the receipt with the uncropped capture.
python3 "$evidence/verify.py" --record "$run"
python3 "$evidence/verify.py" --raw-run "$run"
```

Each capture checks that the active fixture and every mapped native package source match the prepared consumer. It then releases its device session and Metro port and checks the retained files/preferences with the simulator in `Shutdown`. The scratch capture keeps the raw action dispatches, UIKit hit paths, per-contact trace and active Metro identity.
