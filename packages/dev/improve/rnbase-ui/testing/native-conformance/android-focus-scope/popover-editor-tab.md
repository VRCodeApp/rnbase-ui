# Popover editor Tab order on Android

The replay covers the six pinned Popover.Root declarations in all three trigger arrangements. Lines 1162 and 1351 use the same native structure. Both upstream fixtures render an input before the trigger, an input immediately after it, the portaled editor and a trailing input. Line 1287 omits the after-trigger input. Line 1378 keeps it and relies on automatic initial focus. Lines 1187 and 1238 retain the Popover host on close and open a nested Combobox with options `a` and `b`. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L1161)

The public native package commits host tags and focus commands through the Fabric renderer. Robolectric mounts the tags with stock React Native 0.88.1 managers in an Android 15 API 35 Activity. The window receives Tab down and up or the corresponding Shift-modified phases. React Native's default feature flags stay in effect. The fixture reads `Window.getCurrentFocus()`, confirms identity with the projected host, reports native focus events back to Fabric and checks both expanded state and native option visibility. The editor is already focused before the nested mouse press. Lines 1162, 1287 and 1351 also repeat their original explicit editor-focus call. [Public fixture](../popover-tab-window.native.test.tsx) · [Android test](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

## Window checkpoints

All arrangements started with the editor genuinely focused on the baseline and repair. The nested mouse press showed both options with focus still in the editor and no active option. Every repaired key down acquired the expected focus and its corresponding key up kept it. The same arrangements produced the same observations within each row.

| Declaration   | Packed baseline at `8c57c549`                                                                          | Repaired archives                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1162 and 1351 | Tab focused the first outside input before the trigger and closed the Popover.                         | Tab focused the input after the trigger, unmounted the Popover and left the input focused.                                                  |
| 1187          | Tab focused option `a` and left both popups open.                                                      | Tab focused the input after the trigger, hid the original kept-mounted Popover host and removed the nested list and both options.           |
| 1238          | Shift+Tab stayed on the editor and left both popups open.                                              | Shift+Tab focused the original trigger, removed the nested list and both options, and kept the original Popover open.                       |
| 1287 and 1378 | Shift+Tab focused the trailing input and closed the Popover. Tab then focused the first outside input. | Shift+Tab focused the original trigger and Tab returned to the same editor. Both steps kept the same Popover open without a close callback. |

The Popover resolves its portaled editor's position relative to its active trigger. Android's relative focus search returns no destination for a group with one focusable view, so the scope uses that view directly. The nested Combobox still gets first opportunity to move to a real control in its own popup. Its Dismiss control remains accessible and the keyboard scope excludes it from Tab. Native focus events drive the existing close and return-focus behavior.

The sibling control traversed between an editor and a button in both directions. The parent veto left the Popover open with focus still on the following input and the Combobox closed. The child veto left both popups and both options open after focus reached the original Popover trigger. Close press returned focus to the original trigger.

| Tarball                                        | SHA-256                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| Baseline React                                 | `55ffcda385e5ec9e8ef9a0ebedbc2fe66920eb9df50878ecdf5c2505e3609333` |
| Repaired React                                 | `b6c7c666d421ff5dd6440e10b29dcf120cb672acd5bfa49b62fc2964201cb46b` |
| React with the Popover editor Tab call removed | `6a91a2d7e40cbe9d617099035629bc3631fb20a76c066ecba4675b804ff463dc` |
| Utils in every run                             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The negative removes only the call to `handleEditorTab` from `RnbaseHardwareKeyScope.java` in the rebuilt React archive. It reproduced the focus mismatch in all 18 original arrangements and both veto controls while preserving initial editor focus, the sibling round trip and Close return focus. The repaired archive passed all 22 window cases, and archives with identical native runtime files passed 28 neighboring mounted Android cases and 132 packed renderer cases. [Focus checkpoints](popover-editor-tab.ndjson)

## Portal declared before the trigger

