# RadioGroup after an ignored arrow on iPhone

The pinned RadioGroup test focuses an unchecked radio, presses ArrowDown, tabs to Outside, then uses Shift+Tab to return. Three cases hold Meta, Control or Alt. The fourth disables the other radio and uses an unmodified arrow. Each case requires the first radio to remain unchecked throughout. [Upstream test at line 819](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio-group/RadioGroup.test.tsx#L819)

On the iPhone 17e simulator running iOS 27.2, UIKit reported radio A as its focused item before and after each arrow. Both radios remained unchecked and the public group received zero change callbacks. **Forward Tab left focus on A.** The display showed the blue Full Keyboard Access indicator on A after both forward and backward Tab in all four cases. The outside-and-return assertion remains open on iOS. The paired Android Activity and renderer verified that sequence in all four cases. [Android replay](../../../native-conformance/android-focus-scope/README.md#leaving-and-returning-after-an-ignored-arrow)

Two stock Pressables also kept the indicator on the first button through Tab and Shift+Tab. A subsequent Tab and Space produced zero press callbacks. In the editor control, a direct tap made the outside TextInput first responder. The same keyboard typed `A` there, sent Shift+Tab, then typed `b` in that same editor. Both runs ended with `Ab`, UIKit focus and the photographed indicator on the outside editor. With consecutive key events the two intermediate editor screenshots lacked a complete blue outline. UIKit reported Outside at both checkpoints. With 140 ms presses the outline enclosed Outside at all three checkpoints after typing began.

The two runs used the same fixture and packed public exports from `326ce28c`. Settings showed Full Keyboard Access enabled with the default forward and backward commands. One run sent consecutive key down and up events. The other held each key for 140 ms. Each screenshot came after a fresh Fabric sample, followed by a read of the UIKit first responder and focused item. The recordings cover those checkpoints on this simulator. Physical keyboards, transient frames between samples and other iOS versions remain open. [Fixture](App.jsx.template) · [Package and restoration evidence](recordings.json) · [Observations](observations.ndjson)

## Read the captures

Each PNG has one row per scenario. The first four rows are Meta, Control, Alt and a disabled second radio. Their columns show the initial focus request, ArrowDown, Tab and Shift+Tab. The fifth row shows the stock buttons after initial focus, Tab, Shift+Tab, a second Tab and Space. The sixth shows the editors after tapping Outside, typing A, pressing Shift+Tab and typing B. Each tile preserves the original pixels around all measured controls. The verifier checks for blue on all four edges of each measured host, which distinguishes the focus outline from a caret. [Consecutive key events](0ms.png) · [140 ms key presses](140ms.png)

## Replay

Run `python3 verify.py` with Pillow to verify the saved frames, host measurements, package identities and callbacks. To compare the crops and full-display hashes with raw screenshots, pass `--raw` and a directory containing a `0ms/` and a `140ms/` subdirectory.

Four altered captures failed verification. Moving the photographed outline from A to Outside failed the forward-Tab assertion even after updating the crop hash and measured ring location. The other controls selected A on return, dropped the final typed character, or removed the last checkpoint.

For a live run, stage the two archives with this directory’s fixture, start Stim with a fresh cache, enable Full Keyboard Access on the assigned simulator and read its Commands in Settings. Open the retained app on the assigned Metro port. Press Start using the same agent-device session and wait for the first Fabric ready event. Set up the simulator HID companion and identify the retained app’s PID. [Staging script](../../select-ios-page-scroll/stage.py) · [HID setup](../../select/README.md#select-partials-on-iphone-fabric)

```sh
python3 replay.py --client-log "$stim_logs/client.ndjson" --pid "$app_pid" \
  --udid "$simulator_udid" --session "$device_session" --socket "$hid_socket" \
  --idb-python "$idb_python" --hold-ms 140 --out "$trial_directory"
```

Use a fresh launch at the Start screen for the other duration. The script requests initial UIKit focus once per case, sends the hardware keys, samples the public callbacks, saves full-display PNGs and writes `trials.json`. It advances between cases by touching Outside. A long press advances from the stock-button control to the editors. Restore the original keyboard setting, app preferences and simulator state and release the session and Metro process after the run. [Live replay](replay.py) · [UIKit focus request](../request-initial-focus.lldb) · [Read-only UIKit probe](../focus.lldb)
