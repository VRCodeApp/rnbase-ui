# Outside mouse clicks on shared popup lists

The six registrations come from two pinned shared cases. Line 1005 opens with the mouse, hovers Item 1, sends a press on `document.body` and checks that the popup closes without committing. The case titled at line 1021 uses a real browser click at the After button's coordinates and checks zero page activations for modal lists and one activation for the nonmodal list. The catalog records line 1020 where its declaration starts. The Android replay combines the two checks. It hovers Item 1 and clicks the mounted After button's center while open. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L1005-L1039) · [Exact registrations and receipts](popup-list-outside-mouse-observations.json)

| Family   | Line 1005 native equivalent                                                                                                                                                             | Line 1021 native equivalent                                                                                                     |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Menu     | The highlighted Item 1 is never activated. The list stays open during the primary button hold and reports one `outside-press` when the backdrop receives the release.                   | Both phases hit the backdrop. The covered After button receives zero callbacks. The same point clicks After once after closing. |
| Select   | The highlighted Item 1 produces neither an item click nor a value callback. The list stays open during the hold and reports one `outside-press` when the backdrop receives the release. | Both phases hit the backdrop. The covered After button receives zero callbacks. The same point clicks After once after closing. |
| Combobox | The highlighted Item 1 produces neither an item click nor a value callback. It reports one `outside-press` from the page button's pointer down.                                         | Both phases hit the same After View. Its public callback runs once on release and once on the subsequent closed-list click.     |

The click point comes from the center of the measured stock After View. In the baseline it stays at (190, 320). The modal backdrop hit tags are 120 for Menu and 270 for Select, distinct from the page button tags 18 and 142. The Combobox hits page button tag 290 with the list open and closed. The modal dismissal carries the matching stock `topTouchEnd` payload emitted during the mouse release. Stock RN also emits the W3C pointer up and click for that same mouse contact. The Combobox dismissal carries the matching stock `topPointerDown` payload. The fixture checks no dismissal or button activation during the modal hold and no second dismissal after any release.

The modal control repacks one compiled member, `InternalBackdrop.native.js`, replacing its native pointer-event mode with `"none"`. This lets the same coordinates hit the page button while Menu and Select are open and makes those cases fail. The nonmodal Combobox still passes. All three same-point closed controls continue to activate the page button.

## Runtime and archive boundary

The renderer loads packed public Menu, Select, Combobox and PortalHost exports. It exchanges committed host props, focus commands and captured events with an API 35 Robolectric Activity. The corresponding stock React Native 0.88.1 View, TextInput and ScrollView managers supply hit testing and focus. Layout frames, coordinate cursor access and JNI event transport are supplied by the JVM fixture. It enables RN's W3C pointer dispatch switch while leaving the generic keyboard and imperative feature flags at their stock defaults. Mouse MotionEvents reach the Activity through `ViewRootImpl`. The stock pointer and touch dispatchers deliver their event payloads to the packed ReactFabric renderer.

The trunk baseline and the rebuild of the older iPhone evidence revision `fc496ff8` both passed all three families. The older Gradle run compiled the focused test and its helper classes against the older archive's own Android sources. The rebuilt package hashes differ from the historical simulator receipt. That earlier iPhone evidence used touch at the same measured button center for each family. Browser `document.body` dispatch, actual browser hit testing, and installed Android or iOS mouse delivery remain open. [iPhone touch receipt](../../device/popup-list-outside-ios/README.md)

## Combined verification at trunk base `43cc7db2`

The fresh combined React and Utils archives passed all six popup registrations and all 20 Drawer velocity trials over 110 timed MotionEvents. The popup replay now runs both originals separately for each family. Line 1005 hovers the measured Item 1 host, confirms it is highlighted, and clicks a neutral page View at `(190, 420)`. The exact trigger host reports closed and no item or value callback fires. The case declared at line 1020, with its title at 1021, clicks the measured After button center at `(190, 320)` without first hovering an item. Menu and Select hit the measured backdrop region on both phases and produce zero page activations. Combobox hits After on both phases and invokes its callback once. All six closed controls hit the same underlying host at the same point and invoke its click observer once. [Combined archive hashes, host tags, events and callbacks](popup-list-outside-mouse-integration.json)

The independent transparent-backdrop archive redirected both phases to the underlying page hosts. All four modal cases failed their backdrop assertions. Both nonmodal cases and all six closed controls passed. The original archived runs and the earlier iPhone touch receipt remain linked above.

The inventory marks all six portable popup equivalents complete. Browser `document.body` dispatch, DOM hit testing for the forced click, and mouse delivery in an installed Fabric app remain outside this replay. The Drawer velocity inventory retains browser-only paired velocity assertions on lines 1479, 1579 and 2254. [Drawer velocity mappings](../drawer-android-velocity-evidence.md)

The combined packages also passed 950 neighboring renderer checks across 66 suites. The strict conformance and public native React type gates passed. The class membership inventory retained 681 browser-class declarations with 1,145 native membership assertions and three adapted skipped declarations with five assertions. The Drawer geometry verifier passed its 17 retained checks. The AST and Vite+ suites passed 18 and two tests, respectively. The Vite+ lint and formatting gate reported zero errors and 53 warnings.

## Repeat the exchange

Stage matching React and Utils archives with the packed resolver. Start Gradle and Jest separately with the same fresh exchange directory. The Gradle fixture uses JDK 17 and the local Android dependencies. [Packed resolver](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupListOutsideMouseTest' -PpopupOutsideMouseExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_POPUP_OUTSIDE_MOUSE_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='popup-list-outside-mouse-window[.]native[.]test'
```