[Forward Tab at line 1458](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L1458-L1481) and [the reverse round trip at line 1484](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L1484-L1516) declare the portal before the trigger and explicitly focus the inside editor. The mounted replay preserves that React order. It renders separate editors before and after the Popover and includes the immediate post-trigger editor only for line 1458. Both originals run with contained, detached, and multiple detached triggers.

| Original | Stock window at `d8594fda`                                                                                                                                     | Same pack with the editor Tab bridge call removed                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1458     | Tab focuses the immediate post-trigger editor on down, keeps it on release, and unmounts the popup.                                                            | Tab focuses the preceding editor and unmounts the popup.                                                      |
| 1484     | Shift+Tab focuses the active trigger. Tab returns to the original editor. Both directions preserve the same visible popup host without an open-change request. | Shift+Tab focuses the trailing editor and unmounts the popup. The following Tab reaches the preceding editor. |

The packed Android API 35 exchange passed all six original arrangements plus the sibling round trip and Close return controls. Removing only `popoverKeyboard.handleEditorTab(...)` from `RnbaseHardwareKeyScope.java` failed the six original arrangements and preserved Close return. The stock and mutated React archives have SHA-256 `199e9b1f30de3782ef8d32e9d056ad3a45c59e013741cbc86e876d1d778c7865` and `299b82cf1c2ad27a7ba0b64f388d7eb097dbc648d2b6aac903110ad1a24bdb64`, respectively. Both use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

The same eight cases passed on the `ff3edee7` publication pack (React SHA-256 `807e4a2cd3f1497de6dc5b36d98e6e220022afe39b8d2d3570eaf06c6cee4891`). Use the exchange below with `RNBASE_POPOVER_TAB_FILTER='^(1458|1484|siblings|close-return)'`. The earlier installed capture used a build without this bridge. Installed Fabric transport, iOS traversal and browser focus guards remain open. [Earlier installed Android capture](../device/overlay-focus/android.md)

## Custom trigger keyboard toggles

PopoverTrigger line 488 renders a non-button View, a portaled popup containing text, and a following button. The Activity focuses the trigger once. In each cycle an opening key moves focus into the popup, Shift+Tab returns to the original trigger View while the popup stays visible, and a closing key dismisses it. The three opening and closing pairs are Enter/Enter, Enter/Space and Space/Space. Each press sends exactly one open or close request.

On Android API 35 the parent package opened the popup with focus still on the trigger. Its first Shift+Tab moved to the following button and closed the popup with `focus-out`. The repair uses the existing scoped Popover command to focus the popup container for one visit and includes it in the return path to the trigger. A Toolbar retains its existing focus policy for a keyboard-opened popup. Android's View handles Space on release. With generic key events enabled, the trigger also receives Space key-up before the View click.

The full sequence passed with generic key events enabled and disabled. A standard button passed the same three cycles. The caller's `initialFocus={false}` kept focus on the trigger, and canceling an opening request left the popup closed. Removing only the initial focus command left focus on the trigger. Removing only the empty popup from the Tab return path moved focus to the following button on Shift+Tab. Restoring JavaScript Space activation duplicated requests when generic key events were enabled.

These observations come from a mounted Android Window in the JVM. They establish a native equivalent for the upstream keyboard sequence. Installed input transport and physical keyboard behavior require separate measurements.

## Repeat the exchange

