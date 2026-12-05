# Native Avatar presentation replay

## Fallback and source changes

This replay targets the pinned Base UI fallback declarations at lines 204 and 244 and the `keepMounted` image declaration at line 797. The retained iPhone 17e simulator ran the public Avatar exports from the packed React Native 0.88.1 package in Fabric. Metro source-map bytes matched the archives. Each trial used a fresh URL. The server held the response until agent-device recorded the pending accessibility state. [Pending fallback test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/avatar/fallback/AvatarFallback.test.tsx#L204) · [Fallback exit test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/avatar/fallback/AvatarFallback.test.tsx#L244) · [Source-change test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/avatar/image/AvatarImage.test.tsx#L797)

The reveal and replacement PNGs have a transparent strip so a retained pink fallback remains detectable through the loaded image. The tile exposes its pale background during a blank gap. The green marker shares the source change, and the native-driver clock advances during recording. The separate overlap control retains a fading fallback for a two-second native exit. The blank control hides the loaded host for 240 ms. In the public fallback exit trial, the custom host starts the same animation only when given an ending or loaded state.

For line 204, check fallback pixels and accessibility exposure while the initial request is pending. The renderer and the device layout event identify a hidden one-point Image probe. For line 244, check for the fallback through the transparent strip, and check for its removal from the accessibility snapshot. For line 797, start from an opaque blue image and switch to either a purple PNG or a distinct HTTP 404. The renderer checks the loading and error attributes on the replacement request host. The device measures the old image, pending fallback and final presentation.

The baseline stock `keepMounted` replacement showed the purple PNG over the pink fallback and its yellow marker in one recorded frame. The next sample, 3.33 ms later in the recording, showed the tile background through the transparent strip. Both replacement trials still exposed the pending image label in the iOS snapshot. The failed request kept exposing it after the error. The fix keeps the stock image at its requested size, sets its opacity to zero during loading and error, and explicitly hides it from accessibility in those states. The stock image becomes visible when the root commits the loaded state. An explicit `defaultSource` can still act as a native placeholder. A custom render host still owns its visual styling.

| Trial on the repaired package      | Fallback samples | Overlap samples | Blank samples | Final labeled host |
| ---------------------------------- | ---------------: | --------------: | ------------: | ------------------ |
| Stock cold source                  |               31 |               0 |             0 | Image              |
| Fallback configured for exit       |               24 |               0 |             0 | Image              |
| Loaded source to delayed new image |               59 |               0 |             0 | Image              |
| Loaded source to delayed HTTP 404  |               95 |               0 |             0 | Fallback           |
| Deliberately retained exit         |               25 |              25 |             0 | Image              |
| Deliberately blank handoff         |               30 |               0 |            15 | Image              |

The pending snapshots exposed the fallback alone. The successful replacement used the full 96-point layout before load. In two runs, the first sampled purple frame showed the tile background through its transparent strip. The intervals across those handoffs were 30 ms and 26.67 ms, which leave intervening frames open. [Packed source identity, device snapshot results, and sampled frame data](./source-transition-observations.json)

Stage the same harness with `transitions` as the sixth argument and drive its retained iOS app with the new runner.

```sh
bash "$fixture/stage.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT" "$IMAGE_PORT" transitions
(cd "$run/app" && STIM_METRO_PORT="$METRO_PORT" STIM_METRO_CACHE="$run/metro-cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
python3 "$fixture/capture-transitions.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence"
```

The runner keeps the original recordings, per-frame timestamps and pixels, device action receipts, and the request and status traces. Pass `--observe` when comparing a prior revision. The result is limited to the tested simulator and sampled presentations. DOM mount identity, CSS animation dispatch, synchronous `HTMLImageElement.complete`, unsampled display frames, and external accessibility-service delivery remain outside this replay.

## Warm cache presentation

This replay tests Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `AvatarImage.test.tsx:1133`, on the retained iPhone 17e Fabric app. The pinned jsdom test simulates a synchronously complete HTML image. Here the stock packed native Avatar runs with the real React Native 0.88.1 Image implementation. Initial cache residency comes from public `Image.prefetch` and `Image.queryCache`. The fixture uses distinct loopback PNG URLs for the control and policy cases.

| Trial                | Cache before mount | First recorded mounted tile | Recorded pink frames |
| -------------------- | ------------------ | --------------------------- | -------------------: |
| One-frame pulse      | Fixture control    | Pink with purple marker     |                    1 |
| Cold Avatar          | Miss               | Pink with yellow marker     |                   26 |
| Default Avatar       | Disk/memory        | Pink with yellow marker     |                    1 |
| Cache-only Avatar    | Disk/memory        | Pink with yellow marker     |                    1 |
| Raw default Image    | Disk/memory        | Blue                        |                    0 |
| Raw cache-only Image | Disk/memory        | Blue                        |                    0 |

Both warmed Avatar policies reproduced a captured pink frame across three launches. No new HTTP GET occurred for either warmed Avatar mount. The cold control issued a GET for a deliberately delayed response. On the final warmed trial, the fixture's JavaScript log recorded fallback commits and loaded notifications at 6 and 19 ms for default, and 5 and 14 ms for cache-only. Those times are independent of the display presentation.

![Captured warm Avatar transitions. The top row is default, the bottom row cache-only. Each row shows the pink frame and subsequent blue frame, with the green mount marker at right.](./warm-transition.png)

The green marker shares the Avatar mount commit. The yellow marker belongs to the fallback's contents. The pulse follows one requested animation-frame boundary and appears in a single recorded frame. A separate native-driver clock visibly advances near the pulse on each recorded sample. The display video retains its original sample timestamps. The three local gaps around the final pulse were approximately 16.67 ms. The warm transitions include gaps of 23.33 ms. A pink sample proves the fallback reached the display. The gaps prevent any conclusion about unobserved intermediate frames.

The raw Image controls use the same image size and warming process as the Avatar. Their first recorded mounted samples were blue. The recorded difference is consistent with the Avatar's loading host being a hidden, one-point probe until the native load event updates its status. Exposing that probe early would require changing its size, stacking and visibility relative to the fallback. The public cache APIs resolve asynchronously and do not expose a synchronous drawable for the new view. The pinned immediate-display assertion remains an unmet native behavior. The renderer checks the existing host lifecycle separately. [Observations](./observations.json)

## Reproduce

Build and pack the packages from the chosen source commit. Allocate the compatible retained Fabric simulator app. Supply a bare React Native 0.88.1 staging directory with frozen dependencies already present. The script clones the seed and stages the archives and fixture.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/avatar-presentation"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-avatar-frames.XXXXXX")"
bash "$fixture/stage.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT"
(cd "$run/app" && STIM_METRO_PORT=8085 STIM_METRO_CACHE="$run/metro-cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
python3 "$fixture/capture.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$SIMULATOR_UDID" --bundle-id "$BUNDLE_ID" --evidence "$run/evidence"
```

The runner serves the timed PNG, drives real taps through agent-device, and saves native snapshots, original videos, frame samples, source-map hashes, and request timestamps. It uses `ffprobe` and `ffmpeg` for frame decoding without interpolation. The stage script accepts an optional fifth argument for the image server port. Use `--case pulse cold default cached` to repeat the four main trials.

```sh
AGENT_DEVICE_STATE_DIR="$(jq -r .agentDevice.stateDir "$run/metro.json")" \
  agent-device close --shutdown --platform ios --udid "$SIMULATOR_UDID" \
  --session avatar-presentation
(cd "$run/app" && stim stop)
```

## Previously loaded Avatar remount

The iOS fast path is scoped to a successful stock Avatar request followed by a native cache hit. The exact request can reuse that confirmation for ten seconds, with at most 64 tracked entries. The original Image source and cache policy still drive the native request. The full-sized Image can present its drawable while native load owns the public status and callbacks. A native error invalidates the entry and restores the fallback. An unresolved preview gives way to the ordinary loading probe and fallback after 100 ms. Custom render hosts, request headers, reload, and other unsupported source shapes keep the ordinary path.

The `reuse-default` and `reuse-cached` controls warm the source, deliver a real load on a separate stock Avatar, verify the cache, and tap to mount a fresh Avatar for the same request. Run them with `--case pulse reuse-default reuse-cached` for each packed revision. The prior calibrated raw-Image seeding cases `default` and `cached` still exercise the distinct path whose warm entry the Avatar has never confirmed.

The identical fixture captured a pink cache-only remount in two baseline launches. The baseline default remount was already blue in its first recorded mounted samples. With the repair, both remount policies were blue at the first recorded mounted sample across three launches. Each capture retained the one-frame pulse. The cold Avatar still presented pink, and raw-Image-only warming still presented pink under both policies. The sample timing leaves unobserved presentations outside the measured result.

The render-level replay independently checks the requested dimensions before load, callback and status order, exact-source and header isolation, cache-query deduplication, stale callbacks, and error and timeout fallback. The display observations preserve first sampled color, original timing and clock motion. [Warm remount observations](./warm-remount-observations.json)

## Cache warmed by a separate stock Image

The integrated build at `bd594e4c` reproduced the immediate-display gap under both default and cache-only policies. Each warmed Avatar showed one recorded pink frame with the green commit marker, followed by blue. The same run caught the one-frame pulse, the delayed cold fallback and both full-size stock Image controls.

An experimental build at `a47202d20ef7689a6493d175e16c390bb7bc9904` used an asynchronous native cache lookup to allow a stock Avatar Image with fixed dimensions to draw above its fallback. It kept the fallback mounted and the image hidden from accessibility until the real native load event. The source and cache policy remained on the same Image host. Renderer controls covered the ref and callback sequence, concurrent lookups, cache misses, stale requests, headers, reload, custom render and native error. The renderer still found `JD` and no accessible image after a cache hit while native load was pending.

Three launches sampled blue first in both opaque warm modes. The gaps at those six mount edges reached 25–32 ms. A fourth launch recorded a pink cache-only frame before the first blue frame, with a confirmed `disk/memory` hit and no additional HTTP request. Another trial recorded blue on the opaque side and pink, `JD` and the fallback marker through the transparent side of the same image. A small orange dash appears when the fixture has committed the public loaded status. The two counterexample frames precede that marker. The image bytes, event timestamps and original presentation timestamps are recorded separately.

![Cache-only and alpha counterexamples from the overlay trial. The green mount marker is visible next to each tile.](./raw-cache-counterexamples.png)

The core RN 0.88.1 iOS lookup reports a URL response-cache entry. It has no synchronous result for a drawable decoded at the current Fabric host size. Fabric supplies the host layout size to the image request and delivers the decoded image asynchronously. Both Avatar builds reported a 3×3 image in the alpha load event and showed a soft edge when expanded to the full tile. The standalone full-size Image control showed the sharp edge of the same 96×96 source. The fallback remains necessary for a genuine cold load and can be seen through transparent pixels when the image draws first. The overlay is an experiment on a separate revision. The broader pinned line 1133 remains unmet. [Raw-cache observations](./raw-cache-observations.json)

To repeat the comparison, build and pack `bd594e4c` and `a47202d2` separately and stage each using this directory's replay scripts. The ordinary comparison uses `--case pulse cold default cached raw-default raw-cached`. To expose the status marker and layered controls, stage with the optional arguments `18944 layer-controls` and use `--case pulse cold default cached alpha raw-layer-default raw-layer-alpha`. The alpha image's first 40 columns are transparent. The runner samples x=8 and x=86 in the 96-point tile and retains the color at x=55 for the edge comparison. The experimental renderer checks are in `testing/native/avatar-raw-cache.native.test.tsx` on the trial revision.

## Android decoded-memory baseline

The retained Pixel 6 API 36 Fabric app ran the packed public components at `6830ce59`. A separate stock React Native Image mounted and loaded each warm PNG. The fixture skipped prefetch on Android and waited for the public cache query to report `memory`. The runner confirmed the Metro source bytes against the packed archives.

| Trial                        | Cache before mount | First sampled mounted tile | Pink tile samples |
| ---------------------------- | ------------------ | -------------------------- | ----------------: |
| One-frame pulse              | Fixture control    | Pink with purple marker    |                 1 |
| Cold Avatar                  | Miss               | Pink                       |                27 |
| HTTP 404 Avatar              | Miss               | Pink                       |                53 |
| Default Avatar               | Bitmap memory      | Pink                       |                 3 |
| Cache-only Avatar            | Bitmap memory      | Blue                       |                 0 |
| Raw stock Image              | Bitmap memory      | Blue                       |                 0 |
| Avatar with alpha            | Bitmap memory      | Pink                       |                 1 |
| Layered raw Image with alpha | Bitmap memory      | Blue and pink              |                 0 |

The default, cache-only and alpha Avatar mounts issued zero new HTTP requests. In the layered raw control, the first blue sample also showed pink through the transparent region, before the loaded marker. The ordinary alpha Avatar later displayed the tile background through that region. The delayed cold request exposed the fallback before load. The HTTP 404 left the fallback visible and the image absent from accessibility. Replacing the loaded default Avatar's source with a fresh URI issued a GET and committed a new fallback before the replacement loaded.

A second run served candidate JavaScript to the retained APK. The module lookup was absent, and both warm modes again displayed pink. That run captured the pulse, cold and failure controls. Its alpha recording ended before it sampled the blue tile. The material includes the frame timestamps and maximum transition gaps, which prevent drawing conclusions about unsampled frames. The APK hash and development preferences matched after the trials, the reverse mappings were removed, and the read-only emulator returned to its stopped state. [Android observations](./android-decoded-cache-observations.json)

To replay on the assigned retained emulator, use the `android` stage mode and a free HTTP port. Use Stim for the bundle and the same device-state directory for the agent-device session. Preserve the emulator state before adding the temporary reverse mappings.

```sh
bash "$fixture/stage.sh" "$run/app" "$SEED_APP" "$PACKED_ARCHIVES" "$SOURCE_COMMIT" "$HTTP_PORT" android
(cd "$run/app" && STIM_METRO_PORT="$METRO_PORT" stim start --reset-cache --wait 45 --json > "$run/metro.json")
adb -s "$SERIAL" reverse "tcp:$METRO_PORT" "tcp:$METRO_PORT"
adb -s "$SERIAL" reverse "tcp:$HTTP_PORT" "tcp:$HTTP_PORT"
python3 "$fixture/capture.py" --app "$run/app" --metro "$run/metro.json" \
  --serial "$SERIAL" --bundle-id com.helloworld --session avatar-android --evidence "$run/evidence"
```
