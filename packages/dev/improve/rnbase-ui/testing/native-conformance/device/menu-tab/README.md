# Android Menu Tab replay

The matrix lists the eight pinned MenuRoot and MenuTrigger originals and all 13 parameter rows. The contained and detached dialog rows use the same inline contained Menu.Root, as in the upstream source. The fixtures use public Menu, Dialog and PortalHost components and put the outside inputs in the original order.

Use the retained RN 0.88.1 Fabric Debug APK for `com.helloworld`. Its known SHA-256 is `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`. Stage a disposable copy of its compatible React Native app, unpack the public React and utils tarballs under its `node_modules/@rnbase-ui`, and copy the fixture to `App.tsx` and the Metro configuration to `metro.config.js`. Set `connection.json` to `{"origin":"http://10.0.2.2:8084"}`, adjusting the port to match `stim start --json`.

```sh
stim start --json > metro.json
python3 "$FIXTURE/android-replay.py" --metro metro.json --events menu-tab.ndjson \
  --serial emulator-5556 --evidence "$EVIDENCE"
```

The driver uses agent-device for app launch, taps, stock accessibility snapshots, and cleanup. Android's key input transport delivers the real Tab and Shift+Tab key codes to the app. The `control-input` case calibrates both directions through three stock TextInputs. The `control` case substitutes a Pressable in the middle to show whether the same stock host traverses buttons. The app-side operator can select a fresh fixture, issue an upstream setup focus request, or call the original imperative close. The capture records the requested and delivered focus separately and checks that the Android snapshot and the app's direct focus trace agree.

The snapshot and ordered app trace accompany each checkpoint. A `null` check on snapshot focus or visibility means the snapshot was unreadable. Use `--require-original` to return a failing exit status on setup or assertion failures. This mode also checks cancellation and ignored-close callbacks where those behaviors are part of the row. The nested submenu rows use a touch opening before physical Shift+Tab. The browser mouse-hover prerequisite remains separate. If the stock dialog button fails to focus through the original ref call, a separately recorded Tab sequence can establish the same focus before the tested Shift+Tab. The kept-mounted case observes native focus during traversal and after the imperative close. Browser tabindex serialization remains separate.

Use `--mouse-open` to test initial activation with Android's stock mouse transport. `--probe-underlay` issues a separate focus command to the next stock input after a failed forward Tab. `--case canceled-control` separately checks a canceled real outside move. Those supplemental probes expose the focus-out path without counting a forced destination as Tab coverage.

Capture Android accessibility and IME settings, the ADB reverse mapping, and app debug preferences before launching. Restore changed debug preferences and the original mapping after closing the run. Shut down only the emulator booted for this replay, then stop its Stim Metro workspace.

See [stock Android observations](observations.md) for the per-original results, physical residuals, and package verification.
