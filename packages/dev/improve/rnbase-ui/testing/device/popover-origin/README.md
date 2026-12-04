# Popover Positioner origin on iPhone

A subsequent replay measures all 19 pinned placements plus a clamped horizontal arrow and a caller override. It reproduces and verifies the scaled-arrow measurement repair across three builds. [All placements and screenshots](placements/README.md)

On the iPhone 17e simulator running iOS 27.2, the retained React Native 0.88.1 Fabric app rendered the candidate with local RTL placement, two pivots outside the Positioner, and the caller’s explicit pivot. The app stayed globally LTR. The fixture imports the public `Popover` and `DirectionProvider` exports and places an unscaled control next to each scaled sample. [Baseline screenshot](baseline.png) · [Candidate screenshot](candidate.png) · [Capture receipts](observations.json)

| Case                                      | Baseline placement | Candidate placement | Baseline painted pivot | Candidate painted pivot |
| ----------------------------------------- | ------------------ | ------------------- | ---------------------- | ----------------------- |
| Bottom start, local `dir="rtl"`           | (0, 36)            | (20, 36)            | (26, 12)               | (52, 0)                 |
| Bottom start, local `style.direction`     | (0, 36)            | (20, 36)            | (26, 12)               | (52, 0)                 |
| Left end, 7-point gap                     | (−59, 12)          | (−59, 12)           | (26, 12)               | (58.67, 24)             |
| Bottom start, 7-point gap                 | (0, 43)            | (0, 43)             | (26, 12)               | (0, −6.67)              |
| Bottom start, caller state-style callback | (0, 36)            | (0, 36)             | (12.67, 10)            | (12.67, 10)             |

Placement is the top-left of the unscaled popup relative to its 72 × 36-point anchor. The popup is 52 × 24 points. The scaled Positioner applies `scaleX: 0.5` and `scaleY: 1.5`. The verifier reads solid-color bounds at 3 pixels per point. It subtracts the anchor separation and uses the change in position of the green popup and two asymmetrically placed markers to solve for the pivot independently on each axis. The table uses the popup sample. The marker samples corroborate it within 0.34 points. The gap cases target `(59, 24)` and `(0, −7)`. The state callback supplies `(13, 10)` for the resolved bottom-start placement, where the candidate’s automatic pivot would be `(0, 0)`.

The baseline is `6830ce594c213c06588d8b523a8229a401f5b680` and the candidate is `6ef77231ddb88d0cc3d04129e63428b2ea5b8153`. Independent rebuilds and packs reproduced both pairs of archive digests. A source map requested for each app-reported bundle URL matched the staged fixture and all 164 bundled package modules byte for byte against the archives. Both captures used the same executable. App preferences were restored byte for byte after each run, the simulator returned to Shutdown without a device claim, and both isolated Metro ports were released.

The focused renderer run passed 146 tests across Popover origin, Popover positioning, shared Positioner, and anchor positioning at the candidate. The baseline origin suite failed 25 of 26 tests and passed the caller override. See the [renderer report](../../native-conformance/popover-transform-origin.md) for the upstream case mappings.

## Reproduce

At each source revision, run `vp run build:rn`, then run `pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$archives"` and the same command with `npm/@rnbase-ui/react`. Use a separate archive directory for each revision. Supply a compatible RN 0.88.1 staging seed and an exclusively available iPhone 17e simulator in Shutdown with the retained Fabric app installed. The replay uses Stim, agent-device, and Python with Pillow.

```sh
fixtures="$PWD/packages/dev/improve/rnbase-ui/testing/device"
replay="$fixtures/popover-origin"
bash "$fixtures/range-indicators/stage.sh" "$out/baseline/app" "$seed" "$baseline_archives" \
  6830ce594c213c06588d8b523a8229a401f5b680
bash "$fixtures/range-indicators/stage.sh" "$out/candidate/app" "$seed" "$candidate_archives" \
  6ef77231ddb88d0cc3d04129e63428b2ea5b8153
for kind in baseline candidate; do
  run="$out/$kind"
  cp "$replay/App.jsx.template" "$run/app/App.jsx"
  (cd "$run/app" && STIM_METRO_CACHE="$run/cache" stim start --reset-cache --wait 45 --json > "$run/metro.json")
  python3 -B "$replay/capture.py" "$run" --udid "$simulator_udid" || break
done
python3 -B "$replay/measure.py" "$out" --out "$out/observations.json"
```

Run `python3 -B "$replay/measure.py"` to recompute the checked-in observations directly from the screenshots.
