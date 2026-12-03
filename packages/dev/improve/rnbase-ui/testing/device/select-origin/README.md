# Select Popup alignment pivot on iPhone

The retained iPhone 17e Fabric app runs the same Select fixture against `f1dfad5d` and `084eb5e5`. After the aligned layouts settle, an agent-device tap applies a fixed `scaleX: 0.5` and `scaleY: 1.5` to each stock `Select.Popup`. The analysis solves for the pivot from the change in the painted green Popup bounds. A cyan marker and the magenta selected `Select.ItemText` box corroborate it. The stationary orange marker checks registration between frames. [Fixture](App.jsx.template) · [Pixel verifier](measure.py) · [Capture receipts](observations.json)

| Fixture                              | Selected text center from popup top | Baseline pivot | Candidate pivot |
| ------------------------------------ | ----------------------------------: | -------------: | --------------: |
| First row aligned                    |                               12.17 |       (56, 36) |        (56, 12) |
| Last row aligned                     |                               60.17 |       (56, 36) |        (56, 60) |
| Zero-height Positioner               |                               20.17 |      (56, 100) |       (56, 100) |
| First row with caller style callback |                               12.17 |       (22, 52) |        (22, 52) |
| Alignment disabled                   |                               12.17 |       (56, 36) |        (56, 36) |

Coordinates are in points from the Popup’s unscaled top-left. The caller callback returns `(22, 52)` for the aligned `side: "none"` state and a different origin otherwise. The no-alignment Popup starts four points below its trigger. Fabric independently measured the native frames and confirmed that the four aligned samples placed their selected text at the trigger value’s center. The measurements concern fixed-scale paint after layout settles. Animation timing and browser CSS custom properties are outside this replay.

For the zero-height case from `SelectPopup.test.tsx` line 1529, a regular in-flow ScrollView shrank to zero on Fabric and produced no readable popup pixels. The replay gives the stock Popup absolute positioning inside the zero-height Positioner. This preserves a measurable 200-point native viewport and 400 points of List content while the Positioner measures zero. The selected text is deliberately above the middle, so the two rendered centers distinguish a centered fallback from a pivot on the selected text. The pinned test’s mocked 720-point browser viewport and CSS bottom inset remain browser-specific.

Both archive pairs were built from their exact source revisions against upstream Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and matched the prior renderer archives byte for byte. The three changed native modules are SelectPopup, SelectPositioner and `useNativeSelectAlignment`. Each capture verifies 8,001 staged regular package files and checks the fixture and 240 native modules against the app-reported Metro source map. Both captures used iOS 27.2 build `24B8117`, React Native 0.88.1 Fabric and the same retained product. The final captures needed targeted `simctl shutdown` after agent-device teardown. The capture script uses the supported close arguments and waits for asynchronous shutdown. Both runs verified the retained product and preference hashes after shutdown and released their device claims and owned Metro ports.

The packed aligned-resizing renderer passed 21 of 21 tests on the candidate and 18 of 21 on the baseline. The baseline failures cover the selected-text origin and both clamp boundaries. The clamp checks used renderer geometry.

## Reproduce

At each revision run `vp install --frozen-lockfile` and `vp run build:rn`. Pack `npm/@rnbase-ui/react` and `npm/@rnbase-ui/utils` with `pnpm pack --ignore-scripts --pack-destination` into separate archive directories. Set `seed` to a compatible RN 0.88.1 staging workspace, `out` to a new temporary directory, and `simulator_udid` to the exclusive, shut-down simulator with the retained app already installed. The script needs Stim, agent-device, and Python with Pillow.

```sh
fixtures="$PWD/packages/dev/improve/rnbase-ui/testing/device"
replay="$fixtures/select-origin"
bash "$fixtures/range-indicators/stage.sh" "$out/baseline/app" "$seed" "$baseline_archives" \
  f1dfad5d13c71fc1a7b452d022cad6a729362cd5
bash "$fixtures/range-indicators/stage.sh" "$out/candidate/app" "$seed" "$candidate_archives" \
  084eb5e5137095ba3fd94dddafcbcb85e3dc728a
for kind in baseline candidate; do
  run="$out/$kind"
  cp "$replay/App.jsx.template" "$run/app/App.jsx"
  (cd "$run/app" && STIM_METRO_CACHE="$run/cache" stim start --reset-cache --wait 45 --json > "$run/metro.json") || exit
  python3 -B "$replay/capture.py" "$run" --udid "$simulator_udid" || exit
done
python3 -B "$replay/measure.py" --record "$out"
```

Run `python3 -B "$replay/measure.py"` to verify the checked-in [baseline before](baseline-unscaled.png), [baseline after](baseline-scaled.png), [candidate before](candidate-unscaled.png), and [candidate after](candidate-scaled.png) frames.
