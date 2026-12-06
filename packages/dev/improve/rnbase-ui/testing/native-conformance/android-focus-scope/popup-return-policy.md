# Native popup return focus

The pinned `FloatingFocusManager` declaration at line 1628 is titled `FloatingFocusManager › JSDOM-only coverage › prop: disabled › uses the latest explicitReturnFocus value without moving focus while open`. A nonmodal manager mounts with `explicitReturnFocus` true, then the test sets it to false while the popup's child holds focus. The original outside Close takes focus and closes the popup, which unmounts the manager. The test expects the same child to hold focus through the update and Close to hold focus after dismissal. `returnFocus` stays at its default. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1628-L1669)

The pinned manager uses the latest private flag to decide whether a return target can take focus from an already focused outside element. The public Menu caller supplies `explicitReturnFocus={false}` when a submenu or parent filter supplies its dynamic default. A consumer `finalFocus` ref uses the explicit path. The native manager now respects the false override when it can establish outside focus. It retains the last open popup host for a close commit that clears the positioner ref. A ref without the containment API falls back to the existing native restoration path. [Pinned cleanup](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.tsx#L903-L954) · [Public Menu caller](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/popup/MenuPopup.tsx#L180-L198)

## Return resolver on a standalone modal

Line 1590 opens a private modal by clicking a button, focuses its first child, and closes it with a separate outside button. Its `returnFocus` callback returns `true`. With the original native packages on `7efc915d`, opening focused the child in both Android key profiles. Closing unmounted the manager without evaluating the callback, and the reference never regained focus. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1590-L1626)

The packed repair calls the resolver once after the standalone modal closes. Returning `true` focuses the original reference, returning `false` requests no focus, and returning a different mounted button focuses that button. Reopening in the closing commit cancels the old return and focuses the new child. Removing the owner and reference together leaves no pending focus request. The fixtures use primary mouse down and release in an API 35 Window for both clicks, with stock Buttons for the reference, close action and child. [Window replay](../popup-return-policy-window.native.test.tsx)

