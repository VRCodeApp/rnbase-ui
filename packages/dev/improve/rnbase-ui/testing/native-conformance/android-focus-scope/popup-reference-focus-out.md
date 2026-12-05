# Kept-mounted FloatingFocusManager reference focus-out

Both parameter rows at Base UI `ecd391a1` line 2345 passed against packages built from `57c9080b`. The existing `floating-focus-boundaries` renderer mapping uses a public Popover, delivers initial focus to its first child, and supplies the focus destination after the Tab event. The Window replay loads the shipped private FloatingFocusManager and its root store. It starts open with an empty, kept-mounted popup, `modal={false}`, `initialFocus={false}`, and `closeOnFocusOut`. The close control in the second row changes controlled state directly, as in the original. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L2309-L2372) · [Renderer mapping](../floating-focus-boundaries.native.test.tsx) · [Window fixture](../popup-reference-focus-out-window.native.test.tsx)

| Exact registration under `FloatingFocusManager › prop: closeOnFocusOut`                 | Window result in both key profiles                                                                                                                                                                    |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| focus leaving the reference closes the floating element while it is open                | The Window moves from `reference` to `last` on Tab down. The only callback is `[false, "focus-out"]`, with the same native event object delivered to `last`. The popup host stays mounted and closes. |
| focus leaving the reference does not close again a floating element that already closed | The framework View click closes the popup before reference focus. The same Tab route reaches `last` and emits zero close callbacks. The popup keeps its original host tag.                            |

The API 35 Activity sends a keyboard-source Tab through `ViewRootImpl`. The stock Android View managers emit blur and focus for the original projected reference and destination hosts. The Activity checks the identity of the focused View against both Window and decor focus. Fabric receives the recorded native payloads. The React Native default profile emits focus and blur without a JS key event. The opt-in profile also emits the generic Tab event from the reference and accepts one return-focus command to the reference after the explicit close, before Tab. In both profiles the same `last` host keeps focus through key release and the final commit without a Tab-related focus command.

The inside-first control visits a popup child, then shifts focus to the reference without a close. Tab from the reference closes once. The veto control takes the reference-only route and cancels the one close callback while the Window keeps `last` focused. The separately repacked `require-prior-popup-focus` control changes only `FloatingFocusManager.native.js` to require a previously visited popup child. It keeps stock traversal intact and leaves the already-closed and inside-first tests passing. The open and veto tests each fail on the missing callback in both profiles. The production runtime needed no change. [Activity](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java) · [Control archive script](popup-initial-focus-control.py)

The four new scenarios passed in each profile. In each control profile, two passed and two failed at the expected callback assertion. The 78 neighboring packed renderer tests passed, including the existing boundary, focus-out veto, Dialog return, and Form invalid-focus checks. The separate Dialog 2173 and 2245 Window tests and their two controls passed in each profile, as did the Form 96 disconnected registration and Form 151 keyed reorder Window tests.

This evidence covers the native adaptation of the upstream open state, focus destination and callback assertions. Browser `data-open` and DOM active-element behavior, installed Fabric transport, and other platforms remain outside the replay. The harness uses stock Android and React Native managers with an API 35 Robolectric Window and a separate React Fabric host projection.

## Reproduce

Build and stage the public React and Utils archives using the isolated package recipe. Run the two commands together using a fresh exchange directory. Set `stock=true` for React Native defaults and `stock=false` for opt-in generic key and imperative View events. [Isolated package recipe](../composite-form-space.md#reproduce-with-isolated-package-archives) · [API 35 setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPUP_REFERENCE_FOCUS_OUT_EXCHANGE="$exchange" \
  RNBASE_POPUP_REFERENCE_FOCUS_OUT_DEFAULT_FLAGS="$stock" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-reference-focus-out-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupReferenceFocusOutInTheActivity' \
  -PpopupReferenceFocusOutExchange="$exchange" -PpopupFocusDefaultFlags="$stock" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

For the control, use a separate staging directory and the same Utils archive. Run the replays with fresh exchange directories for both profiles. The exchange writes the native focus transitions, callback counts and event identity checks to each `*-trace.json`.

```sh
python3.13 "$fixture/android-focus-scope/popup-initial-focus-control.py" \
  require-prior-popup-focus "$react_archive" "$control_react_archive"
```

| Archive              | SHA-256                                                            |
| -------------------- | ------------------------------------------------------------------ |
| React baseline       | `3f6303a7cab27624db0b10d2429340f9b7f2575ab64a7c1ef90fb60fdb9e4d9f` |
| Utils in both stages | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React control        | `c9cdfc0449fa8aea330f8d59428739899930aaf5f10d41edc0d0fd3bd38bd5b9` |
