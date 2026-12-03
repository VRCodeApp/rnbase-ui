# iOS page pans through Menu and Popover trigger cutouts

The four upstream width declarations run at `keepMounted={false}` and `keepMounted={true}`. Each uses a contained trigger, including the runs under the outer detached-trigger labels. The HTML tests read the document’s CSS scroll lock. The native fixture places the same public parts inside an ordinary React Native `ScrollView` and measures its actual offset after a new contact. [MenuRoot 2367 and 2400](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L2367-L2435) · [PopoverRoot 2550 and 2585](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/root/PopoverRoot.test.tsx#L2550-L2620) · [Native fixture](../../native-conformance/menu-popover-ios-page-pan-fixture.tsx)

The retained iPhone 17e simulator ran iOS 27.2 (24B8117) and React Native 0.88.1 Fabric. A real press on the measured 136 × 50 pt trigger opened each popup with `trigger-press`. The viewport measured 390 × 844 pt. Device pans moved a single contact up 105 pt over a requested 700 ms. Every case started with the page at offset 0. [Baseline observations](baseline/observations.json) · [Repaired observations](repaired/observations.json)

| Route on both Menu and Popover                                          | Baseline `f31aacc3`                                                                            | Repair `7109b3d9`                                                                              |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Stock trigger cutout, 380 pt modal, both mount settings                 | Page moved 93.00–93.67 pt and popup stayed open.                                               | Page held at 0 pt and popup stayed open.                                                       |
| Stock trigger cutout, 240 pt modal, both mount settings                 | Page moved 93.00–93.67 pt and popup stayed open.                                               | Page moved 93.00–93.67 pt and popup stayed open.                                               |
| Stationary press through the trigger cutout, either width, kept mounted | Popup closed with `trigger-press` and page held at 0 pt.                                       | Popup closed with `trigger-press` and page held at 0 pt.                                       |
| Outside the popup and cutout, either width                              | Only the host saw the contact bubble. Popup closed with `outside-press` and page held at 0 pt. | Only the host saw the contact bubble. Popup closed with `outside-press` and page held at 0 pt. |
| Inside the popup’s stock scroll view, either width                      | Popup list moved 93.67 pt, page held at 0 pt, and popup stayed open.                           | Popup list moved 93.00–93.67 pt, page held at 0 pt, and popup stayed open.                     |
| Wide nonmodal or closed control                                         | Page moved 93.67 pt through the trigger.                                                       | Page moved 93.00–93.67 pt through the trigger.                                                 |

Both components’ modal trigger contacts reached the trigger, its page, and the host. Outside contacts missed the trigger, page, and popup together and ended in the internal backdrop’s dismissal route. An outside press also dismissed each still-open popup. A subsequent pan moved the page more than 90 pt after each wide modal trigger case. The cutoff applies at the trigger cutout through the existing iOS PortalHost contact guard. Menu limits it to the trigger cutout used by a standalone menu. Popover enables it for `modal={true}` while its trigger owns the open popup. The guard releases on the matching contact end or cancel and when the popup closes or replaces the trigger or positioner.

The stock Fabric suite sends contact start, end and cancel through the RN renderer, checks the page ancestor’s responder marker, and verifies a completed trigger press after cancellation. It runs eight exact upstream Menu titles and twelve Popover titles. Additional runs cover nonmodal triggers and an open nested Popover above each parent. HTML document locking, menu mouse-open document assertions, and native mouse or window scrolling remain outside this iOS touch audit. [Fabric assertions](../../native-conformance/anchored-touch-scroll-lock.native.test.tsx) · [Inventory and Jest results](inventory.json)

## Reproduce

Stage the fixture in a standalone consumer on an available retained iPhone using the [device setup](../select-ios-page-scroll/report.md#reproduce). Use the archives built from each recorded runtime commit. Start the baseline and repair Metro consumers on distinct reserved ports. The recorded sessions used ports 18205 and 18206. Use the session’s Stim agent-device state directory.

```sh
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
evidence="$testing/device/menu-popover-ios-page-pan"
tools="$testing/device/select-ios-page-scroll"
fixture="$testing/native-conformance/menu-popover-ios-page-pan-fixture.tsx"
python3 "$tools/stage.py" "$deps" "$archives" "$run/app" "$fixture"
# Start each staged consumer with Stim and open the retained app as described above.
python3 "$evidence/replay.py" replay "$run" --udid "$udid" \
  --session "$session" --state-dir "$AGENT_DEVICE_STATE_DIR"
(cd "$run/app" && stim logs --source client --grep '^OVERLAY_PAGE_PAN ' --json) > "$run/trace.ndjson"
python3 "$evidence/replay.py" analyze "$run" --repaired
for component in menu popover; do
  python3 "$tools/verify-identity.py" "$run/app" "$archives" "$run/runtime.json" "$fixture" \
    --component "$component" --source-commit "$source_commit"
done
```

Omit `--repaired` for the baseline. The analyzer checks each native gesture’s endpoints, destination scopes, offsets, and dismissal reason. The identity verifier checks the archive contents against the Metro resolutions and source map as well as the pinned upstream declaration. Close the named device session, restore the app preferences and original simulator boot state, and stop both isolated Metro supervisors. [Package and renderer checks](verification.json) · [Restoration](restoration.json)
