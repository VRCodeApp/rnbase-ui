# NumberField paste origin on iOS

For the later opt-in package route and the clipboard, typing and programmatic controls on the retained app, see the [scoped UIKit bridge replay](bridge/README.md).

The pinned NumberField test selects the value, pastes localized digits and checks the displayed text, numeric value and callback reason. On the iPhone 17e simulator with iOS 27.2 and React Native 0.88.1, the four clipboard strings each produced one value change to 123. The editor kept the source glyphs until blur. Every callback reported `input-change`. The test expects `input-paste`. [Upstream test at line 2686](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L2686)

The observer reads the stock field's `textWasPasted` property when Fabric dispatches each change. It matches the reading to the original event by native tag and event count. It neither handles the edit nor reads the pasteboard. The same boolean appeared for a genuine paste and for ordinary typing after a paste that inserted nothing. [Test observer](observer.patch) · [Measurements and archive hashes](observations.json)

| Action in the stock editor                                                                        | Observed text and source flag                                                                                                         |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Select the zero and paste Persian, Arabic-Indic, fullwidth or Han digits                          | Original three glyphs, flag true                                                                                                      |
| Select the zero and paste `7` or `0`, then select all and type `4`                                | Paste flag true, next edit flag false                                                                                                 |
| At the end of a full one-character field, paste `7`, then select all and type `4`                 | Paste kept `0` and emitted no change. The typed `4` had flag true                                                                     |
| At the end, paste a supported empty string, then select all and type `4`                          | Fabric reported `0` followed by a space for the paste. The editor settled at `0` with no value callback. The typed `4` had flag false |
| With an empty pasteboard, invoke the editor's paste action directly, then select all and type `4` | The typed `4` had flag true                                                                                                           |
| Insert `１２３` using UIKit's text input API                                                      | Same digits and value as the fullwidth paste, flag false                                                                              |

A separate test-only delegate handled UIKit's final paste callback. It set the supplied range as the selection and called `insertText:` on the same stock field. The change arrived during that callback. This also let `07` through a field with `maxLength={1}` and produced a value callback for pasting an empty string at the caret. The stock NumberField suppressed both numeric callbacks. The receipt includes both runs against the same React and Utils package bytes.

The per-editor action and delegate replay measured when UIKit produced the Fabric change and compared the edit menu's Paste action with an ordinary keystroke after a length-limit rejection. [Scoped UIKit replay](scope/README.md)

## Replay

Run `python3 verify.py` from this directory for the recorded checks. The fixture and source observer hashes are verified against the recorded package revision.

For a live replay, use the pinned React and Utils archives, an isolated Stim workspace, and a matching arm64 Hermes/Fabric debug app. Stage the public fixture with the existing staging script, using the standalone consumer dependency directory. The bootstrap displays Begin while the test module loads. Apply the probe patch to a private copy of the packed Objective-C++ source and compile that copy against the matching Pods and app frameworks. The Metro package tree retains the original archives. [Staging script](../../select-ios-page-scroll/stage.py) · [Bootstrap](../../otp-marked-delete-ios/module-enabled/index.js.template) · [Compiler and loading instructions](../../otp-marked-delete-ios/module-enabled/README.md)

```sh
fixture_dir=$PWD
python3 ../../select-ios-page-scroll/stage.py "$consumer_modules" "$archives" "$run_dir/app" "$fixture_dir/App.jsx.template"
cp ../../otp-marked-delete-ios/module-enabled/index.js.template "$run_dir/app/index.js"
mkdir -p "$run_dir/probe/ios"
cp "$run_dir/app/node_modules/@rnbase-ui/react/ios/RnbaseOtpMarkedText.mm" "$run_dir/probe/ios/"
(cd "$run_dir/probe" && patch -p1 < "$fixture_dir/observer.patch")
sh ../../otp-marked-delete-ios/module-enabled/build-module.sh "$run_dir/probe" "$matching_pods" "$app_frameworks" "$run_dir/probe.dylib"
(cd "$run_dir/app" && STIM_METRO_CACHE="$run_dir/metro-cache" stim start --json --reset-cache)
```

Open the app through agent-device against that Metro. Load the diagnostic library in the running debug process, tap Begin, and wait for a PASTE ready record with `watching=true` for each case. Tap the number field and send Command+A. For the first five cases the clipboard strings, in order, are `۱۲۳`, `١٢٣`, `１２３`, `一二三` and `7`. Send Command+V. For the length-limit and empty-text cases, press Right before pasting to collapse the selection at the end. Set a supported empty plain-text pasteboard item for empty-text. For after-direct use an empty pasteboard and invoke `paste:nil` on the mounted editor. For same paste `0` over the selection. For bulk-type invoke `insertText:@"１２３"` on the field. The single, at-limit, empty-text, after-direct and same trials then select all and type a hardware `4`. Record UIKit text and selection before and after the edit and after tapping Outside. Use Next case to mount a fresh editor. Restore the original pasteboard, preferences and simulator power state and release the session and Metro. [HID sender](../../dialog-ios-trap-tab/hid.py) · [UIKit editor inspection](../editor.lldb)
