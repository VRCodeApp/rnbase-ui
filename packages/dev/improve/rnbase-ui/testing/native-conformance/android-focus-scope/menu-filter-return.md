# Android keyboard focus for filterable Menus

A filterable Menu on Android keeps real focus on a ReactEditText while ArrowDown highlights More. The six MenuFilterRoot line 6123 cases open More using ArrowRight or Enter. A plain submenu focuses its Child action item. A filtered submenu focuses its own editor and acquires an InputConnection. In both arrangements ArrowLeft, Shift+Tab and Escape close the submenu according to the original key pairs. The child disappears from the mounted Window, the same parent editor regains focus, and three InputConnection commits enter `ren` with Rename visible. [Pinned upstream source](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx) · [Mounted fixture](../menu-filter-return-window.native.test.tsx)

At `e16ce6a6`, Shift+Tab on an editable Menu filter could run Android focus search before the editor handled the chord. With generic key events disabled, the filtered submenu stayed open, the root Menu stayed open at line 5790, and the veto callback at line 5816 received zero close requests. With generic events enabled, the original end states passed, but a vetoed close temporarily blurred the editor during key down. The editor now registers backward Tab while open. Its public key handler receives one key down, and Android keeps focus in place while the handler decides. On an accepted root close, the Actions trigger regains focus. A veto at either the key handler or the close callback keeps the same editor focused through both phases and accepts the next character. Forward Tab still reaches the next editable control, which accepts text. [Key registration](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/menu/input/nativeMenuInput.native.ts/+.ts) · [Android key scope](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseHardwareKeyScope.java)

| Public archive                                              | SHA-256                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| React before the change                                     | `0f4b400090d2447e2c144712bc9c4d712628d6033744a8f184b2bdd057888156` |
| React with the editor registration and Android key handling | `1d50ba4fb56771135da20d831f346ff534c3659cdd1e38dae191dd751f028e3c` |
| Utils in both runs                                          | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

All ten scenes run with Android API 35 Window key events and RN imperative focus and events disabled. The exchange runs separately with generic keys off and on. Removing only the JavaScript registration reproduces the four stock failures for Shift+Tab on editable filters, including the two veto controls. Replacing the linked Java implementation with the parent's gives the same stock result. Disabling only the filter handler's close action leaves the key-handler veto working and breaks the three close-request scenes. The receipts record key codes, down and up modifiers, native View identity, mounted visibility, editor connections and callback counts. Installed keyboard and Fabric delivery, iOS and browser event behavior require separate runs.

## Forward Tab and mouse-opened submenus

At `bc7363bf`, Tab from the filter at MenuFilterRoot line 926 reached a virtual row in the one-point list. At line 1288 it reached the submenu list. With pointer events enabled at lines 1347 and 1416, the Share trigger opened on mouse down and closed when Pressability forwarded the release from the same contact. A veto on down could receive a second opening request on release.

The mounted API 35 exchange runs all four originals with generic keys on and off and native pointer dispatch on and off. The fixture measures both pointer hits, queries the packed Android mouse observer, and dispatches the resulting responder or pointer events to the public Menu. With the modal root at line 1416, an opening on down mounts the backdrop before release.

- Line 926 measures a one-point list and two ten-point items. Tab focuses the editor after Actions, closes the popup, and the new editor accepts text. An auxiliary editor placed inside the popup receives the first Tab and the external editor receives the second.
- At line 1288, ArrowDown and ArrowRight open Share and focus its editor. Tab focuses the editor after the outer trigger and both popups close.
- At line 1347, two Android mouse-button sequences open Actions and Share. Tab moves focus past Actions on key down while the closing popup is still mounted. The fixture completes the 50 ms exit using the public unmount action. The upstream browser opacity transition remains a separate assertion.
- At line 1416, typing `em` through the submenu editor’s input connection keeps Email visible and removes Link. Share and Delete remain visible in the parent. A caller veto, a second click to open, and a third click to close produce one request each.

The one-member control that removes the filter’s Tab anchor breaks all three forward-Tab originals and the auxiliary-editor check. Reversing only the mouse-release identity check breaks the two mouse originals and the veto control with pointer dispatch enabled. The archive SHA-256 values are `4e2b50e5f7ebdae031875102046e1bc2b4cd8def90db0d1c30661e7800a9ced5` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. The Window replay uses Robolectric. Installed Android input delivery and iOS require separate runs.

## Modal scope and the Clear button

At `8a821241`, Android Tab from the default-open modal filter editor selected its list in MenuFilterRoot.scoping line 1085. With the starting query `re` at line 1103, Android selected Clear. Both menus stayed open. The nonmodal example at line 1157 already focused the external editor.

