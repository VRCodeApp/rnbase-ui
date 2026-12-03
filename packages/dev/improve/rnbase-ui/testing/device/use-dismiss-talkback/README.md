# Android TalkBack outside dismissal

This fixture replays `src/utils/popups/interactions/useDismiss.test.tsx:1420` from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. It mounts the shipped private `useDismiss` owner with intentional outside dismissal, its portal, and a plain Android View sibling within the public `PortalHost`.

The two retained Android 16 runs used TalkBack 16.0.0.738667889 and the existing RN 0.88.1 Fabric APK. With the outside sibling outlined by TalkBack, a touchscreen double tap in blank space generated one stock click on the sibling. The native event contained `target` and `timeStamp`. The host capture, sibling callback, host bubble, and single accepted `outside-press` close all saw the same event object. The app received no preceding touch or pointer event during either fresh TalkBack run. [Device event receipt](../../native-conformance/use-dismiss-talkback-evidence.json)

With TalkBack off, the ordinary sibling tap dismissed on touch end. An inside-origin drag across the sibling kept the owner open. The mounted renderer additionally rejects an unpaired mouse click carrying `pointerType`, `pointerId`, and `detail: 0`, then accepts a fresh backed mouse click. The exact original retains a browser residual for `document.body`, the owned `pointerType: "mouse"` property, and `detail: 0`.

## Replay

Build and pack the exact React and utils sources. Place the resulting archives in a directory as `react.tgz` and `utils.tgz`. Stage against the dependencies of the retained bare RN seed.

```sh
bash stage.sh /path/to/bare-rn-seed /path/to/packs /absolute/path/to/new-scratch-app
```

Use the released `stim-app` emulator with its retained `com.helloworld` APK. Record its initial boot and accessibility state, preserve the installed APK and app preferences, and use Stim to supply Metro from the scratch app. Use agent-device to launch the app and capture the screen. The fixture starts with the owner open and shows the cumulative number of close requests.

Run the no-action, ordinary tap, and inside-origin drag controls with TalkBack off. Enable TalkBack before a fresh app launch and confirm its green outline on **Outside sibling**. The recorded screen was 1080 by 2400 pixels, with the sibling bounded by x=63–1017 and y=446–643. The Android gesture injector in agent-device delivered a regular app touch during the control attempt. The emulator touchscreen route delivered the TalkBack action. With the same screen geometry, give the double tap in blank space well below the sibling and popup.

```sh
python3 touch.py emulator-5556 double-tap 540 1550
```

Use the serial from the retained emulator's boot receipt. `touch.py` verifies the AVD name before sending input. Use Stim logs to confirm one click through capture and bubble, one close, and no app touch or pointer events in that launch. Confirm the closed screen with agent-device. Restore prior accessibility settings, preferences, Metro and claims, and the prior boot state. [Receipt extraction and validation](evidence.py)
