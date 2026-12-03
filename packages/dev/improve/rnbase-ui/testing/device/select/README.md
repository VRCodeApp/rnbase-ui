# Select device replay on iOS

The fixture runs the workspace-built public Select parts in a Fabric Debug app. It uses the [collection staging script](../collections/stage.sh) to install the local package tarballs and verify Metro's native export resolution.

## Run

Use a reserved iOS simulator, Stim, agent-device, and Python 3. A compatible installed React Native 0.88.1 Fabric Debug host can load the staged `HelloWorld` entry. The [collection setup](../collections/README.md) also shows how to build the staged template if a host is needed.

From the repository root, with the pinned submodule and frozen dependencies installed, run the following. Supply the bundle ID and UUID reserved for this replay.

```sh
vp run build:rn
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/select"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-select.XXXXXX")"
bash "$fixture/../collections/stage.sh" "$run/app" "$fixture/App.jsx.template"

cd "$run/app"
trap 'stim stop' EXIT
stim start --json > "$run/metro.json"
python3 "$fixture/replay.py" run --app "$PWD" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UUID" --bundle-id "$APP_BUNDLE_ID" \
  --session rnbase-select --evidence "$run/evidence" --shutdown
```

The replay closes its agent-device session, and `--shutdown` releases the reserved simulator. Keep the generated logs, screenshots, device identifiers, and Metro data in the temporary directory outside the checkout. Run `python3 replay.py verify /path/to/evidence` to check an existing capture without a simulator.

## What the replay checks

- The relay buttons create ArrowDown events in JavaScript and pass them to the public native trigger and popup handlers. The first event opens at Item 1. Eight more highlight Item 9 and grow the popup while Items 0 and 9 stay visible and the native offset stays at zero. Sixteen more highlight Item 25, with a positive native offset and the item entirely in view. The nonmodal fixture keeps its relay buttons reachable during the replay.
- Agent-device delivers real simulator touch contacts. A pan from the closed trigger leaves the popup closed without selecting an option. A separate tap opens it, two pans in the native viewport scroll to Item 25, and a tap selects that item and closes the popup. The replay checks these actions against the event log and native view snapshots.

The iPhone 17e reference run measured heights of 220, 300, and 400 pt, with a keyboard-relay offset of 380 pt and a touch-scroll offset of 500 pt. The assertions use measured bounds, a two-point tolerance, and the native scroll events. Hardware ArrowDown delivery, OS item focus, and the browser's held-mouse sequences remain unverified.
