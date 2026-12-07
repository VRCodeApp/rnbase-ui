# Collection device replay

The fixture uses the native exports of the workspace-built public packages. It stages a bare React Native 0.88.1 app from the public template and installs local tarballs of `@rnbase-ui/react` and `@rnbase-ui/utils`. Metro checks the native resolution of both packages. The replay saves the source revision, package hashes, resolved imports, agent-device actions, accessibility snapshots, and the app's event log.

The installed Android and iOS replays also read the default list’s Fabric scroll metrics directly and test iPhone HID Down delivery. [Measured offsets and controls](scroll-metrics.md)

## Stage the app

Install Stim, agent-device, Python 3, and jq. From the repository root, initialize the pinned Base UI submodule and build the packages before staging the app.

```sh
git submodule update --init
vp install --frozen-lockfile
vp run build:rn

fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/collections"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-collections.XXXXXX")"
bash "$fixture/stage.sh" "$run/app"
cd "$run/app"
```

## Android

Use an Android SDK with an emulator image and adb. Stim installs a Debug app on its owned emulator and autolinks the hardware keyboard scope from the packed React package.

```sh
stim start --json > "$run/metro.json"
stim android --variant debug --json > "$run/android.json"
python3 "$fixture/replay.py" --app "$PWD" --metro "$run/metro.json" \
  --serial "$(jq -er .serial "$run/android.json")" \
  --bundle-id "$(jq -er .bundleId "$run/android.json")" \
  --session rnbase-collections-android --evidence "$run/android-evidence"
stim logs --errors
stim stop
```

Agent-device taps the real views and reads Android accessibility and input focus. The replay types `item` and sends Down and Tab through `adb shell input keyboard keyevent`. These are Android keyboard events on the emulator. The replay checks the editor's native tag, the shared callback payload, and the physical ScrollView offsets for each Down press. Starting with the editor focused and the popup open, the replay follows Android's Tab order until the stock chip View receives focus and dismisses the popup with one native `focus-out` event. The Android chip fixture gives that View a public `tabIndex={0}` to make it a sequential keyboard target.

## iOS

Use macOS with Xcode, an iOS simulator runtime, and CocoaPods.

```sh
stim start --json > "$run/metro.json"
stim ios --scheme HelloWorld --json > "$run/ios.json"
python3 "$fixture/replay.py" --app "$PWD" --metro "$run/metro.json" \
  --udid "$(jq -er .udid "$run/ios.json")" \
  --bundle-id "$(jq -er .bundleId "$run/ios.json")" \
  --session rnbase-collections --evidence "$run/evidence"
stim logs --errors
stim stop
```

Run `stim stop` from the staged app after a failed replay as well. The Python replay closes its own agent-device session. With an already installed, compatible Fabric Debug app that loads the `HelloWorld` entry, supply its bundle ID and simulator UUID or emulator serial to `replay.py`. Use `--shutdown` for a borrowed simulator reserved for this replay.

## iOS checks

The upstream paths below refer to the pinned Base UI checkout under `packages/react`. The [renderer cases](../../native-conformance/README.md) still run in the Jest conformance gate.

Agent-device presses touch the native views. Its `type` command uses system text entry on the focused editor, which produces the observed native text callbacks. The fixture's Down button creates a JavaScript event. The scroll setup and chip focus buttons call native refs, and the replay measures their effects through native callbacks and accessibility snapshots.

| Upstream declaration                                   | Device assertion and input source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/autocomplete/root/AutocompleteRoot.test.tsx:1736` | An agent-device tap focuses the real input and opens 50 options. A fixture button uses real ScrollView refs to set the inner offset to 40 pt and the outer offset to 36 pt, confirmed by native scroll events. Agent-device text entry delivers a native keypress and change for `b`. The value callback receives the same change event before the inner offset resets to 0. The outer offset stays at 36, `beta-0` is visible, `alpha-0` is absent, and the focused list still has 25 rows.                                                                                                                                                                 |
| `src/autocomplete/root/AutocompleteRoot.test.tsx:1775` | Agent-device enters `item` into a focused `mode="both"` editor with 50 matching rows. Twenty taps on a fixture button dispatch ArrowDown through the mounted editor's composed `onKeyPress` handler. Each callback precedes its matching highlight and shares the same event payload. The native list progresses from 20 to 380 pt in 24 pt steps, the outer offset stays at 36, and the focused editor displays `item-19` while the typed query remains `item`. The test covers the physical scroll effect after handler delivery. The packaged UIKit responder delivered twenty simulator Down presses to the same editor and scrolled the list to 380 pt. |
| `src/combobox/chip/ComboboxChip.test.tsx:243`          | With two selected chips and the popup open, the stock chip's ref focus request leaves the editor focused and the popup open on iOS 27.2 with React Native 0.88.1 Fabric. The same public chip rendered with a native TextInput receives actual focus from its ref. The editor blurs, the chip focuses, and the popup closes and unmounts. Exactly one `focus-out` callback receives the chip's own native focus event. The stock View's ability to take OS focus remains the platform residual.                                                                                                                                                              |
