# Tab destinations around a disabled trigger

Closing a controlled Menu or Popover can disable its trigger and remove the button that was going to receive Tab. The Android focus command runs after that commit. It needs the trigger’s position to find the new neighbor, even when the trigger itself can no longer take focus.

The packed public fixture opened each component, dispatched Tab in an API 35 window, and disabled the trigger in the accepted close callback. In the forward cases the callback retained the popup through its exit and removed the previously adjacent button. The same inner View still had focus when the command arrived. [Controlled components](../controlled-trigger-order.native.test.tsx) · [Android command replay](src/test/java/com/rnbaseui/keyboard/ControlledTriggerOrderTest.java)

| Public route               | Before the command | After the command on parent 2c512d0a | After the repaired command | After unmount |
| -------------------------- | ------------------ | ------------------------------------ | -------------------------- | ------------- |
| Menu, Tab                  | Inside             | Inside                               | Target                     | Target        |
| Popover, Tab               | Inside             | Inside                               | Target                     | Target        |
| Menu or Popover, Shift+Tab | Target             | Target                               | Target                     | Target        |

The reverse cases already had Android’s focus fallback on Target. All four kept the consumer’s deliberate focus when the command was replayed after an outside control took focus. The exchange also exercised the original 24 cases that disable, exclude, hide, remove, insert or reorder the trigger’s neighbors.

## Upstream assertions

| Line | Android result                                                                                                                                                                                                                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 405  | With enabled controls on both sides of a disabled trigger, forward moved focus to After and backward moved it to Before. The Menu forward command ignored its stale destination tag.                                                                                                                 |
| 416  | Removing the anchor from the hierarchy left focus on its originating View in both directions, with an outside candidate still available.                                                                                                                                                             |
| 424  | In a stock RadioGroup containing one disabled RadioButton and one enabled peer, both checked states and both layouts reached the peer in one direction and wrapped to the outside button in the other. The packed React registry independently checked the order of the peer and the outside button. |

The radio original constructs ordinary HTML radio inputs. The Android command tests use ordinary platform radio controls. The public Radio.Root has a separate upstream contract that intentionally keeps a selected disabled radio as its keyboard stop. [Pinned tab-order assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/tabbable.test.ts#L405-L446) · [Window assertions](src/test/java/com/rnbaseui/keyboard/PopupTriggerTabTest.java) · [Packed registry assertions](../tabbable-registry.native.test.tsx) · [Public Radio.Root contract](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio/root/RadioRoot.test.tsx#L277)

Disabling wrap in the packed traversal helper failed all four radio arrangements at the outside-button assertion. Making a detached trigger select a window-edge candidate failed only the detached-anchor case. With the repaired pair, all 19 popup-trigger checks, 11 Dialog checks and four empty-Popover checks passed in the API 35 JVM window. This replay measured actual Android View focus. Installed Android input and UIKit were outside this run.

## Package digests and reproduction

| Archive                             | SHA-256                                                            |
| ----------------------------------- | ------------------------------------------------------------------ |
| React on 2c512d0a                   | `31c017e567b6b417c8b9fec173e418afc715bbd001a956073225999a171bac56` |
| Repaired React                      | `b15c90c5ac4282ef45e9f01af4b8bf9caf3ef271632e48163ca5c0c5bd0ac793` |
| React with wrap disabled            | `41a1a1585897e4f4cff4b935e54b72a28defbd5c29804399c9b9e563b842530f` |
| React with detached-anchor fallback | `06fb13f0b5bb8b7e190d43e8881fc103edad2bef656a4c57d8f22e3ef167be60` |
| Utils in every run                  | `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3` |

Run the controlled-trigger exchange with its 28 fixtures and compile the Android window tests against the same React tarball. Include `--tests '*PopupTriggerTabTest'` with the committed-command replay. For the wrap control, disable the final wrap block in RnbaseTriggerTabOrder. For the detached control, search from the window edge when the trigger tag cannot be found, allowing eligible candidates outside the popup. Each fault archive differed from the repaired archive in just one Java member. [Exchange commands and dependency setup](README.md#controlled-menu-and-popover-trigger-order)
