# NumberField touch scrub and parent scrolling on Android

The pinned ScrubArea test at line 75 dispatches a `touchstart` with one touch and expects `fireEvent.touchStart` to return `false`. Line 83 dispatches it with two touches and expects `true`. Neither test measures a scroll offset or performs browser zoom. The pinned handler calls `preventDefault()` only when the touch count is one. [Upstream declarations](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.test.tsx#L75) · [Upstream touch listener](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.tsx#L294)

The replay mounts a stock React Native 0.88.1 `ReactScrollView` in an API 35 Robolectric Activity and uses the public NumberField from the matched React and Utils packages. The Android root dispatches finger `MotionEvent`s with explicit action indices and contact IDs. The exchange supplies stock RN touch, pointer and scroll packets to the packed Fabric renderer and applies its responder commands through the stock Android `JSResponderHandler`. When the parent takes the drag, the root forwards the native-gesture notification to the same stock dispatchers that delivered the original touch. The receipt records the native offset independently of the public `onScroll` callback and the NumberField input, scrubbing state and callbacks. Both pointer configurations are verified. [Packed replay](../number-field-scrub-scroll-window.native.test.tsx) · [Android transport](src/test/java/ReactTouchStreamTest.java) · [Observations](number-field-scrub-scroll-observations.json)

| Pinned line | Stock Android result                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 75          | Starting inside the scrub area with one finger changes the value from 0 to 18 to 31. The parent stays at offset 0 and the field commits `(31, scrub)` on release. The same movement from the nearby ordinary View scrolls the parent to 43 without new field callbacks. A stock cancellation during a separate scrub leaves the accepted 10 visible, emits zero commits and allows a fresh drag on the peer to reach offset 43.       |
| 83          | Android adds finger ID 2 to an existing contact with `ACTION_POINTER_DOWN`. The field stops scrubbing before either finger moves. The parent intercepts the next drag and reaches offset 43, with a matching `onScroll` and zero NumberField changes, clicks or commits. When finger 2 lifts before movement, the remaining finger cannot resume a scrub or commit the earlier 8. A fresh finger drag changes to 18 and commits once. |

The base already passed single-finger ownership. It kept the native parent blocked after the second finger landed, resumed the old scrub from 8 to 26 after a quick second lift, and committed 10 on `ACTION_CANCEL`. The repair ends the field gesture on the second contact, clears its Android native interception block through Fabric, and commits responder gestures only on release. The isolated archive controls remove the early handoff, retain only the native block, or restore the canceled-end commit independently. [Observations](number-field-scrub-scroll-observations.json)

Both rows remain partial. Android's two-contact stream starts with one down and then adds a contact. The literal DOM event return values, browser zoom, and installed Android or iOS input delivery remain outside this replay. The Android Fabric handoff uses the available shadow-node and responder methods. [Inventory bindings](../selection-controls.cjs)

## Reproduce

Stage the matched React and Utils packages with the [packed staging example](../composite-form-space.md#reproduce-with-isolated-package-archives). Use a fresh `exchange` directory and the [Android dependency paths](../android-focus-scope/README.md). Run these commands concurrently.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_NUMBER_FIELD_SCRUB_SCROLL_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='number-field-scrub-scroll-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-drawer-text-selection" test \
  --project-cache-dir "$exchange/gradle" -PbuildDirectory="$exchange/build" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir" -PreactTouchExchange="$exchange"
```
