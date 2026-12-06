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

## Standalone nonmodal popup focus

FloatingFocusManager line 1048 opens from a mouse click, then receives a second mouse click on a nested trigger. That trigger stays closed, as in the original arrangement. Android Tab moves from its mounted View to the outside button. The outer manager sends one focus-out request, unmounts the popup and leaves focus on the outside button. [Upstream line 1048](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1048)

Line 1534 keeps the manager and its child mounted while closed. The stock Android View click opens the popup and focuses its first button. Tab closes it and focuses After. Shift+Tab reaches the original child. A second click reopens the same popup, and Escape restores the reference. A child handler can cancel the first Escape and accept the second. Both key profiles pass all seven scenes. [Upstream line 1534](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1534)

The original packages missed initial focus on both profiles. With only initial focus repaired, the stock configuration delivered no Escape at the child. The matched bridge registers the mounted nonmodal popup with the nearest native keyboard scope and dispatches a matched hardware Escape to the focused descendant on release. Generic React Native key events already deliver Escape. The parent bridge with the new JavaScript still misses stock Escape and passes the generic replay.

The matched archive SHA-256 values are `b3229402c783b46a107db197ee14fcb9179fb611946d3b89dd88524e85e84224` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. These measurements use a mounted API 35 Android Window under Robolectric, a React Fabric host projection and exchanged native events. Installed Android and iOS delivery remain unmeasured for these arrangements.

| Isolated change to the packed focus manager                 | Stock key events                                             | Generic key events       |
| ----------------------------------------------------------- | ------------------------------------------------------------ | ------------------------ |
| Omit recognition of Android's stock View click              | Both kept-mounted scenes lose initial focus                  | Both lose initial focus  |
| Omit the popup's Escape registration                        | Both kept-mounted scenes stay open on Escape                 | All seven pass           |
| Omit the scoped return to the reference                     | Both kept-mounted scenes close with focus still on the child | All seven pass           |
| Require an explicit focus-out option on the private manager | All three new scenes retain the outer popup on Tab           | The same three retain it |

The four corresponding archive controls are `skip-standalone-view-click`, `skip-popup-descendant-escape`, `omit-private-reference-command` and `require-explicit-nonmodal-focus-out`. They each replace one JavaScript member and run against the same compiled Android classes. [Control archive script](popup-initial-focus-control.py)

## Tab through a nonmodal portal

Lines 1993 and 2217 open a private FloatingPortal by changing React state in the trigger's click handler. On the parent package, the click mounted the popup but neither Android key profile focused its tabbable child. The repaired focus manager discovers that child without requiring an opening event on the store. It registers the popup and trigger with the keyboard scope so traversal uses the trigger's position among the outside controls. [Pinned forward Tab](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1993) · [Pinned reverse Tab](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L2217)

A mouse click focuses the inside View. Forward Tab moves to the last outside View and closes once with `focus-out`. The first Shift+Tab returns to the trigger and keeps the popup open. The second moves to the first outside View and closes once. A canceled close leaves the popup mounted with focus on the outside View. With only the trigger and popup present, forward Tab returns to the trigger. Setting `closeOnFocusOut={false}` preserves the open popup on that route.

All 12 Window cases passed in each key profile. The `require-portal-opening-event` control lost initial child focus in the five portal scenes. The `omit-private-portal-tab-boundary` control preserved initial focus but failed both pinned traversal sequences, the no-neighbor close, and the canceled close. The matched React SHA-256 was `7493d849419aa4aef8626dd0445dcefa47e17c9d29ebe3bf760c23440bb990f6` and the Utils SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. These checks used stock Android Views in an API 35 Window under Robolectric. Installed-device delivery for these two sequences remains unmeasured. [Window fixture](../popup-reference-focus-out-window.native.test.tsx) · [Control archive script](popup-initial-focus-control.py)

## Tab with an empty destination ref

Both cases at line 2036 open the private portal by clicking its reference. With `nextFocusableElement.current === null`, Tab from the inside View focuses the last outside View and closes the popup once. With `previousFocusableElement.current === null`, Shift+Tab focuses the original reference and leaves the popup open. The pinned assertions identify the focused elements. They exercise behavior shared with React Native even though the web implementation uses an outside focus guard. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L2036-L2088)

The ordinary renderer supplies the two destinations and checks that focus history records the inside View followed by the destination. The mounted API 35 Window determines each destination from its own key dispatch. Both profiles passed all 14 Window cases. Requiring a recorded opening event lost initial focus in both originals. Removing the portal's native Tab registration preserved initial focus but lost the expected destination in both originals. Each control changed one JavaScript archive member and used the matched Java classes. The React and Utils archives match `2093dea8` byte for byte, with SHA-256 digests `614386f3942e96c1d191c23899a778957472a6ba6cfed2a1add6c9b122923542` and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. [Shared portal fixture](../private-portal-tab-fixture.tsx) · [Renderer assertions](../floating-focus-boundaries.native.test.tsx)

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
