# Field.Error and Tabs.Panel animations on iPhone

The replay used the retained RN 0.88.1 Fabric Debug app on an iPhone 17e simulator running iOS 27.2. Both runs used the same fixture and installed executable. Metro matched the bundled fixture and native modules to the integrated `74e9dd6f` archives and the `5f9498c3` archives from before both changes. [Capture receipts](observations.json)

| Pinned Base UI case              | Integrated Fabric result                                                                                                                             | Baseline                                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `FieldError.test.tsx:316`, entry | Tapping Show attached the error host with the starting marker. Rendered opacity rose from 0.115 to 0.542 to 1.000.                                   | The host mounted with the starting marker. Its configured initial opacity stayed at zero because the entry callback never ran. |
| `FieldError.test.tsx:374`, exit  | Tapping Hide applied the ending marker. The same 96 × 28-point host painted at 0.901 and 0.474 opacity, then detached after the animation completed. | The already transparent host applied the ending marker and detached 8 ms after the tap.                                        |
| `TabsPanel.test.tsx:149`, entry  | Tapping Two attached the new panel with the starting marker. Rendered opacity rose from 0.107 to 0.534 to 1.000.                                     | Panel Two mounted with the starting marker and its configured initial opacity stayed at zero.                                  |
| `TabsPanel.test.tsx:201`, exit   | Panel One applied the ending marker. The same 96 × 28-point host painted at 0.901 and 0.474 opacity, then detached after the animation completed.    | Panel One detached 11 ms after the tap. No intermediate fading frame was observed.                                             |

In the switch-back control, a second real tap interrupted Panel One's 7.2-second exit. Animated reported `finished: false` and the same Fabric tag remained visible at 0.542 pixel opacity after a deliberately late completion and after the original exit deadline. The fixture stops the fade at its interrupted value. On the baseline, switching away removed Panel One and switching back attached a new host.

The regular fades use 2-second linear React Native Animated timing to expose intermediate frames. The fixture records native window measurements, tags, and Animated values. The video verifier aligns the video to the black or white marker changed by each tap and reads six-by-six point samples against black and white reference patches in the same frame. Fractional pixel opacity and the matching Animated measurements agree within 0.04. When the screen holds a frame, the recorder keeps that frame displayed until the next frame timestamp. Final accessibility snapshots independently identify the visible tabs. Tabs can reassign a ref during selection commits while retaining the same native tag.

The native completion callback is the counterpart to the upstream entry tests' DOM `transitionend` observation. The device replay leaves browser CSS stylesheet discovery, keyframe application, DOM transition event delivery, browser layout and browser paint unverified.

## Reproduce

Use an exclusively available simulator in Shutdown with the retained Fabric app installed. Supply the two pairs of archives and a compatible retained-app staging directory. Stim serves JavaScript for each case. Agent-device launches the installed app, performs the taps, records the screen, restores preferences, and returns the simulator to Shutdown. The capture stops its own Metro at the end. No build or installation of the native binary is needed.

```sh
fixtures="$PWD/packages/dev/improve/rnbase-ui/testing/device"
replay="$fixtures/field-tabs-presence"

bash "$fixtures/range-indicators/stage.sh" "$out/baseline/app" "$seed" "$baseline_archives" \
  5f9498c30541a7578937830af0e623fee9188a14
bash "$fixtures/range-indicators/stage.sh" "$out/candidate/app" "$seed" "$candidate_archives" \
  74e9dd6f22e8c91a0636f00fdcd27b0c0c2ec551
for kind in baseline candidate; do
  run="$out/$kind"
  cp "$replay/App.jsx.template" "$run/app/App.jsx"
  (cd "$run/app" && STIM_METRO_CACHE="$run/cache" stim start --reset-cache --wait 45 --json > "$run/metro.json")
  python3 -B "$replay/capture.py" "$run" --udid "$simulator_udid"
done
python3 -B "$replay/replay.py" --capture-root "$out" > "$out/observations.json"
```

The pixel extraction uses FFmpeg and FFprobe. The checked-in receipt can be verified with Python alone.

```sh
python3 -B "$replay/replay.py" --verify "$replay/observations.json"
```
