# Android Drawer replay

Use the handed-off Android emulator and previously installed Fabric Debug application. This fixture supplies JavaScript through Stim Metro. It does not build, install, or modify the APK. The app’s registered component name and Metro configuration come from a compatible bare React Native debug consumer. The pack directory contains the exact public `react.tgz` and `utils.tgz`.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/drawer-android"
run="$(mktemp -d /tmp/rnbase-drawer-android.XXXXXXXX)"
bash "$fixture/stage.sh" "$seed_app" "$packed_packages" "$run/app"
cd "$run/app"
stim start --json > "$run/metro.json"
python3 "$fixture/replay.py" "$run/metro.json" "$run/evidence" --serial "$android_serial"
python3 "$fixture/verify.py" "$run/evidence"
stim logs --errors --json
stim stop
```

Use the serial from the explicit warm handoff and ensure the original software keyboard is present. The replay uses `--no-test-ime` to preserve Gboard and records touch and pan inputs through agent-device. `--phase ime`, `--phase inset`, `--phase compare`, `--phase nested`, `--phase edge`, and `--phase exit` run one scenario independently. The public focus control for the lower field deliberately makes an imperative native focus request, while the upper field is reached by a finger tap. `read-ime` publishes an accessibility-readable JSON sample and timing records are streamed as `DRAWER_ANDROID` console logs. Rectangles, keyboard coordinates, and offsets use React Native points. Agent-device touch coordinates are Android screen pixels.

For comparison with the retained-width regression, stage the same fixture and original packed public package in a separate app directory, then run the `exit` phase against that Stim port and verify with `--before-resize-fix`. The same debug APK loads both bundles. The package, fixture, and input receipts are available alongside the measurements. Preserve any preexisting emulator keyboard and debug-server preferences during the handoff.

## Retained Android capture

The Pixel 6 API 36 emulator ran the retained React Native 0.88.1 Fabric APK. Both package tarballs were resolved from Metro's packed native exports. The APK checksum stayed `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`. [evidence.json](evidence.json) records representative raw points, input receipts and callback timestamps. On the originating machine, the complete snapshots, Gboard screenshot, Stim timeline, action receipts, and restored settings are in `/tmp/rnbase-drawer-android.a8fr936O`.

| Device case          | Measured result                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native tap and retap | A 26-point pan moved the scroller 18.29 points and canceled the contact without focus. The next tap delivered focus at release and opened Gboard. A second tap delivered start and end with no extra focus transition or scroll command.                                                                                           |
| Edge-to-edge window  | The Android root stayed at 914.29 points. Gboard measured 312.38 points with its top at 577.90. One native command moved the lower field to offset 391.24 and its bottom to 569.90.                                                                                                                                                |
| Inset-aware layout   | The same delivered IME frame reflowed the Drawer viewport from 914.29 to 577.90 points. The stock scroller revealed the lower field at offset 46.86 without a provider scroll command. Hiding Gboard restored the viewport to 914.29.                                                                                              |
| Provider off and on  | With identical overlapped geometry and Gboard open, the control lower field ended at 659.05 with no motion. With the provider, content height rose from 492.95 to 697.90, one command settled at offset 89.14, and the focused field ended at 569.90, 8 points above Gboard. Hide removed the extra content height.                |
| Nested ScrollViews   | Horizontal and vertical native offsets reached 127.24 and 118.48 with both drawers open and zero close requests. The vertical view returned to offset zero. Two separate fresh downward edge attempts recorded helper injection but no app touch start, popup movement or request. The physical edge dismissal check remains open. |

The inset-aware replay applies the measured Gboard frame to the Drawer through a native layout update. Android's edge-to-edge root stays full-screen in this APK. The callback timestamps in the trace are observed in JavaScript and include scheduling delays. The covered field's scroll command was observed 611 ms after focus in the edge-to-edge run and 2,073 ms in the provider comparison. These are measurements of the captured run.

Use `--phase inset` for the real frame-driven reshape and `--phase compare` for the provider control. The recorded `--phase nested` and `--phase edge` verifiers return a failure for the unresolved edge assertion. The prepared `exit` phase allows comparison of retained-width package versions and was not run in this Android capture. Browser VisualViewport, CSS centering, event cancellation, and click synthesis remain in the source ledger.

## System Back and retap

Pass `--phase retap-after-back` to the replay to isolate the native IME reopen check. The verifier requires two distinct touch-start and touch-end pairs, a real IME hide event while focus stays in the upper field, and a later keyboard frame and measured visible field after the retap.

The recorded attempt reached the packed Fabric fixture after a cold boot, and its layout measured a 914.29-point viewport. Agent-device timed out before delivering any field touch or system Back event. The Gboard reopen and visibility assertions remain unverified. The prior IME and nested-scroll receipts are unchanged.
