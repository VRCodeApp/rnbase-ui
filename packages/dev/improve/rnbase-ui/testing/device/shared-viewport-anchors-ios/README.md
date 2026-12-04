# Shared Viewport popup anchoring on iPhone

The pinned Base UI declaration is `Viewport conformance › anchors the popup for side=$side in $direction mode` at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. It renders one trigger and an already-open Root, passes `collisionAvoidance={{ side: 'none' }}`, and reads five inline CSS properties from the Popup. Each of the four original registrations nests its Viewport inside the public Popup, Positioner and Portal. The helper's click and focus setup does not activate a trigger in the anchoring test. [Shared declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/viewportConformanceTests.tsx#L156-L215) · [Menu registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/viewport/MenuViewport.test.tsx#L25) · [Popover registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/viewport/PopoverViewport.test.tsx#L25) · [PreviewCard registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/preview-card/viewport/PreviewCardViewport.test.tsx#L25) · [Tooltip registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/viewport/TooltipViewport.test.tsx#L31)

The original uses `position: absolute; bottom: 0px; left: 0px` for physical top and `position: absolute; top: 0px; right: 0px` for physical left. Physical bottom and right leave all five CSS properties empty. LTR and RTL share the same expected CSS for each physical side. The inline cases select the left rule for `inline-start` in LTR and `inline-end` in RTL. The other two inline cases select the right rule. The mapping retains these literal CSS assertions as a browser-only residual. The native result measures docking to the equivalent edge and preserves the cross-axis center. [Exact native mappings](../../native-conformance/shared-selection.cjs)

## Mounted result

The reference archive passed all 48 packed renderer cases. Agent-device started the matrix on the retained iPhone 17e running iOS 27.2, RN 0.88.1, Hermes and Fabric. The public trigger mounted at `(140, 124, 40, 24)` throughout. Each trial resized its content from 80 × 40 to 116 × 64 on the same trigger, Positioner, Popup, Viewport and content host refs. The fixture required two stable samples, and compared `measureInWindow` with `getBoundingClientRect` for all five hosts. Both APIs returned the same bounds. Positioner, Popup, Viewport and content had coincident bounds in all 96 samples. The tuples below give x, y, width and height in logical points. [Fixture](App.jsx.template) · [Replay](capture.py) · [Verified observations](observations.json)

| Physical edge | 80 × 40            | 116 × 64            |
| ------------- | ------------------ | ------------------- |
| Top           | (120, 84, 80, 40)  | (102, 60, 116, 64)  |
| Bottom        | (120, 148, 80, 40) | (102, 148, 116, 64) |
| Left          | (60, 116, 80, 40)  | (24, 104, 116, 64)  |
| Right         | (180, 116, 80, 40) | (180, 104, 116, 64) |

The 32 physical LTR/RTL pairs across families and sizes were identical. The 16 logical pairs changed horizontal edges. `inline-start` used left in LTR and right in RTL. `inline-end` reversed that order. All samples reached the expected native anchor, with no native mismatch in this matrix. Android, hardware devices, other iOS runtimes and CSS property serialization are outside the mounted scope.

## Controls

Each control changes only `dist/native/internals/useNativeAnchoredLayout.native.js` in the React archive. Every lane uses the same utils archive and fixture. Across the baseline and three controls, the replay captured 384 size-specific samples. [Control builder](make-controls.py) · [Verification](verify.py)

| Lane             | Packed failures of 48 | Mounted differences of 96 |
| ---------------- | --------------------: | ------------------------: |
| Shifted side     |                    16 |                        32 |
| Stale size       |                    48 |                        48 |
| Ignore direction |                     8 |                        16 |

The shifted-side control moves each physical-left placement nine points right, including its logical equivalents. The stale-size control keeps the 80 × 40 positioning input after the content grows to 116 × 64. It preserves every small sample and leaves the wrong origin for every large sample. The direction control resolves logical sides as LTR. It changes only the RTL `inline-start` and `inline-end` placements. The other placements act as positive controls in each archive.

## Package identity and reproduction

The baseline was packed at `e5fdc6e1c6e5aecd7a75dc51f906b961133fc44b` with `vp run build:rn` and `pnpm pack --ignore-scripts`. Its React and utils hashes match the earlier mounted transition baseline. Metro verified 329 React modules and 39 utils modules byte for byte for each lane. The fixture SHA-256 is `16057499870760261a142c965d4c7d00a0ba028a3a50f26a2ecefc8f72fb5797`. The observations record individual source map hashes, the anchor module hash in each lane and the retained app identities. [Transition archive identity](../shared-viewport-ios/README.md#archive-identity-and-replay)

| Archive                    | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| React baseline             | `364815f8e21824b6588e3598032649d633765d989314a2cd38fd315172003807` |
| React shifted-side control | `f01e93f8c4e73bc876b22e8b10796e1d6411f51595059158ce2c8edc3583d3d4` |
| React stale-size control   | `4d5608be37d5c45152363d33c54ec2237ceff7555bba72568c8e1e05f712db96` |
| React direction control    | `5aa62aa98ea69bdb4380b22b3af7741bb996b743fb989e3798a124d0d9d27a5d` |
| Utils in every lane        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The raw native samples, archives, Jest output and action receipts are under `~/Library/Caches/rnbase-ui/shared-viewport-anchors-e5fdc6e1`. Create the controls with `make-controls.py` using the baseline archive directory and the run root. Use the same standalone RN 0.88.1 consumer dependencies to stage each lane. The negative-control renderer commands are expected to exit nonzero. Run the captures in sequence on the allocated simulator. [Consumer stager](../select-ios-page-scroll/stage.py) · [Packed resolver](../../native-conformance/select-aligned-packed-resolver.cjs)

```sh
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
SELECT_PACKAGE_STAGE="$lane/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/resolution.jsonl" \
  node "$suite/__run.cjs" --testPathPattern shared-viewport --testNamePattern 'anchors the popup' \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

The inventory matched four registrations and all 48 passing renderer results. `vp check` passed with 56 existing warnings. `vp test run` passed both tests. The retained simulator returned to Shutdown with matching app and preference hashes, and Stim released port 8082.
