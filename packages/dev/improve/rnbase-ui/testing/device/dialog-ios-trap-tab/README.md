# Hardware Tab in an iOS Dialog focus trap

The retained React Native 0.88.1 Fabric app ran public packages built from `c14b0dc4` on the iPhone 17e simulator with iOS 27.2 (24B8117). The native fixture has the default-open `trap-focus` Dialog, a `display: contents` ancestor, one editor, a stock Button, and the two outside buttons. The public `Input` mounts `RCTUITextField`. A separate case renders React Native `TextInput` directly. This distinguishes the initial-focus registration provided by `Input` from the behavior of the native editor once it owns first responder. [Pinned browser case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/popup/DialogPopup.test.tsx#L193-L234) · [Prior retained receipt](../dialog-contents-ios/README.md)

| Retained app                                    | Full Keyboard Access off                                                                                                        | Full Keyboard Access on with default commands                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Initial public `Input`                          | `first-input` was UIKit first responder. The scene's `focusedItem` was nil.                                                     | `first-input` was both first responder and `focusedItem`.                                                                    |
| Tab, Tab, Shift+Tab, Shift+Tab after typing `a` | `first-input` kept first responder and appended four literal tabs. The final `b` was entered there.                             | Both focus measurements stayed on `first-input`. Text stayed `a` through all four commands and the trailing `b`.             |
| Raw React Native `TextInput`                    | No initial editor first responder. After touching the editor, the same keys produced the same focus and text as public `Input`. | UIKit initially reported the editor as `focusedItem`. Its first-responder and text trace after touch matched public `Input`. |
| Multiline editor outside a nonmodal Dialog      | Touch moved first responder to the outside editor. Both Tab directions inserted literal tabs there.                             | The outside editor kept first responder and text `a` through both Tab directions.                                            |

Settings showed Tab for **Move forward** and Shift+Tab for **Move backward**. With these bindings active, the focus ring appeared on the editor and its text stayed unchanged. None of the UIKit samples showed the second Button taking focus in either setting. The mounted stock Button reported `canBecomeFocused` true and `canBecomeFirstResponder` false. React Native 0.88.1 defaults `enableImperativeFocus` and `enableKeyEvents` to false, and RNBase's existing hardware key scope registration is Android-only. A JS focus request or a change in text alone cannot establish this iOS cycle.

The off-setting controls also confirmed explicit initial focus on `chosen-input`. With two editable fields mounted, Tab moved between fields and skipped the Button. In the nested control, the inner editor gained initial first responder, Tab escaped to the outer editor, and Shift+Tab returned to the inner editor. The disabled Button and the subsequently unmounted second Button never held first responder or `focusedItem`. Without a traversable second item the remaining editor still inserted tabs. [Runtime and archive identity](identity.json) · [UIKit observations](observations.json)

## Retained replay

Use the retained app, the pinned public package archives and a standalone staging consumer. The replay uses a dedicated IDB socket to deliver hardware usages and agent-device for app and Settings interactions. The injected dylib only samples the UIKit view tree, first responder, `UIWindowScene.focusSystem.focusedItem`, and editor text. It observes the running process without changing the installed binary. The simulator must be assigned exclusively for this replay.

```sh
test_dir=packages/dev/improve/rnbase-ui/testing/device/dialog-ios-trap-tab
python3 "$test_dir/../select-ios-page-scroll/stage.py" "$seed/node_modules" \
  "$run/archives" "$run/app" "$test_dir/App.jsx.template"
mv "$run/app/App.tsx" "$run/app/App.jsx"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$sdk" -fobjc-arc -dynamiclib -framework UIKit -framework Foundation \
  "$test_dir/focus-probe.m" -o "$run/focus-probe.dylib"
codesign -s - "$run/focus-probe.dylib"
(cd "$run/app" && STIM_METRO_PORT="$port" STIM_METRO_CACHE="$run/metro-cache" \
  stim start --json > "$run/metro.json")
export AGENT_DEVICE_STATE_DIR=$(jq -r '.agentDevice.stateDir' "$run/metro.json")
agent-device open dev.improve.rnbase.fabric21dff9 --foreground --relaunch \
  --platform ios --udid "$udid" --session "$session" --metro-port "$port"
"$idb_python" "$test_dir/replay.py" "$run" "$udid" "$session" fka-off \
  trap raw explicit nonmodal nested eligibility
python3 "$test_dir/verify-runtime.py" "$run" c14b0dc4
```

Start the companion on `$run/dialog-hid.sock` using the [isolated Xcode lookup](../select/README.md#select-partials-on-iphone-fabric). Set `idb_python` to the interpreter containing the IDB client. Take the original Full Keyboard Access setting and command bindings from **Settings → Accessibility → Keyboards & Typing → Full Keyboard Access**. Repeat with the setting on and the default Tab commands. `--screenshots` records the display alongside the UIKit measurements. `--assert-cycle` requires the first editor, second Button, first editor, second Button and first editor in sequence, with unchanged text after the seed character. This assertion fails against the retained binary in both settings.

The exact residual is hardware Tab and Shift+Tab visiting the stock second Button and wrapping inside this mounted iOS Dialog with text preserved. Verification of a new iOS manager through the public package requires a host linked with that manager. The retained binary can exercise the stock path and the read-only observer. These results cover simulator HID delivery on iOS 27.2.

## Standalone UIKit comparison

The disposable app mounts a stock `UITextField` and `UIButton` within one UIView, along with buttons outside that view. The same app runs with and without an ancestor `UIKeyCommand` for each Tab direction. The command opts into `wantsPriorityOverSystemBehavior` and requests focus on the stock destination through `UIFocusSystem`. The native sampler also records the command count and the focus result.

With Full Keyboard Access off after a cold boot, ordinary Tab moved between the standalone text field and the outside text view. The stock `UIButton` reported `canBecomeFocused` false. The scoped key commands fired on all four Tab presses and kept text unchanged, but the Button never became a first responder or focused item. With Full Keyboard Access on and its default bindings active, the Button reported `canBecomeFocused` true and the scoped command count stayed at zero. The editor kept focus.

The retained Fabric Button reports `canBecomeFocused` true even with Full Keyboard Access off, so a separate one-shot test requested focus on that mounted `RCTViewComponentView` using the same public API. The scene exposed no `UIFocusSystem` in that state. UIKit kept the editor as first responder and returned no focused item. These results leave the scoped command-and-focus approach without a passing stock Button transition. [UIKit observations](observations.json)

```sh
mkdir -p "$run/UIKitProbe.app"
cp "$test_dir/UIKitProbe.Info.plist" "$run/UIKitProbe.app/Info.plist"
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.1 \
  -isysroot "$sdk" -fobjc-arc -framework UIKit -framework Foundation \
  "$test_dir/UIKitProbe.m" "$test_dir/focus-probe.m" -o "$run/UIKitProbe.app/UIKitProbe"
codesign -s - "$run/UIKitProbe.app"
agent-device install "$run/UIKitProbe.app" --platform ios --udid "$udid" --session "$session"
agent-device open dev.improve.rnbase.dialog-tab-probe --foreground \
  --platform ios --udid "$udid" --session "$session"
"$idb_python" "$test_dir/replay-uikit.py" "$run" "$udid" "$session" fka-off
```

For the one-shot Fabric check, link `focus-request.m` alongside `focus-probe.m` when compiling its dylib. Launch the retained app with `SIMCTL_CHILD_DYLD_INSERT_LIBRARIES` set to that dylib and set `SIMCTL_CHILD_RNBASE_DIALOG_FOCUS_PROBE` and `SIMCTL_CHILD_RNBASE_DIALOG_FOCUS_REQUEST` to separate temporary paths. Open the trap, read the first-responder state, and create the request file. The result is written to the request path with `.json` appended. The probe attempts only the public UIKit focus request and records whether the mounted target became the focused item.

Repeat for Full Keyboard Access on with the default commands. When returning to the off setting, verify the persisted preference before replay. The switch displayed Off once while the accessibility preference still recorded On. Restoring the original preference while the simulator was shut down and then cold-booting gave the off measurements above.

The disposable app was removed. The retained app executable, Info.plist, and preferences matched their original hashes. The simulator was returned to Shutdown with the original accessibility, keyboard, Settings, SpringBoard, and global preferences. The device claim, IDB socket, and Metro port were released. [Restoration receipt](restoration.json)

A follow-up hosted Fabric XCTest compared the stock baseline, a registered stock Button, and a focusable UIKit responder inside that same stock Button. The first-responder assignment and Enter forwarding worked in the wrapper experiment with Full Keyboard Access off. The keyboard cancellation and focus-style checks falsified that route for the stock Button contract. [Hosted Fabric replay](hosted/README.md)
