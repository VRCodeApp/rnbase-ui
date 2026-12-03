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

The iPhone 17e reference run measured heights of 220, 300, and 400 pt, with a keyboard-relay offset of 380 pt and a touch-scroll offset of 500 pt. The assertions use measured bounds, a two-point tolerance, and the native scroll events. This replay leaves physical ArrowDown delivery to Select, OS item focus, and the browser's held-mouse sequences open.

## Select partials on iPhone Fabric

The [recorded observations](./observations-partials-ios.json) came from the public native packages archived at `051116d9df171739f1a1633c1514d505bb8eeb93`. The replay measured an iPhone 17e simulator on iOS 27.2 using the installed React Native 0.88.1 Fabric Debug executable. The JSON includes both tarball hashes and the app fixture hash.

| Pinned upstream declaration                 | iOS observation and remaining coverage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/select/popup/SelectPopup.test.tsx:410` | The 120 pt trigger value and 141 pt selected label both end at x=248 pt in RTL. The positioner reports side `none`. The LTR control aligns their left edges at x=112 pt. The native fixture applies the original logical padding amounts to physical edges. Browser CSS logical padding remains browser-specific.                                                                                                                                                                                                                                                                                                |
| `src/select/root/SelectRoot.test.tsx:2450`  | Both original StrictMode settings opened and closed on actual trigger taps in the modal fixture, which mirrors accepted open requests in React state. The 50 pt ScrollView emitted offset 20 with 100 pt content. The close reports `trigger-press` and retains the list through the next-frame `actionsRef.unmount()`. Touch opening hides hover-only arrows. Controlled opening shows both arrows at that same native offset and a real trigger tap clears both before imperative unmount under both StrictMode settings. The nonmodal runs corroborate both paths. Physical mouse opening remains unverified. |
| `src/select/root/SelectRoot.test.tsx:7358`  | Simulator HID moved the focused multiline editor caret from 0 to 6. A public trigger focus request left the editor focused, and the next HID Down moved its caret to 13. The Select trigger received no key, the popup stayed closed, and no OS item focus was reported. JavaScript relay controls on the same packed app again measured Items 1, 9, and 25 and popup heights of 220, 300, and 400 pt. The final native scroll offset was 380 pt. The fixture replay proves layout after key delivery. Stock iOS host focus and hardware delivery to Select remain open.                                         |

Run the partials using the same staged fixture, Stim Metro, reserved UUID and installed app as above. The `--hid` flag uses `idb` only to send the simulator's USB Down Arrow usage. Agent-device drives the UI and reads accessibility focus.

```sh
python3 "$fixture/partials.py" --app "$PWD" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UUID" --bundle-id "$APP_BUNDLE_ID" \
  --session rnbase-select-partials --evidence "$run/partials" --hid --shutdown
python3 "$fixture/verify_partials.py" "$run/partials"
```

With Xcode 27.2, the older IDB companion searched for SimulatorKit under `Developer/Library/PrivateFrameworks`. The working capture launched a separate companion with a temporary Developer directory that linked the moved framework. This kept the installed Xcode and existing companion untouched. Use `--hid-socket "$run/select-hid.sock" --idb-python "$IDB_PYTHON"` in place of `--hid` for that setup. `IDB_PYTHON` identifies the interpreter containing the installed `idb` client package.

```sh
developer="$(xcode-select -p)"
contents="$(dirname "$developer")"
isolated="$run/idb-xcode/Contents/Developer"
mkdir -p "$isolated/Library/PrivateFrameworks"
ln -s "$contents/Info.plist" "$isolated/../Info.plist"
ln -s "$developer/usr" "$isolated/usr"
ln -s "$contents/SharedFrameworks/SimulatorKit.framework" "$isolated/Library/PrivateFrameworks/SimulatorKit.framework"
DEVELOPER_DIR="$isolated" idb_companion --udid "$SIMULATOR_UUID" --only simulator \
  --grpc-domain-sock "$run/select-hid.sock" > "$run/select-hid.log" 2>&1 &
select_hid_pid=$!
trap 'kill "$select_hid_pid" 2>/dev/null || true; stim stop' EXIT
```
