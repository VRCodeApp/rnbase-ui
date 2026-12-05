# NavigationMenu mouse and Tab in an Android window

This follows the 21-case exchange at `9bad90ce` on Android API 35 and React Native 0.88.1. The pinned Base UI tests and their declaration lines are unchanged. [Original receipt](navigation-focus-observations.json) · [Original exchange](navigation-focus.md)

The original exchange sent `ACTION_DOWN` and `ACTION_UP` at the trigger center without first sending `ACTION_HOVER_MOVE`. React Native’s `JSPointerDispatcher` tracks hover by pointer ID. Without a matching hover, it emitted `topPointerLeave` at the same coordinates as the release. For Root 1492, all three corrected inputs used device 0, pointer 0, and window coordinates `(120, 72)`. The corrected `9bad90ce` replay received `topPointerUp` and `topClick` without `topPointerLeave`. An actual move outside in Root 1520 changed the pointer position from `(120, 72)` to `(120, 168)` and produced a distinct leave and outside down.

Android still enters touch mode on mouse down and clears focus from the stock Button View. Stock React Native Pressable activates from the responder release and ignores the pointer-backed click. NavigationMenu uses the matching primary mouse down and release to focus its trigger through the existing native focus command. Android’s stock focus search also follows the projected portal tree. NavigationMenu registers the active trigger and panel with PortalHost so the same native Tab press reaches the panel’s real focusable Views, then continues at the trigger’s next destination in native order. The accepted outside focus event requests dismissal.

| Pinned Root case                                                                 | Packed API 35 outcome                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1492 · returns focus to trigger when closing menu                                | The mouse activation opened once. The original link held input focus, Escape closed the panel, and its original trigger ref received focus.                                                                              |
| 1520 · respects focus outside when clicking menu                                 | The clicked trigger received focus. A real outside mouse click activated Outside once and closed with `outside-press`. Android left input focus empty because the stock outside Button did not take focus in touch mode. |
| 1567 · does not restore focus to the trigger when focus moves outside            | The actual Tab stops were Link 1, Link 2, trigger 2, and Outside. The last Tab closed once with `focus-out` and Outside kept input focus.                                                                                |
| 1725 · does not emit a duplicate onValueChange when switching items via keyboard | Mouse opening emitted one `trigger-press`. ArrowRight reached trigger 2 without changing the value. ArrowDown expanded trigger 2 with one `list-navigation` callback.                                                    |
| 2184 · keeps the opt-out when focus leaves the trigger during a manual exit      | The outside click emitted an actual trigger blur and activated the outside Button. The popup stayed mounted, and manual unmount completed once. The outside Button did not acquire input focus.                          |
| 2436 · closes after tabbing out of arbitrary tabbable content                    | Tab reached a stock React Native Pressable in Content. The next Tab focused Outside and closed once with `focus-out`.                                                                                                    |

The packed exchange passed all 21 original scenarios and both added veto controls. Hover opened and dismissed without moving outside input focus. The opening veto kept the panel closed after the real click. The focus-out veto kept the panel open and preserved the actual outside Tab destination. Shift+Tab from Action returned to the trigger. The packed neighboring run passed 240 tests across 21 suites.

Both hover mutations reproduced the stationary release leave and closed Root 1492. Withholding the mouse focus command broke the mouse-to-keyboard sequence in 1492, 1520, and 1725. The keyboard switch control still passed. Withholding the Tab binding broke both portal traversal cases, 1567 and 2436. The Enter-opening control still passed.

The replay measures stock Android window dispatch over a projected ReactFabric tree. Browser mouse and focus guards, installed Fabric delivery, and iOS remain outside this measurement. The native-conformance typecheck still reports the four existing errors in the Select focus fixture.

## Reproduce

Use the original pack and Gradle commands with a fresh exchange directory. The updated fixture requires all selected Android assertions by default. `RNBASE_NAVIGATION_FOCUS_FILTER` narrows the selection. `RNBASE_NAVIGATION_FOCUS_MUTATION` can omit the hover (`omit-hover`), send the hover from another pointer (`other-hover-pointer`), withhold the mouse focus command (`drop-mouse-focus`), or withhold the native Tab binding (`drop-tab-binding`). Each replay records the input action, focus tags, emitted events, commands, and value reasons. [Pack and Gradle commands](navigation-focus.md#reproduce)

The raw exchanges and archives are under `~/Library/Caches/rnbase-ui/navigation-arrow-window`. The original inputs are `candidate`, `final`, and `receipt-final.json`. `mouse-tab-original` repeats the unseeded exchange and `mouse-tab-physical-replay` replays the same archive with the matching hover. `mouse-tab-final-all` contains the packed follow-up, `mouse-tab-candidate-final` has the archives and neighboring receipts, and `mouse-tab-mutation-*` contains the negative runs.

| Follow-up archive | SHA-256                                                            |
| ----------------- | ------------------------------------------------------------------ |
| React             | `685bc7b08f68094660f6f3b3c276edafe8b7a8086574e3839c30efb9e9ad4e6e` |
| Utils             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
