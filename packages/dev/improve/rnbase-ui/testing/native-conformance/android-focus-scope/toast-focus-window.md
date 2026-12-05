# Android Toast traversal and Escape focus

The API 35 Activity dispatches keys through Android's `ViewRootImpl`. It mounts the stock React Native 0.88.1 View hierarchy from the packed public Fabric commit. The harness checks that the decor and React root agree on the focused View and that it is the same Android object associated with the committed Fabric tag. It relays the scope's events to ReactFabric and drives only the focus commands emitted in response.

| Pinned declaration           | Observed focus                                                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ToastViewport.test.tsx:199` | F6 focuses the viewport. Tab selects the first root. Shift+Tab restores the exact Add button.                                                                                                      |
| `ToastViewport.test.tsx:219` | The body sends seven forward Tabs. The window visits the first root, Close and Action, then the second root, Close and Action, then the original Add button.                                       |
| `ToastRoot.test.tsx:648`     | Three adds reuse the index-keyed hosts. F6 and Tab select root-0. Escape closes toast 3 exactly once and focuses root-1, which still represents toast 2 while the first host is retained for exit. |

The separate reverse visit retraces both Action and Close controls and both roots, then returns to the originating Add button. On intermediate Tabs, stock Android changes focus on key down and keeps the new focus on release. The first and last boundary keys leave the source focused through release, then the returned Fabric command restores the origin. [Measured focus tags and exact declarations](toast-focus-observations.json)

The earlier installed Android replay uses a stock TextInput as the origin. Its `entry` phase covers the first-root Shift+Tab and its `boundaries` phase checks all seven forward destinations. The new Activity replay activates a public Add button with stock Enter and places separate focusable controls immediately before and after the viewport. The index-keyed list holds its exit through the public `onExit` hook. [Earlier Android replay](../../device/toast-hover/README.md)

All five scenarios pass with generic React Native key events off and on. The consumer veto leaves the first root focused and the viewport expanded after Shift+Tab. Two separate archive changes check that the assertions distinguish failures. Delegating boundary Tab to ordinary Android traversal sends Shift+Tab back to the viewport and the final forward Tab to the following button. Omitting the surviving toast's focus command still closes toast 3, but focus stays on its retained root. The other four scenarios pass with the second archive.

The three exact catalog entries carry a passing Android JVM evidence record. The ordinary renderer continues to report partial coverage. Current installed Fabric transport, iOS traversal, browser focus guards and the original CSS transition remain outside the exchange.

## Reproduce

Stage matching React and Utils archives using the [packed resolver setup](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the [Android API 35 dependency paths](README.md) and a fresh exchange directory. Run Jest and Gradle in separate processes. The Gradle task starts the Activity and Jest writes the committed trees into the shared directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export RNBASE_TOAST_FOCUS_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
mkdir -p "$exchange"

node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='toast-focus-window[.]native[.]test'

gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*ToastFocusWindowTest' --tests '*ToastShortcutTest' \
  -PtoastFocusExchange="$exchange" -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `-PtoastFocusGenericKeys=true` for the generic key run. For the two archive controls, first return `false` from `RnbaseToastKeyboard.shouldRouteTab` after its viewport-specific branch, keeping viewport entry intact. In a separate copy of the original archive, remove the call to `focusNativeOverlayTarget(next)` in `ToastNativeParts.native.js`. Run the same exchange with each archive and its extracted public package.
