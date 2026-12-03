# Toast and hover overlay device measurements

Use a coordinated emulator or simulator slot. Stage the pinned public packages in a fresh app directory. Save the source commit, package archive hashes, bundle hash, app build identity, UI snapshots, and Metro trace alongside the replay results.

```sh
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-toast-hover.XXXXXX")"
bash "$testing/device/collections/stage.sh" "$run/app" \
  "$testing/native-conformance/toast-hover-device-fixture.jsx"
cd "$run/app"
mv metro.config.js metro.base.config.js
cp "$testing/device/toast-hover/metro.config.cjs.template" metro.config.js
stim start --json > "$run/metro.json"
```

Use the agreed Debug app connection for the slot and open the app with agent-device. Use the exact same fixture and app build for the candidate and `625b178`. Restart or reload the staged bundle when switching packages. Keep each run's snapshots and `toast-hover.ndjson` trace. The trace includes event sequence numbers so delivery can be checked after backgrounding. Release the borrowed device and stop your Metro session after measuring.

1. Add two ordinary toasts. Focus the keyboard origin and send hardware F6. Save the actual focused node before and after. Use hardware Tab traversal to focus a Toast root, confirm its focused state in a snapshot, then send hardware Escape. Record the delivered key and its `focusedTag`, the close callback, and the next actual focused node. Repeat Escape while focus is on the origin. Treat missing hardware delivery and focus movement as separate outcomes.
2. Drag left across the first toast while drifting upward by about a quarter as much. Confirm the offset grows and the Toast stays present. Reset horizontal scrolling, then drag upward along the Toast's axis. Record the active swipe appearance or dismissal and the resulting scroll offset.
3. With a screen reader running, add an ordinary toast, open the announcement dialog, and add an urgent toast from within the dialog. Record what TalkBack or VoiceOver speaks and whether the urgent announcement interrupts. Capture the dialog and toast accessibility state independently. A native live region property or iOS announcement API call alone only measures the request.
4. Attempt keyboard focus on each hover trigger and record the actual focused node, any delivered trigger focus, and popup opening. Dismiss from the same trigger using hardware Escape if it is delivered. Move out of the app window and return without deliberately focusing another element. On Android, try the notification shade to isolate window focus from activity backgrounding. Record the AppState callbacks, any trigger blur and focus, and whether the popup reopens. Finally visit an unrelated focusable view and focus the trigger again. If the host never delivers focus or Escape, record which events the app actually received.
