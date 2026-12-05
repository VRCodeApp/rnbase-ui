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
