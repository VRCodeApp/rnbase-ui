# Pinned native e2e on iOS

## Slider touch replay

This replay drives the three Slider scenarios from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `test/e2e/index.test.ts`. It uses the public native Slider, real Fabric layout, and iOS Simulator touch input delivered by agent-device. The fixture measures the track and both thumbs in window coordinates. The replay checks the supplied touch start and end against the coordinates the app received, the active thumb against the value-change callbacks, and the actual Slider status text against the pinned assertion.

| Upstream declaration      | Initial   | Track-relative input in points                                                   | Baseline           | Candidate         |
| ------------------------- | --------- | -------------------------------------------------------------------------------- | ------------------ | ----------------- |
| overlapping thumbs        | 25 – 30   | drag (25, 10) to (100, 10) on a 100 × 20 track                                   | 100 – 100, thumb 0 | 25 – 100, thumb 1 |
| overlapping thumbs at max | 100 – 100 | drag (100, 10) to (50, 10) on a 100 × 20 track                                   | 50 – 100, thumb 0  | 50 – 100, thumb 0 |
| inset thumbs              | 30        | tap (10, 10), tap (110, 10), then drag (110, 10) to (90, 10) on a 120 × 20 track | 0, 100, 80         | 0, 100, 80        |

Both runs measured 20 × 20 point thumbs. The observed contact coordinates exactly matched the requested coordinates in this capture. The fixture is left to right. The overlapping drag touched both measured thumb bounds on entry. The baseline chose the lower thumb and pushed both values up. The candidate chose the upper thumb and left the lower value at 25. The other cases preserve the lower thumb choice at the maximum and the inset endpoint calculations.

The capture used the retained React Native 0.88.1 Fabric executable `dev.improve.rnbase.fabric21dff9` on an iPhone 17e simulator running iOS 27.2. Every run used the same executable and the same app fixture. The replay verifies the bundled source against the archives for the public entry, SliderControl, SliderThumb, SliderRoot, and SliderValue. See the measured bounds, contact events, commits, and checksums. [Observations](./observations.json)

### Reproduce the Slider capture

Use the baseline `aa77c57de6cbc8cf3440f8eb885753588d9402ab` and candidate `e13b080a24cd430719a9b6654142ea9ff9c37a32` built archives. Each archive directory must contain `rnbase-ui-react-0.1.0.tgz` and `rnbase-ui-utils-0.1.0.tgz`. You also need an allocated iOS simulator, the compatible installed Fabric debug app, and a staged bare React Native app with its dependencies installed. The stage script clones that staging directory and changes only the clone. It does not build or install a new executable.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/upstream-e2e"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-e2e-touch.XXXXXX")"
bash "$fixture/stage.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT"
(cd "$run/app" && stim start --wait 45 --json > "$run/metro.json")
python3 "$fixture/replay.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence"
```

Add `--baseline` for the negative trial. The replay then requires the specific baseline mismatch on the first case and still checks both control scenarios. It saves the full native trace and accessibility snapshot at every checkpoint. Close the named agent-device session and stop the isolated Metro after either outcome.

```sh
AGENT_DEVICE_STATE_DIR="$(jq -r .agentDevice.stateDir "$run/metro.json")" \
  agent-device close --shutdown --platform ios --udid "$SIMULATOR_UDID" \
  --session upstream-e2e-touch
