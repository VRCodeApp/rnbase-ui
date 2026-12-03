# Android NumberField replay

This fixture serves local archives of `@rnbase-ui/react` and `@rnbase-ui/utils` to a retained React Native 0.88.1 Fabric debug app. It uses the app’s existing native binary. The staged directory has its own Metro and copies the retained app’s dependencies before extracting the supplied archives.

```sh
bash stage.sh "$retained_app" "$react_archive" "$utils_archive" "$source_revision" "$new_app"
cd "$new_app"
stim start --json > "$evidence/metro.json"
```

Use the assigned emulator. Record the installed APK digest, the debug Metro preference, the input method, and the reverse mappings before launching. Use the Metro port and agent-device state directory from the receipt. With the debug app `com.helloworld`, the stock emulator routes to the host at `10.0.2.2`.

```sh
export AGENT_DEVICE_STATE_DIR=$(jq -er .agentDevice.stateDir "$evidence/metro.json")
metro_port=$(jq -er .port "$evidence/metro.json")
agent-device open com.helloworld --platform android --serial "$serial" --session "$session" \
  --metro-host 10.0.2.2 --metro-port "$metro_port" --no-test-ime --foreground
python3 "$fixture/replay.py" --serial "$serial" --metro "$evidence/metro.json" \
  --session "$session" --output "$evidence/replay"
```

The fixture logs its source revision and archive hashes after mount. `resolution.ndjson` lists the actual native module paths. Retain the received Android bundle and hash it alongside the archives. `replay.py` records native accessibility snapshots for focused input and visible text, then uses the fixture’s delivered selection events and value callbacks for selection and commit assertions. Use `--group editing`, `--group steps`, or `--group pointer` for a focused replay. The output records successful, failed, and unavailable checks for comparison.

The keyboard actions use Android key events. The fixture requests soft keyboard suppression in the hardware cases, though the retained Android input can still show Gboard. The `pad` case explicitly allows the stock keyboard to open. Pointer evidence requires a delivered React Native pointer payload. A mouse-source injection can become a responder tap when the retained binary disables pointer dispatch. Android clipboard service capability, OS autofill availability, and wheel delivery require independent checks.

Close the replay’s agent-device session, restore the original app preference and reverse mappings, and stop the staged Metro. Follow the device owner’s handoff instructions for the emulator itself.

## Clipboard, autofill, and wheel boundaries

The retained Android Fabric replay used the public NumberField and Field exports from `d046f53b`. The [measured observations](transports-evidence.json) include the package and APK digests, the staged Metro bundle, editor focus and text, and the delivered selection and callback data.

| System action                                                                                        | Measured result                                                                                                                        |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Copy `9` from the stock TextInput and paste over the focused NumberField selection `[1, 2]` in `123` | Visible `193`, caret `[2, 2]`, one numeric change to `193` with reason `input-change`                                                  |
| Copy `5` and paste at the end of `123`                                                               | Visible `1235`, caret `[4, 4]`, one numeric change to `1235` with reason `input-change`                                                |
| Paste from an empty emulator clipboard into the focused editor at `12`                               | Visible `12`, caret `[2, 2]`, zero change or commit callbacks                                                                          |
| Type `7` into the empty focused editor and cancel its numeric change                                 | Visible draft `7`, one attempted `input-change` to `7`, zero validation or commit callbacks                                            |
| Send one mouse wheel notch in each direction over the focused editor with `allowWheelScrub`          | Ancestor scroll offsets of `64` and then `0` logical points. The editor kept focus and value `4`, with zero change or commit callbacks |
| Press ArrowUp on that same focused editor                                                            | Visible `5`, one `keyboard` change and commit                                                                                          |
| Pan across the ScrubArea in the same fixture                                                         | Responder input changed the value to about `6.734` and committed once with reason `scrub`. No virtual cursor host was present          |

### Replay the transport checks

Use the staged app above with a test-owned Android clipboard whose original state can be restored. The Android 16 shell clipboard command used by agent-device returned `UNSUPPORTED_OPERATION`. This run checked the empty emulator text clipboard with the emulator controller's `getClipboard` RPC and restored it with `setClipboard` after each successful paste. The stock editors performed the clipboard actions.

1. Press **paste** and focus **Test clipboard source**. Send Ctrl+A and Ctrl+C with `adb shell input keyboard keycombination`. Focus **Number editor**, press Home and Right, and select one character with Shift+Right. Check the trace before and after Ctrl+V. For the append case, replace the copy source with `5` and press End in the editor before pasting. The **pad** case starts at `12` for the empty clipboard control.
2. Press **canceled**, focus **Number editor**, and send Android `KEYCODE_7`. This is a keyboard control. A configured Android autofill service was present, and the replay supplied no OS autofill dataset. The two renderer rows check the distinct single- and multiple-character TextInput edit payloads and preservation of autofill hints.
3. Press **wheel** and focus **Number editor**. Use the editor's current Android snapshot bounds for `adb shell input mouse scroll <x> <y> --axis VSCROLL,-1`. Locate it again for `VSCROLL,1`. Inspect the fixture's `scroll` log and the editor trace. Run ArrowUp as the focused change control. In a fresh **wheel** case, pan horizontally inside **Scrub** with agent-device and observe the scrub commit.

The pinned input tests at lines 1947 and 1977 require a browser clipboard getter to throw. They separately assert an uncanceled paste with one warning and one exact warning with a null React owner stack and a trailing space. The line 2006 test dispatches a DOM event with `clipboardData: null` and expects one unchanged `input-paste` callback. Android's empty clipboard control and its successful edits each came through the stock editor. React Native 0.88.1 exposes neither the DOM clipboard getter nor that paste event. iOS tracks `textWasPasted` internally, and its public Fabric TextInput change payload omits that flag.

The canceled autofill original at NumberFieldRoot line 2647 expects a hidden control to submit `7`, keep the visible editor empty, and validate `7`. The stock TextInput change payload carries no origin. The [opt-in Android autofill replay](../../native-conformance/android-number-field-autofill/README.md) uses a separate platform signal before the editor changes. The retained APK predates the [Android NumberField wheel manager](../../native-conformance/android-number-field-wheel/README.md). Its ancestor scroll offsets supply no wheel event to the focused editor. The ScrubArea line 530 cursor original requires browser Pointer Lock and the virtual coordinates `50` and `170`. Native responder scrubbing has no corresponding pointer lock or independent cursor.
