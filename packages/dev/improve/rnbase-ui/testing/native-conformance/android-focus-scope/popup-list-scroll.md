# Popup list scrolling on mounted Android

The audit follows the three registered calls at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. [Menu.Root line 427](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L427) · [Select.Root line 464](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L464) · [Combobox.Root line 275](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L275)

| Helper declaration                                                                                                                                            | Family registrations   | Mounted observation                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [417](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L417) stationary pointer | Menu, Select, Combobox | Hover Item 1. Keys reveal Item 9 at offset 200. Resampling the same coordinates reaches Item 8 with boundary events and no move. The highlight stays on Item 9 until the pointer moves.                               |
| [443](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L443) partial edge hover | Menu, Select, Combobox | Hit Item 3's visible bottom-edge fragment at offset 0 and Item 1's visible top-edge fragment at offset 45. Both highlight and keep the offset. The package sends zero scroll commands.                                |
| [515](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L515) ArrowUp opening    | Menu, Select, Combobox | Item 11 opens highlighted with its bottom at the viewport edge and the stock offset at 260.                                                                                                                           |
| [717](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L717) End and Home       | Menu, Select           | End reveals Item 11 at 260. Home reveals Item 0 at 0.                                                                                                                                                                 |
| [753](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L753) minimal movement   | Menu, Select, Combobox | Item 8 is visible at 170. Moving to visible Item 7 sends zero scroll commands and keeps 170. Returning down to Item 9 reaches 200. Reversing to Item 2 reaches 60.                                                    |
| [786](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L786) typeahead reveal   | Menu, Select           | Select types `Item 9` and reaches offset 200 with Item 9 fully visible. Menu preserves the buffer through the first focus change and Space down. The stock item click on Space up closes Menu before the final digit. |
| [882](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L882) wrap               | Menu                   | ArrowUp opens on Item 11 at 260. ArrowDown wraps to fully visible Item 0 at 0.                                                                                                                                        |

These are 17 single-run registrations of seven helper declarations. Select and Combobox skip wrap, and Combobox disables End/Home and list typeahead. The separate selected-item opening rows retain their prior iPhone evidence. The generated renderer suite continues to run all 19 applicable rows. [Registration and residuals](../shared-selection.cjs)

The [Android replay](src/test/java/com/rnbaseui/keyboard/PopupListScrollTest.java) uses a Robolectric API 35 Activity and React Native 0.88.1 managers for stock Views, TextInput and ScrollViews. The [Fabric fixture](../popup-list-scroll-window.native.test.tsx) renders the public packed Menu, Select and Combobox and projects their committed host tags, hierarchy and relevant props onto Android. The fixture supplies layout frames from the original 30-point rows and 100-point viewport. Android measures the row bounds in the mounted window and returns actual scroll events and offsets. The window dispatches Android KeyEvents, and the stock RN pointer dispatcher hits the Android views with mouse MotionEvents. The runtime applies the commands through the Android view managers and replays their events into Fabric.

Select uses RN's opt-in generic key capture for ordinary arrows and text. Menu and Combobox use the packed key scope for their arrow routes. The Menu typeahead diagnostic uses that scope for opening and the RN capture for characters. The fixture records a rejected focus request on Select's outer stock ScrollView during pointer opening. The hover hit and subsequent row focus succeed. Browser CSS geometry, original Chromium and WebKit emissions, iOS, and installed Android event transport remain open.

On the baseline, a partially visible Menu row's pointer focus moves the Android viewport from 0 to 20 with zero package scroll commands. The managed viewports now let the package own highlight reveal. The mounted replay also found that Android emits blur without a destination before the new row receives focus, and that RN's generic capture reports the Android endpoints as `Unidentified`. Typeahead now settles that blur through the portal focus scope. Select's existing keyboard scope delivers Home, End and Space while typing through the popup key handlers. Only the original Menu label assertion remains open in the mounted replay.

## Repeat the exchange

Set the Gradle, JDK, SDK and Android dependency paths as described in the [Android test setup](README.md). Create a fresh `exchange` directory from the repository root. Build and stage the React and Utils packages using the [packed staging example](../composite-form-space.md#reproduce-with-isolated-package-archives), and use the same React archive for Gradle.

Run the Fabric command in one terminal and the JVM command in a second terminal.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_POPUP_SCROLL_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.jsonl" \
  node "$fixture/__run.cjs" --testPathPattern='popup-list-scroll-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*PopupListScrollTest' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PpopupScrollExchange="$exchange"
```

Each scenario writes its commands, measured bounds, events, highlight and actual offset to the exchange. Set `RNBASE_POPUP_SCROLL_FILTER=menu-typeahead` in a fresh exchange to reproduce the outstanding assertion.

The packed runtime passed all 16 default mounted replays and 193 neighboring renderer checks across eight suites. The neighboring run includes all 19 applicable generated popup-list scroll checks. The package AST suite passed 18 checks and the public native types passed under NodeNext and Bundler resolution.

The controls each edit a fresh copy of the extracted React package. In `dist/native/utils/popups/viewport/nativeListViewport.native.js`, measure the viewport in place of the requested row to exercise wrong-target detection, add 12 to the downward delta to exercise excess movement detection, and add 25 to the measured viewport height in the bottom-edge calculation to exercise incorrect viewport bounds. Run `combobox-opening` for the wrong target and bounds and `combobox-minimal` for excess movement.

| Control                            | Observed stock offset | Expected stock offset |
| ---------------------------------- | --------------------: | --------------------: |
| Measure the wrong target           |                     0 |                   260 |
| Move 12 points too far             |                   182 |                   170 |
| Overestimate the viewport's height |                   235 |                   260 |

| Packed dependency at version 0.1.0                     | SHA-256                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| React at baseline `864c50af`                           | `a539f491efc0ecfa7f783e29b30cf76dda35b4f2cce7ebd1af8ba0e941adb6d9` |
| React with the viewport and key changes in this commit | `9f195cf5002d3b4abb2a6570bab57ca00b8329393cbae8d6beff7beef6e5a563` |
| Utils                                                  | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