(cd "$run/app" && stim logs --errors && stim stop)
```

The Slider capture covers the three Slider declarations. Browser mouse routing and other native platforms remain outside that replay.

## Field validation replay

The validation replay uses the same packed app staging and retained executable. It opens the two original screens through the native case buttons. Field Control receives ten focused XCTest key events, including five Backspaces. The replay verifies each native key, the ordered TextInput changes, the increasing event counts, the field and host focus, the iOS accessibility focus, and the expected validity flags and visible error after every edit. It also records the software keyboard status.

Select opens and closes once for each of the original choices in order, `one`, `two`, `select` (the null option), `three`, and `four`. Each tap targets the exposed option with the exact label and is correlated with the item's native touch handler and Select's `item-press` callback. The replay checks the resulting trigger label and error visibility. It records focus events and checks that no TextInput retains focus during Select activation.

Run the following in place of the Slider replay after staging the candidate package and starting its Stim Metro.

```sh
python3 "$fixture/validation-replay.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence" --shutdown
(cd "$run/app" && stim logs --errors && stim stop)
```

The iPhone 17e simulator on iOS 27.2 passed both sequences using the packed `e13b080` build. The Field input stayed focused in the native accessibility tree for all ten edits. XCTest delivered the keys to the native first responder while the software keyboard was hidden. Every Select option touch produced one matching `item-press` selection and close. The Select touch path reported no native focus or blur callbacks and no focused TextInput. [Recorded validation observations](./validation-observations.json)

Pass `--case field` or `--case select` to repeat one original from a fresh launch.

The replay checks the fixture and nine public or implementation modules against the packed bytes from the app's reported bundle source map. Native touch and TextInput events cover the visible validation sequence. HTML constraint validation, browser URLs, and browser focus delivery remain browser-specific.

## Menu link navigation replay

The Menu replay uses the pinned PageOne and PageTwo paths and destination text from `test/e2e/index.test.ts`. It drives the packed public Menu on the retained Fabric app with agent-device. It hashes seven native modules, the app fixture and the archive bytes, and records actual touch targets, Linking calls, app-state changes and the destinations.

- Stock links use an absolute loopback HTTP origin with the original paths. Safari requests each path and displays its page text. The screenshots and HTTP access log are independent evidence of the visible destination and requested URL. Tapping the iOS status-bar return brings back the retained app. That control is distinct from browser history Back. When the popup survives the return, the replay records the extra press that closes it before opening it again.
- The custom native Pressable uses the same two paths as the pinned React Router Link. Its fixture-owned router returns to the menu through a delivered Back press. The replay checks both route and page text and requires the system Linking and HTTP logs to stay quiet.
- The keyboard probe requests focus through the actual public trigger ref and attempts Return, Down and Return with agent-device. The trace separately reports native focus and key events, tool delivery errors, and any routing. The renderer's simulated keys stay in its existing suite.
- The relative-href control delivers a real touch and requires zero Linking calls or HTTP requests. This separates unsupported raw relative URLs from the absolute iOS handoff.

The local HTTP origin serves only the fixture. Screenshot text is read offline with macOS Vision since Safari accessibility capture can stall during a handoff. The fallback system-return coordinates are derived from the observed status-bar text on the current screen. Screenshots and full device actions are retained in the run's evidence directory.

On the iPhone 17e simulator running iOS 27.2, both stock touch activations opened the expected Safari pages and the system return restored the native heading. The first return left the popup open. The custom fixture received both touch activations and returned through its own Back control. The Enter trial produced a focus request, with no focused host or native key event observed. Return delivery could not be confirmed, Down typing found no focused TextInput, and the popup stayed closed. These iPhone touch replays retain their platform-specific qualifications. Both original click sequences also have exact Android mouse replays. [Android routing and Back](menu-router-android.md) [Recorded iPhone Menu observations](./menu-navigation-observations.json)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/upstream-e2e"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-e2e-menu.XXXXXX")"
bash "$fixture/stage-menu-navigation.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT"
(cd "$run/app" && STIM_METRO_PORT=8085 STIM_METRO_CACHE="$run/metro-cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
python3 "$fixture/menu-navigation.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence"
```

The stage command accepts an optional fifth argument for the local HTTP port. To rerun one part, pass `--case stock`, `--case custom`, `--case relative`, or `--case keyboard` and a new evidence directory. After capturing evidence, close the named agent-device session and stop that workspace's Stim Metro.

```sh
AGENT_DEVICE_STATE_DIR="$(jq -r .agentDevice.stateDir "$run/metro.json")" \
  agent-device close --shutdown --platform ios --udid "$SIMULATOR_UDID" \
  --session upstream-e2e-menu-navigation
(cd "$run/app" && stim stop)
```

### Android Menu Enter replay

The retained Pixel 6 API 36 emulator ran the same stock fixture against the packed trunk source. Tab established Android input focus on `menu-trigger`. Android's keyboard input route delivered Enter, DPAD Down, and Enter. Agent-device snapshots and native focus callbacks agreed on `menu-trigger → link-one → link-two`. The trigger reported `trigger-press`, the first link reported `ArrowDown`, and the final Enter reached the stock `Linking.openURL` path once. The Enter presses produced their native effects without JavaScript key callbacks or touch events. A separate run held focus on `link-two` with no input and then Shift alone. Both controls left the popup open and made zero destination requests. [Recorded Android Menu observations](./menu-android-enter-observations.json)

Android's HTTP handler requested `/e2e-fixtures/menu/PageTwo` once and displayed “Page two” above a Chrome notification prompt. On the untouched browser profile, Chrome first-run blocked the page. The successful trial used a temporary Android debug target, Chrome's `--disable-fre --disable-background-networking` flags, and a temporary denial of the browser notification permission. Restoring the emulator checkpoint reverted the browser profile and settings without finishing the setup prompt. The fixture uses an absolute loopback URL and preserves the original path and text. Browser-relative navigation, browser Back, and iOS keyboard delivery remain unverified. [Chromium Android command-line switches](https://www.chromium.org/developers/how-tos/run-chromium-with-flags/)

Use an exclusively reserved emulator with its compatible Debug APK already installed. Stage the packed app with the command above, supply a free HTTP port as its fifth argument, and start its own Stim Metro. Capture the existing APK hash, preferences, keyboard and accessibility settings, reverse mappings, and app and browser state before the trial. If Chrome needs temporary test configuration, checkpoint the emulator with the app stopped so its browser profile can be restored too.

```sh
adb -s "$SERIAL" reverse "tcp:$HTTP_PORT" "tcp:$HTTP_PORT"
python3 "$fixture/menu-navigation.py" --app "$run/app" --metro "$run/metro.json" \
  --serial "$SERIAL" --bundle-id com.helloworld --session rnbase-menu-enter-android \
  --evidence "$run/android-evidence"
```

The driver writes action receipts, screenshots, Android focus snapshots, source-map byte checks, and the destination request and HTTP status. It closes its agent-device session. Restore the checkpoint and prior device state, remove the test reverse mapping if it persists, and stop the test Metro. The recorded handoff verified the retained APK, preferences, settings, foreground and stopped test app, released claim, and freed ports before returning the emulator to its original stopped state.
