# Nonmodal Drawer popup focus and key propagation

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. These replays use packed public Drawer components, a projected Fabric tree and stock React Native 0.88.1 Views in an Android API 35 Activity. The Activity compares Window input focus with its decor View and checks the attached native host identity. [Pinned DrawerPopup tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/popup/DrawerPopup.test.tsx#L97-L168)

| Line | Original assertion                                                                                               | Mounted Android result                                                                                                                                                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 97   | A scripted trigger click focuses the popup and leaves its input unfocused.                                       | A stock `View.performClick()` opens the nonmodal Drawer. Both the popup and its editor are visible. The same popup View holds Window input focus through the opening frames, while its editor remains unfocused. The ordinary renderer also observes an accessibility focus request on the popup.                             |
| 124  | Clicking the nonmodal trigger with `initialFocus={false}` opens a visible dialog and leaves the trigger focused. | Primary mouse down and up hit the same enabled stock trigger. The trigger opens once with reason `trigger-press`. The same View acquires focus by release and keeps it through the next commit and four frames. No popup or editor focus request follows. Both profiles pass.                                                 |
| 145  | ArrowDown from the focused popup field never reaches the outer callback. An ordinary `a` does.                   | With generic key delivery enabled, the editor receives ArrowDown and the popup stops it before the outer handler. The same editor receives `a`, which reaches the outer handler once. Stock hardware editing inserts `a`, then a stock InputConnection inserts `b` with the caret at offset 2. The same editor stays focused. |

The initial-focus exchange checks both RN defaults and the opt-in generic, imperative focus and imperative event flags. The editor exchange toggles generic keys while leaving imperative focus and events available in both profiles. With generic keys off, native dispatch records both key pairs and stock editing produces `ab` with the same caret and focus, but Fabric receives neither key event. Absence from the outer callback in that profile gives no evidence of propagation. The existing Drawer ref control moves focus to the explicitly selected stock editor after the same mouse opening. [Initial-focus exchange](../popup-initial-focus-window.native.test.tsx) · [Editor exchange](../drawer-popup-key-window.native.test.tsx)

On pristine `556198ae`, the generic-enabled editor emits ArrowDown on `nativeEvent.key`. The Drawer handler reads `event.key`, leaving the outer callback to receive both ArrowDown and `a`. The repair reads the native key as a fallback. The packed ordinary propagation test now uses the stock payload shape. Removing that fallback from only the generated DrawerPopup module restores the same failure while the ordinary letter, editing and generic-off control still follow the measured routes.

The other line 124 control changes only the emitted DrawerPopup module to treat `initialFocus={false}` as its default popup focus target. The mouse opening then issues a popup focus command and fails the zero-request assertion. The stock popup retains its non-tabbable host configuration. [Repacker](popup-initial-focus-control.py)

## Repeat the exchanges

Stage matching React and Utils archives and run each pair concurrently against a fresh exchange directory. For initial focus use `RNBASE_POPUP_INITIAL_FOCUS_EXCHANGE`, `RNBASE_POPUP_INITIAL_FOCUS_FILTER='^drawer-'` and the existing `PopupFinalFocusTest.dispatchPopupInitialFocusInputInTheActivity` runner. Set `-PpopupFocusDefaultFlags=true` for the default profile. [Initial-focus commands](popup-initial-focus.md) · [Packed resolver](../README.md#native-useclick-phases)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_DRAWER_POPUP_KEY_EXCHANGE="$exchange" RNBASE_DRAWER_POPUP_GENERIC_KEYS="$generic" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --runTestsByPath "$fixture/drawer-popup-key-window.native.test.tsx" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --json --outputFile "$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="$generic" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `true` or `false` for `generic`. Apply `drawer-ignore-initial-false` to the repaired React archive for the focus control and `drawer-let-navigation-bubble` for the key control. Both keep the same Utils archive. Per-phase traces, exact titles, archive hashes and archive-member comparisons are in `~/Library/Caches/rnbase-ui/drawer-popup-focus-556198ae/`.

| Archive                                     | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| Pristine React                              | `1f7f8b95a141a5cfd88cc4777437d7fb632b1fcfbd9907e1d362a0efac6c3f90` |
| Repaired React                              | `a715220ff4c5f515552869adb9124163ce4d6552aefe1ce8c465cdc2ed0b428d` |
| Utils throughout                            | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React with the false option overridden      | `5539db6912cb75a1ac87ca63359fbadfc5d9c917c2ecfa32be05b9c1a4021754` |
| React with the DOM-only key lookup restored | `2bbb5ba431e072483a046f7ff30b2c67253cd659480bb650a896e5766d09563b` |

## Scripted trigger activation at line 97

The original calls the public trigger's `.click()` in an async `act`, then waits for focus on the popup and checks that the nested input has no focus. The native equivalent calls the stock trigger View's `performClick()` with no preceding pointer or key. It checks that the Window remains focused, its focus agrees with the decor View, and the focused host has the popup's committed tag and View identity. A preceding stock editor is present in the original. A second run deliberately focuses that editor first, and a third mounts the Drawer inline without a `PortalHost`. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/popup/DrawerPopup.test.tsx#L97-L122)

At `7438a0a0` the neutral and inline openings had no focused View, and the preceding editor kept focus in the second run. The popup and its editor stayed visible in all three cases. The repair temporarily makes only the requested popup eligible for input focus and restores its previous focusability when focus leaves. The same popup held input focus from frames one through four. After the opening assertions, directing native focus into the stock editor independently verifies that the editor can own focus and the popup is again ineligible.

Stock Enter also emits a bare click. The native scope sees that the trigger already owns input focus and preserves it. Generic key delivery adds key phases to Fabric in the opt-in profile. A real finger press emits pointer data and leaves the nested editor unfocused. `Drawer.Handle.open("drawer-trigger")` reports `imperative-action` and preserves the preceding editor's focus, while the scripted click reports `trigger-press`. A sibling Dialog that opens and focuses its editor before the Drawer’s initial-focus frame keeps that editor focused. The existing mouse controls still keep the trigger focused for `initialFocus={false}` and move focus to the selected editor for an explicit ref.

The one-member `drawer-skip-scripted-popup-focus` control removes only the Drawer request to the scope. To model a bridge that predates the new command, run the same initial-focus exchange with `RNBASE_DRAWER_SCRIPTED_POPUP_LEGACY=1`. These checks use a projected Android Activity Window and injected Fabric event delivery. Installed Fabric transport, UIKit, physical inputs and literal DOM focus remain separate.

The replay archive changes the DrawerPopup source and its emitted native JavaScript from the exact `e0841a41` package. The second commit changes the Drawer route, its shared focus-manager entry and its Android scope. The fault changes only `dist/native/drawer/popup/DrawerPopup.native.js` in the repaired React archive. Every run uses identical Utils. Packet traces, exact-title results and the member comparison are in `~/Library/Caches/rnbase-ui/drawer-default-focus-e0841a41/`.

Both opening profiles pass all nine cases on the repair. The replay and the one-member fault each fail the three scripted popup-target checks and pass the six preservation controls. The editor exchange passes in both profiles. With generic keys enabled, the outer callback receives only `a`. Both profiles record a hardware keyboard source, the same editor owner, text `ab` and caret `[2, 2]`.

All 133 focused ordinary tests pass and map to 117 upstream runs and 16 native contracts. The 10,730 catalog rows keep their titles and classifications, and line 97 alone changes its Android evidence. Both type gates pass. The Toolbar exchange passes nine cases in each profile. Select Popup passes nine opt-in cases and eight default cases on both archives. The same pre-existing line 49 failure leaves the closed Select's trigger focused after ArrowRight where its test expects the next Toolbar button.

| Archive                     | SHA-256                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| Reapplied key repair React  | `045ff8f36360c94d4e647a76282b81a5c6af9a63d215a02b4d8ee7d0239dd231` |
| Scripted focus repair React | `fecec360076d530e5bb1a8da0683593d04eddcacdeb03940f63673aee4355e24` |
| Scripted focus fault React  | `a843582e892d3d5bd209cb93269af02e486229d282322f1bf9ade85032a8547d` |
| Utils                       | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
