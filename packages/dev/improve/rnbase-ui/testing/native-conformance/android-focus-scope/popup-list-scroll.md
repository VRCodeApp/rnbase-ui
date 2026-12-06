# Popup list scrolling on mounted Android

The audit follows the three registered calls at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. [Menu.Root line 427](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L427) · [Select.Root line 464](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L464) · [Combobox.Root line 275](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L275)

An installed API 36 emulator also replayed line 417 with hardware key events and Android mouse input on all three public components. With pointer dispatch disabled, the same mouse opening exposed two input classification bugs in ordinary Menu and Select. The installed fixture checks the first Down arrow separately in this configuration. [Installed fixture and observations](../../device/popup-list-resting-mouse-android/README.md)

| Helper declaration                                                                                                                                            | Family registrations   | Mounted observation                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [417](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L417) stationary pointer | Menu, Select, Combobox | Hover Item 1. Keys reveal Item 9 at offset 200. Resampling the same coordinates reaches Item 8 with boundary events and no move. The highlight stays on Item 9 until the pointer moves. |
| [443](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L443) partial edge hover | Menu, Select, Combobox | Hit Item 3's visible bottom-edge fragment at offset 0 and Item 1's visible top-edge fragment at offset 45. Both highlight and keep the offset. The package sends zero scroll commands.  |
| [515](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L515) ArrowUp opening    | Menu, Select, Combobox | Item 11 opens highlighted with its bottom at the viewport edge and the stock offset at 260.                                                                                             |
| [717](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L717) End and Home       | Menu, Select           | End reveals Item 11 at 260. Home reveals Item 0 at 0.                                                                                                                                   |
| [753](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L753) minimal movement   | Menu, Select, Combobox | Item 8 is visible at 170. Moving to visible Item 7 sends zero scroll commands and keeps 170. Returning down to Item 9 reaches 200. Reversing to Item 2 reaches 60.                      |
| [786](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L786) typeahead reveal   | Menu, Select           | With generic capture off or on, typing `Item 9` keeps the popup open. Item 9 has input focus, the only highlight, and full visibility at stock offset 200.                              |
| [882](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L882) wrap               | Menu                   | ArrowUp opens on Item 11 at 260. ArrowDown wraps to fully visible Item 0 at 0.                                                                                                          |

These are 17 single-run registrations of seven helper declarations. Select and Combobox skip wrap, and Combobox disables End/Home and list typeahead. The separate selected-item opening rows retain their prior iPhone evidence. The generated renderer suite continues to run all 19 applicable rows. [Registration and residuals](../shared-selection.cjs)

The [Android replay](src/test/java/com/rnbaseui/keyboard/PopupListScrollTest.java) uses a Robolectric API 35 Activity and React Native 0.88.1 managers for stock Views, TextInput and ScrollViews. The [Fabric fixture](../popup-list-scroll-window.native.test.tsx) renders the public packed Menu, Select and Combobox and projects their committed host tags, hierarchy and relevant props onto Android. The fixture supplies layout frames from the original 30-point rows and 100-point viewport. Android measures the row bounds in the mounted window and returns actual scroll events and offsets. The window dispatches Android KeyEvents, and the stock RN pointer dispatcher hits the Android views with mouse MotionEvents. The runtime applies the commands through the Android view managers and replays their events into Fabric.

The packed scope handles popup navigation and can deliver printable typeahead keys when RN's opt-in generic capture is off. In the Menu typeahead and Space cases, the scope delivers ArrowDown to open. The replay checks that the row keeps input focus through Space, since losing focus would cancel the stock press. The fixture records a rejected focus request on Select's outer stock ScrollView during pointer opening. The hover hit and subsequent row focus succeed. Browser CSS geometry, original Chromium and WebKit emissions, iOS, and installed Android event transport remain open.

On baseline `864c50af`, a partially visible Menu row's pointer focus moves the Android viewport from 0 to 20 with zero package scroll commands. The managed viewports now let the package own highlight reveal. The mounted replay also found that Android emits blur without a destination before the new row receives focus, and that RN's generic capture reports the Android endpoints as `Unidentified`. Typeahead now settles that blur through the portal focus scope. Select's existing keyboard scope delivers Home, End and Space while typing through the popup key handlers.