Stage fresh React and Utils tarballs as shown in the [archive staging example](../composite-form-space.md#reproduce-with-isolated-package-archives). Use a fresh exchange directory and the Android dependencies from the [test setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPOVER_TAB_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popover-tab-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopoverTabWithStockKeyFlags' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PpopoverTabExchange="$exchange"
```

The renderer accepts `RNBASE_POPOVER_TAB_FILTER` to select declaration numbers, trigger arrangements, or a control. Each exchange writes the native packets and per-scenario focus and state summaries. The installed Fabric transport, iOS focus, TalkBack traversal and the browser's DOM guard implementation remain unmeasured. [Earlier installed Android captures](../device/overlay-focus/android.md)

Set `RNBASE_POPOVER_TAB_FILTER='^488-'` to run the four keyboard-toggle scenes. To enable generic Android key events for those scenes, pass `-PpopoverTabGenericKeys=true` and select `PopupFinalFocusTest.dispatchPopoverTabWithGenericKeyFlags` in the Gradle command.

## Hover-opened trigger traversal

PopoverTrigger lines 460 and 474 place a button before the trigger, another after it, and a third inside the popup. The Android 15 Window receives a mouse hover at the trigger's center, followed by real Tab and Shift+Tab key phases. With React Native pointer dispatch enabled, Fabric receives the trigger's enter event, the trigger reports expanded and the popup keeps the same host throughout traversal. On the default pointer configuration, Android hits the same trigger but Fabric receives no enter event. Keyboard traversal is also checked with the popup closed. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/trigger/PopoverTrigger.test.tsx#L426) · [Window fixture](../popover-tab-window.native.test.tsx)

| Starting focus                        | Key       | Android Window focus with the portal host |
| ------------------------------------- | --------- | ----------------------------------------- |
| Trigger                               | Tab       | Following button                          |
| Trigger                               | Shift+Tab | Preceding button                          |
| Preceding button, trigger tabIndex 0  | Tab       | Trigger                                   |
| Preceding button, trigger tabIndex −1 | Tab       | Following button                          |

On the parent package, Tab still landed on the accessible trigger with `tabIndex={-1}`. The Android keyboard scope now omits that trigger from sequential focus candidates. An explicit focus request still reaches the same View, and a subsequent Tab advances from it. A rerender changes the same trigger from −1 to 0 and back. An additional case omits the portal host. While that popup is open, Tab skips the excluded trigger and reaches the inside button at its inline position. The previous native manager retains its original traversal on an updated JavaScript package.

Removing only the package's trigger exclusion made the opted-out trigger take Tab again in the hosted, inline and rerender cases. Allowing a hover-opened popup to dismiss on accepted underlay focus closed it as Tab moved in either direction from the trigger. Each case reads the resulting Window focus and expanded state after the key event settles.

These results cover the mounted Android Window and the public Fabric renderer. Browser DOM focus, literal HTML attributes and installed mouse and keyboard delivery remain open.

## Clicking before the hover delay expires

PopoverPopup line 152 sets a 300 ms hover delay. A mouse move reaches Open, 100 ms elapse, and a primary mouse click opens the popup with one `trigger-press` request. After another 1,000 ms the same popup is still open. Clicking Close issues one `close-press` request, removes the popup and returns Window focus to the original trigger. The clock advances the package's JavaScript timers while Android processes the actual motion events. A hover-only control checks the boundary at 299 and 300 ms. [Pinned interaction](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/popup/PopoverPopup.test.tsx#L152) · [Window fixture](../popover-tab-window.native.test.tsx)

With pointer dispatch enabled, React Native reports the mouse contact to Fabric. With it disabled, the public trigger receives no hover event, and Pressability delivers the click as a responder release. Before the repair, Close dismissed the popup in that configuration but Window focus was empty. The native mouse module identifies a primary release by its surface, target, pointer and timestamp. Popup close metadata uses that identity to recover the mouse close type. A finger release after the mouse opening retains touch behavior. A caller can cancel dismissal or return `false` from the final-focus callback, which receives `"mouse"` in both pointer configurations.

The API 35 replay uses the packed native components and stock Android views. The older bridge without the matching release query retains its previous focus behavior with pointer dispatch disabled. Installed mouse delivery remains open.

## Focus after a kept-mounted Popover closes

The Android API 35 Window ran both original mouse scripts with a contained trigger, a detached trigger, and two detached triggers sharing a handle. The tests use the first trigger in the multiple-trigger arrangement. [Pinned Close and reopen cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L1029-L1091)

| Original | Window observations                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1029     | Mouse down and release hit Toggle and then Close. The close request fired once with `close-press`. The popup stayed attached and became hidden. The same native Toggle View held focus.                                         |
| 1058     | Mouse activation focused Inside. Tab from Inside focused the editor following the active trigger and closed the popup once with `focus-out`. A second click on Toggle reopened the same popup and focused the same Inside View. |

At `711eee05`, all three Close arrangements passed. The three reopen arrangements focused the editor **before** Toggle on Tab. Android traversed from the popup's physical position in the portal. The repaired native Tab boundary searches forward from the active trigger when focus leaves a tabbable popup child. A controlled popup with button-only content keeps its existing close-decision path.

Both originals passed with all four combinations of generic key events and pointer dispatch. Stock pointer dispatch used the native primary press and release records matched to the surface, target, pointer identifier, and event timestamp. Removing the native Tab change reproduced the three wrong destinations. Independently removing the scoped mouse focus return reproduced the three Close failures and preserved the reopen cases. All 51 Popover Window cases passed in both the stock and fully enabled profiles. The generic profile observed a public Tab key-down per press and the stock profile completed the same editor traversal through the Android scope.

| Packed input                           | SHA-256                                                            |
| -------------------------------------- | ------------------------------------------------------------------ |
| Parent React and native Tab rollback   | `4f0adf862f71bf09fbc4b924857925898872e8b10c30376a8545615e560d8ddb` |
| Repaired React                         | `6b76ee60345dc30f2166f38b1c0471984d254833aab81dbda9094abc40414e20` |
| React with scoped mouse return removed | `9d86ee8beb5800d38f46bf1ec48ad58dc92a1b1fcae1c9d4fea8f868ac685bd1` |
| Utils in each run                      | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Use the exchange above with `RNBASE_POPOVER_TAB_FILTER='^(1029|1058)-'`. Match `RNBASE_POPOVER_TAB_POINTER_EVENTS` to the Gradle property `popoverTabPointerEvents`. Line 1058 retains the literal HTML `data-open` assertion. Input delivery through an installed app and UIKit traversal remain unmeasured by this exchange.

## Focus during a hover-opened Popover

At `3d43505c`, the packed Android API 35 Window ran both upstream scripts with the contained, detached and multiple-trigger layouts. With pointer dispatch enabled, all three layouts produced the following observations. [Pinned hover cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L1093-L1158)

- **1093.** The Activity focused Toggle. A mouse hover reached Toggle and opened the popup with its visible Close button. The same native Toggle View kept focus throughout.
- **1114.** The Activity focused the last editor. Hovering Toggle opened the empty popup. Moving the mouse to the first editor delivered a leave to Toggle, closed the popup once with `trigger-hover`, and removed its host. The original editor retained focus and received no blur.

With stock pointer dispatch disabled, the Window recorded the same mouse hit targets. Fabric delivered no trigger enter, and the popups stayed closed. The exact tests retain this delivery qualification. Line 1114 also retains the browser CSS opacity transition. No installed-device input or screen-paint capture was taken.

Assigning click focus behavior to hover opens in the packed PopoverPopup focused Close and failed only the three 1093 layouts. Omitting the trigger's pointer-leave handler left the popup open and failed only the three 1114 layouts. Removing just the focus-manager hover guard still preserved focus. The press interaction type was necessary for the first control to move focus.

Use the retained-Popover archive pair above and `RNBASE_POPOVER_TAB_FILTER='^(1093|1114)-'` with pointer dispatch on and off. The React SHA-256 for the click-focus control was `7c04e12b9bdedf92136182a93a8938d92bcf1bf198d645271730a4de502e0717`. The leave control was `0cce742c8a9aa55081d7a7f5cebeb36334b3d8ba1bf94b88800c27c21021738c`. Each differed from the matched React archive in one member.
