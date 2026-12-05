# NavigationMenu Tab traversal in an Android window

The seven declarations come from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, with test file blob `ac9d785476bac24c567ccadf452963bf3a1a2c9b`. The comparison starts at RNBase UI trunk `36abde7d`. The previous mouse and Tab audit remains available with its original cases and receipts. [NavigationMenu mouse and Tab](navigation-mouse-tab.md)

The fixture packs the public NavigationMenu, Button, and PortalHost exports. ReactFabric commits the tree and the API 35 Activity projects it onto stock React Native 0.88.1 Android Views and the packed managers. Android receives each Tab down and up through the window. For backward traversal, the replay holds and releases Shift around that Tab. The top-level cases open via Android's `View.performClick()` for the original direct click. The nested cases open with window mouse input. The fixture compares the Activity's actual focused View and tag with the public ref. Each packet records the focused tag and its ancestors, shown content from `View.isShown()`, the corresponding trigger state, and value changes. Tab assertions also check that no JavaScript focus commands ran during the transfer.

The `36abde7d` archive passed 2411, 2534, and 4216. In 2367, the stock click requested panel 2 and then dismissed the menu as an outside press before panel 2 could commit. In 2504, Shift+Tab skipped Link 2 and landed on trigger 1. In 4234 and 4265, Android reached Design Systems before the active Developers links. The inactive panels stayed closed during those baseline Tab steps. The retained-content control exposed the same switching failure as 2367.

The native root now identifies its stock clicks to PortalHost, including click activation of a sibling trigger. The Android Tab route inserts each active viewport after its trigger. Inline children use their containing panel's committed order, and Shift+Tab from the next control can return to the last link in the preceding active panel.

| Pinned Root declaration                                                               | Packed Android result                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2367 · moves focus through the menu correctly                                         | Tab moved through Links 1 and 2 to trigger 2. A stock click switched directly to panel 2. Tab reached Links 3 and 4, then three Shift+Tabs reached Link 3, trigger 2, and trigger 1 while panel 2 stayed active.                      |
| 2411 · closes the menu when tabbing forward out                                       | Tab moved through Links 1 and 2 to trigger 2, with panel 1 still active. The next Tab moved to the outside Button and closed with `focus-out`.                                                                                        |
| 2504 · returns to the last submenu item when shift+tabbing after tabbing out of it    | From trigger 2, Shift+Tab returned to Link 2. Panel 1 stayed active throughout.                                                                                                                                                       |
| 2534 · closes the menu when tabbing back out                                          | From Link 1, Shift+Tab reached trigger 1, then the preceding outside Button. The second step closed once with `focus-out`.                                                                                                            |
| 4216 · tabs from the last link of the last nested panel to the next top-level trigger | Tab moved from the nested Select link directly to the Learn trigger, with both the Product panel and the Startups panel still shown.                                                                                                  |
| 4234 · tabs between nested triggers and links without opening inactive panels         | From Developers, Tab reached Get started, and Shift+Tab returned to Developers. The next Tabs reached Get started, Composition, Design Systems, and Engineering Leads while only the Developers panel remained active inside Product. |
| 4265 · returns to the last inline submenu item when shift+tabbing after leaving it    | From Product, Tab reached Developers, Get started, Composition, and Design Systems. Shift+Tab returned to Composition with the Developers panel still active.                                                                         |

The retained control checks that panel 1 stays mounted and hidden after switching, and that only panel 2 supplies the next links. A stock click on the outside Button still activates it and closes the open panel once. The baseline and follow-up use projected Fabric hosts. Browser focus guard behavior, installed Fabric delivery, and iOS traversal remain outside this measurement.

The full packed window run passed all 31 cases, including the earlier trigger and portal controls. The packed neighboring run passed 240 tests across 21 suites. `vp check`, `vp test run`, and the native-conformance typecheck passed.

Withholding the native Tab bindings broke 2504, 4234, and 4265 while the Enter-opening control passed. Forcing the retained first panel visible after the switch exposed both panels and sent focus to the old Link 1 and Link 2.

## Reproduce

Use the original pack and Gradle commands with a fresh exchange directory, and set `RNBASE_NAVIGATION_FOCUS_FILTER` to `root-(2367|2411|2504|2534|4216|4234|4265)|control-tab-retained-panels` for the focused run. The full run also includes the earlier portal, trigger, and mouse controls. [Pack and Gradle commands](navigation-focus.md#reproduce)

The archives and raw JSON packets are under `~/Library/Caches/rnbase-ui/navigation-arrow-window`. The `tab-traversal-baseline` and `tab-traversal-focused` directories contain the focused comparison. The `tab-traversal-base` and `tab-traversal-candidate` directories contain the corresponding archives. The `tab-traversal-all` directory contains the full replay. The mutation runs are `tab-traversal-drop-binding` and `tab-traversal-show-retained`, using `RNBASE_NAVIGATION_FOCUS_MUTATION=drop-tab-binding` or `show-retained-panel`.

| Archive          | SHA-256                                                            |
| ---------------- | ------------------------------------------------------------------ |
| Trunk React      | `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753` |
| Repaired React   | `464b1bebf1e4501a2bae1c26c4e817c6e833ad835d0ca455ee11dd9a86d5fed7` |
| Utils, both runs | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
