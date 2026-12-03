# Drawer text selection and contact ownership on iPhone 17e

The retained iOS 27.2 debug app ran the packed public Drawer and PortalHost through React Native Fabric. The [device fixture](drawer-ios-ownership-fixture.tsx) records native selection events, touch coordinates and popup translations. The [device receipts](drawer-ios-ownership-evidence.json) include the exact package and bundle hashes.

| Native route                        | iPhone result                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single-line TextInput handle        | The selected range changed from 6–11 to 6–22. The popup stayed at zero translation with both the baseline and repaired packages.                                                                                                                                                                                                                   |
| Multiline TextInput handle          | The selected range changed from 6–11 to 6–13 on both packages. The baseline moved the popup 48.67 points and marked it swiping. The repaired package kept it stationary and open.                                                                                                                                                                  |
| Contact crossing the popup boundary | The viewport received the same timed contact from y=320 to y=608 on `c96cab0` and the repaired package. With the popup starting at y=375, `c96cab0` stayed open at zero translation. The repaired package reached a swipe progress of 0.609 against the measured 375-point height and closed once with reason `swipe`.                             |
| Horizontal opening and overshoot    | Both horizontal panels were already open after the first 70-point release, before the first reported 200-point layout. A subsequent 120-point contact produced no second open request. The 245-point overshoot on the previously measured panel opened it while the opening popup transform, backdrop progress and Indent progress stayed at zero. |
| Plain selectable text               | Long-press exposed a native Copy action without a paragraph selection range or handles. The retained Fabric paragraph implements whole-text Copy. The regular-text handle and selection-preservation assertions remain open.                                                                                                                       |

Keyboard-only activation of an outside button, pointerless accessibility activation and stylus delivery remain open. The device runner provides Return for a focused input and its AX-selector press injects a touch. The iPhone simulator gesture commands provide finger contacts.

The repaired package also kept the drawer open after a shorter crossing ending at y=430, with 53.33 points of measured popup translation. A fresh 220-point pan beginning inside the popup still closed it once. The outside tap attempts in **Fields** left the drawer open and stationary. The fixture recorded no outside control activation for those attempts, so the packed renderer tests verify button activation, nested ScrollView delivery, reversed motion, editable selection and touch cancellation separately. The crossing replay uses the fixture's `pointerEvents="auto"` viewport. The default viewport passes background hits through with `box-none`.

## Replay

Stage the public React and utils tarballs in the retained Fabric consumer and copy the fixture to `App.tsx`. Its Metro resolver should require `dist/native` for both public packages. Set `AGENT_DEVICE_STATE_DIR` to the value Stim reports and use the explicitly assigned simulator.

```sh
STIM_METRO_CACHE="$DRAWER_LOCAL_METRO_CACHE" STIM_METRO_PORT=8085 stim start --reset-cache --json
agent-device open dev.improve.rnbase.fabric21dff9 --udid "$DRAWER_SIMULATOR_UDID" \
  --session drawer-ios-ownership --relaunch --metro-host 127.0.0.1 --metro-port 8085 \
  --foreground --timeout 120000
```

- In **Fields**, double-tap the first line at `(122,517)` to select `bravo`. Drag the visible end handle from `(156,536)` by `(101,23)` over 950 ms, then press **Read panel**.
- Double-tap the multiline field at `(122,564)`. Drag the visible end handle from `(156,580)` by `(14,49)` over 950 ms, then press **Read panel**. Examine the `DRAWER_IOS_SELECTION` and `DRAWER_IOS_OWNERSHIP` records.
- Long-press plain selectable text at `(120,671)`. Record the native menu and whether the paragraph exposes a separate selection handle.
- In **Cross mode**, pan from `(210,320)` down 288 points over 1,000 ms. The viewport receives the outside contact and the popup starts at y=375. Press **Read panel** on `c96cab0` or **Read** after dismissal on the repaired package. Reopen in **Cross mode**, pan from `(210,320)` down 110 points over 950 ms, and press **Read panel**. To verify an independent contact starting inside, reopen in **Fields**, pan from the plain surface at `(303,451)` down 220 points over 950 ms, and press **Read**.
- With the panel closed, select **Left** or **Right**. Start at `(78,275)` for **Left** and `(308,275)` for **Right**. Pan toward the opening direction by 70 points and then 120 points over 950 ms. For the overshoot check, close the open panel, select **Right** again and pan left by 245 points. **Read panel** logs the peak transform and visual state after each successful open.

```sh
stim logs --grep DRAWER_IOS --json
agent-device close --shutdown --udid "$DRAWER_SIMULATOR_UDID" --session drawer-ios-ownership
stim stop --json
```

Use a dedicated absolute cache directory for `DRAWER_LOCAL_METRO_CACHE` and verify the served Drawer module after swapping tarballs. The first in-place swaps loaded older transforms, so the repaired receipts were collected after isolating the cache and checking the bundle. Preserve the hardware-keyboard preferences. Screen coordinates are iOS points from the retained iPhone 17e fixture.

The follow-up SwipeArea replay measures the repaired opening preview and both horizontal release transforms. [SwipeArea release replay](drawer-ios-swipe-release-evidence.md)
