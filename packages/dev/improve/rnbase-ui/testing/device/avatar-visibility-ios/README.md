# Avatar visibility on retained iPhone Fabric

This replay compares the exact React and Utils archives built at `422bcb86` and `d8239f68`. Both ran in the same installed React Native 0.88.1 Fabric app on the iPhone 17e simulator. The runner checks the public Avatar export, native image, fallback, root, context, native host adapter, and fixture bytes against the active Metro source map.

The HTTP fixture uses distinct URLs and holds each response until agent-device captures the loading accessibility snapshot. The recording measures the image and fallback colors and the transparent strip of each replacement. The green action marker changes with the source, and a native-driver clock advances through the capture. The completed load status has a separate orange marker.

The default and explicit `aria-hidden={false}` trials change one prop. Both are run with an ordinary masked loading host and with a full-sized host given an explicit `defaultSource`. The latter uses a turquoise host background to make the host visible independently of whether Fabric draws the orange placeholder asset. A raw React Native Image repeats the placeholder request. The same orange PNG is also loaded as a primary source to verify its bytes decode on the device.

The loaded style trial supplies the same `opacity: 0.375` as the general API assertion. It is compared with the identical solid blue image at default opacity. The API matrix keeps the test and packed package fixed while switching only `api-fixture.jsx` between the two published revisions. The corrected adapter delivers the load event and waits one requested frame before the same style assertion.

## Observations

| Pending stock Avatar case               | `422bcb86` snapshot labels | `d8239f68` snapshot labels | Sampled tile              |
| --------------------------------------- | -------------------------- | -------------------------- | ------------------------- |
| Ordinary loading, default accessibility | Fallback                   | Fallback                   | Pink                      |
| Ordinary loading, `aria-hidden={false}` | Fallback                   | Fallback                   | Pink                      |
| `defaultSource`, default accessibility  | Fallback                   | Fallback                   | Turquoise host background |
| `defaultSource`, `aria-hidden={false}`  | Fallback                   | Fallback and image         | Turquoise host background |

The ordinary pending Image keeps its opacity mask. The visible full-sized comparison isolates the accessibility override. Both releases expose the image label after load. The packed-byte comparison found changes only in `AvatarImage.native.tsx` and its compiled native module.

The raw React Native Image and both stock Avatar placeholder trials displayed the turquoise background `[41, 210, 189]` during the held request. The orange placeholder did not appear in those samples. The identical PNG decoded at 96 × 96 and painted orange `[242, 155, 9]` when used as a primary source. The primary-source control uses the delivered load event because the data URI can deliver it before load-start.

Both releases displayed RGB `[164, 188, 242]` after applying the caller's `0.375` opacity. They displayed `[34, 97, 232]` at default opacity. In the renderer matrix, the old fixture read `0` and failed on both packages. The corrected fixture read `0.375` and passed on both packages. This isolates the assertion to the phase in which the fixture reads the default Image host.

The loaded-to-delayed replacement and fallback-exit runs sampled pink until the image appeared. The first image sample showed the base tile color through the transparent strip. The gaps from the final pink sample to the first image sample were 25 ms for both replacements and 28.33 ms and 23.33 ms for the two fallback exits. The loaded-to-404 trial retained the fallback and omitted the image label. The recorded transitions contained no overlap, blank, or stale-image sample. The replay covers the retained iPhone Fabric configuration and XCUITest snapshots. Frames between samples, other platforms, and external accessibility-service delivery remain outside the measurement. [Saved observations](observations.json)

## Replay

Run `vp install` and `vp run pack:rn` from each revision. Copy the two archives printed by the pack command to a directory for that revision. Use a staging seed with the same React Native dependencies as the retained iOS Fabric simulator app. Stage each archive pair into a new directory and point the retained app's debug `RCT_jsLocation` to `127.0.0.1:$metro_port` after backing up its preferences.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/avatar-visibility-ios"
python3 "$fixture/visibility.py" stage --app "$run/app" --seed "$seed" \
  --archives "$archives" --commit "$source_commit" --image-port "$image_port"
(cd "$run/app" && STIM_METRO_PORT="$metro_port" STIM_METRO_CACHE="$run/cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
python3 "$fixture/visibility.py" capture --app "$run/app" --metro "$run/metro.json" \
  --udid "$simulator_udid" --evidence "$run/evidence"
node "$fixture/../../native-conformance/__run-avatar-visibility-api.cjs" \
  "$baseline_app" "$repaired_app" "$out/api-matrix.json"
```

The runner keeps the original videos, sampled pixels and timestamps, raw accessibility snapshots, request timing, and status traces. Set `baseline_app` and `repaired_app` to the respective staged app directories for the renderer comparison. Close the named agent-device session, restore the app's original debug preferences, and stop the isolated Stim Metro after the replay.

Run `python3 "$fixture/verify.py"` to check the committed observations.
