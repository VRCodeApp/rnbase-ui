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
