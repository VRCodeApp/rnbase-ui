# Deleting a marked character in an iOS OTP field

The pinned Base UI test starts with `12`, marks `a` in the third input, and deletes the marked text. It expects zero value changes, the third slot to keep focus, and the committed code to stay `12`. [Original test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/input/OTPFieldInput.test.tsx#L235)

The baseline package at `338e57fe` on the iPhone 17e simulator committed `12a` as soon as UIKit marked the text and moved focus to the fourth slot. The simulator Backspace reached that fourth slot and emitted a second callback for `12`. The final digits matched the original. With the marked-text module loaded, the same six-slot field retained focus and produced zero value changes. [Repaired package and eight iOS trials](module-enabled/README.md)

| Trial                                   | After marking                                                          | After Backspace                                   |
| --------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------- |
| Third OTP slot                          | UIKit marked offsets 0–1. The OTP emitted `12a` and focused slot four. | The OTP emitted `12` and focused slot three.      |
| Stock TextInput                         | The same editor retained the mark over `a` and kept focus.             | The text and mark cleared. The editor kept focus. |
| Empty third OTP slot, ordinary deletion | Slot three held focus after the first two digits, `12`.                | The OTP emitted `1` once and focused slot two.    |

## Replay

1. Stage the two identified archives in a standalone React Native 0.88.1 app with this fixture, then start its own Metro with Stim. Use agent-device to open the iPhone Fabric app against that Metro. [Staging helper](../select-ios-page-scroll/stage.py) · [Fixture](App.jsx.template)
2. Press `id=slot-2`. Attach LLDB to the app's PID and run `command source editors.lldb`. Execute `expression -l objc++ -- (void)[$active setMarkedText:@"a" selectedRange:NSMakeRange(1,0)]`, then `command source snapshot.lldb`. This records UIKit's marked range while the main thread is stopped and detaches. After JS handles the edit, attach again and run both probe files to record the settled state. [Editor lookup](editors.lldb) · [UIKit snapshot](snapshot.lldb)
3. Send the simulator HID Backspace (usage 42) and sample again. Press `id=reset` between trials. Repeat marking and deletion on `id=raw`, then press `id=slot-2` in a fresh trial and send Backspace to the empty slot. The fixture logs each delivered key, text change, focus callback and public value change with its trial number. [HID helper](../dialog-ios-trap-tab/hid.py)
4. Run `python3 verify.py` to check the saved observations. The source map matched the fixture and imported native modules to the packed archives. The replay restored the retained binary, preferences and simulator power state. The marked text was supplied through UIKit's input API. An installed language keyboard and a physical iPhone remain unverified. [Recorded observations](observations.json)

## UIKit edit notifications

On the same retained iPhone 17e, the stock TextInput sent both `UIControlEventEditingChanged` and `UITextFieldTextDidChangeNotification` for each edit below. Both callbacks observed the same range as the checkpoint taken when the UIKit call returned. React Native delivered the six text values in order, including a second `ab` for the unchanged finish. The editor kept focus throughout. These observations apply to the UIKit input calls used here. The HID deletion and public OTP callback results are recorded above.

| UIKit operation          | Editor text | Marked offsets |
| ------------------------ | ----------- | -------------- |
| Set marked text to `a`   | `a`         | 0–1            |
| Extend it to `ab`        | `ab`        | 0–2            |
| Unmark the existing text | `ab`        | None           |
| Insert ordinary `d`      | `abd`       | None           |
| Set marked text to `e`   | `abde`      | 3–4            |
| Delete backward          | `abd`       | None           |

To repeat, press the fresh stock editor with test ID `raw` and attach LLDB to the running fixture. Source `editors.lldb`, then `notifications.lldb`. The probe removes both observers and detaches. Compare its `OTP_SIGNALS` output with the six `rawEdit` callbacks from the fixture. [UIKit probe](notifications.lldb) · [Captured signals](notifications.json)
