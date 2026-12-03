# ScrollArea track insets on iPhone

The four cases use Base UI revision `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the public `@rnbase-ui/react/scroll-area` export. The retained React Native 0.88.1 Fabric app ran on an iPhone 17e simulator with iOS 27.2. Both axes use the original viewport and content dimensions and the same inset styles. Native frame values below are in points. [Pinned originals](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/scroll-area/root/ScrollAreaRoot.test.tsx) · [Capture and package receipts](observations.json)

| Source line | Fixture                                                                | Before                                                                                          | Repaired                                                                                                                          |
| ----------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 361         | 200 × 200 viewport, 1000 × 1000 content and both 10-point overlay bars | Both tracks span 200 points. Both mounted viewport and content boxes preserve their dimensions. | Both boxes and tracks measure the same, and a direct UIKit pan scrolls each axis.                                                 |
| 386         | 200 × 200 viewport and eight points of scrollbar padding at each end   | 38⅓-point thumb and no clearance from the track ends.                                           | 35⅓-point thumb and eight points of clearance at each end.                                                                        |
| 428         | 390 × 390 viewport and 11-point scrollbar margins at each end          | 360-point tracks and 140⅓-point thumbs.                                                         | Yoga still reserves 11 points at the leading edge and 19 points at the trailing edge, including the eight-point corner allowance. |
| 470         | 200 × 200 viewport and eight-point thumb margins at each end           | 38⅓-point thumb. At maximum offset the thumb extends eight points beyond the track.             | 35⅓-point thumb and eight points of clearance at each end.                                                                        |

The plain control keeps its 192-point tracks, 38⅓-point thumbs and zero track clearance. The asymmetric control combines 7/15 points of padding with 3/9 points of thumb margin. The fixed thumbs leave 10 points at the start and 24 at the end. All five thumb fixtures reached the full 800-point extent on both axes, or 610 for the 390-point fixture. The overlay control uses actual viewport pans and records movement on both axes. UIKit owns viewport pan, bounce and native indicator behavior. The insets apply to the composed scrollbar and its thumb.

A named headless Camoufox session checked the packed web export. It measured `0px` on the overlay content wrapper’s left, right and bottom padding. The original CSS custom properties measured 36.8 px for both the padding and thumb-margin cases and 143.52 px for the scrollbar-margin case on both axes. The packed web files matched byte for byte. Native length follows the real Yoga track extent, including its corner allowance. CSS computation and the browser content wrapper remain browser assertions.

The packed renderer passed 165 ScrollArea cases in 13 suites, including four exact mappings marked `dedicated-partial` and one inset-aware drag control. The baseline failed the new padding, thumb-margin and inset drag checks. All four ScrollArea family tests and both packed strict native consumer type checks passed. The retained iPhone also passed the existing six-mode snap replay. The horizontal track reached 900 during contact and settled at 1000 after release. The 34-point thumb drag reached 168⅓ during contact and settled at 200. The plain and caller-overridden tracks stayed at 900, and the ordinary viewport gesture settled at 400. The alert trial delivered responder release, and the renderer verifies the termination path separately. [Snap replay](../scroll-area-snap/README.md)

## Device replay

Use two directories of public packs named `react.tgz` and `utils.tgz`, the compatible retained app consumer, and the explicitly released simulator in Shutdown. Set `RUN`, `PACKS`, `SEED`, `SOURCE` and `IOS_UDID` for each archive. The app build, preferences, claims and power state were restored or preserved. Stim released the isolated Metro listeners after each run.

```sh
fixtures=packages/dev/improve/rnbase-ui/testing/device
python3 "$fixtures/scroll-area-snap/stage.py" "$RUN" "$PACKS" "$SEED" --source "$SOURCE"
sed "s/__RNBASE_SOURCE__/$(jq -r .fingerprint "$RUN/package-bytes.json")/" \
  "$fixtures/scroll-area-insets/App.jsx.template" > "$RUN/app/App.jsx"
(cd "$RUN/app" && STIM_METRO_CACHE="$RUN/cache" stim start --wait 45 --json > "$RUN/metro.json")
port="$(jq -er .port "$RUN/metro.json")"
curl -fsS "http://127.0.0.1:$port/index.bundle?platform=ios&dev=true&minify=false" -o "$RUN/ios.bundle"
python3 -B "$fixtures/scroll-area-insets/capture.py" "$RUN" --udid "$IOS_UDID"
(cd "$RUN/app" && stim stop --json > "$RUN/metro-stopped.json")
```

Run `verify.py` with the before capture, before packs, fixed capture, fixed packs and Camoufox readings. The live logs, bundle, original agent-device snapshots, Jest reports and source audit are in `/tmp/rnbase-ios-scroll-insets.HoG81E84`.
