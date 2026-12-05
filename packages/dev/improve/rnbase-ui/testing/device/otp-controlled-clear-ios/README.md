# Controlled OTP edits on the retained iPhone

The packed public `OTPField.Root` and `OTPField.Input` ran in the retained iPhone 17e simulator on iOS 27.2 with React Native 0.88.1 Fabric. A test observer sampled stock `RCTUITextField` text, visibility, identity and UIKit first-responder state. Agent-device pressed the actual editors and controls. The observer called the first responder's public `insertText:` once with `111111`. A simulator HID companion supplied the later `9`, `8` and Backspaces. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/root/OTPFieldRoot.test.tsx#L845-L1016) · [Historical Android window replay](../../native-conformance/android-focus-scope/otp-editor-window.md)

| Line | Exact original title                                                                   | UIKit result                                                                                                                                                                                                                                  |
| ---- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 845  | moves focus to the first empty slot when a controlled value is cleared while focused   | Slot 6 held focus with value `111111`. External clear moved focus to slot 1 and emptied the same six editors.                                                                                                                                 |
| 845  | moves focus to the first empty slot when a controlled value is shortened while focused | Slot 6 held focus with value `111111`. Changing the value to `12` moved focus to slot 3 and preserved the same six editors.                                                                                                                   |
| 872  | keeps focus on the tab stop when leading slots unmount as the value is cleared         | Slot 6 held focus with value `123456`. Clearing and shrinking from six slots to three removed editors 1–3, retained editors 4–6, and transferred focus to editor 4. The accessibility snapshot contained the three remaining text fields.     |
| 957  | accepts typing and Backspace after a controlled clear while focused                    | Completion focused slot 6. The requested 300 ms timer fired after 314 ms and emptied all six editors with focus on slot 1. Keys `9`, `8`, Backspace and Backspace focused slots 2, 3, 2 and 1 and produced `9`, `98`, `9` and an empty value. |

In line 957, the bulk edit produced one `input-change` and one completion. Clearing produced zero value-change callbacks. The two digits each produced one `input-change`, and the two Backspaces each produced one `keyboard` change from the actual focused editor. All six UIKit editor identities stayed the same. The stock TextInput control received both a Backspace with text and a Backspace while empty. The separate line 845 and 872 updates emitted zero value changes and zero completions. [Raw observations](observations.json)

The control archive disables only the OTP root's external-value focus redirect. All four controlled updates still changed the visible values while slot 6 kept focus. In line 957, the later digits still produced `98` with slot 6 focused. Both Backspaces reached slot 6 and left `98` in place with zero delete callbacks. The focused renderer fault failed these same four registrations and passed the two neighboring focus controls. The matched archive passed all 117 tests across the six focused OTP suites.

Line 957 covers the complete native edit and focus sequence. Both line 845 variants and line 872 retain their literal HTML `tabindex` residual. The iOS checks observe UIKit first responders, and the accessibility snapshot establishes the remaining field count. Assistive speech, accessibility focus, physical keyboard delivery and physical iPhones are outside the receipt.

| Archive       | SHA-256                                                            |
| ------------- | ------------------------------------------------------------------ |
| Matched React | `7b38503a073045a9040653a430cbf3d37fdc560122e40c6c5539c8c4c71a2338` |
| Fault React   | `e7977676b1cf20966ec0de2a4b49bc17f42e5c40b940baed61e37666f6059e19` |
| Both Utils    | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The active Metro maps matched 56 React and 25 Utils native modules against the archives. The UIKit observer was loaded into each retained development process. The app executable, debug library, information property list and preferences matched their original hashes after each replay. The original pasteboard items and all eight system preference domains matched, both Metro ports were released, and the simulator returned to `Shutdown`.

## Reproduce

Use the private source `aeb18372cbd9cf801659a063b89f1751663cb1ca`, Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, and an allocated retained simulator. Set `evidence` to this directory, `testing` to the testing root, `seed_modules` to the retained development fixture's dependencies, and `run` to an empty capture directory. Choose two separate Metro ports.

```sh
mkdir -p "$run/archives"
vp run build:rn
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$run/archives"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$run/archives"
python3 "$evidence/fault.py" "$run/archives" "$run/fault/archives"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator clang -arch arm64 -mios-simulator-version-min=15.0 \
  -isysroot "$sdk" -fobjc-arc -fblocks -dynamiclib -framework UIKit \
  -framework Foundation -framework CoreGraphics "$evidence/probe.m" -o "$run/otp-probe.dylib"
cp "$run/otp-probe.dylib" "$run/fault/otp-probe.dylib"
for lane in "$run" "$run/fault"; do
  python3 "$testing/device/select-ios-page-scroll/stage.py" \
    "$seed_modules" "$lane/archives" "$lane/app" "$evidence/App.jsx.template"
done
(cd "$run/app" && STIM_METRO_PORT="$matched_port" STIM_METRO_CACHE="$run/metro-cache" \
  stim start --wait 40 --json) > "$run/metro.json"
python3 "$evidence/capture.py" "$run" --udid "$udid"
(cd "$run/fault/app" && STIM_METRO_PORT="$fault_port" STIM_METRO_CACHE="$run/fault/metro-cache" \
  stim start --wait 40 --json) > "$run/fault/metro.json"
RNBASE_OTP_CLEAR_FAULT=1 python3 "$evidence/capture.py" "$run/fault" --udid "$udid"

python3 "$evidence/verify.py" --record "$run"
python3 "$evidence/verify.py" --raw-run "$run"
```

The offline verifier also runs without arguments. The packed renderer selection uses `otp-(input|form|ios-composition|composition|slot-names|keyboard-mode)` on the matched pair. Use only `otp-input.native.test.tsx` and the name filter `external value changes` on the fault pair. [Fixture](App.jsx.template) · [Capture](capture.py) · [UIKit observer](probe.m) · [Packed resolver example](../../native-conformance/README.md#native-useclick-phases)
