# view-keys-ios

Hardware keys on ordinary focused Views in an installed React Native 0.88.1 Fabric app on the
iOS 27.2 simulator, with the packed `@rnbase-ui/react`. [`receipt.json`](receipt.json) holds the
package, native source, fixture and served module hashes, the flags, each step's events and the
failing control.

## What a focused View is to UIKit

Read from the running process with LLDB after `ref.focus()` on a stock `View`:

| Question                        | Answer                 |
| ------------------------------- | ---------------------- |
| Window's first responder        | The focused View       |
| Its class                       | `RCTViewComponentView` |
| `UIFocusSystem` for the window  | `nil` on iPhone        |
| `canBecomeFocused` on that View | `NO`                   |

So the View is a first responder and not a UIKit focused item. Hardware presses reach it as
`pressesBegan:` and `pressesEnded:` with a `UIKey` and go up the responder chain. React Native
0.88.1 turns none of them into View events on iOS.

## Delivery

`ios/RnbaseViewKeys.mm` adds those two methods to `RCTViewComponentView`. The first responder
dispatches `keyDown` and `keyUp` with the same `key`, `code` and modifier fields the Android
events carry, then calls `super`. `rn-host.native.tsx` registers the two direct and bubbling event
types and switches delivery on. The component key handling is the code Android runs.

## Host flag

`focus()` on a View needs `enableImperativeFocus`, which is off in React Native 0.88.1. Without it
no View becomes first responder, so no View gets a key. `enableKeyEvents` is not needed. The host
here is the stock app plus [`FocusFlags.mm`](FocusFlags.mm), which sets only that flag.

## Cases

- `delivery`: ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, End, Enter, Space, Escape and Tab
  on a focused stock `Pressable` and `View`, with the same event bubbling to a parent.
- `editor`: a focused `TextInput` still reports `keypress`, text and submit, and gets no View key
  event. It passes with delivery on and off.
- `select`, `select_inline`: those keys on a focused `Select.Trigger` and in its portaled or inline
  popup: opening, moving, selecting, dismissing and Tab closing with focus-out.
- `root_644_single`, `root_644_multiple`, `root_6488`, `root_6529`: the key steps of
  `root/SelectRoot.test.tsx` lines 644, 6488 and 6529. These close the three rows.

The control `delivery-disabled` replaces the bridge's `enable` call with `false` in
`rn-host.native.js`. Every case except `editor` then fails with no key event.

## Limits

- A held key does not repeat, and `repeat` is always `false`.
- iOS has no sequential Tab focus navigation for Views. Tab closes the Select with focus-out and
  focus returns to the trigger, not to the next control.
- The methods are a category on `RCTViewComponentView`. A second library overriding the same two
  methods there would conflict.
- Built for iOS only, on React Native 0.88.1. Not tvOS.
- This is injected HID input on a simulator, not a physical keyboard.

## Text editors

The checks in [`../combobox-keys`](../combobox-keys/README.md) were rerun on this package in a
stock host. The results match that README, including the two read-only cases that stop at the first
ArrowDown because a read-only `TextInput` never takes focus.

In the host with `enableImperativeFocus`, that replay's `tab-after-enter` fails: the editor keeps
focus after Tab. It fails the same way with `RnbaseViewKeys.mm` emptied and the app rebuilt, and
passes in the stock host with or without it, so the delivery here is not the cause. It was not
replayed against trunk's own package in that host.

## Rerun on 89e7e3dc

All eight cases pass on the package built from 89e7e3dc. With delivery disabled, the seven cases other than `editor` fail, as before.

## Run

Stage [the fixture](App.jsx.template) with `../collections/stage.sh`, add `FocusFlags.mm` to the app
target, start Metro, and start an `idb_companion` for your simulator as described in
[the Select HID setup](../select/README.md#select-partials-on-iphone-fabric).

```sh
python3 -B run.py --target <udid> --port <port> --metro-logs <Stim client.ndjson> \
  --agent-state <dir> --session <name> --evidence <dir> --app <app> --hid-socket <socket>
```

`--control <name>` records failures from a broken package and does not stop on the first.
