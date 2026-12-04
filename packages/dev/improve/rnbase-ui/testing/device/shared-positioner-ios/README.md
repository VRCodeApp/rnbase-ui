# Shared Positioner geometry on React Native

The pinned Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The coverage audit closes 72 declarations and 77 expanded cases. All 348 packed renderer tests passed across 10 suites, with 309 upstream matches and 39 native controls. Every result in those suites matched one inventory entry. [Shared case mappings](../../native-conformance/shared-selection.cjs) · [Inline case mappings](../../native-conformance/selection-popup-utilities.cjs)

## Mounted Positioners

React Native 0.88.1 on an iPhone 17e simulator with iOS 27.2 measured the public trigger, Positioner and Popup with Fabric's `measureInWindow`. The fixture used the pinned 72 × 36 trigger and 52 × 24 popup. The tall popup was 75% of the 844-point window, and its trigger started at (16, 422). The app measured both the default and explicit fallback settings twice per family. Metro's source map matched the fixture and 506 RNBase UI modules byte for byte against the archives built at `7894cd33`. The device log reported zero errors. [Measurements, actions and archive identities](observations.json) · [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/positionerConformanceTests.tsx#L197)

| Positioner families           | Default collision side and position | Opposite override side and position |
| ----------------------------- | ----------------------------------- | ----------------------------------- |
| Combobox, Menu, Select        | Top at (26, −211)                   | Right at (88, 123.67)               |
| Popover, PreviewCard, Tooltip | Right at (88, 123.67)               | Top at (26, −211)                   |

The six Positioners measured (10, 36) with no Viewport. The Menu, Popover, PreviewCard and Tooltip also measured (10, 36) with a Viewport and after its removal. Taps on a stock Pressable outside the portal host toggled the Viewport while retaining the same Positioner ref. The renderer verifies absolute layout with no transform for the mounted Viewport. The six “uses transform positioning without Viewport” cases and four “updates positioning when Viewport mounts and unmounts” cases retain the CSS translation assertions. Native uses absolute layout throughout. [Pinned positioning and Viewport assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/positionerConformanceTests.tsx#L277)

The Popover offset controls measure (10, 43) for the numeric side offset, (10, 160) for the side offset function, (17, 36) for the numeric alignment offset and (62, 36) for the alignment offset function. The gap and alignment functions consume the pinned trigger and popup widths. Ignoring both offsets in a separate packed renderer variant fails all 24 numeric and functional offset executions across the six families. [Pinned callbacks](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/positionerConformanceTests.tsx#L29)

The existing collision-padding capture verifies a 12-point top edge for all six families. Increasing padding to 20 points moves the edge to 20. Omitting the descendant size limit moves the top to −208. The existing Popover paint capture and current packed renderer jointly verify the 19 pinned transform-origin declarations, including both RTL directions, the 1-point shift, the overhanging origin, and the measured arrow. The historical baseline pivots about the popup center. [Collision edge measurements](../popup-collision-edge-ios/README.md) · [Exact Popover pivot assertions](../../native-conformance/popover-transform-origin.md) · [Painted pivots and controls](../popover-origin/placements/README.md)

## Hook and middleware assertions

- The ten Menu declarations at lines 72, 126, 143, 162, 170, 180, 207, 224, 241 and 260 observe the pass-through native `useAnchorPositioning` call. The collision cases identify the specific mounted Positioner, including the closed retained ContextMenu. The checks include the exact `lazyFlip` values, the override object's identity, both root shift configurations, the submenu's inherited visual boundary and the explicit offsets of 11 and 13. Cloning the override object fails its identity check while the four other collision tests pass. Forcing `lazyFlip` to `true` fails both lazy-flipping cases. [Pinned Menu tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/positioner/MenuPositioner.test.tsx#L72) · [Native replay](../../native-conformance/menu-positioner-geometry.native.test.tsx)
- The Navigation Menu declaration at line 39 observes the native `useNativeAnchoredLayout` call with `{ rootBoundary: "layoutViewport" }` and verifies the placement under keyboard occlusion. Dropping that argument fails the exact case. The three inner hook executions at lines 240 and 247 observe the actual Floating UI Core `shift` call. The default leaves `rootBoundary` undefined. The two explicit layout cases supply the captured window rectangle and preserve each `crossAxis` value. Removing the layout rectangle fails both configured cases and preserves the default. [Navigation Menu replay](../../native-conformance/navigation-menu-placement.native.test.tsx) · [Anchor positioning replay](../../native-conformance/anchor-positioning.native.test.tsx)
- The hide middleware declarations at lines 37 and 63 call the shipped hide middleware and the same Floating UI Core dependency used by the native layout engine. The five overflow vectors compare the boolean results, assert two calls with the same middleware state and `elementContext: "reference"`, then check the native positioner's anchor state. Strict overflow comparisons fail the four cases exactly at an edge and preserve the inside case. The all-zero measurement verifies the false/true distinction and checks a valid virtual anchor at the same origin. [Pinned hide tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/positioning/hideMiddleware.test.ts#L36) · [Native replay](../../native-conformance/anchor-positioning.native.test.tsx)
- All 17 `inlineRect` declarations run directly against the packed native inner module. The adapter substitutes virtual references with explicit trigger identities for the original detached elements and preserves the supplied geometry, inputs, reset assertions and call counts. Bypassing the positioning platform fails the case that converts the y coordinate from 300 to 800 and preserves the other 16 cases. The public PreviewCard replay separately measures the chosen anchor and placement from forwarded native line metrics. Physical mouse hover and hit testing remain outside this renderer replay. [Pinned inline middleware tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/inlineRect.test.ts#L86) · [Public measurements](../../native-conformance/preview-card-inline-rect.native.test.tsx)

## Replay

Run `python3 verify.py` here to verify the saved samples. For a new capture, stage the fixture with the pinned public archives and the dependency tree of a standalone React Native 0.88.1 consumer. Use an exclusively available simulator with the compatible Fabric app already installed. Start Stim in the staged app and read its Metro port and agent-device state directory.

```sh
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$archives" "$run/app" "$fixture/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/cache" stim start --reset-cache --json > "$run/metro.json")
export AGENT_DEVICE_STATE_DIR=$(jq -r .agentDevice.stateDir "$run/metro.json")
agent-device open dev.improve.rnbase.fabric21dff9 --platform ios --udid "$simulator_udid" \
  --session shared-positioner-ios --foreground --relaunch --metro-host 127.0.0.1 \
  --metro-port "$(jq -r .port "$run/metro.json")"
```

Wait for `Menu 0 ready`. Press `Toggle Viewport` and wait for the next ready state between taps. Steps 1 and 2 mount and remove the Viewport, then the third tap advances to the next family. After Tooltip, wait for `Complete` and verify the log.

```sh
(cd "$run/app" && stim logs --source client --grep '^SHARED_POSITIONER ' --json > "$run/trace.ndjson")
python3 "$fixture/verify.py" --trace "$run/trace.ndjson"
```

Close the named agent-device session, restore the retained app's preferences and return the simulator to its original power state. Stop the isolated Metro server with `stim stop` in the staged app.
