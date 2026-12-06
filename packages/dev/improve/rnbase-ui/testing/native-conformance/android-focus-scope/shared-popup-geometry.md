# Shared popup geometry in an Android API 35 Window

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The React and Utils archives were built from `d629d5df1b482fdf67ce6700b53f8f795eb68140` and independently verified against the retained pair and the extracted package contents. The React archive supplied the native Java sources used by the stock Window harness.

| Public archive | SHA-256                                                            |
| -------------- | ------------------------------------------------------------------ |
| React          | `d92049832c7a39b7a28c4e572e14c95aa8841ad8079d8fca96fb65812cb50a34` |
| Utils          | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

| Pinned helper declaration | Public families                                       | Registrations | Variants | Literal browser assertions                                                                            |
| ------------------------- | ----------------------------------------------------- | ------------: | -------: | ----------------------------------------------------------------------------------------------------- |
| Positioner line 277       | Combobox, Menu, Popover, PreviewCard, Select, Tooltip |             6 |        6 | `Positioner.style.transform` is `translate(10px, 36px)`.                                              |
| Positioner line 302       | Menu, Popover, PreviewCard, Tooltip                   |             4 |        4 | The transform changes to an empty string with `top: 36px`, then the original translate returns.       |
| Viewport line 156         | Menu, Popover, PreviewCard, Tooltip                   |             4 |       48 | Exact inline `Popup.style` values for position, top, right, bottom and left, including empty strings. |

