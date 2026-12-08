# Two Drawer keyboard provider tests on installed apps

`drawer-keyboard-geometry.json` records React Native 0.88.1 Fabric apps on an Android API 36 emulator and the iOS 27.2 simulator. The app puts a `TextInput` in a `ScrollView` inside `Drawer.Content` and forwards the ScrollView's `scrollTo` through a spy, as upstream does.

| Scene    | `DrawerVirtualKeyboardProvider.test.tsx` | Observed                                                                                                                                 |
| -------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `settle` | 2794                                     | The field moves on every frame while it takes focus under the software keyboard. The provider issues one scroll command, and it scrolls. |
| `rotate` | 4851, Android only                       | A focused field with no keyboard stays put through a rotation to landscape. The provider issues no command.                              |

Controls: `wait-until-settled` removes the sample limit and issues no command in `settle` on either platform. `rotation-is-keyboard` takes a landscape window for a keyboard and issues a command in `rotate`.

## Run

```sh
cp App.jsx.template <app>/App.jsx
python3 run.py dk-android.json --android <serial> --injector <contact.jar>
python3 run.py dk-ios.json --ios <udid> --log <log>
python3 run.py dk-ios.json --check
python3 control.py <name> rnbase-ui-react-0.1.0.tgz <broken>/rnbase-ui-react-0.1.0.tgz
```

`<log>` receives `log stream --level info` lines that match `DRAWER_KB`. The simulator needs its software keyboard: disconnect the simulated hardware keyboard with [the helper](../drawer-ios-keyboard/simulator-keyboard.m), and reconnect it afterwards. The Android run sets `accelerometer_rotation` to 0 and leaves the emulator in portrait.

## Limits

- Upstream mocks the element rects and viewport sizes. Here the field moves by a transform that changes every frame, and the emulator really rotates.
- Android's own ScrollView moves its offset to keep the focused field visible after the rotation. That is not a provider command.
