# Android Button device replay

The replay uses `@rnbase-ui/react/button` and the public `host()` render adapters. It records focused Android accessibility nodes, physical scroll offsets, and the native events observed by each handler. The fixture uses the Android dialer as a local native link destination.

From the repository root, use the pinned Base UI checkout and build the public packages. The staged Debug app autolinks the keyboard manager from the built React package.

```sh
git submodule update --init
vp install --frozen-lockfile
vp run build:rn
testing="$PWD/packages/dev/improve/rnbase-ui/testing"
run="$(mktemp -d "${TMPDIR:-/tmp}/rnbase-button.XXXXXX")"
bash "$testing/device/collections/stage.sh" "$run/app" \
  "$testing/native-conformance/button-device-fixture.jsx"
cd "$run/app"
stim start --json > "$run/metro.json"
stim android --variant debug --json > "$run/android.json"
python3 "$testing/device/button/replay.py" --app "$PWD" --metro "$run/metro.json" \
  --serial "$(jq -er .serial "$run/android.json")" \
  --bundle-id "$(jq -er .bundleId "$run/android.json")" \
  --evidence "$run/evidence"
stim logs --errors
stim stop
```

Use an owned emulator with a dialer installed. The link opens the dialer with a reserved fictional number. The replay records the dialer's foreground activity and returns to Home. On a failed run, release the emulator and Metro with `stim stop`.

Pass `--baseline` when replaying the same fixture with the public packages and compatible Debug app from `b592b24`. That mode verifies the original missing Shift+Enter activation and keyboard vetoes while checking the existing plain Enter, Space, and link behavior.

Agent-device taps the actual views and reads their accessibility and focus state. The driver uses Android's keyboard input service for Tab, Enter, Space, and Shift+Enter. The Android keyboard registration reserves the activation keys on the focused public render host. It delivers native keyboard events so a key callback can veto activation. Allowed activation dispatches an RN click on that host, which delivers capture, target, and ancestor callbacks with the keyboard modifier payload.

The retained app verified disabled Tab eligibility and suppressed presses. Its stock Button lost focus when it disabled itself, so the replay reacquired it through Tab before testing each subsequent key. Space could move focus and scroll the fixture. A later mounted Android Activity replay exercises the repaired focus registration with the original mouse and keyboard sequence. Tab focused the Button, the first click disabled it, and a second click, Enter, and Space kept the same View focused with one public activation overall. [Mounted Button results](../../native-conformance/android-focus-scope/toolbar-focus.md#standalone-button)

The native link case verifies the `tel:` intent and a stable nonzero ScrollView offset. HTML fragment navigation, HTML tag and tabindex assertions, and browser MouseEvent propagation remain browser concerns. Physical iOS hardware key delivery is outside this replay.
