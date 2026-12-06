# Tab after a popup removes its trigger

In both pinned FloatingFocusManager tests, clicking Remove unmounts the trigger and the portaled popup together. The next Tab must focus the existing fallback button. On the installed Android 16 emulator, the window reported no focused React View after removal. One Android Tab event then focused the Fabric tag recorded for the fallback before the popup opened. [Modal original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L393) · [Nonmodal original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L447) · [Measured hosts and focus](observations.json)

| Arrangement                                             | Modal destination | Nonmodal destination |
| ------------------------------------------------------- | ----------------- | -------------------- |
| Original, with one outside button                       | Fallback          | Fallback             |
| Disable Fallback on removal and provide a second button | Next              | Next                 |
| Insert an enabled button before the trigger             | Earlier           | Earlier              |

Each scene recorded one trigger activation and one Remove callback. The reference, Remove button and popup reported disconnected in the same closed state. The outside button kept its tag. Both the pinned upstream JSDOM tests and the web entry from the same React archive passed the two originals and the four arrangements above. The original asserts keyboard input focus. The receipt identifies the emulator APK and the nine packed modules verified against the Metro source map. [Fixture](App.jsx.template) · [Renderer counterpart](../../native-conformance/floating-focus-lifecycle.native.test.tsx)

## Reproduce

Stage the public React and Utils tarballs in the linked Android consumer with this fixture as `App.jsx`. Save the package source commit in the staged app's `source-commit.txt`. Start Metro with Stim and open the app on the emulator in a named agent-device session. The driver takes the existing session, Stim's Metro JSON, and a fresh output directory. It taps Open and Remove, sends one system Tab, and matches the focused Android View in the Activity dump to the connected Fabric tag. [Android consumer setup](../upstream-e2e/menu-router-android.md) · [Replay driver](capture.py)

```sh
python3 capture.py --app "$app" --metro "$metro_json" --evidence "$run" \
  --serial "$serial" --session "$session" --app-id "$application_id"
```
