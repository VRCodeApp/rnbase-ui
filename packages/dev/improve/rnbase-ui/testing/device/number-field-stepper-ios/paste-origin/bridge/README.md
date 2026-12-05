# Opt-in UIKit paste origin for NumberField

Set `classifyNativePaste` on a native `NumberField.Input` to use the iOS paste bridge. The bridge is limited to a supported single-line React Native 0.88.1 Fabric TextInput with the package's native module. It leaves another paste delegate in place and allows the original change path when the module or stock editor is unavailable. Android retains its existing Window transport and default behavior.

The bridge installs a public `UITextPasteDelegate` on the chosen editor. The final paste callback gives the stock TextInput delegate the actual replacement range and string before any accepted replacement. React Native keeps control of `maxLength`, including truncation. The Fabric observer records the original `topChange` for that editor and event count while the callback runs. The flag is consumed by the matching JavaScript change. Typing and ordinary programmatic insertion use the normal input-change path regardless of the text on the clipboard. A rejected native edit produces no mark for the next change. The bridge does not read the pasteboard.

The pinned registration is [NumberFieldRoot.test.tsx:2686](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L2686), **pastes %s numerals through the input contract**. The iOS fixture starts with a selected zero and checks the Persian, Arabic-Indic, fullwidth and Han rows on the public NumberField. It adds a second opted-in field and an unrelated stock editor. [Fixture](App.jsx.template) · [Earlier stock and timing controls](../README.md) · [Mounted Android mapping](../../../../native-conformance/android-focus-scope/number-field-paste.md)

The clipboard route covers the paste actions in the replay. UIKit also exposes the final paste delegate to item-provider workflows. Drag and drop and rich-text editing are outside these measurements. The bridge uses React Native's version-matched event metrics to associate a stock native change with the UIKit callback.

## Retained iPhone results

The iPhone 17e ran iOS 27.2. The replay recorded 32 checkpoints with the packed public component and the existing app. [Recorded events and archive hashes](observations.json)

| Trial                                 | Public result                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Four pinned clipboard rows            | Simulator HID Command+V replaced the selected zero. Each opted-in field kept the source glyphs and reported one change to 123 with `input-paste`. Blur displayed `123` and committed it once with `input-blur`. The old app with the same packages reported `input-change` in its fallback control.                                                                                                                                                                       |
| `maxLength` rejection and truncation  | Pasting `7` at the end of a full one-character field left `0` with no native change. Typing `4` over the selection then produced `input-change` and committed 4 on blur. The stock `onKeyPress` callback was absent for that first keystroke after rejection. In a separate two-character field, the editor truncated `１２３` to `１２` and reported 12 with `input-paste`.                                                                                              |
| Matching input from different sources | A clipboard `4` in A and a hardware-typed `4` in B emitted `input-paste` and `input-change` respectively with `4` still on the clipboard. A fullwidth paste in A and a direct UIKit insertion of the identical glyphs in B likewise kept their distinct reasons. A subsequent genuine paste in B reported `input-paste` on B's tag. A controlled value assignment emitted no paste callback. The unrelated stock TextInput pasted the glyphs through its own normal path. |
| Veto and same-host cleanup            | The root veto canceled the numeric paste and left the draft visible. The consumer `onChange` veto kept the previous displayed value. Neither veto committed the paste. Each trial then accepted a typed `4` and committed 4 on blur. Toggling classification off and back on in the same mounted editor produced `input-paste`, `input-change` and `input-paste` in sequence.                                                                                             |

The retained app loaded the native file from the exact React archive as a staged simulator library. The ordinary React Native 0.88.1 HelloWorld simulator consumer autolinked the packed podspec, compiled the same source, and produced an arm64 debug dylib containing the paste module and delegate. It was never installed or launched. The Metro map was checked against the unchanged staged packages after capture. The edit-menu trial could not select Paste through agent-device, so the opted-in edit-menu path remains unverified.

Both API 35 Android key profiles passed their 19 mounted checks with these archives. The 65 packed renderer checks, native type gates, strict package lint and 18 AST checks passed.

## Reproduce

Use the retained RN 0.88.1 Fabric app with an exclusive simulator allocation. Stage the matched archives using the existing standalone consumer helper and deferred Begin bootstrap. Compile `ios/RnbaseNumberFieldPaste.mm` from the extracted React archive against the matched simulator React Native headers and frameworks. See the [existing staging and loader workflow](../../../otp-marked-delete-ios/module-enabled/README.md).

```sh
(cd "$run/app" && stim start --wait 40 --json > "$run/metro.json")
python3 "$fixture/capture.py" "$run" --udid "$retained_udid"
python3 "$fixture/verify.py" "$run" > "$run/observations.json"
```

The capture uses agent-device for native UI, an isolated simulator HID companion for Command+A, Command+V and typing, and LLDB for the one native programmatic insertion and test module load. It verifies the retained app files, the app preference file and the saved simulator preference domains after Shutdown. The clipboard probe saves and restores the UIKit items before release.
