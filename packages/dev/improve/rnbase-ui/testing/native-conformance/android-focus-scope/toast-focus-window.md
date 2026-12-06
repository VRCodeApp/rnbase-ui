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

## Portaled Escape and two-provider F6

| Pinned declaration                                 | Observed focus and routing                                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ToastRoot.test.tsx:737`                           | Both Escape phases reach the Activity while the public `Toast.Portal` button stays focused. The button's native ancestry includes the portal and excludes the toast root and viewport. The toast stays open. With generic capture enabled, ReactFabric also receives one down and one up on that button. |
| `ToastViewport.test.tsx:461`, with an F6 origin    | The first active viewport receives F6 entry. Its next F6 consumes both Android phases and restores the exact Add button through one scoped command. The second provider stays collapsed.                                                                                                                 |
| `ToastViewport.test.tsx:461`, without an F6 origin | Both F6 phases reach the Activity with the manually focused viewport still focused. The other provider was activated first. A later F6 from the outside button reaches that other provider, confirming its priority for global entry.                                                                    |

The earlier installed `boundaries` replay takes the two-provider routes with a stock TextInput. The Activity exchange adds ownership observations before and after each key phase, plus the exact scoped command and the no-origin delegation result. A separate veto case receives the scoped F6 and keeps the first viewport focused. [Earlier Android replay](../../device/toast-hover/README.md)

The inline Action comparison exposed a missing Escape route when generic key events were disabled. On the pristine pack both phases reached the Activity, the Action stayed focused, and the toast stayed open. The repaired Android scope checks the focused control's mounted ancestors after inner keyboard scopes have a chance to handle the key. It emits the scoped key from the actual descendant on release so the descendant can veto. A veto keeps focus on the Action and the toast open. An accepted press closes the toast once and restores the origin.

All nine exchange cases passed with generic key events off and on. Changing the archived `firstActive()` to pick the last eligible provider made three provider scenarios fail at the exact focus assertion. The direct-focus F6 still delegated, and the next global entry picked the wrong provider. The portal and inline Action case passed on that control package. [Follow-up evidence and archive hashes](toast-focus-followup-observations.json)

The native portal outlet covers the public focus behavior in line 737. React DOM portal bubbling and the browser `dispatchEvent` cancellation return value from line 461 remain browser assertions. Current installed Fabric and iOS delivery also remain open.

## Focus during close transactions

These cases use the same packed public Toast components and mounted Android API 35 window. F6 enters the viewport. The batch-close replay then uses Tab to focus the newest root. The Escape cases focus the middle root, matching the pinned setup. The independent control tabs onto the stock Close button and activates it with Enter. [Pinned Toast.Viewport tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1734)

| Pinned declaration            | Close sequence and expected focus                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `ToastViewport.test.tsx:1734` | Close middle and newest in the same manager transaction. Oldest receives focus while middle and newest are retained for exit.        |
| `ToastViewport.test.tsx:1975` | Escape closes middle under a limit of two. Newest receives focus while oldest becomes eligible.                                      |
| `ToastViewport.test.tsx:2017` | Escape closes middle and its `onClose` closes oldest synchronously. Newest receives focus while both exits are retained.             |
| `ToastViewport.test.tsx:2063` | Escape closes middle and its `onClose` adds a new toast at the head of the stack. Oldest receives focus and the new head stays open. |

The public `onExit` callback holds each exiting View in the hierarchy until the test releases it. The window records the Fabric tag and Android View identity, then samples focus through four frames and each removal. All four pinned handoffs go directly to the original surviving View with generic key capture off and on. The rendered retained roots declare `focusable={false}` and `pointerEvents="none"`. The stock View manager can retain the Android `isFocusable` bit when the prop changes from true to false. The original browser CSS transition, `inert` and `:focus-visible` selectors, Android traversal into retained hosts, and installed Fabric and iOS keyboard delivery remain separate. [Close transaction observations](toast-close-transaction-observations.json)

The Close control emits one stock click on Enter release. Android briefly focuses the preceding page button when the Close button becomes disabled, then the focus command selects the existing oldest toast on that commit. With a staged archive that accepts ending and limited candidates, the retained pair and reentrant dismissal stay on the closing root and the limited case selects the newly eligible oldest root. Reversing the search direction selects newest in the reentrant addition and the Close control. These archive controls leave React Native and the shipped Android scope identical to the regular run.

The opt-in inventory registers all 26 window focus cases when `RNBASE_TOAST_FOCUS_EXCHANGE` is set. `RNBASE_TOAST_FOCUS_FILTER` selects the same scene IDs for the test and the catalog. The latest cases include the single-toast Escape sequence and the two focus destinations after closing an entire stack. [Toast root Escape](toast-root-escape.md) · [Closing the stack](toast-close-all.md)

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

For the close transaction controls, make two independent copies of the React archive and edit `package/dist/native/toast/utils/ToastNativeParts.native.js`. In the first copy, change the `scan` candidate predicate to `root?.ref.current`. In the second, use `scan(index - 1, -1) ?? scan(index + 1, 1)`. Stage each copy with the original Utils archive and run it in a fresh exchange directory.

## Traversal during exit and return after replacement

At line 1643, the upstream test closes the newest toast and holds its exit before entering the viewport via F6 and the focus guard. The Android exchange activates the public Close control through the stock View, holds the exit with `onExit`, and sends actual F6 and Tab key phases to the mounted window. Forward and reverse checks cover an exiting toast before, after, and between visible roots. Close and Action controls on surviving toasts still move focus on stock key down. The held View keeps its native identity until completion, even though its native focusable bit may remain set. [Pinned exit test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1643-L1678)

At line 1813, F6 and Tab select the first toast. Escape calls `onClose`, where the replacement is still unmounted both before and immediately after the add. The exchange checks the closing commit, four frames, and the replacement's first explicit keyboard visit. The native F6 origin sits after a separate, focusable page button, so Android's default fallback cannot satisfy the origin assertion. [Pinned replacement test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1813-L1845)

On the `df5566ac` archives, entry found the correct survivor. Shift+Tab from the first visible root and Tab from the last Action could still land on a retained View. Escape in the replacement case left the preceding page button focused after the old root unmounted. The repaired scope skips retained subtrees when resolving a Tab candidate and can still apply the original close command after the focused View disappears. [Native View identities, key phases, and archive hashes](toast-viewport-exit-focus-observations.json)

Set `RNBASE_TOAST_FOCUS_FILTER='viewport-(1643|1813)'` to replay these four routes. To verify the two controls, stage separate copies of the repaired React archive with matching Utils. Publish an empty `endingTags` array in `package/dist/native/toast/viewport/ToastViewport.native.js` for the traversal control. Omit the `restoreBeforeClose` command in `package/dist/native/toast/utils/ToastNativeParts.native.js` for the replacement control. The exact titles remain `dedicated-partial` pending installed Fabric, iOS, and browser-specific delivery and focus assertions.

## Viewport callbacks and two-provider return

The API 35 Window replay exercises the public Button, both Toast providers, and the consumer callbacks. It checks the native View identity on return and the Window's focus after each key. The five original cases passed with generic key delivery on and off, both with stock View focus flags and with imperative View focus enabled. [Pinned ToastViewport tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L268-L591)

| Line | Input and observed result                                                                                                                                                                                                                                                                     |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 268  | F6 from the origin Button enters the first viewport. Its focus callback focuses the first Toast through its public ref. Shift+Tab restores the identical origin Button while the second viewport stays collapsed.                                                                             |
| 314  | The first viewport's focus callback closes its last Toast. Focus returns to the origin Button and the second provider keeps its Toast. An additional case places another focusable button before the origin.                                                                                  |
| 350  | A primary mouse click on Add creates the Toast. F6 enters the viewport. The consumer cancels the next F6 on the viewport, which retains focus and emits zero restore commands.                                                                                                                |
| 550  | Two managers add toasts in the same React update. F6 from the page Button enters one viewport. In separate runs, F6 and Shift+Tab each return to the identical page Button. Both cases also pass when the Java control reverses provider priority and the second viewport receives the visit. |

The React archive had SHA-256 `23af0dba1af1c47df74d39adeec69d929b8f38b692981c9e88f712b4c6daef3a` and Utils had `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3`. Removing the Toast root's imperative focus registration failed only line 268 with stock flags. Ignoring consumer cancellation failed only line 350. Ending a visit without restoring focus when the provider became inactive failed the earlier-button control at line 314. The original arrangement still passed that mutation because Android could focus the origin through its normal fallback. Clearing the saved origin at entry failed all six cases.

Set `RNBASE_TOAST_FOCUS_FILTER='viewport-(268|314|350|550)'` for these cases. For stock View focus flags, set `RNBASE_TOAST_FOCUS_STOCK_FLAGS=1` in Jest and pass `-PtoastFocusStockFlags=true` to Gradle. The measurements use the mounted Android JVM harness. [Replay commands](#reproduce)
