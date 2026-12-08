# select-focus-ios

Whether an installed React Native 0.88.1 Fabric app on the iOS 27.2 simulator
delivers focus and hardware keys to Select hosts, compared with a stock
`Pressable` and `TextInput`.

## Answer

| Delivery                                   | Stock host                 | Host with `enableImperativeFocus` and `enableKeyEvents` |
| ------------------------------------------ | -------------------------- | ------------------------------------------------------- |
| `ref.focus()` on a stock `TextInput`       | Focused                    | Focused                                                 |
| `ref.focus()` on a stock `Pressable`       | No focus event             | Focused, UIKit first responder                          |
| `ref.focus()` on `Select.Trigger`          | No focus event             | Focused, UIKit first responder                          |
| Hardware keys with the `TextInput` focused | `keypress` and text        | `keypress` and text                                     |
| Hardware keys with either View focused     | The View cannot be focused | No `onKeyDown` or `onKeyUp`                             |

The simulator delivers the keys. Focus is gated by React Native: with its default
flags, `focus()` on any View is a no-op, and the port's focus requests work once
the flag is on. The key rows of this table record the package of that run: React
Native 0.88.1 has no View key event emitter on iOS, and `enableKeyEvents` changes
nothing there. The port has since added its own delivery to focused Views, which
[`../view-keys-ios`](../view-keys-ios/README.md) replays. It needs
`enableImperativeFocus` and not `enableKeyEvents`.

The keys tried were `a`, Tab, Space, Return, Down Arrow and Escape, sent as HID
usages 4, 43, 44, 40, 81 and 41. An exploratory run also set Full Keyboard Access
through `defaults write`. Tab then left UIKit's focused item on the `TextInput`
and reached no other host. That setting was not made through the Settings app and
is not part of the receipt.

## Closed here

- `opener` (`root/SelectRoot.test.tsx:2943`): the opener takes focus, focus moves
  to the pressed option, and closing returns it to the opener with the Popover
  open. A touch does not focus what it presses, unlike the upstream click, so the
  fixture asks for focus on press in for the opener and the options.
- `select-label` (`:4652`): pressing `Select.Label` moves first responder from an
  outside editor to the trigger without opening.

Both run in the focus host. They fail in the stock host, and each fails with its
broken package. The `Field.Label` rows (`:4676`, `:4707`) stay partial: upstream's
label click also opens the list, and the port's label only focuses the trigger.

## Run

The focus host is the stock app plus [`FocusFlags.mm`](FocusFlags.mm) added to the
app target. Stage [the fixture](App.jsx.template) with
`../collections/stage.sh`, start Metro, and start an `idb_companion` for your
simulator as described in
[the Select HID setup](../select/README.md#select-partials-on-iphone-fabric).

```sh
python3 -B run.py --host focus --target <udid> --port <port> --metro-logs <Stim client.ndjson> \
  --agent-state <dir> --session <name> --evidence <dir> --app <app> --hid-socket <socket> \
  delivery opener select-label
```

[`receipt.json`](receipt.json) holds both hosts, the hashes and the controls.
