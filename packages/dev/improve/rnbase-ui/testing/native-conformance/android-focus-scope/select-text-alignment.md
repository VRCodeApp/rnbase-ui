# Select popup text alignment in a stock Android Window

The pinned SelectPopup declarations use Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and blob `0ad1a03ba2be971aaf267e53d2ec513c789966e6`. The six mapped declarations pass on the public archives built from `10a69c25198ec3959aa714d99d1645c572d836f9`. The existing renderer registration and partial classification stay in place. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/popup/SelectPopup.test.tsx#L274) · [Exact title mappings](../select-followup-catalog.cjs)

| Public archive | SHA-256                                                            |
| -------------- | ------------------------------------------------------------------ |
| React          | `96be71445e51cc85b2c1fb96b8f81e51f7bf827af05d29e7f4b2602eda63f974` |
| Utils          | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The packed fixture runs the public components in the React Native 0.88.1 Fabric renderer exchange. The Java harness mounts separate ReactTextView, item, trigger and scroller instances in an API 35 Activity. Robolectric native graphics supplies the stock text measurements. The bridge passes those extents into Yoga with the committed styles, mounts the computed rectangles and returns the observed View positions and dimensions to the packed alignment hook. The Java runner dispatches primary mouse down and up and Escape through `ViewRootImpl`. The recorded hit ancestry identifies the clicked stock trigger and containing item. [Packed fixture](../select-text-alignment-window.native.test.tsx) · [Java harness](src/test/java/com/rnbaseui/keyboard/PopupListOutsideMouseTest.java)

## Measured alignment

Coordinates are app-window points in the order `[x, y, width, height]`. Each baseline meets the original strict `abs(delta) < 1` inequality with zero measured error. The reported side comes from the public Positioner state. The mounted text boxes and item hosts have different tags.

| Source line and phase              | First measured host          | Second measured host             | Compared coordinate |
| ---------------------------------- | ---------------------------- | -------------------------------- | ------------------- |
| 274, LTR                           | Value `[112, 108, 102, 16]`  | ItemText `[112, 108, 134, 16]`   | Left `112`          |
| 336, padded LTR                    | Value `[112, 108, 102, 16]`  | ItemText `[112, 108, 134, 16]`   | Left `112`          |
| 410, direct RTL                    | Value `[146, 108, 102, 16]`  | ItemText `[114, 108, 134, 16]`   | Right `248`         |
| 472, no selected value or ItemText | Trigger `[220, 96, 160, 40]` | Positioner `[200, 96, 180, 32]`  | Right `380`         |
| 528, first open and first reopen   | Value `[114, 108, 91, 16]`   | Apple Text `[114, 108, 35, 16]`  | Center y `116`      |
| 528, reopen after selecting Banana | Value `[114, 108, 48, 16]`   | Banana Text `[114, 108, 49, 16]` | Center y `116`      |
| 749, first mouse open              | Value `[192, 104, 66, 24]`   | ItemText `[160, 104, 98, 24]`    | Right `258`         |

In line 336 the Popup starts at x=88, then its authored four-point border and 20-point inline-start padding put the item at x=112. The Popup in line 274 starts at x=112. In line 528 the Window delivers Escape and then a second trigger click. A primary click on the Banana text reaches its containing item, selects it and closes the popup. The third open preserves the trigger Value host while aligning Banana. The native Value renders the original string value `banana`. The selected text host renders `Banana`.

The origin control adds seven points only to the Value measurement reported to the packed hook. Line 274's stock ItemText shifts from x=112 to x=119. The padding control omits the Popup's 24-point start inset from the reported ItemText measurement while leaving the actual padding in place. Line 336's stock ItemText shifts from x=112 to x=136. Both controls preserve the stock Value rectangle.

The independent direction fault changes only `dist/native/select/utils/useNativeSelectAlignment.native.js` and forces the left-edge calculation in each direction. RTL errors are +32 points for line 410, +20 for line 472, and +20 for line 749. Lines 274, 336 and 528 still pass. React's fault archive SHA-256 is `071efda05cf13d5d33c1c67af25e2c7e189194a826557386af79e432ef6d2eb3`. Utils is byte-identical to the baseline.

## Scope and replay

The retained iPhone Fabric receipt for line 410 compares different widths at right x=248, with a separate LTR left-edge control at x=112. The Android projection uses its physical right placement for this direct RTL trigger. The docs-style RTL variant projects the CSS grid to a native two-column Yoga row. The first open mounts a 160-point popup with 16-point inline-start item padding. The Positioner side change grows the popup to 176 points and the item padding to 48 points before the aligned sample. The fixture uses 40-point trigger boxes for the browser cases without an authored trigger height. Browser direction and grid algorithms, CSS units, custom-property resolution, browser DOMRect and data attributes, installed Fabric transport, and physical glyph paint remain unverified. [Retained iPhone captures](../../device/select/observations-partials-ios.json)

Use the [existing stock Yoga compile command](../android-drawer-text-selection/safe-polygon-window.md#reproduce) and [Android JVM dependencies](README.md). Set `SELECT_PACKAGE_STAGE` and `SELECT_PEER_ROOT` to the standalone archive extraction and workspace peer root. Run Jest and Gradle concurrently from the native-conformance directory with a fresh exchange directory.

```sh
RNBASE_SELECT_TEXT_ALIGNMENT_EXCHANGE="$exchange" RNBASE_SELECT_TEXT_ALIGNMENT_YOGA="$yoga" TZ=UTC \
  node node_modules/jest/bin/jest.js --runInBand --config jest.config.cjs \
    --runTestsByPath select-text-alignment-window.native.test.tsx \
    --resolver ./select-aligned-packed-resolver.cjs --json --outputFile="$exchange/jest.json" &
jest_pid=$!
gradle --offline --no-daemon -p android-focus-scope test \
  --tests 'com.rnbaseui.keyboard.PopupListOutsideMouseTest.measuresSelectTextAlignmentThroughTheActivity' \
  -PselectTextAlignmentExchange="$exchange" -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
wait "$jest_pid"
```

Use `RNBASE_SELECT_TEXT_ALIGNMENT_FILTER='^(274|336|410|472|528|749)$'` for the separate repacked direction fault. The origin and padding controls run as separate scenes on the original archives.