The filtered Menu portal now uses the same Tab traversal for the default modal setting. All three originals move to the field after Actions, close the Menu once with `focus-out`, and accept the next character there. The Android node inspection also verifies that the external field remains visible and has no accessibility-hidden ancestor. The default Clear button stays available to pointer input and out of keyboard traversal. An explicit `tabIndex={0}` or a custom focusable View makes Clear the next Tab stop. A second Tab then exits to the external editor. Line 1103 retains the literal HTML tabindex assertion. [Pinned scoping tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.scoping.test.tsx)

Restoring the modal restriction in the packed Menu hardware module reproduces the modal focus failures. Removing only Clear’s Tab exclusion reproduces the default Clear failure and preserves both caller overrides. React SHA-256 is `971d30ddeb876cf4de16d3fb0e5bde5a717fd066a87e22ead0ea7152a6bad34a` and Utils SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

## Accessibility after hover, click and touch opening

MenuFilterRoot.scoping lines 1063, 1072 and 1173 inspect the external Android field after the popup mounts. In each opening route, the field stays visible and its ancestor chain permits accessibility traversal. A control that makes the filtered portal modal hides the field from accessibility on every route that opens.

| Original | Android input                                                                  | Result                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1063     | An API 35 mouse hover reaches Actions with pointer dispatch enabled            | The Menu opens after its hover delay and the filter editor stays unfocused. With pointer dispatch disabled the same motion leaves the Menu closed. |
| 1072     | The trigger’s accessibility node advertises and accepts Android `ACTION_CLICK` | A single native click opens the popup, focuses the filter editor and keeps the external field accessible. No pointer or touch event is delivered.  |
| 1173     | Finger down and up on Actions, with pointer dispatch on and off                | The Menu stays closed on down, opens on release and keeps the filter editor unfocused. The browser original opens on compatibility mousedown.      |

The mounted checks use the React and Utils archives recorded in the modal-scope section. Android accessibility services, screen-reader speech and installed Fabric delivery were outside this exchange.

## Running the exchange

