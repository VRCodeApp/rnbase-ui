# Android Dialog activation replay

The packed renderer replay uses the public Dialog and Input exports. It compares the actual native host in each focus request. The original renderer package requests the popup for mouse, keyboard and accessible activation. The repaired package requests the first eligible registered host and keeps the popup focus request for touch. Explicit focus refs and suppression, disabled and hidden candidates, and nested Dialog ownership are covered as separate controls.

## Run the native fixture

Use the staged RN 0.88.1 Fabric app and the same public React and utils archives used for the Combobox Dialog replay. Copy `AndroidDialogApp.tsx.txt` to `App.tsx` and `metro.config.js.txt` to `metro.config.js` in a disposable Metro workspace. Ensure the app entry resolves this `App.tsx`.

```sh
stim start --json > metro.json
jq '{origin: ("http://10.0.2.2:" + (.port | tostring))}' metro.json > connection.json
python3 "$FIXTURE/dialog-activation-replay.py" --metro metro.json --serial emulator-5556 \
  --bundle-id com.helloworld --evidence "$EVIDENCE"
stim logs --errors --json
stim stop --json
```

The driver acquires stock keyboard focus on the closed Dialog trigger, sends hardware Enter, closes through the public Close part, and repeats with a touch and a second hardware Enter. Agent-device snapshots report the actual Android keyboard-focus owner. The fixture trace reports the originating native event, focus request, the editor focus callback and the TextInput registry match.
