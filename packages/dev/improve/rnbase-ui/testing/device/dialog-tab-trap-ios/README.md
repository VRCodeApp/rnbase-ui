# Hardware Tab in a trap-focus Dialog on iPhone

`dialog-tab-trap-ios.json` records a React Native 0.88.1 Fabric app on the iOS 27.2 simulator receiving HID keys, for `DialogPopup.test.tsx:193`.

- `button`: an editor and a button. After typing `a`, Tab, Tab and Shift+Tab visit the button, the editor and the button. The text stays `a` and no outside control takes focus.
- `editors`: two editors, the same keys. UIKit also moves between editors by itself, so this case is a baseline and not evidence for the fix.

Controls, both failing `button`: `no-tab-binding` leaves the editor's scope unmarked, so Tab inserts a tab character. `no-view-tab` moves focus only from an editor, so focus stops on the button.

Before the fix, UIKit inserted four literal tabs with Full Keyboard Access off ([retained observation](../dialog-ios-trap-tab/README.md)).

## Run

Install the [fixture](App.jsx.template) in an app whose Pods include the package's `ios/*.mm` files, add [`FocusFlags.mm`](../view-keys-ios/FocusFlags.mm) to the app target, start Metro on 8191, an `idb_companion` as in [the Select HID setup](../select/README.md#select-partials-on-iphone-fabric), and `xcrun simctl spawn <udid> log stream --level info --style compact --predicate 'composedMessage CONTAINS "DIALOG_TAB"'` into a file.

```sh
python3 run.py dtt-main.json --udid <udid> --log <log> --socket <companion.sock> --idb-python <python with idb>
python3 run.py dtt-main.json --check
python3 control.py <name> rnbase-ui-react-0.1.0.tgz <broken>/rnbase-ui-react-0.1.0.tgz
```

## Limits

- A button takes focus only when the app enables React Native's `enableImperativeFocus`, which is off by default in 0.88.1. Without it Tab skips buttons and moves between editors. That configuration is covered by Jest, not by this replay.
- Only Dialog popups bind Tab this way. Full Keyboard Access, which routes Tab through UIKit's own commands, was not replayed.
- Injected simulator HID input, not a physical keyboard.
