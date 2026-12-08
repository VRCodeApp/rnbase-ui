# Three DialogRoot tests on installed Android and iPhone

`dialog-completion.json` records React Native 0.88.1 Fabric apps on an Android API 36 emulator and the iOS 27.2 simulator, with finger contacts, in the contained, detached and multiple trigger arrangements.

| Scene     | `DialogRoot.test.tsx` | Observed                                                                                                                 |
| --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `drag`    | 705                   | A drag from the popup to the backdrop leaves the Dialog open with no change. The next tap closes it as an outside press. |
| `restart` | 1267                  | Replacing the enter animation cancels the first run without completion. The second run completes once, with `true`.      |
| `dismiss` | 1338                  | A tap outside during the enter animation closes the Dialog. Completion reports only `false`.                             |

Controls: `ignore-enter-animation` reports completion without waiting for the registered enter animation and fails every `restart` and `dismiss` case. `release-outside-dismisses` has the popup dismiss when a contact that started inside it is released below it, and fails every `drag` case. Both fail on both platforms.

## Run

```sh
cp App.jsx.template <app>/App.jsx
python3 run.py dc-android.json --android <serial> --injector <contact.jar>
python3 run.py dc-ios.json --ios <udid> --log <log> --socket <companion.sock>
python3 run.py dc-ios.json --check
python3 control.py <name> rnbase-ui-react-0.1.0.tgz <broken>/rnbase-ui-react-0.1.0.tgz
```

The injector is the one in `../drawer-contacts`. On iOS start the companion and the log stream as in [the iPhone Dialog Tab replay](../dialog-tab-trap-ios/README.md#run), matching `DIALOG_DONE`.

## Limits

- Browsers find the running animation from CSS. Native components register it with `Popup onEnter`, and keep an exit mounted with `preventUnmountOnClose` and the `unmount` action.
- The animations run for 6 s so a person-speed contact lands inside them. Upstream uses 50 ms and 200 ms.
