# Pinned Slider e2e on iOS

This replay drives the three Slider scenarios from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `test/e2e/index.test.ts`. It uses the public native Slider, real Fabric layout, and iOS Simulator touch input delivered by agent-device. The fixture measures the track and both thumbs in window coordinates. The replay checks the supplied touch start and end against the coordinates the app received, the active thumb against the value-change callbacks, and the actual Slider status text against the pinned assertion.

| Upstream declaration      | Initial   | Track-relative input in points                                                   | Baseline           | Candidate         |
| ------------------------- | --------- | -------------------------------------------------------------------------------- | ------------------ | ----------------- |
| overlapping thumbs        | 25 – 30   | drag (25, 10) to (100, 10) on a 100 × 20 track                                   | 100 – 100, thumb 0 | 25 – 100, thumb 1 |
| overlapping thumbs at max | 100 – 100 | drag (100, 10) to (50, 10) on a 100 × 20 track                                   | 50 – 100, thumb 0  | 50 – 100, thumb 0 |
| inset thumbs              | 30        | tap (10, 10), tap (110, 10), then drag (110, 10) to (90, 10) on a 120 × 20 track | 0, 100, 80         | 0, 100, 80        |

Both runs measured 20 × 20 point thumbs. The observed contact coordinates exactly matched the requested coordinates in this capture. The fixture is left to right. The overlapping drag touched both measured thumb bounds on entry. The baseline chose the lower thumb and pushed both values up. The candidate chose the upper thumb and left the lower value at 25. The other cases preserve the lower thumb choice at the maximum and the inset endpoint calculations.

The capture used the retained React Native 0.88.1 Fabric executable `dev.improve.rnbase.fabric21dff9` on an iPhone 17e simulator running iOS 27.2. Every run used the same executable and the same app fixture. The replay verifies the bundled source against the archives for the public entry, SliderControl, SliderThumb, SliderRoot, and SliderValue. See the measured bounds, contact events, commits, and checksums. [Observations](./observations.json)

## Reproduce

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

The exact-run device ledger covers the three Slider declarations. The Field and Select screens in the fixture were available for follow-up but did not run in this capture. Browser mouse routing and other native platforms remain outside this replay.
