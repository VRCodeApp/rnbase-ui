# Native Meter and Progress indicator geometry

The fixture uses the public native Meter and Progress exports. A tap reads the root, track, and indicator through their committed Fabric host refs using `measureInWindow`. The leading coordinate is the indicator's window x minus the track's window x in LTR. The replay verifies the native root accessibility value, then checks widths and positions with a one-pixel allowance on a 3× display. Fixture styles set the root or containing lane width and a 14 point track height. Yoga computes the indicator geometry.

## Pinned scenarios

| Upstream declaration at Base UI ecd391a                               | Native geometry assertion                                                                                                                                                                                                               |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MeterIndicator.test.tsx line 55, `sets positioning styles`            | Value 33 on a 100 point root resolves to leading 0 and width 33.                                                                                                                                                                        |
| MeterIndicator.test.tsx line 72, `sets zero width when value is 0`    | Value 0 on a 100 point root resolves to leading 0 and width 0.                                                                                                                                                                          |
| ProgressIndicator.test.tsx line 17, `determinate`                     | Value 33 and a native View render override resolve to leading 0 and width 33 on the 100 point track.                                                                                                                                    |
| ProgressIndicator.test.tsx line 34, `sets zero width when value is 0` | The committed host resolves to leading 0 and width 0.                                                                                                                                                                                   |
| ProgressIndicator.test.tsx line 51, `indeterminate`                   | The bare native indicator has Yoga's default stretch width and zero height. This is a supplemental observation of the existing renderer mapping, which verifies that the packed indicator supplies neither a width nor a leading style. |

The 200 point Meter track at value 33 must resolve to width 66. That control distinguishes a percentage from a fixed 33 point width. A separate 100 point Meter at value 33 supplies a 7 point leading style and must resolve to leading 7 while retaining width 33. The positive and zero-width cases both retain their 14 point indicator height. A zero-area fill is distinct from an unmounted indicator.

## Recorded iOS result

The retained iPhone 17e simulator running iOS 27.2 measured all seven rows with React Native 0.88.1 Fabric and the packed `21bb255` native exports. Both 100 point Meter cases had window x=36 for the track and indicator. They measured exactly 33 and 0 points wide. The scaled and offset controls measured 66 points wide and a leading inset of 7 points, respectively.

The determinate Progress fill measured 33 × 14 points. The zero-value fill measured 0 × 14 points. The empty indeterminate View measured 100 × 0 points. All three retained a measurable host. [Measured rectangles and package provenance](./observations.json)

## Reproduce

Use the already-built packages from `21bb25596affea6721ee5b11c45e10497ceb6e65` or a compatible descendant. The archive directory should contain the React and Utils `pnpm pack --ignore-scripts` output. The script copies a staged bare React Native app and extracts both archives into its isolated copy. It reuses a compatible installed debug executable.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/range-indicators"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-range-indicator.XXXXXX")"
bash "$fixture/stage.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT"
(cd "$run/app" && stim start --wait 45 --json > "$run/metro.json")
python3 "$fixture/replay.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence" --shutdown
(cd "$run/app" && stim logs --errors && stim stop)
```

The replay saves the actual coordinate trace and accessibility snapshot. It checks the Metro source map of the bundle loaded by the retained app against the fixture bytes and against the packed Meter and Progress public entry modules, roots, tracks, and indicators. The browser computed-style and CSS-unit assertions retain their existing renderer catalog. The device replay accounts for native layout only.