## Inline Combobox selection and scrolling

Five ComboboxRoot declarations use a 40-point stock Android ScrollView with 30-point rows. The fixture checks the selected Android nodes, the highlighted row, the editor's active descendant, and the measured scroll offset. A user scroll establishes a nonzero starting offset before a late selection resolves. [Pinned selection tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L1842)

| Line | Android Window observation                                                                                                                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1842 | Mounting with banana selected highlights banana. The ScrollView receives an unanimated reveal to offset 20 and reports that offset.                                                                                                                                                                                                     |
| 1925 | After an outside button press, supplying banana selects it with no highlight or reveal and keeps offset 12. Android retains editor focus on the click. A second arrangement leaves the editor with Tab, records its blur, and yields the same selection and offset.                                                                     |
| 2109 | Apple and date start selected. A primary mouse click on date deselects it once, highlights date with reason `pointer`, updates the editor's active descendant to the same mounted date node and keeps offset 90. A finger tap and a mouse click with `highlightItemOnHover={false}` each deselect date while keeping apple highlighted. |
| 2190 | A Window mouse move over apple highlights it. Supplying banana afterward leaves apple active and banana selected at offset 12 with zero additional scroll commands.                                                                                                                                                                     |
| 2233 | Moving from apple to the outside button clears the highlight. Supplying banana preserves the empty highlight and offset 12.                                                                                                                                                                                                             |

With pointer dispatch disabled, the Window hit-tests the same apple node but sends no idle mouse move to Fabric. Lines 2190 and 2233 therefore retain that delivery limit. Line 1925 retains the distinction between an outside click and Tab. On parent `3ceec54f` a primary responder click already deselected date, but left apple highlighted. The packed repair consults the native mouse observer using the release's surface, target and timestamp. A matching release updates the highlight before selection. Installed input delivery and iOS were outside this Android JVM run.

Use the exchange commands below with `RNBASE_POPUP_SCROLL_FILTER='^combobox-late-'` and Gradle property `-PpopupScrollPointerEvents=true` for all nine cases. For pointer dispatch disabled, use `-PpopupScrollPointerEvents=false` and `RNBASE_POPUP_SCROLL_FILTER='^combobox-late-(blur|initial|multiple|hover-delivery)'` for the seven applicable cases. Both selections passed with generic key capture enabled and disabled. Making selection changes reset the active index failed five cases. Suppressing mouse leave failed 2233, suppressing reveal failed 1842, ignoring the responder release failed 2109, and accepting every release as a mouse click failed the finger control.

The matched archives have React SHA-256 `be522fb6412b3c12aedbcbd0cd20d4424d80d2bbe8dc228a07df9d803310428a` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The parent React archive has SHA-256 `5dba3981170e63b8c785abcc02f34c6995fc35cbe40f58296de7fc689d8a24d7`.

## Native row visibility and hover

Twelve registrations from lines 444, 515, 718, 754 and 883 passed with Android generic key capture both on and off. The mounted Android window measured both ends of each 30-point row against the 100-point stock ScrollView. The checks use the same one-point visibility tolerance as the pinned test. The pointer hit the 10 visible points of Item 3 and the 15 visible points of Item 1. Each fragment highlighted its row and preserved the native scroll offset. Moving from Item 8 to the already visible Item 7 produced no scroll command. End, Home and the Menu wrap case reached the appropriate highlighted endpoint.

Four independent archive changes checked these results. Adding 12 points to downward scrolling moved the viewport to 182 instead of 170 in all three families. Overstating viewport height by 25 moved the final row to offset 235 and failed all nine keyboard geometry cases while the three hover cases passed. Restoring Android's automatic child-focus scrolling moved Menu and Select by 20 points on hover. Removing Combobox's pointer-highlight guard caused the same 20-point movement while its keyboard control passed.

Use `RNBASE_POPUP_SCROLL_FILTER='^(menu|select|combobox)-(opening|minimal|end-home|wrap|edges)$'` with both values of `RNBASE_POPUP_SCROLL_GENERIC_KEYS`. The tested React archive at `8289978f` had SHA-256 `c9cb5fc786bd0acbf61555cfb0c117eb0da0db495654a5990c1128ebe841be52`. The stationary-pointer browser declaration at line 418 also concerns Chromium and WebKit event generation. Its mapping remains partial. [Pinned popup list assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L444)

