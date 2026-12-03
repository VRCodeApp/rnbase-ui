# Android NavigationMenu replay

This fixture measures a portaled popup and an inline popup with `measureInWindow`. It also reads Android focus from the accessibility tree and checks dismissal through a parent press, an outside press and Android Back.

Run from the repository root with a React Native 0.88.1 Fabric debug app installed on an Android emulator. The shared staging script installs the two workspace packages from local tarballs and configures Metro to verify its native export resolutions.

```sh
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run=$(mktemp -d)
bash "$testing/device/collections/stage.sh" "$run/app" "$testing/device/navigation-menu/App.jsx.template"
(cd "$run/app" && stim start --json > "$run/metro.json")
python3 "$testing/device/navigation-menu/replay.py" --metro "$run/metro.json" \
  --serial emulator-5556 --session navigation-menu --evidence "$run/evidence"
```

Use the serial of the assigned emulator. The replay opens `com.helloworld` against the port in the Stim response. Each checkpoint writes its accessibility snapshot. A failed interaction or measurement exits with an error and preserves the observations in `checks.json`. When finished, close the replay's agent-device session, stop its Metro instance and restore the emulator's prior app settings.

On the Pixel 6 API 36 emulator, the Products panel grew from 158.10 to 204.19 dp while its bottom edge stayed aligned to the trigger. Pressing the parent panel dismissed its submenu. Pressing the outside TextInput dismissed the root and gave the input focus. Android Back closed Learn while focus stayed on the outside input. The replay records opener focus separately.

The inline root reserves vertical room for content above the trigger. With that room the popup measured 120 dp wide, its bottom and the trigger top both measured 313.14 dp, and Android exposed its content in the accessibility tree. In the original short-parent fixture, that content was clipped. The geometry checks allow 2 dp for density rounding. Hardware Tab and physical mouse navigation remain open.
