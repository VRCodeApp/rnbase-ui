# OTP clipboard delivery on iOS

Ten Base UI clipboard tests ran through the public OTP component on an iPhone 17e simulator with iOS 27.2, React 19.3.1 and React Native 0.88.1 Fabric. The fixture tapped the target stock editor, set a synthetic pasteboard string, and sent UIKit’s `paste:` action to that first responder. It recorded native editor identities, each slot’s text, focus, and the ordered public callbacks. [Portable observations](observations.json) · [Capture](capture.py) · [Android clipboard replay](../../native-conformance/android-focus-scope/otp-clipboard.md)

| Upstream declaration                   | Observed native behavior                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OTPFieldRoot 231, 391, 405             | Normalization produced `AB12CD`, `1234` and `120`. Rejected characters produced one invalid callback with the original clipboard text and the `input-paste` reason. |
| OTPFieldRoot 440, 453, 472, 829        | Complete pastes from the first and third slots filled all six editors. Pasting `123456`, then `654321` twice, emitted three completions and two changes.            |
| OTPFieldRoot 490 and OTPFieldInput 794 | Canceling the value change left all six editors empty. The first editor kept focus and the root emitted zero completions.                                           |
| OTPFieldInput 815                      | Starting from `123456` with the caret after the third digit, pasting `99` produced `129956` and focused the original fifth editor.                                  |

The control run used the same archives, source map, observation code and retained app binary with the packaged paste module absent. It reported ordinary change reasons, missed the last two completions in the repeated-paste sequence, and produced `123996` with focus on slot six in the caret case. In both runs, ordinary text insertion into an OTP reported `input-change`. An unrelated TextInput accepted its paste through UIKit’s default path. The fully rejected OTP paste preserved all six empty slots. [Offline verifier](verify.py)

## Reproduce

1. Pack React and Utils from the same build. Stage each replay in its own empty directory with the two tarballs in `archives/`. Use the shared staging script with the peer dependency tree, archives, destination `app` and this directory’s `App.jsx.template`. [Staging script](../select-ios-page-scroll/stage.py)
2. Compile `../otp-form-ios/probe.m` as an arm64 iPhone Simulator dynamic library with ARC and UIKit. Place it in each run as `otp-clipboard.dylib`. Compile `RnbaseOtpPaste.mm` from the staged React package against matching React headers and the retained app frameworks. The shared compiler accepts the package directory, matching Pods directory, frameworks directory, output path and module filename. Supply `otp-paste-module.dylib` only to the linked run. [Module compiler](../otp-marked-delete-ios/module-enabled/build-module.sh)
3. From each staged app, run `stim start --wait 40 --json` and save the JSON in its parent as `metro.json`. Run `python3 capture.py RUN --udid UDID` with the retained Fabric app and the simulator initially in Shutdown. Run the two captures in sequence. Each verifies the loaded package sources, restores the app preferences and pasteboard, stops Metro and returns the simulator to Shutdown.
4. Run `python3 verify.py LINKED_RUN MODULE_ABSENT_RUN` to check the captures, archive hashes, restored state and controls. Run `python3 verify.py` to check the committed observations offline.

Both runs reused the installed debug app. The linked run loaded the package module at process launch. Physical keyboard shortcuts, release linking, and clipboard provider behavior on other OS versions require separate evidence.
