# Native touch ownership for wide modal Select on iPhone

The pinned Select tests check the browser document's scroll lock after a touch open. The width comparison uses the positioner's untransformed width and includes a total horizontal gutter of up to 20 CSS px. A 380-wide positioner qualifies on a 390-wide viewport. Both browser assertions read `isScrollLocked(trigger.ownerDocument)`. The [native renderer replay](../../native-conformance/select-touch-scroll-lock.native.test.tsx) covers the corresponding wide and narrow iOS responder behavior. The inventory completes both on this measured page offset and the Android one, not on document scroll-lock styles. [SelectRoot tests at lines 2344 and 2369](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L2344-L2396) · [Width comparison](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/useAnchoredPopupScrollLock.ts)

On iOS Fabric, a qualifying touch-opened modal Select holds the stock scroll views that contain its trigger for the duration of a trigger contact. The portal backdrop receives contacts outside the cutout, and the cutout sends touches to the actual trigger. React Native's iOS Fabric ScrollView consults a native responder marker on its ancestors before taking over a pan. The package sets that marker on a portal-owned native ancestor and releases it on touch end, cancellation, close, or trigger removal. The trigger uses its own press handlers to activate. The implementation requires the Fabric responder API and a containing scroll view below an owning PortalHost underlay or portal entry.

The device scope is the retained iPhone 17e simulator on iOS 27.2 with React Native 0.88.1 Fabric. The viewport measured 390 × 844 pt. The page used a stock React Native ScrollView, a 136 × 50 pt trigger and the public PortalHost and Select exports. Agent-device ran the same calibrated 105 pt upward pan over 700 ms in the baseline and repair, and Stim captured the native scroll offsets and overlay transitions. [Baseline](report.md) · [Exact fixture](../../native-conformance/select-ios-page-scroll-fixture.tsx) · [Nested and list fixture](../../native-conformance/select-ios-page-scroll-ownership-fixture.tsx)

## Stock ScrollView results

All trials started at page offset 0. The baseline and repaired tests each used the same 17 routes and open-state controls. [Baseline replay observations](repair/baseline-observations.json) · [Repaired observations](repair/trigger-observations.json) · [Agent-device actions](repair/trigger-actions.json) · [Stim trace](repair/trigger-trace.ndjson)

| Gesture start                               | Baseline page offset and popup state | Repaired page offset and popup state |
| ------------------------------------------- | ------------------------------------ | ------------------------------------ |
| Trigger cutout, 380 pt popup                | 93.00 and 93.67 pt, open             | 0 pt twice, open                     |
| Trigger cutout, 240 pt popup                | 93.67 pt twice, open                 | 93.00 and 93.67 pt, open             |
| Trigger cutout, plain page or closed Select | 93.00–93.67 pt, closed               | 93.00–93.67 pt, closed               |
| Underlay below either open popup            | 0 pt, closed by `outside-press`      | 0 pt, closed by `outside-press`      |
| At the narrow popup's side gutter           | 0 pt, open with both widths          | 0 pt, open with both widths          |

The wide and narrow gutter pans reached the popup and backdrop respectively. Closed and plain-page controls at that coordinate and below the popups advanced by 93.00–93.67 pt. After the second wide trigger pan, a tap at the same trigger coordinates closed the popup with `trigger-press` and the page remained at 0. Separate taps on the backdrop closed the open wide and narrow popups with `outside-press`. [Wide after](repair/wide-after.png) · [Narrow after](repair/narrow-after.png)

## Width, list and nested controls

| Control                                                  | Native offsets and open state                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 370 pt modal popup, 20 pt total gutter                   | Trigger pan held the page at 0 pt and Select stayed open.                                                                                                                                                                                                                                                   |
| 369 pt modal popup, 21 pt total gutter                   | Trigger pan advanced the page to 93.67 pt and Select stayed open.                                                                                                                                                                                                                                           |
| 380 pt nonmodal popup                                    | Trigger pan advanced the page to 93.67 pt and Select stayed open. An outside tap then closed it.                                                                                                                                                                                                            |
| Pan inside the 380 pt popup's Select.List                | The list advanced to 93.67 pt, the page stayed at 0 pt and Select stayed open. A subsequent trigger tap invoked its public click callback and closed Select. The next pan through the closed trigger advanced the page to 93.00 pt.                                                                         |
| Wide modal Select inside a stock ScrollView in a Popover | The trigger pan held both the containing ScrollView and page at 0 pt while both popups stayed open. The trigger tap invoked its public click callback and closed only Select. The next pan advanced the Popover's ScrollView to 93.00 pt while the page stayed at 0 pt. An outside tap then closed Popover. |

[Ownership observations](repair/ownership-observations.json) · [Agent-device actions](repair/ownership-actions.json) · [Stim trace](repair/ownership-trace.ndjson)

## Package identity and cleanup

The installed React and utils packages matched all 7,525 and 476 archive files respectively. The identity checks also compared Metro's source-map contents with the installed native files and verified both fixtures byte for byte. [Baseline identity](repair/baseline-identity.json) · [Repaired stock fixture identity](repair/trigger-identity.json) · [Ownership fixture identity](repair/ownership-identity.json)

The iPhone simulator returned to Shutdown. The installed executable, Info.plist and app preferences matched their recorded pre-run hashes. The agent-device claim cleared, and Stim released all six Metro ports used in the task. [Restoration receipt](repair/restoration.json) · [Test receipts](repair/verification.json)

## Replay

Stage the stock fixture and the ownership fixture in separate Metro consumers with the two freshly packed packages. Use the retained-device setup from the [baseline replay](report.md#reproduce). The staging and identity tools accept the ownership fixture path as their last argument. Record the original boot state, claim, preferences and installed app hashes before launching.

```sh
evidence="$PWD/packages/dev/improve/rnbase-ui/testing/device/select-ios-page-scroll"
ownership="$evidence/../../native-conformance/select-ios-page-scroll-ownership-fixture.tsx"
python3 "$evidence/stage.py" "$deps" "$archives" "$ownership_run/app" "$ownership"

# After opening the retained app against the stock fixture's Stim server.
python3 "$evidence/replay.py" replay "$trigger_run" --udid "$udid" \
  --session "$trigger_session" --state-dir "$trigger_state" --expect-wide-lock
(cd "$trigger_run/app" && stim logs --source client --grep '^SELECT_PAGE_SCROLL ' --json) > "$trigger_run/trace.ndjson"
python3 "$evidence/replay.py" analyze "$trigger_run" --expect-wide-lock
python3 "$evidence/verify-identity.py" "$trigger_run/app" "$archives" "$trigger_run/runtime.json"

# After opening the retained app against the ownership fixture's Stim server.
python3 -B "$evidence/ownership-replay.py" replay "$ownership_run" --udid "$udid" \
  --session "$ownership_session" --state-dir "$ownership_state"
(cd "$ownership_run/app" && stim logs --source client --grep '^SELECT_PAGE_SCROLL ' --json) > "$ownership_run/trace.ndjson"
python3 -B "$evidence/ownership-replay.py" analyze "$ownership_run"
python3 "$evidence/verify-identity.py" "$ownership_run/app" "$archives" "$ownership_run/runtime.json" "$ownership"
```

Close the named agent-device session, return the simulator to its original boot state, restore the app plist and stop each isolated Stim project. The iPhone executable remains the installed retained binary through both replays.
