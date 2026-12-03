# Native Avatar presentation replay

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
