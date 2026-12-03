# Touch-opened Combobox page pans on iPhone

The pinned ComboboxRoot cases at lines 5195 and 5224 assert HTML document scroll locking for touch-opened modal popups at `calc(100vw - 10px)` and `240px`. The [stock Fabric renderer replay](../../native-conformance/combobox-touch-scroll-lock.native.test.tsx) covers both native width cases. The pinned document assertions remain in the browser residuals. This device replay measures a React Native `ScrollView` through the backdrop opening for the real external editor. [ComboboxRoot.test.tsx](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L5195-L5255) · [Inventory at device capture](inventory.json)

The fixture uses the public Combobox and PortalHost exports on the retained iPhone 17e simulator, iOS 27.2 (24B8117), React Native 0.88.1 Fabric. The viewport measured 390 × 844 pt. A touch on the measured trigger opened a one-item popup at a measured width of 380 or 240 pt, and `onOpenChange` reported `trigger-press`. Agent-device applied the same single-contact 105 pt upward pan over 700 ms at both widths. A separate stock `ScrollView` rendered as `Combobox.List` with twenty items measured scrolling inside the popup. [Fixture](../../native-conformance/combobox-ios-page-pan-fixture.tsx) · [Replay and assertions](replay.py)

## Native scroll ownership

All primary pans started at page offset 0. The exact same editor contact reached both the editor and its containing page in every width trial. The closed control used the same layout with `openOnInputClick={false}`.

| Native route                                                     | Baseline                                                                                | Repaired                                                                                |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Editor cutout, 380 pt modal                                      | Page moved 93.67 pt in both trials. Popup stayed open.                                  | Page held at 0 pt in both trials. Popup stayed open and the editor stayed focused.      |
| Editor cutout, 240 pt modal                                      | Page moved 93.67 pt in both trials. Popup stayed open.                                  | Page moved 93.67 pt in both trials. Popup stayed open.                                  |
| Editor, 380 pt nonmodal                                          | Page moved 93.67 pt. Popup stayed open.                                                 | Page moved 93.67 pt. Popup stayed open.                                                 |
| Editor, trigger and below-popup coordinates with Combobox closed | Page moved 93.00–93.67 pt and Combobox stayed closed.                                   | Page moved 93.00–93.67 pt and Combobox stayed closed.                                   |
| Trigger or below-popup coordinates with either modal width open  | Backdrop took the contact and closed the popup with `outside-press`. Page held at 0 pt. | Backdrop took the contact and closed the popup with `outside-press`. Page held at 0 pt. |
| Popup list at 380 and 240 pt                                     | Both lists moved more than 90 pt, with page at 0 and popup open.                        | Both lists moved more than 90 pt, with page at 0 and popup open.                        |

At both widths the outside tap closed the open popup with `outside-press`. After each repaired wide editor pan and dismissal, a second pan moved the same page 93.67 pt. At both widths the real editor accepted a tap and typed `A` with the popup open. [Baseline observations](baseline/observations.json) · [Repaired observations](fixed/observations.json) · [Baseline wide screenshot](baseline/wide-after.png) · [Repaired wide screenshot](fixed/wide-after.png)

The shared PortalHost hook uses the top native overlay owner, the touch open method and the positioner's measured width, allowing up to 20 pt of total gutter. The active cutout follows Combobox's backdrop precedence of input group, editor and trigger. On a qualifying iOS Fabric touch the hook holds the enclosing stock scroll view through the existing PortalHost responder marker. The marker releases on the matching end or cancel, or when the hook's owner, active cutout, positioner or enabled state changes. Popup descendants stay outside the hold, so the list can scroll. Both modal widths still intercept touches at the backdrop outside the cutout.

The repaired archive also replayed Select's width threshold, list scroll, trigger press, and nested Popover ownership checks. [Select ownership observations](select/observations.json) · [Package and renderer checks](verification.json)

## Reproduce

Stage and connect an isolated consumer using the [retained-device setup](../select-ios-page-scroll/report.md#reproduce) and the Combobox fixture above. Use separate consumer directories for the baseline and repaired React and utils packs. Record the simulator boot state, the device claim, and installed app and preference hashes before opening. Run the replay against the session's Stim Metro server.

```sh
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
fixture="$testing/native-conformance/combobox-ios-page-pan-fixture.tsx"
evidence="$testing/device/combobox-ios-page-pan"
tools="$testing/device/select-ios-page-scroll"
python3 "$tools/stage.py" "$deps" "$archives" "$run/app" "$fixture"

# Start Stim and open the retained iOS app as in the linked setup.
python3 -B "$evidence/replay.py" replay "$run" --udid "$udid" \
  --session "$session" --state-dir "$AGENT_DEVICE_STATE_DIR"
(cd "$run/app" && stim logs --source client --grep '^COMBOBOX_PAGE_PAN ' --json) > "$run/trace.ndjson"
python3 -B "$evidence/replay.py" analyze "$run" --fixed
python3 "$tools/verify-identity.py" "$run/app" "$archives" "$run/runtime.json" "$fixture" \
  --component combobox --source-commit "$source_commit"
```

Omit `--fixed` for the baseline. The analyzer checks the native touch endpoints, duration, touch destinations, scroll drag callbacks, offsets and open state. The identity check compares every extracted package file with its archive, verifies Metro's native export resolutions and source-map contents, and hashes the fixture and pinned upstream declarations. Close the named agent-device session and stop each isolated Stim workspace when finished. [Baseline identity](baseline/identity.json) · [Repair identity](fixed/identity.json) · [Restoration](restoration.json)
