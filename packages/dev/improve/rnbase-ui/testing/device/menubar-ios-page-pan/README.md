# Touch-opened Menubar page pans on iPhone

The pinned browser declarations at lines 902, 936, and 962 test the HTML document's CSS scroll-lock state. The declarations run under the contained, detached, and multiple-contained labels of the outer table. Each callback renders its own contained File trigger, and the handoff case also renders a contained Edit trigger. The native fixture uses those public parts and measures an ordinary React Native `ScrollView`. It adds a blank segment within the bar and a stock scroll view within each popup. [Pinned Menubar tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menubar/Menubar.test.tsx#L902-L1011) · [Device fixture](../../native-conformance/menubar-ios-page-pan-fixture.tsx)

The retained iPhone 17e ran iOS 27.2 (24B8117), with React Native 0.88.1 Fabric and a 390 × 844 pt viewport. File opened with a measured 380 or 240 pt popup. Edit opened at 240 pt. Each route remounted the page at offset zero, and the baseline and candidate used the same single-contact points and requested 105 pt upward pan over 700 ms. The replay measured both stock scroll offsets and popup frames, using Fabric measurements on open and the device accessibility frame before and after the pan. Contacts started at the center of the blank segment or trigger, or 30 pt above the bottom of the popup. [Replay](replay.py)

| Route, with both values of `keepMounted`                              | Parent `58c391ed`                                                          | Candidate `7c3d07cb`                                                                  |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 380 pt modal File, pan on blank space, File, or inactive Edit         | The page dragged 93.00–93.67 pt in all six cases. File stayed open.        | The page stayed at 0 pt with no native drag start in all six cases. File stayed open. |
| 240 pt modal File or 380 pt nonmodal File, pan on blank space or File | The page moved about 93 pt.                                                | The page moved about 93 pt.                                                           |
| Tap Edit while modal File is open, then pan on blank space or Edit    | File closed and Edit opened. The page moved about 93 pt after the handoff. | File closed and Edit opened. The page moved about 93 pt after the handoff.            |
| Pan inside the open File or Edit popup list                           | The list moved about 93 pt and the page held at 0 pt.                      | The list moved about 93 pt and the page held at 0 pt.                                 |

The wide File frame opened at `(5, 336, 380, 194)` pt. After a pan through the bar it rose by the page offset on the parent and held at the opening frame on the candidate. A stationary Edit press opened the 240 pt popup with `trigger-press` and closed File with `sibling-open`. The File popup disappeared from the device snapshot in both mount settings. Stationary presses on both triggers also closed their open menus after list scrolling. [Parent observations](baseline/observations.json) · [Candidate observations](candidate/observations.json) · [26 paired routes](comparison.json)

Each Metro consumer used a separate cache and the dependencies from the same standalone seed. The device reported its assigned Metro URL and Fabric runtime. All staged files matched their archives, and every package source in the live iOS source map matched the archived native module bytes. The original app preferences, executable, and Info.plist had identical SHA-256 digests after returning the simulator to shutdown. Both ports and the device claim were released. [Parent runtime identity](baseline/identity.json) · [Candidate runtime identity](candidate/identity.json) · [Verification](verification.json) · [Restoration](restoration.json)

The published standalone Menu and Popover fixture already tested the trigger-sized cutouts on this same simulator. Its repaired runtime held the page at offset zero for wide modal triggers and let narrow, nonmodal, and popup-list routes scroll. The published standalone Menu guard limits its scope to the standalone trigger cutout. This comparison uses the Menubar’s whole-bar cutout and the exact parent of the Menubar change. [Shared Menu and Popover report](../menu-popover-ios-page-pan/README.md)

Browser HTML document locking, detached triggers, multiple triggers for one Menu root, other operating systems, and native mouse or keyboard routes are outside this device replay.

## Reproduce

Build each exact source checkout separately. The candidate is `7c3d07cb58287acd0af432662d56c613f8ef3efc` and its parent is `58c391edd5046127d79a31e9a037494a6146ae96`. Both use Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Use an available retained iOS app on a simulator and the standalone consumer dependencies from the requested seed. Record device availability, boot state, installed product hashes, and app preferences before opening. [Retained device setup](../select-ios-page-scroll/report.md#reproduce)

```sh
# From each exact checkout, after initializing the pinned upstream submodule.
mkdir -p "$run/archives"
vp install --frozen-lockfile
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"

# With testing set to the evidence checkout's packages/dev/improve/rnbase-ui/testing.
evidence="$testing/device/menubar-ios-page-pan"
fixture="$testing/native-conformance/menubar-ios-page-pan-fixture.tsx"
python3 "$testing/device/select-ios-page-scroll/stage.py" \
  /tmp/rnbase-select-device.FMPrNk/app/node_modules "$run/archives" "$run/app" "$fixture"
(cd "$run/app" && STIM_METRO_PORT="$port" STIM_METRO_CACHE="$run/cache" stim start --json) > "$run/metro.json"
export AGENT_DEVICE_STATE_DIR=$(jq -er '.agentDevice.stateDir' "$run/metro.json")
agent-device open dev.improve.rnbase.fabric21dff9 --foreground --relaunch \
  --platform ios --udid "$udid" --session "$session" --metro-port "$port" --json > "$run/open.json"
agent-device wait text 'Wide keep=false closed page=0.00 file=0.00 edit=0.00' 20000 \
  --platform ios --udid "$udid" --session "$session"
cp "$HOME/Library/Developer/CoreSimulator/Devices/$udid/data/Library/Preferences/dev.improve.rnbase.fabric21dff9.plist" \
  "$run/active.plist"
python3 "$evidence/replay.py" replay "$run" --udid "$udid" --session "$session" \
  --state-dir "$AGENT_DEVICE_STATE_DIR"
(cd "$run/app" && stim logs --source client --grep '^MENUBAR_PAGE_PAN ' --json) > "$run/trace.ndjson"
python3 "$evidence/verify-runtime.py" "$run" "$source_checkout"
python3 "$evidence/replay.py" analyze "$run"
```

Use `--assert-behavior` for the candidate analysis to enforce the expected behavior. Run `replay.py compare` from the evidence checkout with the directory that contains the `baseline` and `candidate` outputs. The runtime verifier compares every staged regular file to the archive, matches all @rnbase-ui modules in the exact device bundle's source map to those staged files, and checks the active device Metro defaults against the bundle URL. Close each owned agent-device session, restore the original app preferences and simulator power state, and stop both Stim servers.
