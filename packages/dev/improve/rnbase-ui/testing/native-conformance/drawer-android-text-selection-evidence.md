# Android Drawer regular-text selection

The retained React Native 0.88.1 Fabric app on the API 36 `stim-app` emulator rendered stock `<Text selectable>` inside the packed public Drawer. A long press selected `bravo` and showed Android's two selection handles. The fixture uses orange highlight pixels to compare the visible range and the native toolbar's Copy action to verify the selected string. [Public fixture](drawer-android-text-selection-fixture.tsx) · [Device receipts](drawer-android-text-selection-evidence.json)

| Pinned DrawerViewport case                                                        | Native Android result                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line 204, `does not clear text selection on touch swipe start`                    | The same 13,653 highlight pixels remained before, during and after a held finger contact on the Drawer surface. Fabric delivered touch start and end to that surface. Android Copy returned `bravo`, at character offsets 6–11. The Drawer remained stationary.                                                                 |
| Line 2150, `does not start swiping when adjusting regular text selection handles` | A drag starting on the right handle extended the copied string to `bravo charlie delta\necho foxtrot`, at offsets 6–38. Android routed the finger to the selection `PopupWindow`. The popup retained the same screen position and neither the popup nor backdrop entered swiping. Fabric received no touchmove from the handle. |

The ordinary-View control produced the same range retention and expanded clipboard string. A fresh 177-pixel downward drag on the Drawer surface with no selection moved the popup 67.01 points and set both swiping states. The editable `TextInput` control separately delivered the native `onSelectionChange` range 6–11. A shorter first pan on a visible paragraph handle left `bravo` selected and does not establish handle adjustment.

The two cases keep their existing renderer inventory status. Stock Android `Text` exposes no renderer-side selection event, and the handle window owns the contact. The pinned browser `Range` and dispatch-return assertions, and iOS regular-text handles, remain outside this replay.

## Replay

The offline verifier checks the retained native receipts for both exact source rows. The companion device mapping records their Android partial coverage and remaining renderer assertions. [Runnable verification and capture](../device/drawer-android-selection/README.md) · [Device mapping](../device/drawer-android-selection/cases.json)

Stage the exact packed React and utils packages in the retained consumer. Start Metro with Stim and open the retained App through agent-device with `--no-test-ime`. Copy the fixture to `App.tsx` and use the 1080 × 2400 API 36 display at 420 DPI. All coordinates below are physical screen pixels.

1. In **Drawer** mode, long-press `(340,1556)` for 700 ms. Wait for the orange `bravo` selection and the teal handles before measuring.
2. For line 204, deliver a native `TouchEvent` down at `(800,1950)` on the separate Drawer surface. Capture the screen while the contact is held, then send pressure zero at the same coordinate. The before, during and after selection masks should match. Capture the selected text using the Android Copy action.
3. Reselect `bravo`. For line 2150, stream a native `TouchEvent` from `(455,1628)` inside the right handle window to `(515,1805)`. Move through eight samples about 150 ms apart, hold at the end for the screenshot and send pressure zero there. Android input diagnostics while down identify the handle window. After release, use **Copy** and check the expanded text. Inspect `DRAWER_TEXT_SELECTION` in Stim logs for any Drawer callbacks or swiping state during that interval.
4. With the selection cleared, use `agent-device gesture pan 750 1940 60 177 1300` as the positive Drawer movement control. Repeat the range-preservation and handle trials in **Plain** mode, where the same paragraph sits in an ordinary native View.

The replay used authenticated EmulatorController `streamInputEvent`, `getClipboard` and `setClipboard` for held system contacts and clipboard verification. The initial empty clipboard, installed APK, app preferences, IME, accessibility, autofill and reverse settings were verified after restoration.
