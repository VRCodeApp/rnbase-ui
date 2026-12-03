# Android TalkBack modal sibling exposure

The fixture uses the public packed `PortalHost`, `Dialog` and `AlertDialog` exports. The background controls stay visibly rendered at fixed coordinates. The first Dialog uses the same popup and geometry in modal and nonmodal sessions. The caller can independently hide its middle child with Android's `importantForAccessibility="no-hide-descendants"`. A nested AlertDialog shares the portal host, and its panel leaves the first panel visible for touch exploration. Both popups use `initialFocus={false}` and `finalFocus={false}` as in the mounted modal-sibling fixture.

The probe follows the installed TalkBack service's green accessibility-focus outline across hardware touch exploration and right swipes. For a positive activation control, a double tap well below the controls delivers a click with `target` and `timeStamp` to the outlined background button. A direct touch with TalkBack off reports touch start and end and the pointer-derived press payload. App state and close callbacks establish which owner opened or released. Agent-device's inspection tree included both the caller-hidden child and the modal's underlying controls in the TalkBack-off probe, so tree presence alone cannot establish reader exposure.

## Observed focus

- The nonmodal Dialog stayed open while TalkBack reached both ordinary background buttons. With the modal Dialog open, TalkBack instead reached **First panel**, **First choice**, **Open nested alert** and **Close first**. Sweeping the same background coordinates left the outline on **First choice**. A further right swipe from **Close first** stayed there.
- With both owners open, TalkBack reached **Second panel**, **Second choice**, **Release first owner** and **Close second**. Sweeping the still-visible first choice and ordinary background left focus on **Second choice**. Closing the alert first restored the first panel and its controls while the background stayed hidden. Closing the Dialog first kept the alert and the same underlay exclusion in place until the final close.
- After the last close, TalkBack regained both ordinary controls. It skipped the caller-hidden child before and after the modal session. Toggling the caller setting exposed the child to the same right swipe and TalkBack activation. The next modal hid that exposed child until close.

The reader opened the first modal through a hardware double tap. The replay used separately marked direct app touches to open and close the nested owner and to release either owner in a predictable order. During setup, a hardware double tap with the nested trigger outlined left it closed, while the direct app touch reported `trigger-press`. That setup probe did not establish why the reader activation failed. The focus and navigation after opening used TalkBack with the service continuously bound. [Input, outline and state receipts](evidence.json)

![TalkBack focus during the nonmodal, modal, nested and caller-hidden controls](talkback-focus.png)

## Pinned source and scope

The package source is `d2fe949a21d7cfb1065ee254383765ae5cd8a1bd`. The archives matched the recorded SHA-256 values and the staged native distribution matched the generated files byte for byte. Metro required the packed native exports. The test used the retained Android 16 `stim-app` emulator, RN 0.88.1 Fabric Debug APK, TalkBack 16.0.0.738667889 and a 1080 × 2400 screen at 420 DPI.

The original rows are in `packages/react/src/utils/popups/focus/markOthers.test.ts` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The native renderer's [mounted exposure fixture](../../native-conformance/modal-sibling-exposure.native.test.tsx) passed eight cases. Its [Fabric bridge control](../../native-conformance/modal-sibling-fabric.native.test.tsx) also passed under the Android and iOS view configurations. That control uses real ReactFabric host props and a stubbed commit endpoint. Its iOS result covers the payload, while the device lane exercises Android only.

| Original row                                     | Device boundary                                                                                                                                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 8, single call                                   | TalkBack reached the first popup, skipped its underlay and reached the same ordinary controls again after release.                                                                                           |
| 23, multiple calls                               | The nested AlertDialog displaced the first Dialog from TalkBack traversal while both owners were open.                                                                                                       |
| 55, out of order cleanup                         | The device probe closes the earlier owner while the newer owner remains open. The mounted renderer also tests releasing modality while both targets stay mounted.                                            |
| 116, last ARIA lock alongside a marker-only lock | The native probe exercises two common-host owners. Marker-only DOM locks and `data-base-ui-inert` belong to the browser row.                                                                                 |
| 152, externally owned hiding during overlap      | The caller-hidden child stays between the two visible ordinary controls before and after owner release. Native hiding applies on a managed ancestor and a separate caller ancestor.                          |
| 214, re-reading external hiding                  | The device reached the child after the caller exposed it, skipped it during a later modal and reached it again after close. The mounted renderer exercises all three lifetimes and both native caller props. |
| 236, unrelated active lock                       | The mounted renderer exercises the separate PortalHost destination.                                                                                                                                          |

Browser-only residuals also include DOM attribute counters on the same node, mark-only overlap (87 and 182), live-region and script exceptions (260, 285 and 306), and shadow-host traversal (327 and 348). The TalkBack device result covers the observed focus and activation path. Speech audio, announcement timing, and the full accessibility-event stream were outside this capture.

## Replay

Take an exclusive handoff of the retained emulator and its `com.helloworld` APK. Record its initial power and launch state, SHA-256 of the installed APK, complete secure settings, reverse ports, TalkBack notification permission, and app preference bytes. Use the existing bare RN seed with its dependencies and the pinned packages named `react.tgz` and `utils.tgz`.

```sh
bash stage.sh "$seed" "$packs" "$run/app"
cd "$run/app"
stim start --json > "$run/metro.json"
export AGENT_DEVICE_STATE_DIR="$(jq -er '.agentDevice.stateDir' "$run/metro.json")"
agent-device open com.helloworld --platform android --serial "$serial" \
  --session modal-siblings --foreground --no-test-ime --metro-host 10.0.2.2 \
  --metro-port "$(jq -er '.port' "$run/metro.json")"
```

Use the 1080 × 2400 fixture and wait for the current launch's `environment` event in `stim logs --source client`. With TalkBack off, capture the baseline outline and a normal hardware tap on Open modal, then close the popup. Bind TalkBack and confirm `touchExplorationEnabled=true`, `serviceHandlesDoubleTap=true` and the bound TalkBack service in `adb shell dumpsys accessibility`. If the Android Accessibility Suite notification prompt appears, decline it temporarily and restore the previous flags afterward. Restart the app through the same session, wait for the reader-enabled launch receipt, and establish a settled baseline before sending gestures.

Run the action list on the retained AVD. The long right swipes at y=1940 navigate TalkBack, and the short sweeps inside control bounds exercise touch exploration. Double taps at y=1940 activate the current outline. The direct agent-device app touches are labeled separately in the receipt. Capture the outline after the input settles, especially during host load and after a portal mounts. Confirm the intended outline immediately before each activation.

```sh
bash "$fixture/replay.sh" "$run" "$serial"
python3 "$fixture/evidence.py" "$run" --steps-only > "$run/replay-evidence.json"
```

Stop the app and release the agent-device claim. Restore secure settings, permission flags and preference bytes, then verify the APK hash and reverse mappings. Stop private Stim Metro and return the retained emulator to its original power state. Keep the Gboard configuration by using `--no-test-ime` throughout.

The recorded release restored all three preference files byte for byte, the full secure-settings snapshot and launcher. The APK hash and reverse mappings matched intake. The temporary notification denial was cleared, and the checked IME was still Gboard. The agent-device claim and Metro port were released, and the emulator returned to shutdown.