Use the [Android fixture dependencies](README.md) and [matched public packages](../README.md). Give the two processes one fresh directory per key profile. Set `mode` and `pointers` independently to `false` and `true` for the four combinations. Use the same Yoga fixture executable as the [popup layout exchange](filter-popup-focus.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export RNBASE_MENU_FILTER_RETURN_EXCHANGE="$exchange"
export RNBASE_MENU_FILTER_RETURN_GENERIC_KEYS="$mode"
export RNBASE_MENU_FILTER_RETURN_POINTER="$pointers"
export RNBASE_MENU_FILTER_RETURN_YOGA="$yoga"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
(
  cd "$fixture"
  node node_modules/jest/bin/jest.js --config jest.config.cjs \
    --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath menu-filter-return-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="$mode"
wait "$renderer"
```

## Shift+Tab inside an independent Menu

MenuFilterRoot.scoping line 942 nests an independent open Menu inside a controlled filterable Menu. On Android API 35 at `d933b621`, Shift+Tab from Independent action requested the Independent trigger, but removing the focused item moved Window focus to the outer Parent trigger before the command arrived. The trigger now observes focus through removal, using the same check that protects caller-initiated focus changes during forward Tab. The inner Menu closes once with `focus-out`, its own trigger receives focus, and the parent editor and item stay mounted. Canceling the close keeps the original item focused. Moving focus to the parent editor in the close callback preserves the caller’s choice. [Pinned scoping test](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.scoping.test.tsx#L942) · [Android focus handoff](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseMenuKeyboard.java)

Both API 35 key configurations exercised the mounted Window. The React archive SHA-256 is `2786957ed7d45904ce01f03462ad7fb411b218cecf05a9399c8754147c559a28`. The parent archive differs only in the Java Menu keyboard source. Utils has SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Installed keyboard transport remains unmeasured.

## Activating an item from the editor

At `f49ae802`, stock Android delivered Ctrl+Enter to the focused filter editor without activating the highlighted Docs link. With generic key events enabled, plain Enter activated Docs twice through the key handler and the editor submit event. The editor now registers hardware Enter while an item is highlighted. Android forwards the modifiers through the editor’s key event and consumes the hardware press before a second submit can fire. The API 35 Window replays cover Ctrl+Enter at MenuFilterRoot line 3955, plain Enter, Meta+Shift+Enter, an unhighlighted link and a caller that cancels activation. The existing composition replay exercises candidate confirmation in a marked editor. [Pinned keyboard test](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L3955)

For line 3682, a native primary mouse press hits Rename while the same ReactEditText retains focus and its input connection. The Menu stays open while the button is held. Releasing the button activates the item once in both RN pointer configurations. The ordinary renderer checks prevention on its compatibility mouse event. A cancelable DOM mousedown and installed input delivery remain separate measurements. [Pinned mouse test](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L3682)

The matched React archive SHA-256 is `5378930cc30cafd8b12f3f5873f546373b8057cc68ca42ca80b5b489624a8b54` and Utils is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

## Keyboard and mouse in a filterable submenu

At MenuFilterRoot line 1962, the ordinary parent popup takes initial focus. Two ArrowDown presses reach Rename and Move to folder. ArrowRight opens the filtered submenu, focuses its ReactEditText and establishes an input connection. The input’s active descendant prop identifies the mounted Documents row. A consumer sets the editor width from its public `highlighted` state, making each change observable in the Android Window. [Pinned keyboard and hover sequence](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L1962)

When RN pointer dispatch is enabled, moving the mouse onto Documents preserves that active item and highlights the editor. Moving back to the editor clears the active item. ArrowDown restores Documents, and ArrowUp returns the highlight to the editor. The stock View identity and input connection hold through all four transitions. With pointer dispatch disabled, the same Window mouse movement reaches the Documents bounds without delivering a public hover. The keyboard opening sequence still passes. The active descendant observation comes from the public host props. Literal browser attributes, assistive speech and installed input delivery remain outside the replay.

Two single-member controls exercise the public input state. Restricting the highlight to an empty active item leaves the editor at its unhighlighted width when the mouse moves onto Documents. Removing the active-descendant prop loses the initial Documents association in both pointer configurations. The independent Menu trigger return still passes with each control.

## Holding the trigger and releasing over a checkbox

MenuFilterRoot line 52 starts with Actions closed, hover highlighting disabled and two rows, One and Two. Before the repair, a stock Android responder opened Actions on release. Its filter and checkbox were absent while the mouse button was down. With RN pointer dispatch enabled, the popup already opened on press. [Pinned gesture](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L52)

The mounted API 35 Activity dispatches a primary mouse down on Actions, moves onto Two at 150 ms and releases there at 200 ms. It measures the hit in the Window on each event. Stock RN sends the responder end to the original trigger. The native mouse observer records the release hit path for the matching press, so the Menu can activate the registered checkbox under the mouse. Both RN pointer configurations produce one checked change, a checked Android accessibility node, and the same focused ReactEditText with an active input connection through release. [Mounted scenarios](../menu-filter-return-window.native.test.tsx) · [Android mouse observer](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseMouseModifiers.java)

Releasing at 199 ms, canceling the press, or releasing over the editor leaves Two unchecked. Canceling the first opening request leaves Actions closed, and a fresh press can open it and select Two. With the older mouse bridge and RN pointer dispatch disabled, releasing on Actions opens the Menu and focuses the editor. The emulator-free JVM replay measures Android Window dispatch and mounted focus. Installed input transport remains unmeasured.

The matched React archive SHA-256 is `6dfc37c660e95352d8fb7b395f56dd2719750e082922997c2c0acd2219ca6079` and Utils is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Moving the threshold to 199 ms checks Two too early in both pointer configurations. Omitting the responder’s row activation leaves Two unchecked in the stock configuration.

## Moving the mouse through a filtered submenu

MenuFilterRoot lines 4384, 4395 and 4407 start with a mouse click on Actions. Hovering Share opens the child popup. The Android Window measures a four-point gap between Share and the child editor. A mouse move through the middle of the gap keeps the submenu open. Moving into the editor gives it focus and an input connection. [Pinned submenu tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L4384)

| Action after entering the submenu                                                        | Mounted API 35 result with RN pointer events enabled                                          |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Move onto Rename in the parent                                                           | The child editor unmounts and the parent editor stays visible.                                |
| Move onto Email, then onto Duplicate in the parent                                       | The child stays open over Email and closes over Duplicate.                                    |
| Commit `em` through the Android input connection, move onto Rename, then return to Share | The same focused child editor accepts the edit. The reopened editor contains an empty string. |

With RN pointer dispatch disabled, the Android hit test reaches Share, and the submenu stays closed. The package checks cover the API 35 Window. Installed mouse delivery remains unmeasured. [Mounted fixture](../menu-filter-return-window.native.test.tsx)

Two single-module controls distinguish closing the submenu from resetting its query. Suppressing the sibling-row close leaves the child open in all three cases. Keeping the query on close breaks only the reopen case, where the editor still contains `em`. The independent keyboard-opened submenu check passes with either control.
