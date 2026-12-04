# Selecting the first invalid Form input on iPhone

The pinned Form test submits two invalid fields. It expects submission to be blocked, the first editor to have focus and its text to be selected once. The packed renderer runs all three assertions. The iPhone replay starts the first editor with `A😀BC` so selecting all five UTF-16 code units can be distinguished from moving the caret to the end. [Original test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/form/Form.test.tsx#L42) · [Packed renderer tests](../../native-conformance/form-invalid-selection.native.test.tsx)

The same retained iPhone 17e simulator app ran the baseline and repaired React packages. At each checkpoint LLDB read the first responder, text and selected range of the two stock UIKit editors and the separate Outside editor. [Fixture](App.jsx.template) · [Measurements and archive hashes](observations.json)

| Input                    | Baseline                                             | Repaired package at `ab2bfe0a`                         |
| ------------------------ | ---------------------------------------------------- | ------------------------------------------------------ |
| Tap Outside, then Submit | First invalid editor focused, selection `[5, 5]`     | First invalid editor focused, selection `[0, 5]`       |
| Type `7`                 | First editor contains `A😀BC7`                       | First editor contains `7`                              |
| Tap Submit again         | First editor still invalid and focused               | Empty required editor focused                          |
| Type `8` and tap Submit  | First editor contains `A😀BC78`. Submission blocked. | One submit callback with `{"custom":"7","native":"8"}` |

The renderer also checks that selection uses the current displayed text of a formatted NumberField, a Combobox query and one OTP slot. The multiline control retains its selection. The OS measurements cover the two single-line Field controls on iOS.

## Reproduce

Run `python3 verify.py` to check the saved measurements. For a live replay, stage each package pair in its own workspace with the pinned React Native 0.88.1 consumer dependencies and the compatible retained iOS debug app in Shutdown. Run these commands from this directory, once per pair.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json --reset-cache > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
```

Compare the two outputs with `python3 verify.py "$baseline/capture.json" "$candidate/capture.json"`. Each replay checks the bytes of the packed packages and fixture against the running Metro bundle, restores the simulator preferences and original power state, and releases its Metro port.
