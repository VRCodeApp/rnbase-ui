# NumberField bounds on Android and iOS Fabric

The fixture mounts the public NumberField.ScrubArea, calls the packed private bounds helper with its current host ref, and reads the same host through measureInWindow. Two taps move and resize the host, then restore its initial layout. Android accessibility supplies an independent screen rectangle at each step. The helper covers three pinned tests. [Original lines 18–75](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/utils/getViewportRect.test.ts#L18) · [Packed renderer cases](../../native-conformance/number-field-viewport-rect.native.test.tsx)

| API 36 observation                                   | Initial                        | Moved                      | Returned                       |
| ---------------------------------------------------- | ------------------------------ | -------------------------- | ------------------------------ |
| Android bounds in pixels, x / y / width / height     | 263 / 440 / 52 / 52            | 168 / 597 / 126 / 84       | 263 / 440 / 52 / 52            |
| Zero distance, left / top / right / bottom in points | 100.19 / 167.62 / 120 / 187.43 | 64 / 227.43 / 112 / 259.43 | 100.19 / 167.62 / 120 / 187.43 |
| Distance 100, left / top / right / bottom in points  | 50.19 / 117.62 / 170 / 237.43  | 14 / 177.43 / 162 / 309.43 | 50.19 / 117.62 / 170 / 237.43  |

Both archives produced these three measurements at 2.625 pixels per point. With the distance omitted, the baseline threw while reading documentElement in all three positions. On the repaired archive the result was (0, 0, 411, 914) throughout. These are the client dimensions of the host's Fabric root. Android's window dimensions were 411.43 by 914.29 points. A separate packed renderer test mounts two differently sized Fabric surfaces and checks that each host resolves its own bounds. The pinned visual viewport case at line 40 still requires browser pinch zoom and a translated origin. Cursor rendering and pointer lock have their own public behavior tests. [Numeric results, archive identities and restoration](observations.json)

## iPhone Fabric replay

On the iPhone 17e simulator, both packages measured the initial host at (100, 165) with size 20 by 20. After the tap the same host moved to (64, 225) with size 48 by 32, then returned to the initial geometry. The independent accessibility frame matched the Fabric host and measureInWindow on all six samples. Zero distance preserved those edges and a distance of 100 extended each edge by 50 points.

The baseline threw on every call with an omitted distance. The candidate returned the owning 390 by 844 surface each time. The fixture includes the current result in the iOS accessibility label of rect-result. Its bundle URL identifies the responding Metro process for each run. The shared measurement code matches the earlier Android fixture at commit 7c41ef39. The Android observation file records that earlier fixture hash. [iPhone measurements and package identities](ios-observations.json)

## Replaying the measurements

Build and pack the React and Utils packages at the recorded revision. Use the compatible retained API 36 Fabric app and a fresh staging directory. The shared staging command accepts the new directory, the compatible seed, the archive directory and the Git revision. Replace its example app with this fixture before starting Stim.

```sh
bash ../range-indicators/stage.sh "$staging" "$seed" "$archives" "$revision"
cp App.jsx.template "$staging/App.jsx"
cd "$staging"
stim start --json > "$run/metro.json"
```

Use agent-device with the state directory and port returned by Stim. Open the retained com.helloworld MainActivity on that Metro. Wait for “Initial bounds ready” and capture a full snapshot. Press “Move scrub area”, wait for “Moved bounds ready”, capture the second snapshot, then press once more for the third. The scrub host has test ID rect-scrub. Each layout logs a JSON object prefixed with RNBASE_RECT to ReactNativeJS. Multiply its host rectangle by the reported density to compare with the Android snapshot. The padded rectangle should extend every edge by 50 points.

The two captures used the same fixture bytes and installed APK. For each archive, the 67 React and 23 Utils modules in the Android Metro resolver log were matched to their extracted files and Metro source contents. The recorded emulator started and ended powered off. The APK, application preferences, Android settings, process and reverse mappings were checked on release.

On iOS, use the same staging procedure for each archive and the retained dev.improve.rnbase.fabric21dff9 app. Open it with agent-device and pass the responding Metro port. Read the JSON accessibility label of rect-result, press the Move scrub area button, read again and repeat once more. Compare each sample to the accessibility frame of rect-scrub in points. The simulator returned to Shutdown with its saved product hashes and preferences verified.
