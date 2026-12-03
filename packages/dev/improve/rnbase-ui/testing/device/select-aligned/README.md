# Aligned Select popup geometry

The public Select fixture measures the positioner and scrolling host with Fabric `measureInWindow`. Agent-device delivers the swipes. The fixture records the native `ScrollView` events and uses `scrollToEnd` to set up the top-pinned case before swiping toward the start of the list.

The iPhone replay measures the painted pivot, including a zero-height Positioner with a visible 200-point Popup. [Select Popup origin replay](../select-origin/README.md)

## Replay

Use the pinned React Native 0.88.1 Fabric Debug host and a reserved iOS simulator. The common [staging instructions](../collections/README.md) install the exact local tarballs and record Metro’s native package resolution.

```sh
vp run build:rn
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/select-aligned"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-select-aligned.XXXXXX")"
bash "$fixture/../collections/stage.sh" "$run/app" "$fixture/App.jsx.template"

(
  cd "$run/app"
  trap 'stim stop' EXIT
  stim start --json > "$run/metro.json"
  python3 "$fixture/replay.py" --app "$PWD" --metro "$run/metro.json" \
    --udid "$SIMULATOR_UUID" --bundle-id "$APP_BUNDLE_ID" \
    --output "$run/ios" --shutdown
)
```

Use a package built from `42eebb7` and pass `--baseline` to reproduce the bottom-pinned scroll regression. For a baseline built in another workspace, use this same checked-in app template when staging it.

Run the renderer cases against either staged package using the custom resolver. It checks that the public package specifiers resolve to the archived native exports and writes those paths to the resolution log.

```sh
SELECT_PACKAGE_STAGE="$run/app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$run/resolution.ndjson" \
  node "$fixture/../../native-conformance/__run.cjs" \
    --testPathPattern='select-aligned-resizing\.native\.test\.tsx$' \
    --resolver "$fixture/../../native-conformance/select-aligned-packed-resolver.cjs" \
    --json --outputFile="$run/renderer.json"
```

## iPhone 17e reference run

All three patched runs started with a 200-point viewport and 400 points of content. Both bottom-pinned gestures were upward swipes, producing positive native offsets. The downward swipe for the top-pinned list reduced its native offset from 200 points. The attached observations record the measured frames, direction, and first and last events. [iOS observations](observations-ios.json)

| Packed build and scrolling host | Positioner top |       Height |    Final native offset |
| ------------------------------- | -------------: | -----------: | ---------------------: |
| Baseline bottom-pinned List     |      644 → 644 |    200 → 200 |                    200 |
| Patched bottom-pinned List      |      644 → 582 |    200 → 262 |                      0 |
| Patched top-pinned List         |          0 → 0 | 200 → 319.67 | 80.33, the resized end |
| Patched bottom-pinned Popup     |      644 → 587 |    200 → 257 |                      0 |

## Pinned upstream declarations

The renderer uses public native components, synthetic measured rectangles and delivered scroll payloads, and captures the resulting Fabric scroll commands. The baseline archive passed 9 of 16 cases. The patched archive passed all 16. The two native contract checks cover a non-edge viewport and positive growth only from the owning List. The latter supplements the existing line 1594 viewport test without registering that declaration again.

| `SelectPopup.test.tsx` line | Native assertion and remaining browser behavior                                                                                                                                                                       |
| --------------------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|                         237 | Browser-only document CSS zoom and DOM coordinate conversion.                                                                                                                                                         |
|                         796 | Preserve offset 14 at an authored height of 225.538 with the 202.984375-point measured rectangle, viewport 226, and content 598. CSS zoom 0.9 and browser height rounding to 226 remain browser-specific.             |
|                         881 | Retain item alignment and a top inset with measured height 63.96739196777344, viewport 63, and content 64. The DOM top/bottom inset decision remains browser-specific.                                                |
|                         991 | Retain item alignment for the same fractional geometry and authored minimum 65. The browser’s CSS min-height layout and fallback remain browser-specific.                                                             |
|                        1305 | Verify physical bottom pin in a 720-point window with a 200-point positioner. Native uses trigger y=520 for a physical bottom edge. The browser’s initial CSS bottom pin with trigger y=300 remains browser-specific. |
|                        1320 | Convert positive offset 100 into 100 points of bottom-pinned growth, then return to offset 0. Real native swipe verified the same direction and edge behavior.                                                        |
|                        1344 | Convert 0.5 points of delivered scroll into exactly 0.5 points of growth and return to offset 0 in the renderer.                                                                                                      |
|                        1366 | Preserve height and offset when a bottom-pinned List already reports 0.                                                                                                                                               |
|                        1389 | Grow a 200-point top-pinned positioner to 300 when the 300-point viewport reports offset 0, then restore end offset 100. Real native swipe verified the direction and new end.                                        |
|                        1413 | Clamp 300 + 100 to 380 in a 400-point window and allow the subsequent offset 50 without further growth.                                                                                                               |
|                        1445 | Keep the initially saturated 380-point positioner steady while accepting offsets 100 and 99.5 without commanding a snap.                                                                                              |
|                        1481 | Honor a positive authored maximum of 100 and leave existing 200-point geometry unchanged on scroll.                                                                                                                   |
|                        1505 | Ignore a zero authored maximum for item-aligned layout and grow 200 → 300.                                                                                                                                            |
|                        1529 | Browser-only CSS custom property `--transform-origin` on a zero-height DOM box.                                                                                                                                       |
|                        1548 | Collapse the window from 720 to 20 points and deliver offset 100 before the resize settles. Preserve positive height and issue no scroll command.                                                                     |
|                        1574 | Browser-only `VisualViewport.scale = 1.5` and the WebKit-specific alignment fallback.                                                                                                                                 |
|                        1594 | Keep the existing viewport mapping. The supplemental test sends Popup offset 50, then owning List offset 100, and verifies only the latter grows the popup. Browser scroll bubbling remains browser-specific.         |
|                        1631 | Grow and reset a scrolling Popup with no List. Real native swipe verified the positive offset, fixed bottom edge, and return to offset 0.                                                                             |

The reference run covers iOS only. The exact constraints, saturated offsets, and 0.5-point inputs in the table are renderer checks.
