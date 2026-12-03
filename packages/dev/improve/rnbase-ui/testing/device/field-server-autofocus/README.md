# Field autofocus on server render and fresh native mount

The pinned Base UI test at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` is `packages/react/src/field/control/FieldControl.test.tsx:662`. Its browser fixture renders an HTML `autofocus` attribute, focuses the server-rendered input, and hydrates that same focused DOM node. The three browser steps remain browser-only in the exact-title native mapping.

Real `react-dom/server` dispatch reaches the native public Field render callbacks. They receive `autoFocus: true` on the requested editor and `false` on the opt-out control. Server rendering attaches no editor ref and reports no focus. The fresh React Native renderer mount uses the default public hosts. It observes the forwarded prop, then checks that delivered focus and blur events update `Field.Root`, `Field.Control`, and `Field.Label` on the same mounted hosts. The renderer also checks disabled state, label activation, and stale blur or unmount from a previous focus owner.

In a separate strict renderer mount, the editor ref marks the same stock TextInput focused through React Native's focus coordinator before Field's initial layout effect. Field publishes focus on all three parts without a delivered `onFocus`. This exercises the host focus query at registration. React Native updates its JavaScript focus state when it requests focus, so this observation establishes what Field can read at registration. The device trace independently establishes subsequent iOS focus.

## Retained iPhone 17e

The iOS 27.2 simulator ran the existing React Native 0.88.1 Fabric binary with public exports from the exact baseline archives at `6c2c4b009f12aa7f568df96624ffdb1f7ceee61d`. A local rebuild reproduced both archive hashes. The running app reported the isolated Metro URL. Metro's source map matched the fixture, public Field entry, Root, Label, Control, focus hook, and utils callback to the staged files and archives. The installed executable hash matched before and after. [Provider and executable identity](identity.json)

| Scenario                    | Observed behavior                                                                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh stock `autoFocus`     | React Native reported `isFocused() === false` at the first JS layout sample. One native focus event followed, then all three Field parts reported focused. Agent-device found the named `RCTUITextField` focused and typed `auto` before any editor tap.      |
| Blur and label press        | A tap on the outside editor delivered blur and cleared all three Field states. A tap on the stock Field.Label delivered focus again and typing appended `label` to the original value.                                                                        |
| Early ref focus             | The ref callback requested focus once on the new editor. `isFocused()` immediately became true. The initial layout sample and all three Field states preceded the delivered native focus event. Agent-device then found the editor focused and typed `early`. |
| Plain and disabled controls | The plain mount stayed unfocused. The disabled control stayed unfocused with `autoFocus` and after pressing its label.                                                                                                                                        |

The early ref trace records JavaScript focus state at registration. The native accessibility snapshot and accepted typing establish iOS focus by the time of the observation. The exact instant UIKit became first responder relative to Field registration was outside the sampled interval. Android, physical hardware, and same-tree browser hydration were outside this run. [Focus timeline and native accessibility observations](traces.json)

The replay restored the original app preference bytes and returned the simulator to Shutdown. The agent-device session closed with no remaining session or device claim. Stim shut down its supervisor and released port 18263, which had no listener afterward.

## Packed regression checks

The unmodified baseline passed all 180 packed Field conformance tests across 12 suites and 26 packed native Forms tests. The scoped catalog matched 171 upstream runs and nine supplemental runs, with no duplicates, unmatched results, or pending cases. Both strict native resolution modes passed. The change adds the audit and test coverage.

Three separate negative runs changed a single behavior in copies of the unpacked baseline archive. Withholding `autoFocus` failed the server-intent assertion. Withholding the initial focus query failed the early registration case. Withholding the Field `onFocus` state update failed the fresh-mount, label and multi-control cases while early registration still passed.

## Replay

Stage the same React and utils archives into a clean JavaScript copy of a compatible retained app. Use an exclusively available shutdown simulator and a free Metro port. The runner uses agent-device to boot and close the simulator, then restores the app preferences and rechecks the executable.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/field-server-autofocus"
bash "$fixture/../upstream-e2e/stage.sh" "$OUT/ios-app" "$SEED" "$ARCHIVES" "$SOURCE_COMMIT"
cp "$fixture/App.jsx.template" "$OUT/ios-app/App.jsx"
trap '(cd "$OUT/ios-app" && stim stop)' EXIT
(cd "$OUT/ios-app" && STIM_METRO_PORT="$PORT" STIM_METRO_CACHE="$OUT/metro-cache" \
  stim start --reset-cache --wait 45 --json > "$OUT/metro.json")
python3 -B "$fixture/replay.py" "$OUT" --udid "$UDID"
```

Run `python3 -B "$fixture/replay.py" "$fixture" --verify` to check the recorded observations without a device.
