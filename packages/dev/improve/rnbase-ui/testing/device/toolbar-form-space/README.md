# Toolbar Button and Form on retained Android

This replay follows the focused submit control and Space sequence on line 507 of the pinned Base UI case. It uses public `Form`, `Field.Control`, and `Toolbar.Button render={<Button type="submit" />}` on stock React Native Android hosts. The primary submit Button observes the consumer click that distinguishes the two revisions in the mounted renderer. A second submit Button omits the consumer click handler, as in the pinned case. [Pinned upstream case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/use-button/useButton.test.tsx#L507) · [Mounted renderer results](../../native-conformance/composite-form-space.md)

Both revisions had the same stock Android behavior. The focused submit Button produced a React Native `click` after the kernel recorded Space up. Each activation called `onSubmit` and `onFormSubmit` once with `{name: "Alice"}`. The submit event identified the original Form and submitter. A held Space produced additional entries in Android's InputDispatcher queue and one submission after release. The Button reported no JavaScript `onKeyDown` or `onKeyUp`. The Android run covers default-click delivery after Space release. The renderer still covers the explicit JavaScript keydown path that distinguishes the parent and candidate.

| Control                                  | Physical Space and Enter                                                  | Agent-device touch                                   |
| ---------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| Submit with consumer click handler       | One click and one accepted submission per key                             | One responder press and one accepted submission      |
| Plain submit                             | One accepted submission per key                                           | One responder press and one accepted submission      |
| Adjacent Button and stock Toolbar.Button | One click per key and zero submissions                                    | One responder press per control and zero submissions |
| Click veto                               | One click canceled before Form submission                                 | One responder press canceled before Form submission  |
| Key veto                                 | Default click submitted once per key. The key callback was never reached. | One responder press and one accepted submission      |
| Disabled submit                          | Android input focus skipped the disabled host during Tab traversal        | Zero callbacks and zero submissions                  |

The fixture prevents the Form submit event as in the upstream callback and records the subsequent `onFormSubmit` and values. The neighboring ordinary Button omits `type`. The named TextInput starts with `Alice` and keeps the soft keyboard hidden while Tab moves through it. The event receipts retain the default keyboard click payload and the touch `responderGrant` and `responderRelease` payloads. [Device observations](observations.json)

The retained Pixel 6 AVD ran Android 16 API 36 with React Native 0.88.1 Fabric. Each revision loaded its own Stim Metro workspace and the same fixture. The source maps matched 181 archived modules per revision, with only the generated ToolbarButton module differing. The APK SHA-256 stayed `54b7e3c8800101878fe3e4244c020b379be6290a8725472d5017d380e65fa2ae`.

| Archive                 | SHA-256                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| React at `39a66b9e`     | `416fba717bfed1a091a7b9a0e277e04b6f73526cf17f34245dc999afaf3f0d6c` |
| React at `93cb8b1e`     | `e28c85d6a8488d26d1f0e2b609a06745a4b34a12fc11c7c913aae00d6be1ad14` |
| Utils at both revisions | `5767dd91626874f135f96587dbc281306131311a87a313e388cc246a91f8cd07` |

Each run restored the stopped app, launcher, debug preferences, reverse mappings, and IME and accessibility settings. The candidate needed a second agent-device close after the first foreground probe timed out. The emulator then returned to its original powered-off state with its configuration and user data verified. [Release receipt](release.json)

## Replay

Use the released `stim-app` API 36 emulator and the original retained `com.helloworld` APK. Supply a compatible React Native 0.88.1 staging app with its dependencies already present. Use the independent React and Utils archives for exact parent `39a66b9e1a55f5c4e38de29de5a203835f8630f7` and candidate `93cb8b1ee69d59ee7399548e6bc824b9f5ebe72d`. The staging helper extracts the archived public packages into a fresh app for each revision. The driver compares Metro's native resolution trace and Android source map against the archived bytes and the staged fixture.

```sh
agent-device device status --platform android --serial emulator-5556 --json
adb devices -l
"$ANDROID_HOME/emulator/emulator" -avd stim-app -port 5556 -read-only \
  -no-snapshot-load -no-snapshot-save -no-window -no-audio -grpc 8556 -grpc-use-token
```

After boot completes, set `fixture` to this directory, `run` to a fresh working directory, `seed` to the compatible staging app, `archives` to one revision's archive directory, and `source` to that revision's full Git SHA. Run once for each revision, serially on the emulator.

```sh
bash "$fixture/../range-indicators/stage.sh" "$run/app" "$seed" "$archives" "$source"
cp "$fixture/App.jsx.template" "$run/app/App.jsx"
cd "$run/app"
stim start --reset-cache --json > "$run/metro.json"
python3 "$fixture/replay.py" --metro "$run/metro.json" --serial emulator-5556 \
  --evidence "$run/retained"
stim stop
```

The driver checks the exclusive agent-device claim and confirms the target with Android input focus in the accessibility tree before it sends a key. The authenticated emulator controller sends evdev Tab, Space, and Enter to the guest's `qwerty2` keyboard. Kernel `getevent` records the separate phases. The driver samples JavaScript callbacks while the key is held and after release, then uses agent-device to press each control. It records kernel and logcat monotonic times, React event timestamps, and JavaScript `performance.now()` independently. Run `python3 "$fixture/summarize.py" "$baseline/retained" "$candidate/retained"` to verify both runs and produce the compact checkpoint receipt. Shut down the read-only session after both runs and confirm the claim and test ports have cleared. The replay stages JavaScript only and uses the retained APK throughout.