## Printable typeahead with generic capture off and on

At the pin, Menu.Root line 427 and Select.Root line 464 each register one “reveals an item reached by typing its label” case at helper line 786. Both open with ArrowDown, type `Item 9`, and require highlight index 9 and complete visibility. Combobox disables typeahead for its invocation. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L786)

With generic capture off at baseline `1f9ef647`, 24 of 26 mounted cases passed. Both line 786 cases received zero JS key events on their first printable `I`. Menu registers its eligible rows and navigation boundary for typeahead. Unfiltered Select registers its active option and viewport. With generic capture off, the scope sends the stock RN key phases to the explicitly registered focused host, so the packed item, list and popup handlers retain their event order and propagation. With capture on, the root remains the only sender of printable key events. Typeahead reads modifier flags from the native payload when RN only provides them there.

The modifier checks send Control+I, Alt+I and Meta+I. The scoped fallback leaves these to Android, and the generic route delivers one event per phase without changing the highlight. An item can stop a printable key before it reaches typeahead. The fallback suppresses canceled phases, and a stock editor inside each popup keeps focus and receives the typed text. The fallback uses Android's ordinary or Shift-modified hardware characters representable as a single UTF-16 code unit. Scope coverage here is for open popups in the Activity with a PortalHost. Closed triggers, dead-key and IME composition, separate windows without generic root capture, installed Android Fabric delivery, iOS and the original browser layout and keyboard behavior remain outside this proof.

The compatibility control swaps just `RnbaseHardwareKeyScope.java` in the JVM archive for the source from `1f9ef647` and keeps the same packed Fabric JavaScript. The old scope ignores the registration. With generic capture off, both cases receive zero JS key events on `I`. With capture on, both reach Item 9 at offset 200.

| Mounted run                                     | Generic capture off                    | Generic capture on                   |
| ----------------------------------------------- | -------------------------------------- | ------------------------------------ |
| Candidate with both label and both guard cases  | 4 passed                               | 4 passed                             |
| Scope from `1f9ef647` with candidate JavaScript | Both label cases fail on the first `I` | Both label and both guard cases pass |

The candidate emits exactly one stock keydown and one stock keyup for every printable key in both label searches. The first `I` moves focus from Item 0 to Item 1 between phases, and the last digit leaves Item 9 focused and fully visible at offset 200. The 26 opening and scroll cases also passed in each mode in the earlier run, which exposed the modifier flag issue in the supplemental Menu guard case.

After the host restart interrupted the second full build, the final test archive reused the completed package from the first build with the generated native typeahead output and current Java scope source. The React archive SHA-256 is `cc8820d8d9d7fd0d1cc5d6326c95a4c9b93e16a63fc682e8e593f090a0ba55c6`. The control archive SHA-256 is `79c829019c2c3e55a5e4778db5523c010d0f1510e08f72e3c25ac955567f1833`.

## Starting a new search after a pause

The pinned helper at line 800 opens Menu and Select with ArrowDown and types `b` against Alpha, Bravo and Charlie. In the Android window, Bravo highlighted and took input focus. After the renderer clock advanced one second, typing `c` moved both to Charlie. An immediate second character kept Bravo focused in both components. The exchange checks each native key down and release on the focused row. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L800)

Both Android keyboard configurations passed all eight cases for the two families, including the full-label search at line 786 and the modifier and cancellation controls. Increasing the timeout fivefold in the packed native typeahead module failed both one-second cases at Bravo. Both immediate searches and both full-label searches still passed. The two helper declarations account for four upstream registrations. The renderer controls the elapsed search time and the Android Activity delivers the keystrokes. [Window fixture](../popup-list-scroll-window.native.test.tsx)

## Menu Space during typeahead

The Menu.Root registration at line 427 runs the helper declaration at line 786, “reveals an item reached by typing its label.” It opens with ArrowDown, types `Item 9`, and checks highlight index 9 and full visibility. The mounted case also checks the focused row and the measured stock offset. The inventory keeps one mapping to the shared renderer case and records the mounted replay as additional evidence. The Space activation and cancellation checks exercise native behavior around that declaration. [Menu registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L427) · [Shared renderer](../shared-list-scroll.native.test.tsx) · [Mounted fixture](../popup-list-scroll-window.native.test.tsx)

