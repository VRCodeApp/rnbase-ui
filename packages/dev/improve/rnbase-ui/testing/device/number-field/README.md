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
