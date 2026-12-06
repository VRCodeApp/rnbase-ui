# Android Drawer selection replay

[Cases](cases.json) records device-backed partial coverage for the pinned `DrawerViewport.test.tsx` lines 204 and 2150. The inventory links the recorded Android partial and its package revision in each row’s `deviceFixture`. The ordinary RN renderer now replays the Android touch samples for both rows. They have dedicated partial coverage. The fixture uses stock selectable React Native Text inside a packed public Drawer and repeats both trials in an ordinary native View with matching geometry. [Public fixture](../../native-conformance/drawer-android-text-selection-fixture.tsx)

| Source line | Verified Android result                                                                                                                                                                                                                                                                  | Remaining assertion                                                                                                                                                               |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 204         | A real finger contact reached the Drawer surface. The same 13,653 highlighted pixels survived while down and after release, the panel stayed at y=1319 pixels, and the system Copy action returned `bravo` at offsets 6–11. The matched View retained the identical highlight.           | Browser document Selection range count and the iOS regular-text range.                                                                                                            |
| 2150        | Android's right-handle window owned the finger. The highlight extended across two lines and system Copy returned `bravo charlie delta\necho foxtrot` at offsets 6–38 in both hosts. No Fabric touch reached the Drawer, its panel stayed at y=1319 pixels, and it did not enter swiping. | Browser touch dispatch return and its DOM swiping assertion. The prior iOS stock Text replay exposed whole-paragraph Copy. A draggable iOS regular-text range remains unverified. |

After copying the extended Drawer range, a fresh 177-pixel downward pan from the neutral surface delivered Fabric start, move and end, produced positive backdrop progress, and moved the popup 67.01 React Native points before returning to its open position. The earlier short handle pan that left the initial word selected remains outside the coverage result. [Original capture notes](../../native-conformance/drawer-android-text-selection-evidence.md)

## Verify the retained receipts offline

Use Python 3.10 or later with Pillow. This checks screenshot pixels, the Android foreground touch owner and touchable bounds, real Copy targets and Clipboard protobuf bytes, and the scoped Fabric events and swiping samples from Stim. The mutation tests change the underlying records and assert exact failure sets. Neither command requires a simulator, emulator, Metro or a packed archive.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/drawer-android-selection"
python3 "$fixture/verify.py"
python3 "$fixture/test_verify.py"
```

The retained device capture used package source `d046f53b0be8007400116143d002d8f520a1d554`, Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, and the RN 0.88.1 Fabric debug APK whose SHA-256 was `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae` before and after the capture. The three Drawer runtime modules resolved by that capture have identical bytes in the locally rebuilt and staged `ed61c00f` packages. The full set of 161 native modules resolved in both bundles. Three shared anchor, focus, and overlay modules have different bytes. The capture still belongs to `d046f53b`. [Fixture, bundle and archive identities](retained/identity.json)

A fresh package build from `7c5d1a030cf806c140c0a7c2c934583806b64057` matched the recorded SHA-256 for all 38 resolved Drawer modules, including the public entry, Content, Viewport and the pan hook. Of the 161 recorded modules, 152 matched. Nine shared modules differed, including the Dialog store, popup portal, focus and click handling. This comparison used the rebuilt package files and the retained Metro resolution log. [Module hashes](retained/resolution.ndjson)

The retained screenshots crop the original agent-device PNGs to columns 0–1079 and rows 1250–1799 without rescaling. Input dispatch excerpts retain the active finger owner and its Android window entry from the original `dumpsys input`. The Copy receipts retain the actual toolbar nodes, tap responses, and protobuf replies. The plain View held-touch trial went straight into the handle trial, so its held-touch control uses screenshot comparison. Stim and Metro logs retain the original Fabric events and package resolution entries. The original capture directory on the host was `/tmp/rnbase-drawer-android-text-selection.BlF2nmeS`.

## Capture a new device run

Use the exclusively handed-off, stopped `com.helloworld` retained app on the warm `stim-app` API 36 emulator at 1080 × 2400 and 420 DPI. The seed is an already installed bare RN 0.88.1 Metro consumer with the same registered component. Supply the exact packed archives as `react.tgz` and `utils.tgz` and the full Git SHA that built them. Staging copies dependencies into a new workspace and compares every staged package file to its tarball.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/drawer-android-selection"
replay_dir="$(mktemp -d /tmp/rnbase-drawer-selection.XXXXXXXX)"
python3 "$fixture/replay.py" stage "$seed_app" "$pack_dir" "$replay_dir/app" --source "$source_commit"
(
  cd "$replay_dir/app"
  trap 'stim stop' EXIT
  stim start --json > "$replay_dir/metro.json"
  python3 "$fixture/replay.py" capture "$replay_dir/app" "$replay_dir/metro.json" \
    "$replay_dir/receipts" --serial "$android_serial"
)
python3 "$fixture/verify.py" "$replay_dir/receipts"
```

Agent-device opens the retained APK with `--no-test-ime`, long-presses the word, captures the screen, hits the native Copy toolbar and injects the positive drag. The emulator's authenticated localhost gRPC controller delivers the actual held and handle contacts through Android input dispatch. The handle trial sends eight moves from (455, 1628) to (515, 1805), spaced 150 ms apart, and samples native window ownership before the first move. The script checks the installed APK before launch and after restoring the session, clipboard, app preferences, IME, accessibility, autofill and reverse routes. The existing APK stays installed throughout. This harness was staged and bundled against `ed61c00f` off-device. A new run against that bundle requires a coordinated device slot.
