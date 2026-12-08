# OTPField composition with an installed Android keyboard

A React Native 0.88.1 Fabric app on an API 36 emulator replays four upstream composition cases against a keyboard installed for the run. The keyboard in `ime/` composes on command through the `InputConnection` Android gives it for the focused slot. Taps are injected mouse presses and Backspace is a device key event. The driver reads slot text from the accessibility tree and reads focus and callbacks from records the app posts. [Steps, callbacks, package hashes and controls](observations.json)

| Upstream line     | Scene            | Observed                                                                                                       |
| ----------------- | ---------------- | -------------------------------------------------------------------------------------------------------------- |
| OTPFieldInput 174 | otp-174          | `d`, `dd`, `ddd` stay in slot one with no value call. Finishing commits `ddd` once and focuses slot four.      |
| OTPFieldInput 206 | otp-206          | `1a` reports nothing while composing. Finishing reports `1a` invalid once, commits `1` and focuses slot two.   |
| OTPFieldInput 235 | otp-235          | Backspace during the mark changes no value and keeps slot three. Erasing the mark leaves `1`, `2` and no call. |
| OTPFieldInput 270 | otp-270-disabled | A field disabled while `abc` is marked stays empty after the keyboard sends its finish, with no value call.    |
| OTPFieldInput 270 | otp-270-readOnly | The same holds for a field made read-only.                                                                     |

The matching iPhone results are in the [iOS text module replay](../ios-text-modules/README.md).

## What differs from the browser

- Upstream dispatches `compositionstart`, `change`, `keydown` and `compositionend` itself. Here the keyboard marks text, and the port reads the composing span on the stock editor.
- On line 235 a composing keyboard receives the hardware Backspace itself, and the test keyboard consumes it. The key the app then receives is the one React Native infers when the keyboard erases its mark, and the port ignores it.
- A keyboard that does not consume that hardware Backspace lets the editor delete the marked text. A second erase from such a keyboard is a second Backspace, and removes the previous digit.
- OEM keyboards and release builds were not run.

## Controls

Each broken package failed on a behavior check.

| Control              | Change                                                | Failed scenes             |
| -------------------- | ----------------------------------------------------- | ------------------------- |
| `ignore-composition` | The native composition start is ignored               | otp-174, otp-206, otp-235 |
| `no-key-guard`       | Keys run OTP commands while the keyboard holds a mark | otp-235                   |
| `commit-locked`      | Locking the field commits the pending mark            | otp-270 (both)            |

Two narrower breaks passed. Removing only the key handler's composition check leaves the key press check in place. Ignoring the lock only in the finish path changes nothing, because locking releases the native observer.

## Replay

Stage the Android app as for the [key replay](../combobox-keys/README.md#replay), with this directory's `App.jsx.template` and `metro.config.cjs.template`. The driver installs the keyboard, selects it, then restores the previous keyboard and uninstalls it.

```sh
sh "$FIXTURE/ime/build.sh" "$RUN/ime"
python3 "$FIXTURE/run.py" --serial "$SERIAL" --app "$APP" --metro "$RUN/metro.json" --evidence "$RUN/android" --ime-apk "$RUN/ime/ime.apk"
python3 "$FIXTURE/make-control.py" no-key-guard "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/no-key-guard.tgz"
```
