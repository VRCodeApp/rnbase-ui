# ScrollArea snapping on iOS

The pinned Base UI source is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The replay uses the retained RN 0.88.1 Fabric app `dev.improve.rnbase.fabric21dff9` on iPhone 17e iOS 27.2. The app resolves the packed public ScrollArea export through Stim Metro. The fixture measures the rendered track and thumb, logs Fabric responder and ScrollView events, and reads the rendered endpoint from agent-device.

| Matched device input                            | Parent `b287613b`                    | Candidate `87834421`                                                        | Repair `74f2d6a4`                             |
| ----------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------- |
| Horizontal track hold at the 900-point midpoint | 900 during contact and at release    | Policy suspended during contact and restored at release. Offset stayed 900. | 900 during contact, then 1000 after release   |
| Vertical 34-point thumb drag                    | 168.33 during contact and at release | 168.33 during contact and at release, with interval policy restored         | 168.33 during contact, then 200 after release |
| Unsnapped track hold                            | 900                                  | 900                                                                         | 900                                           |
| Track with caller replacement of the snap stops | 900                                  | 900                                                                         | 900                                           |
| Ordinary viewport gesture                       | 400 after the native gesture         | 400                                                                         | 400                                           |

The horizontal fixture reports a 400 × 200 point viewport, 2000-point content and an 80-point thumb. Ten 200-point peers supply the native snap geometry. The 400-point track extends past the screen’s right edge, and the x=220 midpoint and all replay touches are on screen. The unrelated peer ScrollArea retains its 200-point interval throughout. The fixed midpoint resolves the equal distance to 800 and 1000 toward the latter.

The release correction uses explicitly configured offsets, start-aligned intervals, or the viewport length for paging. The native hosts retain responsibility for other alignments and automatic child snapping. Ordinary viewport gestures keep the platform's native snapping path.

The UIKit alert and follow-up Home trial both delivered a normal responder release to the thumb. The iOS responder-termination assertion remains unverified on-device. The packed renderer independently exercises termination and verified that it restores the policy without issuing a new scroll command. Chromium CSS snap style, DOM pointer dispatch and pointer capture remain browser assertions. Android RTL passes the packed renderer offset test. The device capture covers iOS. [Exact source cases](cases.json) · [Native receipts](observations.json)

## Replay

Use the explicitly released simulator with the retained Fabric app installed. Keep the three package sets in separate folders with filenames `react.tgz` and `utils.tgz`. The seed is a bare RN 0.88.1 consumer with the same registered `HelloWorld` component and installed dependencies. Stage each source commit into a separate scratch directory before running its fixture. The source fingerprint observed on-device incorporates the React archive hash, and the Metro resolution records the public and internal native module hashes.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/scroll-area-snap"
python3 "$fixture/stage.py" "$run_dir" "$pack_directory" "$seed_app" --source "$source_commit"
(
  cd "$run_dir/app"
  stim start --wait 45 --json > "$run_dir/metro.json"
  trap 'stim stop' EXIT
  port="$(jq -er .port "$run_dir/metro.json")"
  curl -fsS "http://127.0.0.1:$port/index.bundle?platform=ios&dev=true&minify=false" \
    -o "$run_dir/ios.bundle"
  python3 "$fixture/capture.py" "$run_dir" --udid "$ios_udid"
)
python3 "$fixture/verify.py" "$baseline_run" "$candidate_run" "$fixed_run"
```

The device session closes after each capture. When starting from a shutdown simulator, boot it with agent-device before the matrix, save the retained app's preference plist, and restore the plist after returning the simulator to shutdown. The replay requires no binary build or install. The original trace, images, pack files, inventory audit and restoration evidence are in `/tmp/rnbase-scroll-area-ios-snap.ZUJRsDh2`.
