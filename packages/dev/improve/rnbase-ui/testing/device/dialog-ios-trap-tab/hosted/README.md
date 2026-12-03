# Scoped UIKit keyboard targets in a packed Fabric Dialog

The hosted XCTest runs public `Dialog`, `Input`, and `Button` from `d3677d2d` using React Native 0.88.1 Fabric and Hermes on an iPhone 17e simulator with iOS 27.2 (24B8117). The default-open `trap-focus` fixture has a `display: contents` ancestor, the stock editor and Button, and two outside buttons. It enters text, runs Tab twice and Shift+Tab twice, then resumes typing. Separate mounts exercise Enter, physical touch, disabled and removed controls, canceled keyboard and press callbacks, and a multiline editor outside both trapped and nonmodal Dialogs. [Pinned upstream declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/popup/DialogPopup.test.tsx#L193-L234) · [Package and bundle hashes](identity.json)

The same Hermes bundle runs in all configurations. `baseline` mounts the stock controls without target registration. `stock-target` registers the stock Fabric Button directly. `wrapper` adds a UIKit `UIView` as its registered first responder and leaves the Button's `RCTViewComponentView`, Pressable implementation, and accessibility element intact. The ancestor handles priority Tab commands only with a registered target and an in-scope first responder. The wrapper relays hardware Enter to the stock view's `accessibilityActivate`. UIKit's key delivery and first-responder APIs are public. The test host reads actual UIKit first responder, the scene's separate `focusedItem`, the stock view and traits, and React callbacks after simulator HID delivery. [UIKit key command priority](https://developer.apple.com/documentation/UIKit/UIKeyCommand/wantsPriorityOverSystemBehavior) · [UIKit first responder](https://developer.apple.com/documentation/uikit/uiresponder/becomefirstresponder%28%29?language=objc) · [UIKit focus system](https://developer.apple.com/documentation/uikit/uifocussystem?language=objc)

## Findings

With Full Keyboard Access off, the baseline editor stayed first responder and ended with `a\t\t\t\tb`. Direct registration handled all four commands and preserved `ab`. The editor held first responder throughout. UIKit reported that the stock Button could become focused and rejected it as a first responder. The wrapper recorded `editor → wrapper → editor → wrapper → editor`, with `a` throughout the cycle and `ab` after typing resumed. The scene had no `UIFocusSystem` in these runs. The wrapper itself held first responder on the two Button stops and had no accessibility element. The stock view retained its `Second` label, button trait and accessible element.

The wrapper's Enter produced `accessibility-tap`, `press`, then `click` once. The following physical tap added `press` and `click`. The Button's React focus and blur callbacks stayed absent and its green focus style remained inactive. The Enter route skipped `onKeyDown` and still ran `click` in the key-canceled fixture. Canceling `onPress` stopped `click`. These are observable differences for existing Button consumers, so the wrapper stays in the XCTest.

The disabled view exposed the disabled accessibility trait. The enabled wrapper took first responder and activation, and the disabled Button received no callback. When the second Button was absent, there was no registered target and the editor inserted a tab. Explicitly giving an outside editor first responder in a separate trapped mount succeeded, and its Tab stayed outside the scope. The multiline nonmodal editor accepted `a`, a newline and `b`. Its subsequent Tab inserted a literal tab and Shift+Tab moved the native responder to the inside editor. Baseline and both registered-target runs produced the same nonmodal results with zero scoped commands.

With Full Keyboard Access on and its default bindings confirmed in Settings, all three modes recorded the editor as `focusedItem`. The registered scopes received zero Tab or Enter commands. The editor's first-responder and text readings varied, including periods with no first responder in the wrapper run. The Button received zero Enter activations. Direct public UIKit focus requests for both registered targets left `focusedItem` on the editor. The enabled-setting runs cover the initial cycle and activation. The additional controls ran after a cold boot with the original setting off. Apple assigns Space to activating the selected item under Full Keyboard Access. [UIKit observations](observations.ndjson) · [Apple's default commands](https://support.apple.com/en-gb/guide/iphone/ipha4375873f/ios)

The pinned browser declaration expects the stock DOM Button to become `document.activeElement` and the modal boundary to contain forward and backward traversal. A native first responder inside a Button and an accessibility activation are separate UIKit behaviors. The simulator measurements leave the stock iOS declaration open. Physical devices and other iOS versions remain outside this capture.

## Package checks

The scoped packed Dialog and Button conformance run passed 41 tests in eight suites. The broader packed selection passed 117 of 118 tests and exposed the independent Android Popover bridge expectation at `dialog-keyboard-bridge.native.test.tsx:98` on the unchanged base archives. The focused native Button and overlay run passed all 35 tests. Both native TypeScript checks, packed native React type checks under NodeNext and Bundler, `vp check`, `vp test run`, and the 18 AST tests passed.

The disposable host was removed after both sets of runs. The assigned iPhone returned to Shutdown. The retained app hashes and the six original simulator preference files matched, and the device claim and HID socket were released. [Restoration receipt](restoration.json)

## Replay

Build and pack the public packages with `vp run build:rn` and `pnpm pack --ignore-scripts` in each package directory. Use one disposable consumer staged by `select-ios-page-scroll/stage.py` with RN 0.88.1, the matching Hermes compiler, and the archives. Use the matching prebuilt framework headers and arm64 simulator runtime frameworks described in the [Avatar hosted XCTest](../../../native-conformance/ios-avatar-cache/README.md#packed-fabric-surface-and-display).

```sh
test_dir=packages/dev/improve/rnbase-ui/testing/device/dialog-ios-trap-tab/hosted
python3 "$test_dir/replay.py" build --out "$run" --consumer "$consumer" --archives "$archives" \
  --react-headers "$REACT_CORE_PREBUILT_HEADERS" \
  --dependencies-headers "$REACT_NATIVE_DEPENDENCIES_HEADERS" \
  --compiler-frameworks "$REACT_FRAMEWORK_PARENT_WITH_HEADERS" \
  --runtime-frameworks "$APP_FRAMEWORKS_DIR"

"$idb_python" "$test_dir/replay.py" run --out "$run" --socket "$run/dialog-hid.sock" \
  --udid "$udid" --label final-off baseline wrapper stock-target
"$idb_python" "$test_dir/replay.py" run --out "$run" --socket "$run/dialog-hid.sock" \
  --udid "$udid" --label final-on baseline wrapper stock-target
```

Use an exclusively assigned simulator and a dedicated IDB socket as in the [retained replay](../README.md#retained-replay). Before the second run, enable Full Keyboard Access and confirm that the system binds Tab to Move Forward and Shift+Tab to Move Backward. The runner installs and removes the disposable XCTest host. Metro bundles to disk. XCTest checks the Fabric mount and the HID exchange. The observation log carries the interaction outcomes. [Apple's default commands](https://support.apple.com/en-gb/guide/iphone/ipha4375873f/ios)