On packed baseline `ceb0734a`, the first letter transfers focus and `Item` leaves a pending query. RN captures Space down on the focused row. The packed item handler prevents activation and the list extends the query. Android then captures Space up and the stock View emits `topClick` with an empty payload on the same row. That click runs the public item handler and closes the Menu. The final digit leaves no highlighted item.

The Menu scope takes ownership of the Space press on registered rows. RN's generic capture still delivers both key phases. When generic capture is disabled, the scope dispatches the same RN key events for the tracked press. The public handler can activate an enabled row once when the query is empty, continue the current search, or honor the consumer's cancellation. The adjacent stock button keeps its keydown, keyup and release click. The typeahead fixture advances React's animation frames alongside the Android looper so file exchange latency does not count toward the typing timeout.

Run each control against a separate copy of the packed candidate with `RNBASE_POPUP_SCROLL_FILTER='^menu-typeahead$'`.

| Single change                                                                                                                                                              | Observed result                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| In the archived `RnbaseHardwareKeyScope.java`, return `false` from the `MenuItem+Space` branch. Use that archive for the JVM and the original one for Fabric.              | Space down keeps the Menu open. Space up emits one stock click on the same row, closes the Menu and leaves no highlight. |
| In the extracted `dist/native/menu/item/useMenuItemCommonProps.native.js`, replace `if (event.key === ' ' && typingRef?.current)` with `if (false)`. Use the original JVM. | Space down activates the item and closes the Menu. Space up emits no click. The final digit leaves no highlight.         |

With both handlers present, Space down and up reach the same focused row with zero activations. The final digit sends one scroll command to offset 200. Android measures Item 9 from y=190 to y=220 in the viewport from y=120 to y=220.

The focused mounted run passed the original Menu label case and all seven Space checks. The 16 neighboring mounted popup-list cases passed with the same archive. The focused packed renderer run also passed both registered typeahead cases.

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
  -PpopupScrollExchange="$exchange" -PpopupScrollGenericKeys="$generic_keys"
```

Each scenario writes its commands, measured bounds, generic key flag, events, highlight and actual offset to the exchange. Set `generic_keys` to `false` or `true` and use a fresh exchange for each run. Use `RNBASE_POPUP_SCROLL_FILTER='^(menu|select)-typeahead(-guards)?$'` to run both label searches and the related native key checks, or `RNBASE_POPUP_SCROLL_FILTER='^menu-space-'` for the earlier Menu Space checks.

At `ceb0734a`, the packed runtime passed all 16 default mounted replays and 193 neighboring renderer checks across eight suites. The neighboring run includes all 19 applicable generated popup-list scroll checks. The package AST suite passed 18 checks and the public native types passed under NodeNext and Bundler resolution.

The controls each edit a fresh copy of the extracted React package. In `dist/native/utils/popups/viewport/nativeListViewport.native.js`, measure the viewport in place of the requested row to exercise wrong-target detection, add 12 to the downward delta to exercise excess movement detection, and add 25 to the measured viewport height in the bottom-edge calculation to exercise incorrect viewport bounds. Run `combobox-opening` for the wrong target and bounds and `combobox-minimal` for excess movement.

| Control                            | Observed stock offset | Expected stock offset |
| ---------------------------------- | --------------------: | --------------------: |
| Measure the wrong target           |                     0 |                   260 |
| Move 12 points too far             |                   182 |                   170 |
| Overestimate the viewport's height |                   235 |                   260 |

| Packed dependency at version 0.1.0 | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| React at baseline `864c50af`       | `a539f491efc0ecfa7f783e29b30cf76dda35b4f2cce7ebd1af8ba0e941adb6d9` |
| React at `ceb0734a`                | `9f195cf5002d3b4abb2a6570bab57ca00b8329393cbae8d6beff7beef6e5a563` |
| React with the Menu Space change   | `3c753c25433ef053c29a5a65e2a482a4385e74246bb577da932b82c5bb2980d3` |
| Utils                              | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
