# Touch-opened Select and native page scrolling on iPhone

The pinned [SelectRoot cases, lines 2344 and 2369](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L2344-L2396) test `isScrollLocked(trigger.ownerDocument)`. They expect a lock at `100vw - 10px` and an unlocked document at `240px`. The stock native Select let an ordinary React Native `ScrollView` move with **both** popup widths on iPhone 17e. Each swipe that reached the page through the trigger cutout started a native drag and moved the page more than 90 points while the popup remained open. [Native offsets and targets](observations.json)

## Device replay

The fixture uses the public `PortalHost` and modal `Select` exports with one item and the default touch positioning. The viewport measured 390 × 844 points. The positioner widths were 380 and 240 points. The fixed 136 × 50-point trigger sat inside a stock `ScrollView` with 36 rows. Controls used the same page geometry with Select closed and with a plain view in place of Select. Each trial remounted the page at offset zero. All swipes were single-contact iOS timed pans of 105 points upward over 700 ms. Touch coordinates and phase, native drag callbacks and `contentOffset.y`, the mounted item frame, and Select's open-change callbacks establish the gesture route and result. [Fixture](../../native-conformance/select-ios-page-scroll-fixture.tsx) · [Agent-device receipts](actions.json) · [Stim events](trace.ndjson)

| Start point                               | Page and closed Select controls | 380-point modal open                                                                     | 240-point modal open                                                                                              |
| ----------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Trigger cutout at `(195,287)`             | Each moved 93.00–93.67 points   | Native page offsets moved from 0 to 93.67 and 93.00 points, with Select still open       | Native page offsets moved from 0 to 93.00 and 93.67 points, with Select still open                                |
| Below both popups at `(340,560)`          | Each moved more than 90 points  | Host received the swipe and Select closed with `outside-press`. Page offset stayed zero. | Host received the swipe and Select closed with `outside-press`. Page offset stayed zero.                          |
| Narrow popup's side gutter at `(366,334)` | Each moved more than 90 points  | Swipe started on the popup. Select stayed open and page offset stayed zero.              | Swipe started outside the item's frame and reached only the host. Select stayed open and page offset stayed zero. |

A separate tap at `(340,560)` closed each still-open popup with `outside-press`. The source renders a native backdrop with a trigger-sized hole. The two zero-offset open swipes below the popup exercised dismissal, and the zero-offset gutter swipes exercised popup or backdrop hit testing. The trigger-route result reproduces the native limit of the full-width case, and also shows page movement with the 240-point popup when the gesture reaches the page. [Wide before](wide-before.png) · [Wide after](wide-after.png) · [Narrow before](narrow-before.png) · [Narrow after](narrow-after.png)

Both pinned rows retain their **browser-only** classification. The native Select positioner omits the document scroll-lock hook, and these native results support no width-dependent page lock assertion. The audit changes only the fixture and evidence. [Published-package and Metro identity](identity.json) · [Test and inventory receipts](verification.json) · [Device and Metro restoration](restoration.json)

A follow-up replay verifies the native gesture repair and the 20 pt cutoff. [Repair report](repair-report.md)

## Reproduce

Use a free iPhone simulator with the retained React Native 0.88.1 Fabric app `dev.improve.rnbase.fabric21dff9`. The staging script takes the `node_modules` directory from a standalone React Native 0.88.1 consumer with React 19.3.1, its Metro config and Babel preset packages, and the React Native CLI. It creates a separate JS-only consumer with the two freshly packed packages. Use Python 3.12 or later. Record the simulator's original boot state, app preferences, and agent-device claim before launching.

From the repository root, set `deps` to that standalone dependency directory, `udid` to the retained iPhone's UDID, and `port` to a free Metro port. This run used `18192`.

```sh
evidence="$PWD/packages/dev/improve/rnbase-ui/testing/device/select-ios-page-scroll"
run=$(mktemp -d)
mkdir "$run/archives"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
python3 "$evidence/stage.py" "$deps" "$run/archives" "$run/app"
(cd "$run/app" && STIM_METRO_PORT="$port" STIM_METRO_CACHE="$run/cache" stim start --json) > "$run/metro.json"
export AGENT_DEVICE_STATE_DIR=$(jq -er '.agentDevice.stateDir' "$run/metro.json")
session=select-ios-page-scroll
agent-device open dev.improve.rnbase.fabric21dff9 --foreground --relaunch \
  --platform ios --udid "$udid" --session "$session" --metro-port "$port"
python3 "$evidence/replay.py" replay "$run" --udid "$udid" \
  --session "$session" --state-dir "$AGENT_DEVICE_STATE_DIR"
(cd "$run/app" && stim logs --source client --grep '^SELECT_PAGE_SCROLL ' --json) > "$run/trace.ndjson"
python3 "$evidence/replay.py" analyze "$run"
python3 "$evidence/verify-identity.py" "$run/app" "$run/archives" "$run/runtime.json"
```

Close the named agent-device session, returning a simulator that began shut down to that state with `agent-device close --shutdown`. Restore the original app preferences and stop Stim from the isolated consumer with `stim stop`. The replay uses the installed app and its Metro connection, with no product installation or new build.
