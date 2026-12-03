# iOS anchor positioning replay

This replay drives real taps and measures Fabric hosts through `measureInWindow`. It imports the shipped `@rnbase-ui/react/internals/useAnchorPositioning` export and uses the pinned renderer scenarios. The 320 × 300 pt collision boundary has a translated origin so the tested geometry fits on the simulator screen. The anchor, popup, arrow, and overflowing content are actual React Native views. The replay uses native `onLayout` heights and a 0.5 pt tolerance for window measurements.

## Stage

Install Stim, agent-device, Python 3.9 or later, and jq. Use a checkout with the built public packages. Build them with `vp run build:rn` after installing the frozen dependencies and initializing the pinned Base UI submodule.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/anchor"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-anchor.XXXXXX")"
build="$PWD"
bash "$fixture/stage.sh" "$run/app" "$build"
cd "$run/app"
stim start --json > "$run/metro.json"
stim ios --scheme HelloWorld --json > "$run/ios.json"
```

To reuse a compatible bare React Native 0.88.1 Fabric debug app already on the simulator, supply a staged Select or collections app as the optional third argument to `stage.sh`. The script copies its dependencies and replaces only the copied `@rnbase-ui` packages. This path can run without CocoaPods or a native build. Start Stim from the new staging directory and use the existing bundle ID and simulator UUID in the replay.

## Run

```sh
python3 "$fixture/replay.py" --app "$PWD" --build "$build" --metro "$run/metro.json" \
  --udid "$(jq -er .udid "$run/ios.json")" \
  --bundle-id "$(jq -er .bundleId "$run/ios.json")" \
  --evidence "$run/evidence"
stim logs --errors
stim stop
```

The replay closes its agent-device session. Pass `--shutdown` when releasing a borrowed simulator back to its owner. Run `stim stop` from the staged app after a failed replay as well.

Evidence includes accessibility snapshots and raw window coordinates for every checkpoint, the input action log, the archive hashes, and the Metro resolver hashes checked against the built checkout. The app reports its actual loaded bundle URL. The replay matches the native positioning modules in that bundle's Metro source map to the staged source bytes.

## Upstream geometry

The upstream declarations are in `packages/react/src/internals/useAnchorPositioning.test.tsx` at the Base UI pin. Coordinates in the table are relative to the fixture boundary.

All six measurements below passed on the iPhone 17e iOS 27.2 simulator using the native build from `9a09c38ec7a1f8eabb84b905b399f88ff2f43221`.

| Declaration                               | Native assertion                                                                                                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locks a flipped alignment after shrinking | The right/end popup shrinks from 100 to 10 pt and its bottom stays at the anchor bottom, y=270.                                                                        |
| Locks a flipped side after shrinking      | The popup remains above the anchor after shrinking and its bottom stays at the anchor top, y=250.                                                                      |
| Centers a late-mounted arrow              | A 10 × 5 pt arrow mounts after the popup is positioned and has the same horizontal center as the 40 pt anchor.                                                         |
| Switches anchor when the arrow mounts     | The popup starts fully offscreen at the first anchor. The same action that mounts the arrow selects the second anchor and moves the popup bottom to y=100.             |
| Repositions after removing an arrow       | The edge anchor's right edge is x=5. The popup left moves from x=5 to x=−5 with the arrow and returns to x=5 after its host unmounts.                                  |
| Flips when a capped popup grows           | A real 600 pt child grows under a native maxHeight. The popup starts below, lays out at the 95 pt lower cap, flips above, and lays out at the 175 pt upper cap at y=5. |

The replay also checks the two upstream controls. Side-only lazy flipping allows the alignment to return to start after shrinking, and disabling lazy flipping allows the side to return to bottom. A supplemental case closes and unmounts the popup, shrinks its content while closed, and reopens below the original anchor.

The supplemental case reproduced stale placement on the original build. The 10 pt popup reopened above the anchor at window y=420. With the dimension cache cleared between mounted sessions, it opened below at y=450.

The capped growth fixture uses Yoga `maxHeight` set from the available space on the resolved side. Its native measurements cover the physical layout and flip. The upstream CSS variable, overflow styling and ResizeObserver delivery are browser behavior.