All 14 registrations remain partial. The [catalog](../shared-selection.cjs) records the native scene for each of the 58 variants. [Pinned Positioner source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/positionerConformanceTests.tsx#L277) · [Pinned Viewport source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/viewportConformanceTests.tsx#L156)

## Measurements and controls

Rectangles are in app-window points in the order `[x, y, width, height]`. With a `[0, 0, 72, 36]` trigger, every Positioner and Popup measured `[10, 36, 52, 24]`. Two stock `View.performClick()` calls toggled Viewport in each of four families. The trigger, Positioner and Popup kept the same Fabric tags and Android View identities throughout. The mounted Viewport and its content shared the popup rectangle.

The docking cases held the stock trigger at `[140, 124, 40, 24]`. The trigger, Positioner, Popup, Viewport and content kept their identities through growth. The two logical sides resolved to opposite physical edges in RTL. The native tests cover both left- and right-resolving logical sides in each direction.

| Physical edge | Initial rectangle    | After growth          |
| ------------- | -------------------- | --------------------- |
| Top           | `[120, 84, 80, 40]`  | `[102, 60, 116, 64]`  |
| Bottom        | `[120, 148, 80, 40]` | `[102, 148, 116, 64]` |
| Left          | `[60, 116, 80, 40]`  | `[24, 104, 116, 64]`  |
| Right         | `[180, 116, 80, 40]` | `[180, 104, 116, 64]` |

The explicit collision-boundary control keeps the trigger at `[255, 120, 40, 24]`. Growing the measured boundary from `[40, 50, 240, 200]` to `[40, 50, 300, 200]` moves the unchanged 80 × 40 popup from `[200, 144, 80, 40]` to `[235, 144, 80, 40]`. A separate unshifted Popover keeps its signed bounds at `[-60, 132, 80, 40]`. Android reports `[0, 132, 20, 40]` for its global visible rectangle.

The 64 passed scenes include 58 original variants, two clipping controls and four fault controls. Each fault deliberately changes one measurement returned to Fabric. The fixture requires the predicted geometry assertions to fail while its other checks pass.

| Fault                                          | Measured result                                                                                                       |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Return a trigger offset of `(+9, +7)`          | Menu moves from `[10, 36, 52, 24]` to `[19, 43, 52, 24]`. The stock trigger stays at the origin.                      |
| Return trigger x + 9 while Viewport is mounted | Popover moves to `[19, 36, 52, 24]` in the middle phase and returns to the baseline at unmount.                       |
| Return stale small dimensions on growth        | The enlarged Tooltip remains at `[60, 116, 116, 64]` instead of `[24, 104, 116, 64]`.                                 |
| Return boundary x + 19                         | The narrow Popover lands at `[219, 144, 80, 40]`. The wide phase and both stock boundary measurements stay unchanged. |

A second pair preserves Utils and replaces one React archive member, `dist/native/internals/useNativeAnchoredLayout.native.js`. Ignoring direction in that module failed all eight RTL logical variants and preserved 40 physical and LTR variants. Its React SHA-256 is `c9b9c30f8648e8e80ec05902968c8de8b72351d6f58879c789604c75484b33a8`. The independent packed renderer control added seven points to the published top for the 72 × 36 origin anchor. It failed the six line 277 and four line 302 registrations and preserved the available-size boundary control. Its React SHA-256 is `6cf93201077aea59be58d2a863f1155b9da23d2d8b0526242f632acca960c8f9`.

The [retained iPhone Positioner receipts](../../device/shared-positioner-ios/observations.json), [Viewport receipts](../../device/shared-viewport-anchors-ios/observations.json) and [collision receipts](../../device/popup-collision-edge-ios/observations.json) were independently reverified. The Window bridge projects Fabric hosts and feeds back measured View bounds and layout events. Android applies the measured rectangles through stock `View.measure` and `View.layout`. Installed Fabric transport, native Yoga layout, screen paint and the literal CSS serialization remain outside this JVM evidence.

## Replay

Stage the packed public React and Utils tarballs in a standalone package consumer. Set `SELECT_PACKAGE_STAGE` to the consumer root and `SELECT_PEER_ROOT` to the workspace's `npm/@rnbase-ui`. Run from this native-conformance directory with a fresh exchange directory and the variables from the [focus harness setup](README.md).

```sh
mkdir -p "$exchange"
RNBASE_SHARED_POPUP_GEOMETRY_EXCHANGE="$exchange" TZ=UTC \
  node node_modules/jest/bin/jest.js --runInBand --config jest.config.cjs \
    --runTestsByPath shared-popup-geometry-window.native.test.tsx \
    --resolver ./select-aligned-packed-resolver.cjs --json --outputFile="$exchange/jest.json" &
jest_pid=$!
gradle --offline --no-daemon -p android-focus-scope test \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PsharedPopupGeometryExchange="$exchange" \
  --tests 'com.rnbaseui.keyboard.HoverWrapperOwnershipTest.measuresSharedPopupGeometry'
wait "$jest_pid"
```

A narrow replay can set `RNBASE_SHARED_POPUP_GEOMETRY_FILTER` to a scene-ID regular expression. The original 58 scenes, clipping and measurement fault controls have separate `*-summary.json` receipts. The direction control changes `const rtl = useDirection() === "rtl";` to `useDirection(); const rtl = false;` in a separate archive and uses `^156-` as the filter.

## Combobox default anchor

ComboboxPositioner lines 139 and 172 compare the public `sideOffset` callback with the measured width of the native anchor. With a 120-point editor and separate 240-point trigger, the callback receives 120. Placing the editor and trigger inside a 240-point InputGroup gives the callback 240. Reversing the width relationship yields 170 for the standalone editor and 92 for the group.

React Native Yoga lays out the committed Fabric host styles. The API 35 Activity mounts the resulting frames and returns Android measurements for each visible host. The renderer passes those measurements back through the package's normal measurement methods. Changing only the packed Positioner to fall back to the trigger fails both ungrouped checks. Ignoring the group instead fails both grouped checks. The public packages used the hashes recorded in the [Combobox chip focus replay](combobox-chip-focus.md#tab-and-backspace-in-the-multiple-editor).

Run `navigation-menu-sizing-window.sh combobox-anchor` with the six environment variables described in the [sizing replay](navigation-menu-sizing-window.md). The exchange writes the width samples, Android rectangles and public callback values for each scene. The measurements cover the mounted Android Window. On-device Fabric transport and screen paint were outside this run.
