# Popup list mouse and keyboard navigation on Android

The Menu, Select and Combobox roots register the same popup-list helper at Base UI `ecd391a1`. The replay covers 25 registrations from nine declarations in that helper. Each case sends Android input through a mounted API 35 Activity, forwards the resulting events to the public packed Fabric component and applies the component's commands to the mounted views. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx) · [Fabric assertions](../popup-list-scroll-window.native.test.tsx) · [Activity](src/test/java/com/rnbaseui/keyboard/PopupListScrollTest.java)

| Helper line | Native behavior checked                                                                                             | Registrations   |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | --------------- |
| 231         | Hover highlights Item 2 and establishes focus.                                                                      | All three       |
| 265         | ArrowDown moves from hovered Item 4 to Item 5.                                                                      | All three       |
| 281         | Enter activates hovered Item 6 exactly once and closes the popup. Select and Combobox each report one value change. | All three       |
| 298         | After navigation to Item 3, moving the mouse to Item 1 returns highlight and focus to it.                           | All three       |
| 602         | ArrowDown advances one item and ArrowUp returns to the starting item.                                               | All three       |
| 617         | Focus follows the highlighted item in both directions.                                                              | All three       |
| 684         | ArrowDown highlights disabled Item 2 and ArrowUp returns to Item 1.                                                 | All three       |
| 702         | End highlights Item 11 and Home highlights Item 0.                                                                  | Menu and Select |
| 735         | The same endpoint keys reach Item 11 and Item 0 when both are disabled.                                             | Menu and Select |

For mouse trials the Activity hit-tests the pointer against the row's measured bounds. Menu and Select focus checks compare the focused Android View with the exact row and its accessibility node. Combobox keeps the Android editor focused and exposes the highlighted row's native ID as the active descendant in Fabric. Five Combobox registrations retain partial status because the replay does not observe an accessibility service following that relationship. The other twenty registrations meet their native assertions. The Activity runs with React Native's generic key capture and pointer events enabled. Installed Fabric delivery and iOS input require separate evidence.

The parent passed 24 of the 25 cases. Its Select highlighted and focused disabled Item 11 on End. The following Android Home key arrived as `Unidentified`. The repair registers Home and End for the focused disabled row, and the same Home key reaches Item 0. The Activity uses the package's disabled-focus registration manager in both trials. A separate control focuses disabled Item 11, verifies that Enter and Space produce zero activations and value changes, and confirms Home still reaches Item 0.

Two independent changes to the compiled JavaScript validate the focus and activation assertions. Removing the committed Combobox active descendant failed both the hover-focus and keyboard-focus cases while the arrow highlight still passed. Suppressing Select's value change failed the Enter case while its hover-focus and arrow-highlight cases still passed.

| Packed dependency | SHA-256                                                            |
| ----------------- | ------------------------------------------------------------------ |
| Parent React      | `4fd352ead3ec1fd5212e5379ff59b0d916d1b4d90d7ae868c7fa5f3dfbe3d505` |
| Repaired React    | `c921bcd9c63a0501299c28bb096331708cafd1f8fbe88bd49130166f89334961` |
| Shared Utils      | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Set `RNBASE_POPUP_SCROLL_FILTER='-(keys|hover)-'` and use a fresh exchange directory with the paired commands in the scrolling fixture. Each scenario writes the Android key or mouse events, actual focus, item identities, highlights, activation callbacks and value changes. [Replay commands](popup-list-scroll.md#repeat-the-exchange)

## List boundaries with outside buttons

The Activity mounts the upstream fixture’s Before and After buttons. Both take Android focus before each trial. The stock editor receives the packed TextInput’s submit behavior. The window then dispatches each key to its current focus owner, including Enter after crossing a list boundary.

| Helper line | Registrations | Observation                                                                                                                                                          |
| ----------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 841 and 859 | All three     | Menu wraps at both ends. Select keeps focus and highlight at the endpoint. Combobox keeps focus on the editor and clears the highlight and Fabric active descendant. |
| 901         | All three     | A single item remains reachable. Combobox first clears and then recovers the highlight. Enter activates Item 0 exactly once and closes each popup.                   |
| 922         | All three     | Each popup opens with zero options. The Menu and Select popup and the Combobox editor retain focus after Down, Up and Enter.                                         |
| 942         | All three     | All twelve Android option nodes report disabled. The same keys produce zero item activations or value changes, and focus stays on the editor or inside the popup.    |

On parent `2221bbf5`, Select kept Item 0 highlighted when it was the only option, but Android moved focus to After on the second ArrowDown. Enter clicked After. The repaired Select routes directional keys through its item, list and popup handlers before Android’s default focus search. Three cancellation controls verify that a veto at each of those handlers runs once and keeps focus and highlight on Item 0.

Run `RNBASE_POPUP_SCROLL_FILTER='-boundary-|-veto-'` with the [paired commands](popup-list-scroll.md#repeat-the-exchange). The repaired cases use the stock clipped-element focus-search setting. For a matched comparison with the parent’s single-option failure, add `-PpopupScrollClippedFocus=false` to Gradle. The old runtime can call into a C++ shadow tree when stock Android searches beyond its last option. Disabling just that lookup exposes the stock View destination on both archives. The repaired case passes with either setting.

Turning off Combobox’s `allowEscape` failed its two endpoint cases and singleton case. Ignoring Select’s per-item disabled prop failed its all-disabled case, and its other four boundary cases passed. Thirteen registrations meet the original native assertions. Two Combobox endpoint registrations retain the accessibility-service question for a cleared active descendant. These runs use a mounted API 35 window, a JavaScript Fabric renderer and the packed native managers. Physical key transport and iOS focus order remain separate.

| Packed dependency               | SHA-256                                                            |
| ------------------------------- | ------------------------------------------------------------------ |
| Parent React at `2221bbf5`      | `21d5644d0132603542825fb1951f67d2b1b00fd930fb240373825e0420a6a172` |
| React with option arrow routing | `549b9dd16763c725c9d4356da92cf31f9b89f968983b36512fa83b28947d37a7` |
| Shared Utils                    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
