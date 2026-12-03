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