React SHA-256 `b25563f5a21c4350e320cb08efb48bf26ab64494ebb7e1d0ed5cad116091a5f4` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` passed all 16 return-policy scenes in each profile. Requiring a persistent public root again prevented all three standalone close callbacks in both profiles. Omitting only the scoped View command kept the callbacks and lost both requested button destinations in both profiles after the mouse click put Android into touch mode. Both tests use single-member controls, `require-public-owner-for-unmount` and `skip-private-resolver-view-command`. This evidence covers Android Window focus under Robolectric. Installed pointer delivery and UIKit focus remain unmeasured. [Control archive script](popup-initial-focus-control.py)

## API 35 replay

| Case                      | Latest policy and close state                                     | Settled focus in the repaired pack  |
| ------------------------- | ----------------------------------------------------------------- | ----------------------------------- |
| `1628`                    | Implicit override with a conditionally unmounted nonmodal manager | Outside Close                       |
| `mounted-explicit-false`  | Implicit override with a retained manager                         | Outside Close, zero return commands |
| `mounted-explicit-true`   | Explicit override with a retained manager                         | Reference, one return command       |
| `return-false`            | Ordinary `returnFocus` becomes false                              | Outside Close                       |
| `return-true`             | Ordinary `returnFocus` becomes true                               | Reference                           |
| `implicit-inside`         | Implicit override while focus is still inside                     | Reference                           |
| `menu-implicit`           | Retained public submenu with a dynamic default                    | Outside Close                       |
| `menu-explicit`           | Retained public submenu with an explicit `finalFocus` ref         | Parent filter editor                |
| `menu-implicit-inside`    | Retained public submenu closes from its focused editor            | Parent filter editor                |
| `menu-unmounted-implicit` | Public submenu unmounts with a dynamic default                    | Outside Close                       |
| `menu-unmounted-explicit` | Public submenu unmounts with an explicit `finalFocus` ref         | Parent filter editor                |

The opt-in profile enables generic keys, imperative focus and imperative events. The default profile has all three flags off and uses stock `ReactEditText` hosts for focus in the private fixture. Both profiles use the real public Menu editors. The Activity focuses Close before calling the stock View click and confirms the matching `topClick`. It compares Window and decor focus after each action. The renderer checks stable child and popup tags during the policy rerender and checks retained identity or unmount after the close. [Packed fixture](../popup-return-policy-window.native.test.tsx) · [Android fixture](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

On pristine `975a7be2`, `mounted-explicit-false` alone failed in each profile. Close held focus immediately after the click, then a generated return command moved focus to the reference. The candidate passed all 11 scenes in each profile. Removing only the new implicit guard in the candidate's generated module restored the same failure. The exact conditional case passes on pristine because the nonmodal manager does not request unmount restoration in that fixture. The public submenu cases also pass on pristine because the existing Menu caller's dynamic resolver already checks outside focus and its explicit `finalFocus` path bypasses that check.

The separate `omit-menu-outside-return-check` control removes only that local check from `MenuPopup.native.js`. With default flags and the pristine manager, both implicit public outside-close cases request focus on the parent editor. With the candidate manager, all five public scenes pass, including both implicit outside-close cases and both explicit returns. The shipped Menu caller keeps its existing check.

The exact case maps to the conditional renderer fixture and API 35 scene `1628`. The retained and public submenu scenes are controls. Forty nested Menu and Dialog cases and eight three-level submenu cases passed across both flag profiles, covering focus transfer and canceled close requests. Six outside mouse cases passed with the default flags. The packed ordinary run passed 148 tests across 14 suites with no missing, duplicate or unmatched bindings. A literal browser click combines focus and click in one gesture. The exchange measures the equivalent ordered transitions in an API 35 Activity and projects the packed Fabric tree. Installed React Native delivery and other platforms remain outside the replay. [Exact inventory binding](../floating-focus-selection.cjs) · [Nested Menu and Dialog](../menu-dialog-window.native.test.tsx) · [Nested submenus](../menu-submenu-tab-window.native.test.tsx) · [Outside mouse](../popup-list-outside-mouse-window.native.test.tsx)

## Reproduce

Stage the packed React and Utils archives and run the two halves together in a fresh exchange directory for each profile and archive. For the default profile, set `RNBASE_POPUP_RETURN_POLICY_STOCK_FLAGS=1` and `-PpopupFocusDefaultFlags=true`. Omit both settings for the opt-in profile. [Isolated archive setup](../composite-form-space.md#reproduce-with-isolated-package-archives) · [API 35 setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPUP_RETURN_POLICY_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-return-policy-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --json --outputFile "$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupReturnPolicyInTheActivity' \
  -PpopupReturnPolicyExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `popup-initial-focus-control.py ignore-implicit-return-policy` on the candidate archive and stage the result with the same Utils archive. The independently repacked `stale-return-focus` control captures ordinary `returnFocus` when opening and reverses both expected destinations. Use `RNBASE_POPUP_RETURN_POLICY_FILTER='^return-'` to isolate those two checks, or `'^menu-'` for the caller-only control. The local evidence directory at `~/Library/Caches/rnbase-ui/popup-return-policy-975a7be2/` contains the per-scene traces, both runners' results, archive comparison and module resolutions. [Control repacker](popup-initial-focus-control.py)

| Archive                                | SHA-256                                                            |
| -------------------------------------- | ------------------------------------------------------------------ |
| Pristine React                         | `8bb3b51c3fb25cec46df7728f3feb664d36d097da1e783f27d30c001da34dbd7` |
| Candidate React                        | `d62cfeead54d8f0376bf490fd093360248b52150fb6bf31c5116839cb2a24bfb` |
| React with the implicit guard disabled | `5669fecd3f3f2ae01162b77d55d678fb91e6ee0c89fd21214a8ac1b561c4c51b` |
| Utils in all stages                    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
