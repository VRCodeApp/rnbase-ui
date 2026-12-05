# Slider contact focus in an Android window

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. These cases project the public packed Slider into an attached Android API 35 Activity with stock React Native 0.88.1 thumb Views. Android dispatches contacts through ViewRootImpl and the root's stock touch and pointer dispatchers. The exchange applies returned Fabric commands to the actual native manager and observes Window and decor focus, View identity, and the native focus and blur events. The public Slider supplies the displayed values, dragging style, and change and commit details. [Fixture](../slider-android-contacts.jest.tsx) · [Original source](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/slider/root/SliderRoot.test.tsx#L1765)

| SliderRoot line | Native case                                                                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1765            | With default value 30, a finger down at (0, 0) on the measured track changes the value to 0 and focuses the sole thumb during the press. An independent contact at the same x on the adjacent View leaves the Slider unchanged and issues no focus command.                                       |
| 1780            | With default value 30 and step 10, primary mouse down at x=1 hits the stock thumb and focuses it before moving. The fixture widens this thumb to 60 points to make the original x physically reachable, with its measured center still at 30. Movement and release retain focus on the same View. |
| 2119            | A mouse down at x=20 hits either thumb zero or the track, depending on the cross-axis position. Starting at [20, 40], the move to x=70 focuses the original second View, changes to [40, 70] with active index 1, and commits once with reason `drag`.                                            |
| 2181            | The original first View starts with Window input focus. Canceling the [40, 70] proposal keeps that View focused and the values at [20, 40], even though the proposal reports active index 1. The next move to x=30 reports index 0 and commits [30, 40] once.                                     |

On exact parent `2a9db96a` the value and callback assertions passed, but focus left the initial View when the Window entered touch mode. React Native's default View profile emitted no focus command. With imperative View focus enabled, the correct commands arrived but stock non-touch-focusable thumb Views still failed to take focus. The Android repair sends the request through the thumb's attached keyboard registration. The same host takes focus using the existing Android touch-to-keyboard focus path and retains its usual touch-focusability setting. An older bridge continues to use the View's original imperative path.

The archive controls each change one packed SliderControl member.

- Removing focus on press loses the down-to-thumb handoff. The finger case still changes 30 to 0.
- Removing the swap focus request leaves the first View focused after both variants reach [40, 70] and report index 1.
- Advancing the gesture and focus on the rejected proposal moves focus to the second View while the value stays [20, 40]. The next move commits [20, 30] instead of the accepted [30, 40] path.

The [observations](slider-contact-focus-observations.json) record the exact titles, matched archive hashes and outcomes. The DOM routing and HTML range input, installed Fabric command delivery, physical devices, and UIKit remain outside this replay.

## Replay

Follow the [matched archive and API 35 setup](slider-contact-stream.md#reproduce). The contact runner includes the five exact cases and retains its ordinary neighbors. Use `RNBASE_SLIDER_VIEW_FOCUS=1` to enable React Native's imperative View focus flag and `RNBASE_SLIDER_FOCUS_POINTERS=0` to replay the five focus cases without the optional pointer stream. Set `RNBASE_SLIDER_KEEP_EXCHANGE=1` to retain the request and response frames.
