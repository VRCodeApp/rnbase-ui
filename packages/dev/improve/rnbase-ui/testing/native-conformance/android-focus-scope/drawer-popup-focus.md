# Nonmodal Drawer popup focus and key propagation

Base UI is pinned at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. These replays use packed public Drawer components, a projected Fabric tree and stock React Native 0.88.1 Views in an Android API 35 Activity. The Activity compares Window input focus with its decor View and checks the attached native host identity. [Pinned DrawerPopup tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/drawer/popup/DrawerPopup.test.tsx#L97-L168)

| Line | Original assertion                                                                                               | Mounted Android result                                                                                                                                                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 97   | A scripted trigger click focuses the popup and leaves its input unfocused.                                       | A stock `View.performClick()` opens the nonmodal Drawer with both the popup and its editor visible. The Window still has no input-focused View after four frames in either profile. The ordinary renderer observes an accessibility focus request on the popup.                                                               |
| 124  | Clicking the nonmodal trigger with `initialFocus={false}` opens a visible dialog and leaves the trigger focused. | Primary mouse down and up hit the same enabled stock trigger. The trigger opens once with reason `trigger-press`. The same View acquires focus by release and keeps it through the next commit and four frames. No popup or editor focus request follows. Both profiles pass.                                                 |
| 145  | ArrowDown from the focused popup field never reaches the outer callback. An ordinary `a` does.                   | With generic key delivery enabled, the editor receives ArrowDown and the popup stops it before the outer handler. The same editor receives `a`, which reaches the outer handler once. Stock hardware editing inserts `a`, then a stock InputConnection inserts `b` with the caret at offset 2. The same editor stays focused. |

The initial-focus exchange checks both RN defaults and the opt-in generic, imperative focus and imperative event flags. The editor exchange toggles generic keys while leaving imperative focus and events available in both profiles. With generic keys off, native dispatch records both key pairs and stock editing produces `ab` with the same caret and focus, but Fabric receives neither key event. Absence from the outer callback in that profile gives no evidence of propagation. The existing Drawer ref control moves focus to the explicitly selected stock editor after the same mouse opening. [Initial-focus exchange](../popup-initial-focus-window.native.test.tsx) · [Editor exchange](../drawer-popup-key-window.native.test.tsx)

On pristine `556198ae`, the generic-enabled editor emits ArrowDown on `nativeEvent.key`. The Drawer handler reads `event.key`, leaving the outer callback to receive both ArrowDown and `a`. The repair reads the native key as a fallback. The packed ordinary propagation test now uses the stock payload shape. Removing that fallback from only the generated DrawerPopup module restores the same failure while the ordinary letter, editing and generic-off control still follow the measured routes.

The other control changes only the emitted DrawerPopup module to treat `initialFocus={false}` as its default popup focus target. The mouse opening then issues a popup focus command and fails the zero-request assertion for line 124. The stock popup retains its non-tabbable host configuration, and a scoped focus command alone cannot grant it input focus. The script probe for line 97 leaves that policy in place. Mouse, touch and hardware activation with default initial focus, installed Fabric transport and browser DOM timing remain unmeasured by the line 97 probe. [Repacker](popup-initial-focus-control.py)

## Repeat the exchanges

Stage matching React and Utils archives and run each pair concurrently against a fresh exchange directory. For initial focus use `RNBASE_POPUP_INITIAL_FOCUS_EXCHANGE`, `RNBASE_POPUP_INITIAL_FOCUS_FILTER='^drawer-(default|false|ref)$'` and the existing `PopupFinalFocusTest.dispatchPopupInitialFocusInputInTheActivity` runner. Set `-PpopupFocusDefaultFlags=true` for the default profile. [Initial-focus commands](popup-initial-focus.md) · [Packed resolver](../README.md#native-useclick-phases)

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
