# Android Menu Tab replay

The matrix lists the eight pinned MenuRoot and MenuTrigger originals and all 13 parameter rows. The contained and detached dialog rows use the same inline contained Menu.Root, as in the upstream source. The fixtures use public Menu, Dialog and PortalHost components and put the outside inputs in the original order.

## Installed Menu Tab checks

Build a debug version of the RN 0.88.1 fixture against the React and Utils packages being tested. The measured build enabled Android Fabric pointer dispatch. Use the same packages for Metro. Copy `AndroidMenuTabApp.tsx.txt` to the app's entry component and `metro.config.js.txt` to its Metro configuration. Start Metro with Stim, set the app's `connection.json` origin to `http://10.0.2.2:<port>`, and open the app with agent-device on a dedicated emulator using that port.

Run the observer from the staged app. Set `ANDROID_HOME` to an SDK with platform 36 and build-tools 36.0.0, and put JDK 17 on `PATH`. If the agent-device snapshot helper has an active accessibility session on this emulator, release it before starting UI Automator.

```sh
python3 "$FIXTURE/installed-replay.py" --app "$PWD" --metro metro.json \
  --bundle-id "$APP_ID" --serial "$EMULATOR_SERIAL" --evidence "$EVIDENCE"
```

The driver creates the evidence directory, compiles a temporary UI Automator observer, and removes it from the emulator on exit. It saves Android input focus and public Menu callbacks for eight scenarios. To exercise immediate remounts, append case names such as `ignored ignored trigger-modal trigger-modal trigger-nonmodal trigger-nonmodal`. Each run saves its own result. [Installed results and controls](observations.md#installed-popup-focus-during-fabric-mounting)

## Earlier device matrix

Use the retained RN 0.88.1 Fabric Debug APK for `com.helloworld`. Its known SHA-256 is `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`. Stage a disposable copy of its compatible React Native app, unpack the public React and utils tarballs under its `node_modules/@rnbase-ui`, and copy the fixture to `App.tsx` and the Metro configuration to `metro.config.js`. Set `connection.json` to `{"origin":"http://10.0.2.2:8084"}`, adjusting the port to match `stim start --json`.

```sh
stim start --json > metro.json
python3 "$FIXTURE/android-replay.py" --metro metro.json --events menu-tab.ndjson \
  --serial emulator-5556 --evidence "$EVIDENCE"
```

The driver uses agent-device for app launch, taps, stock accessibility snapshots, and cleanup. Android's key input transport delivers the real Tab and Shift+Tab key codes to the app. The `control-input` case calibrates both directions through three stock TextInputs. The `control` case substitutes a Pressable in the middle to show whether the same stock host traverses buttons. The app-side operator can select a fresh fixture, issue an upstream setup focus request, or call the original imperative close. The capture records the requested and delivered focus separately and checks that the Android snapshot and the app's direct focus trace agree.

The snapshot and ordered app trace accompany each checkpoint. A `null` check on snapshot focus or visibility means the snapshot was unreadable. Use `--require-original` to return a failing exit status on setup or assertion failures. This mode also checks cancellation and ignored-close callbacks where those behaviors are part of the row. The nested submenu rows use a touch opening before physical Shift+Tab. The browser mouse-hover prerequisite remains separate. If the stock dialog button fails to focus through the original ref call, a separately recorded Tab sequence can establish the same focus before the tested Shift+Tab. The kept-mounted case observes native focus during traversal and after the imperative close. Browser tabindex serialization remains separate.

Use `--mouse-open` to test initial activation with Android's stock mouse transport. `--probe-underlay` issues a separate focus command to the next stock input after a failed forward Tab. `--case canceled-control` separately checks a canceled real outside move. Those supplemental probes expose the focus-out path without counting a forced destination as Tab coverage.

## Verified cancellation and dismissal

The final retained-APK replay used combined source `72b32e632607c7ed94beab1832360ce0f52966af`, with the shared ownership repair `d4dfc554` and the separate trigger ref repair `5365df1f`. The React archive SHA-256 was `263cc9584f86f7b78b2294b0a525b0ea72b8506917eb4f787cc82b9f708cbf7d`. The worker verified PortalHost, OverlayLayer, MenuRoot, MenuPopup and MenuTrigger against the standalone packages, the combined archive and the installed Metro package. The receipt is `verified-pack/module-identity.sha256` under `/tmp/rnbase-menu-android-tab.SxkYCH`.

In the verified `MenuRoot` line 163 replay, the physical Shift+Tab moved focus from the item to the menu popup and left the menu open. No close callback ran. Initial popup focus and a canceled close on the original hardware key remain unverified. In the separate control with an outside TextInput, a stock focus command moved focus to that input, one `focus-out` request was canceled, and the input kept focus while the menu stayed open. The packed renderer starts with the popup focused and delivers Shift+Tab to its native key handler. A veto leaves the popup focused. An accepted handled key returns focus to the trigger unless the close handler already moved focus outside. The renderer tests the delivered outside transition separately.

In both modal and nonmodal trigger rows, physical Shift+Tab reached the preceding Android button and produced one accepted dismissal. In both forward rows, physical Tab still focused the second item. A separate stock focus command reached the following TextInput and produced one accepted dismissal in each row. The final records are in `verified-device/checkpoints.ndjson` and `verified-cancellation.ndjson` in the same evidence directory.

Capture Android accessibility and IME settings, the ADB reverse mapping, and app debug preferences before launching. Restore changed debug preferences and the original mapping after closing the run. Shut down only the emulator booted for this replay, then stop its Stim Metro workspace.

See [stock Android observations](observations.md) for the per-original results, physical residuals, and package verification.

## Native bridge JVM replay

[AndroidMenuTabBridgeTest.java](AndroidMenuTabBridgeTest.java) runs the shipped Java scope and view manager against mounted Android controls with Robolectric API 35. It uses the Android focus finder and substitutes the React event dispatcher and its JNI-backed map constructor. Use JDK 17 and a Gradle Java test project with JUnit 4.13.2, Robolectric 4.14.1, the Android 35 SDK stub, and the classes from the RN 0.88.1 Android AAR and its AndroidX, Kotlin, Fresco fbcore, fbjni, and SoLoader dependencies. Generate the RN `R` resource constants from its AAR symbol table for that classpath. Compile the workspace `RnbaseHardwareKeyScope`, `RnbaseHardwareKeyScopeManager`, `RnbaseMenuKeyboard`, `RnbaseDialogKeyboard`, `RnbaseToastKeyboard`, and `RnbaseReadOnlyInput` sources with the fixture before running `gradle test`.

The mounted renderer replays the validated native payload against public Menu controls. The old installed Debug APK lacks the `menuTabAnchor` capability, so running it again would still exercise the baseline traversal. The JVM and renderer results leave the new bridge's physical device delivery open.
