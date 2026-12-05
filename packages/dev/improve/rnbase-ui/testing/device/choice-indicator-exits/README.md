# Choice indicator exits on iPhone

The retained iPhone 17e simulator ran the public Checkbox and Menu exports from React and Utils archives built at published trunk `d47a0424`. React Native 0.88.1 ran the fixture in Hermes and Fabric. The capture compares active Metro source-map bytes with both archives and uses agent-device for taps, accessibility snapshots, and display video.

Each trial changes a controlled checkbox or radio selection while retaining the surrounding controls. A React Profiler samples the original native tags and Fabric `isConnected` results at each commit. The probe takes its initial Menu tags after portal positioning, since the open portal can replace its first placement hosts. The video independently shows when the marked indicator pixels fade or disappear. The late control adds 950 ms to one of ten native-driver fades. It distinguishes a single detached batch from a visible remaining indicator and a later final removal.

| Pinned declaration                                         | Native observation                                                                                                                 | Original browser boundary                                                                                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkbox **101** and Menu Checkbox **43** / Radio **41**   | Controlled selection removes the indicators with no registered exit.                                                               | DOM host absence after the original click. Both Menu tests intercept and drain the initial `window.requestAnimationFrame` queue before the click. |
| Checkbox **131** and Menu Checkbox **96** / Radio **101**  | Native Animated finishes, the indicator fades, and the original `keepMounted` host remains connected.                              | These tests wait for the CSS `animationend` event. Checkbox line 131's title mentions removal, while the assertion checks only the callback.      |
| Checkbox **255** and Menu Checkbox **155** / Radio **165** | The ending state retains the original host for the native fade, and Fabric removes it after completion.                            | The immediate DOM `data-ending-style` query after `fireEvent.click`, CSS keyframe resolution, and subsequent DOM absence.                         |
| Checkbox **302**                                           | The ten original hosts disconnect together at the React Profiler boundary. The late control records the intermediate count of one. | The original starts ten 1 ms CSS keyframes and checks DOM query counts inside the browser Profiler.                                               |

The device recorded connected counts of `[10, 10, 0]` for simultaneous exits and `[10, 10, 1, 0]` for the late control. At the late control's distinguishing sample, nine tiles matched the white background and the last was still gray. The Checkbox `keepMounted` label was visible in the accessibility snapshot during the fade and absent at zero opacity. Its native tag and Fabric connection were still present.

The Menu indicators stayed out of the accessibility snapshots while their parent items supplied the checked state. In the nested no-animation fixture, the popup label included Radio A and Radio B, while the individual radio rows were absent from the snapshots before and after selection. The one-popup control exposed both radio values, preserved the popup, and removed both outgoing indicators. Its first sampled frame with the action marker showed both slots clear. The nested fixture reached the same visual and Fabric removal result. [Follow-up on the two-popup accessibility finding](../menu-radio-ios/README.md)

The opacity measurements sample simulator displays at original video timestamps. They complement the React commit and Fabric shadow-tree observations. Intervening display frames, individual UIKit mounting transactions, external accessibility-service delivery, and other platforms remain outside this capture. [Device observations](observations.json)

## Replay

Use a retained React Native 0.88.1 Fabric simulator app. Stage the archives with the existing packed fixture helper, then serve the fixture through an isolated Stim Metro.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/choice-indicator-exits"
bash "$fixture/../upstream-e2e/stage.sh" "$run/app" "$seed" "$archives" "$source_commit"
cp "$fixture/App.jsx.template" "$run/app/App.jsx"
(cd "$run/app" && STIM_METRO_PORT="$metro_port" STIM_METRO_CACHE="$run/cache" \
  stim start --reset-cache --wait 45 --json > "$run/metro.json")
python3 "$fixture/capture.py" --app "$run/app" --metro "$run/metro.json" \
  --udid "$simulator_udid" --evidence "$run/evidence"
```

Use the retained app's existing debug Metro settings for the chosen port. The runner keeps its original videos, sampled pixels, raw accessibility snapshots, and Fabric traces. Close its named agent-device session and stop its Stim workspace after capturing.
