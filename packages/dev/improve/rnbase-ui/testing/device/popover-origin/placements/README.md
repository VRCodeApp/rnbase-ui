# Popover scale pivots on iPhone

The fixture renders each of the 19 pinned Popover.Positioner placements at full size and at half scale on the same iPhone 17e simulator. Two additional pairs exercise a clamped horizontal arrow and a caller-supplied pivot. Each pair uses the public Popover components and holds the anchor still. The verifier reads the painted popup and two colored markers. Each gives an independent estimate of the pivot on both axes. It also measures the arrow center before and after scaling. [Pinned placements and expected pivots](../../../native-conformance/popover-transform-origin.md)

The historical build at `6830ce59` scaled every upstream placement about the center of the popup. The caller-supplied pivot worked on all three builds. At `df4b05ba` all 19 popup pivots matched the expected geometry, but scaling also changed the measured arrow size. At `5fad62f5` the positioner measures the arrow in local layout coordinates. The 19 placements and both controls passed using the same app binary, fixture and simulator. The pixel measurements allow 0.34 points for arrow-center displacement and 0.7 points for a pivot inferred from a half-scale transform. [Historical frames](original/frames.apng) · [Before the arrow fix](before-fix/frames.apng) · [Fixed frames](fixed/frames.apng)

| Measurement in points                                    | Before the arrow fix |      Fixed |
| -------------------------------------------------------- | -------------------: | ---------: |
| Arrow center on the screen, line 663, full → half scale  |           86 → 87.17 | 86 → 85.83 |
| Clamped arrow center on the screen, full → half scale    |            162 → 161 |  162 → 162 |
| Painted vertical pivot of the clamped popup, expected 10 |                    8 |         10 |

The packed renderer also checked fractional dimensions. A 7.5-point arrow at the same six-point inset sets the pivot to 9.75. The preceding package failed that check and both scaled-arrow tests. Browser CSS serialization and Android paint remain outside this iOS replay. [Renderer assertions](../../../native-conformance/popover-transform-origin.native.test.tsx)

## Reproduce

Run `python3 -B verify.py` in this directory to verify the three sets of screenshots offline. This requires Pillow. Each `frames.apng` stores all 42 full-resolution RGB frames in the order given by its adjacent `observations.json`. The verifier checks each decoded frame against the RGB hash recorded from the simulator screenshot.

For a new capture, use a standalone React 19.3.1 / React Native 0.88.1 consumer's `node_modules`, the corresponding React and Utils package archives, and the retained Fabric app on the iPhone simulator in Shutdown. The three revisions are listed in `verify.py`. From each source revision run `vp run build:rn`, then pack each generated package into its own run's `archives` directory with `pnpm pack --ignore-scripts --pack-destination`. Set `replay` to the absolute path of this fixture, `run` to a fresh absolute run directory containing the archives, and `revision` to the full source commit.

```sh
python3 "$replay/../../select-ios-page-scroll/stage.py" "$consumer_modules" "$run/archives" "$run/app" "$replay/App.jsx.template"
mv "$run/app/App.tsx" "$run/app/App.jsx"
cp "$run/archives/"*.tgz "$run/app/"
echo "$revision" > "$run/app/source-commit.txt"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --reset-cache --json > "$run/metro.json")
python3 -B "$replay/capture.py" "$run" --udid "$simulator_udid"
python3 -B "$replay/verify.py" --capture "$run" --variant "$variant" --output "$run/verified"
```

The capture reads the source map at the bundle URL reported by the running app. It checks the fixture and every bundled RNBase module against the staged archives. It restores the app preferences, verifies the product hashes, shuts down the simulator and releases the Metro port.
