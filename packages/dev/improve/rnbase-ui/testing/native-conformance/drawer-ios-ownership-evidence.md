# Drawer text selection and contact ownership on iPhone 17e

The retained iOS 27.2 debug app ran the packed public Drawer and PortalHost through React Native Fabric. The [device fixture](drawer-ios-ownership-fixture.tsx) records native selection events, touch coordinates and popup translations. The [device receipts](drawer-ios-ownership-evidence.json) include the exact package and bundle hashes.

| Native route                        | iPhone result                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single-line TextInput handle        | The selected range changed from 6–11 to 6–22. The popup stayed at zero translation with both the baseline and repaired packages.                                                                                                                                                                                                                   |
| Multiline TextInput handle          | The selected range changed from 6–11 to 6–13 on both packages. The baseline moved the popup 48.67 points and marked it swiping. The repaired package kept it stationary and open.                                                                                                                                                                  |
| Contact crossing the popup boundary | With the fixture's Viewport set to accept an outside contact, it received the start at y=320 and end at y=608. The popup started at y=375, stayed stationary and issued no close request. A separate 220-point contact starting inside the popup closed it once with reason `swipe`. The original carry-over dismissal remains open.               |
| Horizontal opening and overshoot    | Both horizontal panels were already open after the first 70-point release, before the first reported 200-point layout. A subsequent 120-point contact produced no second open request. The 245-point overshoot on the previously measured panel opened it while the opening popup transform, backdrop progress and Indent progress stayed at zero. |
| Plain selectable text               | Long-press exposed a native Copy action without a paragraph selection range or handles. The retained Fabric paragraph implements whole-text Copy. The regular-text handle and selection-preservation assertions remain open.                                                                                                                       |

Keyboard-only activation of an outside button, pointerless accessibility activation and stylus delivery remain open. The device runner provides Return for a focused input and its AX-selector press injects a touch. The iPhone simulator gesture commands provide finger contacts.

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
- In **Cross mode**, pan from `(210,320)` down 288 points over 1,000 ms. The viewport receives the outside contact and the popup starts at y=375. Press **Read panel**, then pan from the plain surface at `(303,451)` down 220 points over 950 ms and press **Read** after dismissal.
- With the panel closed, select **Left** or **Right**. Start at `(78,275)` for **Left** and `(308,275)` for **Right**. Pan toward the opening direction by 70 points and then 120 points over 950 ms. For the overshoot check, close the open panel, select **Right** again and pan left by 245 points. **Read panel** logs the peak transform and visual state after each successful open.

```sh
stim logs --grep DRAWER_IOS --json
agent-device close --shutdown --udid "$DRAWER_SIMULATOR_UDID" --session drawer-ios-ownership
stim stop --json
```

Use a dedicated absolute cache directory for `DRAWER_LOCAL_METRO_CACHE` and verify the served Drawer module after swapping tarballs. The first in-place swaps loaded older transforms, so the repaired receipts were collected after isolating the cache and checking the bundle. Preserve the hardware-keyboard preferences. Screen coordinates are iOS points from the retained iPhone 17e fixture.
