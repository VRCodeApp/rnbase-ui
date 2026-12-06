# Toolbar hardware focus on mounted Android

The audit covers the 25 Toolbar declarations that previously shared one renderer-only focus residual. They resolve to 14 Toolbar.Button, seven Toolbar.Root, and four Toolbar.Input declarations at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The two parameter tables add four runs, for 29 pinned runs plus one activation control. The catalog records each exact title, declaration line, mounted scenario, and remaining coverage. [Exact declaration catalog](../toolbar-focus-coverage.cjs)

| Pinned source                                                                                                                                           | Git blob                                   | Declarations |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -----------: |
| [Toolbar.Button](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/button/ToolbarButton.test.tsx) | `93982951e0b156b673b48d60e31b64cbab3c8cfd` |           14 |
| [Toolbar.Root](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/root/ToolbarRoot.test.tsx)       | `0a6cf9c903c732690b45d61b8b500b8d0d032fc1` |            7 |
| [Toolbar.Input](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/input/ToolbarInput.test.tsx)    | `154ffb79a09b5924a1df87d138c8365935beb586` |            4 |

## Mounted results

The API 35 Activity uses stock RN 0.88.1 View and TextInput managers. Fabric supplies the committed tags, properties, and focus and text commands. The JVM supplies physical-key actions through Android's window input pipeline, native focus search, and the dispatched RN event records. The fixture mirrors `ReactRootView`'s generic capture with the stock `JSKeyDispatcher` before child dispatch. It sends the captured events back into the same live Fabric surface. The fixture supplies layout frames and substitutes the event-dispatch boundary between processes. [Android fixture](src/test/java/com/rnbaseui/keyboard/ToolbarFocusTest.java) · [Packed Fabric fixture](../toolbar-focus-window.native.test.tsx)

On the baseline, default Tab after the grouped button landed on the editor. The disabled vertical editor rejected the Fabric focus command, and Tab entered NumberField through the decrement control. A delivered imperative Space event threw because the activation event copy assigned to a read-only property inherited from RN's `Event`. The earlier retained Android Toolbar/Form proof ran with stock release clicks and observed no JS key callback. [Retained Android Toolbar/Form](../../device/toolbar-form-space/README.md)

- Horizontal and vertical toolbars in LTR and RTL each traverse the button, link, grouped buttons, and editor. Tab leaves the toolbar from its current item. Shift+Tab returns to that item. Endpoint presses respect `loopFocus={false}`.
- Disabled, focusable controls receive mounted focus. Both navigation directions skip an opted-out button. The first opted-out item gives up the initial tab stop, the enabled opt-out remains reachable, and a disabled editor with the opt-out is skipped.
- The disabled Menu, Select, Dialog, and Popover triggers receive Tab and produce zero click or open callbacks from the keyboard sequence. Select can retain a collapsed host. The enabled Dialog and Popover open on Enter, close on Escape, and have trigger focus at the end. The replay exercises those triggers and their public callbacks. Separate popup window focus and reopening after installed transitions remain open.
- Rendered and direct Toggles receive native focus and exercise single, multiple, and controlled selection. The disabled rendered Toggles receive focus with no pressed callbacks. A disabled Toolbar.Group and a Toggle disabled after mount are skipped in one press.
- Stock horizontal editors receive the Activity's selection events. A range or Shift-modified arrow keeps editor focus. A collapsed caret at either boundary yields to the toolbar. The disabled vertical editor lets Up and Down travel through it and accepts a controlled text update while ignoring a hardware letter. The NumberField editor supplies the one Tab stop and reports 6 and 5 once each, with zero value callbacks when disabled.
- The added activation control vetoes Enter with `preventDefault()` and Space with `preventBaseUIHandler()`. The adjacent Toolbar button still runs once per key, and the standalone Pressable outside the Toolbar receives a stock click on release.

The fix keeps Toolbar's registered focus stop and directional handling in its own Android View manager. The toolbar relays accepted hardware keys before Android's asynchronous JS capture and default search or click can both act on the same press. The packed component retains navigation, cancellation, and its semantic actions. Stock editor selection and editable NumberField arrows retain their respective paths. The manager feature check leaves a layout-compatible View fallback for older native builds and custom render hosts that bypass the native adapter. [Toolbar manager](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseToolbarFocusManager.java)

