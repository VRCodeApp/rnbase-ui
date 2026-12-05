# FloatingFocusManager return policy changes while open

The exact pinned line 1628 title is `FloatingFocusManager › JSDOM-only coverage › prop: disabled › uses the latest explicitReturnFocus value without moving focus while open`. The upstream test opens a nonmodal popup, focuses the child, rerenders the private flag from true to false, and clicks the outside Close. It checks child focus after the rerender and Close focus after dismissal. It leaves ordinary `returnFocus` at its default and conditionally unmounts the manager on close. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1628-L1669)

The web flag classifies a return target as explicit. At cleanup, false lets an already focused outside element keep focus. The shipped native manager accepts ordinary `returnFocus` to choose whether or where to restore. Its generated native signature and close path have no private `explicitReturnFocus` policy. The existing exact-title renderer mapping exercises the ordinary prop and observes requests. The packed Window fixture measures both choices independently. [Web cleanup source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.tsx#L903-L954) · [Renderer mapping](../floating-focus-lifecycle.native.test.tsx) · [Window fixture](../popup-return-policy-window.native.test.tsx)

| Scene                    | Policy before and after rerender                                  | Input focus after the close commit                                              |
| ------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `1628`                   | Private flag true → false with conditional manager                | The original outside Close stays focused after the child and manager unmount.   |
| `mounted-explicit-false` | Private flag true → false with manager retained through the close | Ordinary default restoration focuses the original reference.                    |
| `mounted-explicit-true`  | Private flag false → true with manager retained through the close | Ordinary default restoration focuses the original reference.                    |
| `return-false`           | Ordinary `returnFocus` true → false                               | The original outside Close stays focused.                                       |
| `return-true`            | Ordinary `returnFocus` false → true                               | The original reference receives the return-focus command and takes input focus. |

Each sequence opens from a stock View click, passes the mounted native Button labeled Close as the `initialFocus` ref, and checks its unchanged tag and Window focus after the rerender. The held frames produce no focus command, focus transition, or close during that update. To match the browser's focus-before-click order, the Activity focuses the outside Close, performs its stock click, and confirms the matching `topClick` and one controlled close. It compares the final View identity with both Window and decor focus and records whether a return command moved focus. In the exact conditional case the native nonmodal manager is removed without its native unmount-restoration option, so that result alone cannot distinguish the private flag from ordinary default behavior.

All five scenes passed against the packed `de4615c4` packages. Two separately repacked controls change only the generated private native module. The stale control captures ordinary `returnFocus` on opening and uses that value at close. It swaps the observed destinations of the two ordinary cases and leaves the three private-flag cases passing. The private-policy control implements the false flag's outside-focus guard for the mounted private case. That makes only `mounted-explicit-false` keep focus on Close instead of returning to the reference. The exact conditional case, the opposite order, and both ordinary cases continue to pass. These controls distinguish a stale portable value from a missing browser policy. The verified portable behavior required no runtime change. [Control repacker](popup-initial-focus-control.py)

The adjacent removed-reference originals at lines 393 and 447 remain separate renderer cases. They check that a disconnected reference receives no focus request and a neighboring editor can accept focus. Line 1590 uses a resolver returning true and exercises the browser's classification of a function as explicit. Line 1865 tests reopening during asynchronous restoration and retains its separate close-modality mapping. The packed neighbor audit also surfaced two restoration renderer failures after `e988b666` changed the removal hook to return an object. The fixture now calls the returned `restoreAfterRemoval` handler and retains both restoration assertions. [Removed-reference originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L393-L505) · [Resolver and reopening originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1590-L1930)

All 86 neighboring packed renderer checks passed after that fixture update, including the exact line 1590 resolver mapping. Six existing public nonmodal Dialog and Popover Window checks also passed, covering default `finalFocus`, a resolver returning true, and `finalFocus={false}` for both components.

The API 35 Robolectric Activity uses stock React Native View managers, opt-in imperative View focus and generic events, and a projected Fabric tree. The browser's private outside-focus guard and single click gesture, installed native focus delivery, default-disabled imperative View focus, and other platforms remain outside the replay.

## Reproduce

Build and stage the React and Utils archives, then start the renderer and Android commands together with a fresh exchange directory. Run the three archive lanes serially. The exchange writes native events, input focus identity, close callbacks and focus commands to each `*-trace.json`. [Isolated package recipe](../composite-form-space.md#reproduce-with-isolated-package-archives) · [API 35 setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPUP_RETURN_POLICY_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-return-policy-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupReturnPolicyInTheActivity' \
  -PpopupReturnPolicyExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Repack the baseline React archive with `popup-initial-focus-control.py stale-return-focus` and `popup-initial-focus-control.py honor-private-return-policy`. Stage each with the original Utils archive in its own consumer.

| Archive                      | SHA-256                                                            |
| ---------------------------- | ------------------------------------------------------------------ |
| React baseline               | `08694224f9e8d0bc9aa8086317d19d16fa3e0957eac56357cfa147d5607307eb` |
| Utils in all stages          | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React stale return           | `383483d23288d126186c4ed25ae3b1c1b48fcee98441a230c4cb609879176485` |
| React private-policy control | `91c408478fcba0a923e3d8f9a515d85b5fc89794679ea55d2fea0cce9e7257a7` |
