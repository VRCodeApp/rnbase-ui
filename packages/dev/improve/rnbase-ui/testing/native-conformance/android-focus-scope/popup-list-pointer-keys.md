# Popup list mouse and keyboard navigation on Android

A subsequent installed Android replay verified both Combobox boundary clears and Escape with the original editor focused. TalkBack received the state-description changes. The positive active-option checks retain a qualification for identifying the exact target when labels coincide. [Installed keyboard and TalkBack results](../../device/combobox-editor-android/README.md)

The follow-up Combobox replay reads the editor’s stock accessibility node and matches state-description events to the same focused editor. This document records the earlier input and Fabric evidence. [Android active-option measurements](combobox-active-option.md)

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

## Enter, Space, Escape and Form submission

The pinned popup-list helper registers eleven declarations across Menu, Select and Combobox at lines 536, 629, 649 and 958. Enter and Space expand these to sixteen cases. The Activity contains the Before and After buttons. The Form cases also mount a public Form and Submit button. Each scenario runs with React Native’s generic key events enabled and disabled. The enabled run passes the keys that reach the root through the stock Android JSKeyDispatcher. Clicks include the original Android event time in the Fabric payload. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupListConformanceTests.tsx#L536)

| Line | Stock Android window and packed public components                                                                                                                                                                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 536  | The focused Menu or Select trigger opens on Enter or Space. Item 0 receives focus and highlight. Neither an item click nor a value change fires.                                                                                                                                                                       |
| 629  | After ArrowDown opens the list and a second ArrowDown highlights Item 1, Enter and Space each activate it once. Select and Combobox report its value once. The list closes and the original trigger has focus. Combobox holds focus on the editor during navigation and exposes the highlighted option’s ID to Fabric. |
| 649  | Mouse opening and Escape, Enter opening and Escape where supported, and arrow opening followed by Enter on Item 1 produce zero Form submissions. Focusing the separate Submit button and pressing Enter submits the same Form once.                                                                                    |
| 958  | Escape from Item 1 closes the popup, leaves the trigger focused, clears the active descendant and produces zero activations or value changes.                                                                                                                                                                          |

At `cd24d3af`, generic key capture passed 13 of 16. Menu and Select each processed Space release twice on the stock trigger. Select’s Enter click opened the popup without highlighting Item 0. With generic capture disabled, 10 of 16 passed. The stock click still opened Select without an item highlight, and the closed trigger delegated its opening arrow to Android focus search. The repair lets the stock trigger own Space release, carries the input method of the particular Select trigger click into its open change, and registers up and down on the closed Select trigger.

On a keyboard opening with zero items, Select now focuses its stock Android list. ArrowDown, ArrowUp and Enter leave focus there while the list is empty. Three controls exercise caller cancellation and input-method changes. Vetoing Space or the closed trigger’s ArrowDown calls the handler once and leaves the trigger focused. Opening with the mouse after Enter and Escape keeps focus on the list and leaves all options unhighlighted.

| Packed dependency                                           | SHA-256                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| React at `cd24d3af`                                         | `ed1c5fe566798da1814230416f5997d3d2235ef836e48438196169e01107c457` |
| React with the trigger and empty-list repairs on `11ce1170` | `15fa9fd8c0c122e0dac31858afe992a6290c164597fb32bb533520d723d63286` |
| Shared Utils                                                | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The combined archive passed all 96 mounted popup-list cases with generic Android key capture enabled. With capture disabled, it passed the same 16 activation cases, three controls and empty-list navigation. All 28 neighboring Select focus cases, 40 final-focus cases and 346 ordinary renderer tests passed.

Removing Menu’s stock Space handling fails its Space opener and preserves its Enter opener. Dropping the keyboard method on the Select trigger click fails Enter and Space opening and preserves Escape dismissal. Removing arrow registration from the closed Select trigger fails the default-mode arrow opening and preserves both click-based openers. The original HTML implicit Form submission and accessibility-service observation of the Combobox active option remain open. The exchange measures Android framework dispatch and packed Fabric handling. Installed Fabric delivery and iOS hardware behavior are separate.

Set `RNBASE_POPUP_SCROLL_FILTER='-commit-'` for the paired commands in the [scrolling fixture](popup-list-scroll.md#repeat-the-exchange). Repeat in a fresh directory with `-PpopupScrollGenericKeys=false` for Gradle.

## Form submission and Escape inside a Dialog

The three registrations of `popupListConformanceTests.tsx` line 649 wrap Menu, Select or Combobox and an explicit submit button in the same public Form. The full mouse-open, Escape, keyboard-open and item-activation sequence produced zero submissions. Pressing Enter on the separate button then submitted once. The listener canceled the event and checked the mounted Form against both event targets and the button against the native submitter.

For line 1054, each list opened inside a hosted, initially open Dialog. The first stock Escape closed the list. Android still reported the same Dialog View visible. The second Escape removed that View from both the window and the Fabric tree. No item activation or value change occurred.

All six registrations and the three standalone Escape controls passed with generic keyboard events enabled and disabled in the mounted API 35 window. Each isolated change failed the three intended registrations and preserved the standalone controls. Submitting on a captured click produced one unwanted submission per family. Substituting the Form for the button in the submit event failed its identity check. Dismissing the parent layer on the first Escape removed the Dialog prematurely.

The React archive built from `b9784f7e` had SHA-256 `3206e2fb4d6f7d1e7f46cb5effe3ce991128d7ec312e7d8ec7bd385f50ea95f9`. The matching Utils archive had SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Use `RNBASE_POPUP_SCROLL_FILTER='-(commit-form|dialog-escape|commit-escape)$'` in the paired commands and run once per keyboard configuration. The Android exchange exercises stock framework dispatch with the public packed Fabric components. HTML implicit submission, installed JNI delivery and iOS input are outside this replay.