The final archives passed all 30 mounted Toolbar scenarios and 241 neighboring Fabric checks. The Activity and Fabric run leaves installed Android event transport and mount batching, iOS hardware focus, HTML attributes, and browser-specific selection behavior open. [Tabs and ToggleGroup endpoint coverage](composite-focus.md) · [Radio focus replay](README.md#radio-hardware-arrows) · [Toolbar default Space behavior](../composite-form-space.md)

## Toggle selection and checked state

Five Toolbar.Button declarations compare the pressed state exposed by the public components with the checked state of the mounted Android accessibility nodes. The exchange reads each node before the key and after the resulting React update. Each button keeps its native identity and exposes the Android button role. The fixture also checks the focused host and the public callback values on every key. [Pinned Toggle and ToggleGroup cases](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/toolbar/button/ToolbarButton.test.tsx#L881)

| Toolbar.Button line | Mounted scenario          | Observed result                                                                                                                                                                           |
| ------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 881                 | `toggle-rendered`         | All three buttons start unchecked. Enter checks the standalone button. Space selects the first grouped button, then Enter selects the second. Each activation emits one pressed callback. |
| 986                 | `toggle-exclusive`        | Starting with the first button checked, two Right presses reach the third. Enter replaces the selection with the third value.                                                             |
| 1057                | `toggle-multiple`         | Right and Enter add the second value. Both buttons report checked and the callback contains both values in order.                                                                         |
| 1087                | `toggle-controlled`       | Tab and Enter select the first button through the controlled value callback. It reports checked after the update.                                                                         |
| 1151                | `toggle-runtime-disabled` | Disabling the middle button after Tab updates its accessibility node. The next Right press reaches the third button and leaves all three unchecked.                                       |

All five passed with stock flags, with imperative View focus enabled, and with both imperative focus and generic keys enabled. Three independent archive changes tested the assertions in both key profiles. Forcing every button to report unchecked broke the four selection cases. Forcing exclusive selection broke the multiple case. Ignoring a child's disabled prop broke the runtime-disable case.

The evidence-only change reproduced the public archives from `e82fa40c` byte for byte. React SHA-256 was `0830a5223324c10bd2759f462282a2fb0f4696fe4c5300c1b693d63b19fb4c75` and Utils SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. These results cover the mounted API 35 Window. Installed keyboard delivery, assistive speech, and UIKit remain unmeasured for these five cases.

## Traversal and editor selection

The mounted Window covers five upstream declarations in nine arrangements. The renderer records the tag of each original button, link and editor. The Android harness checks the focused View against the Window after each key and checks its identity against the original View. When the source sets a text selection, the harness reads both endpoints from the focused ReactEditText before dispatching the next key.

| Original          | Mounted arrangements                    | Result                                                                                                                                                                                               |
| ----------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toolbar.Root 48   | `mixed-{ltr,rtl}-{horizontal,vertical}` | Tab enters on the first button. The next key visits the link, both grouped buttons, and the editor before wrapping. Two previous-key presses return through the editor to the second grouped button. |
| Toolbar.Root 105  | `no-wrap`                               | Left keeps the first button focused. Right reaches the last button, which retains focus on another Right.                                                                                            |
| Toolbar.Root 302  | `disabled-editor-exclusion`             | Right moves directly between the buttons surrounding the disabled editor with `focusableWhenDisabled={false}`. The same editor stays attached and noneditable.                                       |
| Toolbar.Input 90  | `editor-ltr`, `editor-rtl`              | A range of 1–3 and Shift plus an arrow at offset 2 retain editor focus. A forward arrow at offset 4 and a backward arrow at offset 0 move to the appropriate neighboring button for each direction.  |
| Toolbar.Input 211 | `disabled-editor-roving-vertical`       | With the uncontrolled disabled editor between two buttons, Down enters and leaves the editor. Up visits the same editor and returns to the first button.                                             |

The nine arrangements passed with stock flags, with imperative View focus, and with imperative focus and generic keys. Three single-member package changes checked the sensitivity of the exchange. Ignoring `loopFocus={false}` broke the no-wrap case. Blocking navigation out of an enabled editor broke the four mixed layouts and both horizontal caret cases. Ignoring the editor's disabled prop broke both disabled-editor cases. The React and Utils archives had the same digests as the toggle replay above. Physical input delivery and UIKit remain unmeasured here. [Toolbar.Root scripts](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/toolbar/root/ToolbarRoot.test.tsx#L48) · [Toolbar.Input scripts](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/toolbar/input/ToolbarInput.test.tsx#L90)

## Standalone Button

Nine additional scenarios use the public Button and the same API 35 Activity. With generic React Native key events enabled and disabled, Tab skipped a disabled stock or custom Button and reached either Button when `focusableWhenDisabled` was set. The focused disabled accessibility node stayed disabled through Space and Enter. Each key activated an enabled stock Button once.

When an Enter click disabled its own Button, Android briefly moved focus to the preceding control. The registration restored the same stock View before the next key. Space and Enter each left it focused and produced zero clicks. Disabling the Button from its neighbor or explicitly focusing the neighbor during the click kept focus on that neighbor. Re-enabling the Button restored activation. With the focus-retention capability removed from the packed consumer, only the self-disable trial failed among those three focus routes. Removing the stock Space guard produced two callbacks in the enabled trial.

The React archive had SHA-256 `78d3aafa58afd2f2fcb60d01f52acfd509593c9a5bb3dc53c8897ce614d02889`. Utils matched the digest in the table below. To repeat these nine cases, set `RNBASE_TOOLBAR_FOCUS_FILTER='^standalone-button-(?!mouse-|pointer-)'` for Jest and run Gradle once each with `-PtoolbarGenericKeys=true` and `-PtoolbarGenericKeys=false`, using a fresh exchange directory for each pair. The historical installed app required a second Tab to reacquire the disabled Button. Testing the updated registration in an installed Fabric app remains open. [Installed Button replay](../../device/button/README.md)

### Mouse activation after keyboard focus

The source case at line 243 tabs to a Button, clicks it to disable it, then clicks again and presses Enter and Space. In the API 35 window, the first primary mouse click on the focused Button disabled its accessibility node. The second click and both keys left the same View focused. The public click handler ran once across the sequence. The Android input dispatcher can briefly blur and refocus the View during the first contact. The replay compares the settled checkpoints. [Pinned Button case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/button/Button.test.tsx#L243)

The previous pack lost focus on mouse-down, and Enter later reached the preceding control. The repaired registration matches the native input timestamp for the focus loss to the accepted primary mouse event. Moving focus to a neighbor inside the click handler still wins. A finger tap, a subsequent mouse click on the unfocused Button, a pointer handler veto, and an ancestor veto on the disabled Button each leave focus empty in their respective trials. Removing each of the mouse type, timestamp, or ancestor-veto checks breaks its corresponding control. Ignoring the disabled Button's internal cancellation prevents it from recovering focus on the second click.

The React archive had SHA-256 `71c145f66171de4a6ae243db2e1ff8616f02963c01156330baf0aacd71507aca`. Utils had SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Run the exchange below with `RNBASE_TOOLBAR_FOCUS_FILTER='^standalone-button-(mouse|pointer)-'` to select the seven pointer trials. They enable stock RN W3C pointer dispatch and pass the emitted touch, pointer, click and focus events to the packed ReactFabric renderer. Installed Android dispatch and the browser's literal HTML attribute remain open.

## Toolbar.Input selected entry and disabled Tab

The packed public Toolbar at `41a9e085` replays the three pinned registrations through the same mounted API 35 Activity. A tab stop immediately before the Toolbar gives the first Tab a known origin. Stock `ReactEditText` supplies the selection, text and editable state. The three Toolbar trials supply no selection writes. [Pinned Toolbar.Input assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/input/ToolbarInput.test.tsx#L140-L209) · [Exact mappings](../toolbar-focus-coverage.cjs) · [Archive hashes and step receipts](toolbar-input-selected-entry-observations.json)

| Original                            | Mounted result                                                                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line 140, horizontal                | Tab reaches the first button. Right enters the editor and selects `abcd` at [0, 4]. Right collapses to [4, 4]. Right then reaches the second button. Left returns to the editor with [0, 4], Left collapses to [0, 0], and Left reaches the first button. |
| Line 140, vertical                  | Down enters the editor and selects [0, 4]. Right collapses the selection and Down then reaches the second button. Up returns with [0, 4], Left collapses it, and Up reaches the first button.                                                             |
| Line 180, disabled horizontal input | Tab reaches the button and Right enters the read-only editor with `abcd`. Tab reaches the outside control. Shift+Tab returns to the same editor host with the same text and no edit key listener.                                                         |

An ordinary stock TextInput receives Tab with no full selection. With a known [0, 4] range, Right and Left collapse it to the two endpoints while keeping editor focus. An independently repacked React archive sets `selectTextOnFocus` to false in `dist/native/toolbar/input/useToolbarInputNavigation.native.js`. It breaks both original selection trials and preserves the disabled Tab path and ordinary editor control.

The exact native mappings cover both orientations and the disabled path. Browser DOM selection and literal HTML disabled semantics, the installed Android Fabric transport and iOS hardware delivery remain outside this mounted exchange. The replay runs with generic RN key events both disabled and enabled. It retains the fixture's imperative event and focus settings.

The published pack passed all three original registrations and the stock control under both key flag settings. It also passed 160 neighboring packed Toolbar and composite-editor checks. No runtime change was needed.

Set `RNBASE_TOOLBAR_FOCUS_FILTER='^selected-entry-'` in the renderer command below. Run the same archive pair with `-PtoolbarGenericKeys=false` and then `-PtoolbarGenericKeys=true`, with a fresh exchange directory for each.

## Toolbar.Input and Toolbar.Button disabled mouse interactions

The packed public Toolbar runs in a mounted API 35 Activity with React Native 0.88.1. Tab enters from a known preceding control. Primary mouse actions are sent through Android's window to the center of a measured host. The replay checks Window and decor focus, touch mode, exact native View identities, mouse coordinates and targets, accessibility node state, and the public callbacks. It uses stock RN pointer dispatch in both the default and the generic-key and imperative-focus profiles. [Exact titles and matched archive receipts](toolbar-disabled-pointer-observations.json)

| Original                                                                                                                                                        | Mounted result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ToolbarInput 43](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/input/ToolbarInput.test.tsx#L43)      | Tab reaches the first Toolbar button. Mouse-down on the disabled editor clears the button's Window focus when Android enters touch mode. The editor stays unfocused and noneditable. The ordinary disabled TextInput sibling produces the same Window focus loss before the renderer can act. RN retargets that sibling's pointer events to its Toolbar parent because the stock editor View is disabled. Once enabled, the original Toolbar editor receives focus on release and accepts one hardware key as one edit. |
| [ToolbarInput 68](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/input/ToolbarInput.test.tsx#L68)      | The disabled editor remains noneditable in the window and its renderer test covers the press guard. A separate public Checkbox.Root rendered through Toolbar.Button stays unchecked after a disabled click. The same native checkbox becomes checked on the enabled click and emits one change. Toolbar.Input's HTML checkbox default remains browser-specific.                                                                                                                                                         |
| [ToolbarButton 164](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toolbar/button/ToolbarButton.test.tsx#L164) | A mouse pointer move reaches the disabled, focusable button without changing focus. Primary release generates a targeted click record and zero public presses. Enabling the same View allows one press. The DOM mousemove handler and HTML disabled attributes remain browser-specific.                                                                                                                                                                                                                                 |

At `8ff73df2`, the enabled editor could focus and accept a key while its accessibility node still reported disabled. Stock RN clears the native enabled marker on a null accessibility state, but its accessibility delegate still reads the previous state map. The Android Toolbar editor now sends an explicit disabled bit and preserves the caller's disabled accessibility state. Replacing only the packed runtime member with its parent version reproduces the stale node while the focus and edit still pass.

The native Toolbar used to release its keyboard-only disabled registration into editable mode unconditionally once the Toolbar's disabled prop cleared. That let the same editor accept a hardware key while a caller's `editable={false}` or `accessibilityState.disabled` still applied. The release now respects the editor's committed native disabled marker. Replacing only that Java source member in the packed pair reproduces the edit for both controls, while the originally disabled editor can still become genuinely editable.

The browser expectation that the first button retains focus across the disabled click is distinct from the measured Android touch-mode transition. Installed Fabric transport, assistive speech, physical mouse delivery and UIKit remain outside this replay.

Set `RNBASE_TOOLBAR_FOCUS_FILTER='^pointer-'` for the six mouse routes. Use `RNBASE_TOOLBAR_DEFAULT_FLAGS=1` and `-PtoolbarDefaultFlags=true` for the stock profile. Omit both and set `-PtoolbarGenericKeys=true` for the generic-key profile. Use a fresh exchange directory per profile.

## Keyboard interaction with portalled Dialog and Popover

Toolbar.Button lines 597 and 794 both start closed, Tab to the public trigger, open with Enter, close with Escape, and end on the original trigger. The mounted portal harness projects the actual portalled hosts and registered keyboard properties, settles their frame callbacks, and compares Android Window focus and native view identity. The original generated renderer bindings still run. [Pinned Toolbar.Button cases](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/toolbar/button/ToolbarButton.test.tsx#L597) · [Mounted receipts](toolbar-stock-reconciliation.json)

- **Dialog, line 597.** Enter focuses the portalled nonmodal Dialog. In the stock RN profile at the parent, Escape removed the Dialog but focus fell back to the preceding view. The default Toolbar Dialog close now uses the existing Android focus command to restore the trigger. An Escape veto retains the same popup. A caller's outside editor and explicit \`finalFocus={false}\` retain their own behavior.
- **Popover, line 794.** The text-only Popover leaves keyboard focus on the original trigger. The registered popup route delivers Escape from that trigger, and the native host closes once. The veto keeps the content open and the trigger focused. The earlier reduced Toolbar fixture omitted that routing and did not represent this close path.
- **Standalone Button controls.** The two transfer cases surrounding Button line 243 now request focus on a real TextInput. Keyboard and mouse activation each disable the original Button, focus the exact editor, and deliver a hardware key to it. The separate ordinary View controls retain the original caller operation. With RN imperative View focus off, that operation emits no command, and the Button retains focus. With the flag on, the same operation moves focus and Space activates that neighbor.

Reverting the single packaged focus-manager member reproduces the nonmodal Dialog return failure in the stock profile. In the generic profile the default View ref still restores focus, but it overrides the caller's outside editor. Hiding only the existing native popup return capability leaves stock focus on the preceding view and preserves the generic fallback and the caller's editor. Omitting the editor focus request makes both Button transfer controls fail in both profiles.

In that nonmodal repair, the separate modal AlertDialog return at line 703 passed with imperative View focus enabled. With that flag off it returned to the preceding view on both revisions. The later stock AlertDialog audit covers that return and both arrow originals. [Stock Dialog and AlertDialog results](toolbar-dialog-focus.md#stock-android-flags)

The full 28-case portal suite passes with imperative View focus enabled in both key modes. With stock flags on both revisions, the mouse opens the Popover in `PopoverPopup.test.tsx:242`, and the Window has no focused editor at the caret precondition. Running the other 27 stock cases changes only the default Dialog return and the accepted return after a veto. Seven neighbor failures reproduce on both revisions. [Scenario results](toolbar-stock-reconciliation.json)

In the [portal command](popover-toolbar-arrows.md#replay), set \`RNBASE_POPOVER_TOOLBAR_FILTER='^(dialog|popover)-enabled'\` for the six scoped routes. For stock RN flags, use \`RNBASE_POPOVER_TOOLBAR_POINTER_EVENTS=0\` and \`RNBASE_POPOVER_TOOLBAR_GENERIC_KEYS=0\`, and pass \`-PpopoverToolbarPointerEvents=false -PpopoverToolbarGenericKeys=false\` to the paired Android exchange.

## Repeat the exchange

Build and pack React and Utils as in the [packed staging example](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the same React archive for Gradle and the extracted consumer. Set `fixture` to the native-conformance directory and `app` to the consumer with both archives extracted under `node_modules/@rnbase-ui`. Use a new `exchange` directory per run. Set the JDK, SDK jar, dependency jars, and Robolectric API 35 paths as described in the [Gradle setup](README.md).

Start the renderer command below in one terminal. As soon as it writes `scenarios.json` into the exchange, run Gradle in another terminal.

```sh
gradle --offline -p "$fixture/android-focus-scope" test --tests '*ToolbarFocusTest' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PtoolbarFocusExchange="$exchange"
```

Renderer command.

```sh
RNBASE_TOOLBAR_FOCUS_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='toolbar-focus-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

Set `RNBASE_TOOLBAR_FOCUS_FILTER` to a case ID or regular expression for focused troubleshooting. Every scenario writes a summary with the focus and callback values for each press, plus the event records and committed commands for each phase.

| Archive                  | SHA-256                                                            |
| ------------------------ | ------------------------------------------------------------------ |
| React at `59bd814b`      | `931e9d78776854636eb541d63a2752491ce47df1f30054c4ebccd463065d2026` |
| React with Toolbar focus | `609e5d392132918339be866403a4647433ca62ceddecc934a4219ed0440dc1bb` |
| Utils at both revisions  | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
