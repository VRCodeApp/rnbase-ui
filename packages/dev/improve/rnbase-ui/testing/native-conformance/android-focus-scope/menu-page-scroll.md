# Menu page scroll after mouse and touch opening

The pinned MenuRoot declarations at lines 2338 and 2353 run with both contained and detached triggers. Each renders the ordinary modal TestMenu. The touch row sends touch pointer down followed by the compatibility mouse down and expects `isScrollLocked(menu.ownerDocument)` to be false. The mouse row clicks the trigger and expects `isScrollLocked(trigger.ownerDocument)` to be true. The predicate reads inline overflow on the document element or body and the document element's `data-base-ui-scroll-locked` attribute. In the browser, `useAnchoredPopupScrollLock` locks while a non-hover modal is open following mouse input. It locks a touch-opened modal only if the popup is within 20 CSS px of viewport width. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L2338-L2365) · [Lock predicate](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/scrollLock.ts#L4-L9) · [Pinned lock hook](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/useAnchoredPopupScrollLock.ts)

The native replay loads packed public Menu and PortalHost components and projects a 160-point positioner onto a 380-point surface. Each case retains one stock React Native 0.88.1 `ReactScrollView` with a 600-point viewport and 1440-point content. The page has a sibling at fixed coordinates outside the popup and trigger. The fixture suppresses focus-driven scrolling. Android API 35 under Robolectric dispatches mouse and finger contacts through the mounted window. It reads the native page offset before and after each wheel event or 100-point finger path. After dismissal it repeats both gestures over the sibling. Nonmodal and disabled-scroll controls distinguish input ownership from disabled scroll transport. [Public fixture](../menu-page-scroll-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/PopupListOutsideMouseTest.java)

The projection applies the Fabric host hierarchy, fixture layout and relevant properties to the mounted Android window and returns the stock native events after each motion sequence. The projected root forwards Android's native gesture ownership notifications to React Native's pointer and touch dispatchers. A real scroll then cancels the trigger contact, so the menu stays open as the page moves. The retained iOS touch receipt separately records narrow and wide trigger cutouts, outside touch dismissal, and restoration after closing. [Native gesture forwarding](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java) · [iOS touch receipt](../../device/menu-popover-ios-page-pan/README.md)

## Mounted results

Each gesture starts at offset zero. Opening pointer type comes from the stock RN pointer-down event. The mouse-opened and touch-opened modal menus produced the same measurements, for both contained and detached triggers. A wheel event at the outside point reached the page even while the same point hit the backdrop on RN's touch hit test. The stock scroll event identified the same page tag. A finger pan at that point dismissed the menu with `outside-press` and left the page at zero. The same pan moved the page on the nonmodal sibling and after modal dismissal. The explicit `scrollEnabled={false}` control held all offsets at zero. Both nonmodal controls use the public Menu close action between the outside and closed probes. Final native offsets are in points.

| Fixture                          | Cutout wheel / pan | Outside wheel / pan | Dismissed wheel / pan |
| -------------------------------- | -----------------: | ------------------: | --------------------: |
| Modal, either opening method     |            64 / 80 |              64 / 0 |               64 / 80 |
| Nonmodal                         |            64 / 80 |            64 / 100 |               64 / 80 |
| Nonmodal with disabled scrolling |              0 / 0 |               0 / 0 |                 0 / 0 |

The native measurements characterize position- and input-specific routing in the packed Android menu. The two pinned registrations and their four expanded titles stay browser-only because they assert opening-modality-dependent document locking. The new assertions cover the stock native ancestor and its backdrop interaction. [Stock offsets, input sources and package hashes](menu-page-scroll-observations.json)

All six new mounted cases, six adjacent mounted outside-mouse cases and 38 packed anchored and Menubar renderer cases passed.

## Reproduce

Use the archived React and Utils packages from `36abde7d` and a fresh directory for the packets. Run the Fabric and JVM halves concurrently. [Packed Android replay setup](popup-list-scroll.md#repeat-the-exchange)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_MENU_PAGE_SCROLL_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='menu-page-scroll-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*PopupListOutsideMouseTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PpopupOutsideMouseExchange="$exchange"
```
