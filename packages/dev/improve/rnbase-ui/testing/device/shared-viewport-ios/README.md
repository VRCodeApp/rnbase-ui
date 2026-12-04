# Shared Viewport trigger transitions on iPhone

The twelve declarations come from three shared tests registered by four public Viewports at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Their common suite is `Viewport conformance › morphing containers`.

| Exact declaration                                                           | Upstream assertion                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ``sets `data-activation-direction` from the previous to the new trigger``   | Measured centers produce `left up` after switching triggers. [Shared helper, line 308](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/viewportConformanceTests.tsx#L308)                                                                                                                                   |
| `creates morphing containers after a kept-mounted popup closes and reopens` | The previous container is removed on the first transition. The retained Popup finishes closing, reopens, and then creates a previous container with Content 0 while Content 1 becomes visible. [Shared helper, line 333](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/viewportConformanceTests.tsx#L333) |
| `shows the latest content after rapid trigger changes`                      | Content 1 is visible after the sequence 1 → 2 → 3 → 1. [Shared helper, line 403](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/viewportConformanceTests.tsx#L403)                                                                                                                                         |

The registrations are `<Menu.Viewport />`, `<Popover.Viewport />`, `<PreviewCard.Viewport />`, and `<Tooltip.Viewport />`. Menu and Popover use click in the upstream fixture. PreviewCard and Tooltip use focus. [Menu](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/viewport/MenuViewport.test.tsx#L25) · [Popover](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/viewport/PopoverViewport.test.tsx#L25) · [PreviewCard](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/preview-card/viewport/PreviewCardViewport.test.tsx#L25) · [Tooltip](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/viewport/TooltipViewport.test.tsx#L31)

## Packed renderer

All 88 baseline tests passed against the just-built React and utils archives. The shared renderer exercises the original click and focus actions. It checks exact direction tokens, retained Popup identity, previous-host identity and size, and cleanup. During 1 → 2 → 3 → 1, each switch must preserve only its immediate outgoing host, match its direction and size, and keep its replacement transition pending through the older deadlines. The final current host remains visible after cleanup. This renderer uses the JS implementation of `Animated.timing` under fake timers. [Renderer](../../native-conformance/shared-viewport.native.test.tsx)

| Archive              | Passed | Failed | Changed behavior                                                                                                                                     |
| -------------------- | -----: | -----: | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline             |     88 |      0 | The package built at `7410fb5abfc5561f314995b58c31b3bcb3e7453e`.                                                                                     |
| Geometry control     |     80 |      8 | The previous host's horizontal inset changes from 0 to 9 points. Each family's reopened and rapid-switch case fails its inset assertion.             |
| Interruption control |     64 |     24 | Removing completion ownership lets the stopped animation clear the replacement. All six transition tests per family fail their previous-host checks. |

Each control changes only `dist/native/utils/popups/viewport/useNativePopupViewport.native.js` in the React archive and uses the same utils archive. The retained Positioner replay also verifies the four Viewport families' unchanged Positioner ref and root position when toggling Viewport. [Control builder](make-controls.py) · [Retained Positioner evidence](../shared-positioner-ios/README.md#mounted-positioners)

## Mounted Fabric baseline

Agent-device tapped Menu and Popover and held the PreviewCard and Tooltip triggers for 540 ms. The native logs recorded `trigger-press` and `trigger-hover` respectively. The fixture uses a nonmodal Menu so its other triggers can receive touches. An initial default-modal Menu trial routed the second tap to the backdrop and closed with `outside-press`. The retained test controls `open` and closes it with a separate native Pressable. [Fixture](App.jsx.template) · [Replay](capture.py)

Each run activates A, switches to B, waits for completion, closes, reopens on A, then switches to B → C → A. Fabric's `getBoundingClientRect` measured the Positioner, Popup, Viewport and current layer at the same bounds. The active trigger's center in x and bottom in y matched each popup's top-center to within one point. The tuples give x, y, width and height in logical points.

| Content | Trigger bounds     | Settled popup bounds |
| ------- | ------------------ | -------------------- |
| A       | (120, 168, 72, 42) | (98, 210, 116, 64)   |
| B       | (258, 276, 72, 42) | (218, 318, 152, 86)  |
| C       | (40, 250, 72, 42)  | (26, 292, 100, 52)   |

The Popup retained the same host identity through closing to zero bounds and reopening. The four switches reported `right down`, `right down`, `left up` and `right up`. Each previous layer preserved the preceding current host identity and its width and height. Its origin remained at `(0, 0)` relative to the Viewport. The rapid inputs were 417–931 ms apart with a 3,200 ms transition. The final A kept C as its only previous layer through sampled points 301–750 ms beyond C's superseded deadline, then settled on the same A host without a previous layer.

FFmpeg sampled the agent-device screen recordings at 15 fps. The first A → B switch produced 18 consecutive sampled frames per family with both the outgoing red and incoming green at one interior pixel. The last C → A switch produced 18 consecutive blue and red samples at another interior pixel, followed by a solid red sample at that point. The mounted proof measures painted color and separately observes a live previous host. [Verification](verify.py) · [Measurements and screen recording hashes](observations.json)

The geometry control uses the same fixture, trigger path and duration. Every outgoing host moved to `(9, 0)` relative to its Viewport and kept its original dimensions and identity. Current content still reached the same anchor and the latest transition stayed pending past the old deadline. In the control's Tooltip return switch, one sample had A's dimensions at C's origin before the Positioner reached A's anchor. The recorded bounds identify the first aligned sample for each switch.

The interruption control preserved the final content, direction tokens and settled layout. All four families lost the outgoing host by the first aligned sample on every switch. None of the encoded or resampled frames showed the two-color blend at the probe pixels. The last encoded frame in each lane showed red at A's anchor and white at C's location. Resampling the sparse control recordings at 15 fps omitted the final paint update in three families, so terminal color uses the decoded source frames. Two startup attempts timed out before input. Prewarming Metro and preparing the agent-device XCTest runner completed the matched replay.

## Archive identity and replay

The baseline is a `vp run build:rn` build of `7410fb5abfc5561f314995b58c31b3bcb3e7453e` followed by `pnpm pack --ignore-scripts` in both public packages. The retained RN 0.88.1 consumer source maps matched 328 React modules and 39 utility modules to the shipped files in each lane. The fixture SHA-256 is `4e00c3ca5ef807d9a73877b43f2abf65c17826bf2801be37e1566604af6cf8aa`. The observations include each source map hash, app and preferences hashes, and restoration result.

| Archive                    | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| React baseline             | `364815f8e21824b6588e3598032649d633765d989314a2cd38fd315172003807` |
| React geometry control     | `1e3d860b0118f2b644cbb65b91a0349f82828e7a3a109a766eebfe305baa3b79` |
| React interruption control | `f501d6fd171766e7b3b832c2f3afa0196107d49a05abb134f3d314489f2fa2b4` |
| Utils in all lanes         | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The local archive pairs, matched Jest reports, resolver receipts, Stim traces, agent-device action receipts and raw MP4s are under `~/Library/Caches/rnbase-ui/shared-viewport-7410fb5a`. Use `make-controls.py` with the baseline archive directory and the run root. For each lane, unpack the pair into `renderer/node_modules/@rnbase-ui` and point the existing packed resolver at that renderer directory. Stage a standalone stock RN 0.88.1 consumer with the same pair and the exact fixture path. The replay expects the allocated simulator in Shutdown and points its retained app at the lane's Stim Metro port. [Consumer stager](../select-ios-page-scroll/stage.py) · [Packed resolver](../../native-conformance/select-aligned-packed-resolver.cjs)

```sh
SELECT_PACKAGE_STAGE="$lane/renderer" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$lane/resolution.jsonl" \
  node "$suite/__run.cjs" --testPathPattern shared-viewport \
    --resolver "$suite/select-aligned-packed-resolver.cjs" --json --outputFile "$lane/jest.json"
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

The iPhone returned to Shutdown with matching preferences, Info.plist, executable and debug dylib hashes. Agent-device released the session and Stim released the owned Metro listeners on 8082 and 8084. The three successful Stim error queries were empty. `vp check` passed with 56 warnings outside the changed files, and `vp test run` passed both tests.

## Scope

The original CSS `position`, `top`, `right`, `bottom` and `left` strings in the separate anchoring declaration remain a browser assertion. The renderer exercises those sides and directions as native placement and the iPhone experiment uses a bottom-centered, left-to-right popup. Browser CSS transition discovery, transform interpolation and CSS custom-property serialization remain unverified by these runs. Mounted React Native presentation here uses the stock native driver for opacity. The retained app runs on iPhone 17e with iOS 27.2, React Native 0.88.1, Fabric and Hermes. Android, physical devices and other iOS runtimes are outside this capture.
