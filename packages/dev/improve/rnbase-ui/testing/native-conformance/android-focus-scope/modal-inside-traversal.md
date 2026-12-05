# Modal accessibility traversal on Android

The Fabric fixture renders the packed public Dialog and PortalHost from source `57c9080b`. A Robolectric API 35 Activity mounts stock React Native 0.88.1 Views using the committed hierarchy and accessibility props. It queries `AccessibilityNodeInfo` for the attached Views and follows the framework child IDs from the root. The service-shaped traversal uses `FLAG_SERVICE_REQUESTS_REPORT_VIEW_IDS`. A second graph enables `FLAG_SERVICE_REQUESTS_INCLUDE_NOT_IMPORTANT_VIEWS`, which the Android direct app-process connection enables by default. This diagnostic graph still finds the mounted outside nodes that the service-shaped graph excludes. [Archive hashes and node identities](modal-inside-traversal.json) · [Packed Fabric fixture](../floating-focus-modal-android.native.test.tsx) · [Android traversal](src/test/java/com/rnbaseui/keyboard/ChoiceLabelWindowTest.java)

| Scenario                                           | Stock traversal result                                                                                                                                                                                                                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public modal, sibling in its portal                | The popup action and both controls in the sibling subtree are reachable. The original trigger, both outside buttons, and outside live-region View remain attached under the hidden underlay and are absent from the service-shaped graph. A same-named outside button has a different native node ID. |
| Public modal, registered Close ref in the underlay | The Close ref resolves to the committed View. That button and its sibling are reachable before open and after close. While open, neither is reachable, even though the subtree sets `importantForAccessibility="yes"`. The ancestor marked `no-hide-descendants` controls this result.                |
| Public modal, separate application-managed branch  | The Close ref is outside the owning PortalHost and outside the popup. Both registered controls remain reachable. The application masks the unrelated sibling branch while the modal is open, and the owning PortalHost masks its own underlay.                                                        |
| Separate branch with the mask omitted              | The same-named unrelated button in the separate branch is reachable. The modal's PortalHost still suppresses its own outside nodes.                                                                                                                                                                   |
| Nonmodal Dialog                                    | Both the popup action and the original outside nodes are reachable while open.                                                                                                                                                                                                                        |

Removing the registered subtree eliminates its old node IDs. Replacing it exposes the new IDs without remounting the popup action. Closing restores the original outside IDs. In the application-managed arrangement, the replacement external subtree also survives close.

Line 1307's browser manager reads `getInsideElements` and keeps the supplied sibling in its inside set. The packed native manager's type inherits the property. Its runtime ignores the property. The default PortalHost masks whole physical branches and offers no ref-based exception inside the underlay. The measured Android patterns are to compose the sibling inside the owning portal or to put it outside that PortalHost and manage exclusion of unrelated branches explicitly. [Pinned inside-element declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1307-L1349) · [Native manager](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/utils/popups/focus/FloatingFocusManager.tsx/+.ts#L569) · [Native underlay](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/utils/popups/portal/NativePortalHost.native.tsx/+.ts#L805)

The stock modal hides the outside live-region View along with the rest of its underlay. This differs from the original browser's live-region exception at line 1259. Line 1351 checks that the reference and outside wrapper receive the browser's private inert marker while the outside controls remain unmarked and interactive. The mapped ordinary fixtures verify the two outside controls, dismissal and restoration. Installed Fabric mounting, assistive-service delivery and speech, iOS modal behavior, and the separate React Native Modal window remain outside this receipt. [Modal neighbor](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1259-L1305) · [Nonmodal neighbor](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1351-L1399)

Use a fresh exchange directory and start the renderer and the Activity together. [Archive staging and Android dependencies](choice-label-nodes.md#repeat-the-exchange)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
mkdir -p "$exchange"
RNBASE_MODAL_INSIDE_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$packed_app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='floating-focus-modal-android\.native\.test\.tsx$'

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ChoiceLabelWindowTest.readsMountedModalAccessibilityTraversal' \
  -PmodalInsideExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```
