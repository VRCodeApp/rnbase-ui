# Android Menu Tab replay

The matrix lists the eight pinned MenuRoot and MenuTrigger originals and all 13 parameter rows. The contained and detached dialog rows use the same inline contained Menu.Root, as in the upstream source. The fixtures use public Menu, Dialog and PortalHost components and put the outside inputs in the original order.

Use the retained RN 0.88.1 Fabric Debug APK for `com.helloworld`. Its known SHA-256 is `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`. Stage a disposable copy of its compatible React Native app, unpack the public React and utils tarballs under its `node_modules/@rnbase-ui`, and copy the fixture to `App.tsx` and the Metro configuration to `metro.config.js`. Set `connection.json` to `{"origin":"http://10.0.2.2:8084"}`, adjusting the port to match `stim start --json`.

```sh
stim start --json > metro.json
python3 "$FIXTURE/android-replay.py" --metro metro.json --events menu-tab.ndjson \
  --serial emulator-5556 --evidence "$EVIDENCE"
```

The driver uses agent-device for app launch, taps, stock accessibility snapshots, and cleanup. Android's key input transport delivers the real Tab and Shift+Tab key codes to the app. Ordinary before, middle, and after controls calibrate both directions. The app-side operator can select a fresh fixture, issue an upstream setup focus request, or call the original imperative close. The capture distinguishes requests from input focus changes and leaves traversal destinations to Android.

The snapshot and ordered app trace accompany each checkpoint. A `null` check means the Android snapshot was unreadable. The nested submenu rows use a touch opening before physical Shift+Tab, so the browser mouse-hover opening remains a separate assertion. The kept-mounted case observes native focus during actual traversal and after the imperative close. Browser tabindex serialization remains separate.

Capture Android accessibility and IME settings, the ADB reverse mapping, and app debug preferences before launching. Restore changed debug preferences and the original mapping after closing the run. Shut down only the emulator booted for this replay, then stop its Stim Metro workspace.
