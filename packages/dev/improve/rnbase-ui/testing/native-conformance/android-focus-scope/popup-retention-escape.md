# Async close retention after Android Escape

The pinned helper at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, blob `b307d7c20447422157d0ab4c0e33ff3336650dea`, runs “is not called on close when onOpenChange prevents unmounting after an await” for seven public popup roots. It starts with a visible default-open popup, presses Escape, waits for its exit marker, then checks after 400 ms that the popup is still mounted and that `onOpenChangeComplete(false)` has not fired. The native replay loads the same upstream component factories and uses a 200 ms caller-owned React Native opacity animation. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupConformanceTests.tsx#L695-L729) · [Packed fixture](../shared-popup-retention-window.native.test.tsx)

The API 35 Activity projects the committed React Native Fabric hosts onto stock View managers, focuses the popup or its item, and injects Escape down and up through `ViewRootImpl`. Dialog, AlertDialog, PreviewCard and Tooltip use a focusable caller-rendered popup surface because their original fixture has no focusable content. A neutral sibling View gives Android a normal destination on detachment. Each popup receives one hardware Escape with the same tag as the window's focused View. Menu and Select focus the original factory's item.

| Retaining root | Root test invocation line | Focus tag at Escape | Popup tag before and after the exit | Close completions after the wait | Close completions after release |
| -------------- | ------------------------: | ------------------: | ----------------------------------: | -------------------------------: | ------------------------------: |
| AlertDialog    |                        21 |                  56 |                                  56 |                                0 |                               1 |
| Dialog         |                        36 |                 120 |                                 120 |                                0 |                               1 |
| Menu           |                       195 |                 200 |                                 202 |                                0 |                               1 |
| Popover        |                       320 |                 274 |                                 274 |                                0 |                               1 |
| PreviewCard    |                        82 |                 336 |                                 336 |                                0 |                               1 |
| Select         |                       442 |                 412 |                                 414 |                                0 |                               1 |
| Tooltip        |                        78 |                 484 |                                 484 |                                0 |                               1 |

All seven retaining trials record one `escape-key` close request, then the resumed `preventUnmountOnClose()` call after a microtask. The same popup remains attached in `ending` through the 400 ms wait, including intermediate opacity samples and a finished animation at opacity zero. The public `actionsRef.unmount()` then detaches the popup or hides Select's kept-mounted host and emits one close completion. Each of the seven ordinary-close controls takes the same async path without calling `preventUnmountOnClose()`. The control reports one close completion by 400 ms. Six controls detach and Select's kept-mounted host is hidden.

The original focused-trigger probe in the `7d43437a` archive delivered zero stock Escape events for PreviewCard and Tooltip. The separate hover-trigger change `b9484b85` fixes that input route. An intermediate popup-focus probe without the neutral sibling also saw Tooltip reopen after detachment when the window gave focus to its trigger. It recorded that separate `trigger-focus` open after close completion. The neutral sibling keeps the retention comparison on the close cycle.

The matched archives are built from `7d43437a31d35c63b13da8cbd7e862916f7f769b`. Android compiles the React archive's keyboard sources and the Fabric resolver loads the extracted native React and Utils exports. The window is mounted in Robolectric with React Native `0.88.1` and stock Android key flags. React handles the replayed native events and supplies state changes across the exchange. Installed Fabric scheduling, hardware delivery on a device, browser CSS, and rendered opacity on device remain outside this measurement.

| Archive                     | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| `rnbase-ui-react-0.1.0.tgz` | `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753` |
| `rnbase-ui-utils-0.1.0.tgz` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The adjacent packed run passes 338 tests across nine suites. Each of the seven exact upstream titles still maps to one passing renderer test and remains `dedicated-shared-partial`. The focused inventory has zero duplicate mappings and unmatched tests.

## Reproduce

Use the [packed setup](../composite-form-space.md#reproduce-with-isolated-package-archives) and the [API 35 dependencies](README.md). Use the same React archive on both sides and run the renderer and Gradle against a fresh exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPUP_RETENTION_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='shared-popup-retention-window\.native\.test\.tsx$'
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupRetentionEscapeInTheActivity' \
  -PpopupRetentionExchange="$exchange" -PpopupFocusDefaultFlags=true \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

Each case writes its title, committed popup tag, window focus, native input payloads, transition states, opacity samples and callback order in `*-summary.json`. Set `RNBASE_POPUP_RETENTION_FILTER` to a scenario ID pattern such as `^(PreviewCard|Tooltip)-` to run the two hover families.
