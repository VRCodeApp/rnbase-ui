# Drawer SwipeArea release on iPhone 17e

The retained iOS 27.2 Fabric app ran identical finger gestures against the baseline and repaired public packages. The native popup measured 100 by 100 points with an untransformed x-position of 145. Each baseline gesture reached its release coordinate, with no measurable popup during the contact. An intermediate package created the preview host but left its viewport hidden, so the release still reported zero width and height. The repaired package exposed the viewport to layout while the drawer was closed. [Device fixture](drawer-ios-swipe-release-fixture.tsx) · [Device receipts](drawer-ios-swipe-release-evidence.json)

| Gesture                                          | Native geometry at release                                                 | Result                                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Right 40 points in 520 ms, initial transform +60 | Popup x = 124, matching the last rendered transform of −21                 | One `swipe` open request                                                                                                     |
| Left 40 points in 520 ms, initial transform −60  | Popup x = 166, matching the last rendered transform of +21                 | One `swipe` open request                                                                                                     |
| Left 250 points in 1,000 ms                      | Popup x = 132.83, matching the damped transform of −12.17                  | The backdrop reported swiping and 100-point height. Indent reached progress 1 and 100-point height. Both cleared on release. |
| Right 130 points in 900 ms, caller cancels       | Popup x = 153.29 before the canceled open, matching the transform of +8.29 | One canceled `swipe` request, closed popup, zero Indent progress and height                                                  |

The 40-point movements ended one point past the final rendered move sample. The packed renderer follows the pinned sample sequence with exact opposite 20-point transforms and exercises the continuous reversal to the origin. It also verifies removal of the popup and backdrop on short or canceled releases. The original CSS matrix parsing, transition suppression and custom property serialization are browser-specific. [Packed native tests](drawer-swipe-preview.native.test.tsx)

## Replay

Stage the packed public React and utils packages in the retained Fabric consumer and copy the fixture to `App.tsx`. Give each staged package its own Stim transform cache and verify that the bundle resolves `@rnbase-ui/react/drawer` from `dist/native`. Relaunch the app for each row. Request the named test case using its corresponding fixture button and run one `agent-device gesture pan` with the coordinates below. All positions are iPhone 17e screen points.

| Fixture button   | Pan arguments         |
| ---------------- | --------------------- |
| `measured-right` | `80 275 40 0 520`     |
| `measured-left`  | `300 275 -40 0 520`   |
| `overshoot-left` | `320 275 -250 0 1000` |
| `cancel-right`   | `80 275 130 0 900`    |

Press **Read panel** after an open or **Read** after a canceled request. The `swipe-receipt` accessibility label contains the measured summary. Read `stim logs --grep DRAWER_IOS_RELEASE --json` for the touch and layout trace, including the native timestamps. Close the agent-device session, shut down the simulator and stop Metro before returning the device.
