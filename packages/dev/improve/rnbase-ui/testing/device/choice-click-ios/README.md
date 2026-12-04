# Choice control taps on iPhone

On the iPhone 17e simulator running iOS 27.2, a tap on Checkbox, Switch, or Radio activated the control once and changed it from unchecked to checked. Checkbox and Switch each reported `true`. RadioGroup reported `"a"`. This held for the default render and a caller-supplied Pressable, with and without a child callback calling `stopPropagation()`. These twelve taps correspond to CheckboxRoot lines 145 and 166, SwitchRoot lines 317 and 337, and RadioRoot lines 177 and 201 in Base UI revision `ecd391a1`. [Fixture](App.jsx.template) · [Recorded events and package hashes](observations.json)

The surrounding stock View received the touch start and end for each tap. Its click capture and bubble listeners each recorded zero calls, including when the child allowed propagation. A thirteenth tap on a plain stock Pressable produced the same touch sequence and one press callback. The fixture reads checked state from the control’s public state callback. The JavaScript Fabric replay separately checks the checked accessibility prop and observes a discrete click arriving at the ancestor. The mounted Android replay covers both pointer-dispatch settings. [Fabric and Android click results](../../native-conformance/android-drawer-text-selection/choice-click.md)

## Replay

Stage the two package archives in a standalone consumer with this fixture as the fourth argument to the shared staging script. Start Stim in that consumer, save its JSON output, and open the installed Fabric app on the returned Metro port using agent-device. With the first Checkbox showing, run the following command. The driver taps each fresh control, reads its recorded events, and checks the stock Pressable at the end. Use a new output file for a fresh capture. [Staging script](../select-ios-page-scroll/stage.py)

```sh
python3 replay.py "$output" --metro "$metro_json" --session "$session" --udid "$udid"
```

To check the committed capture and its fixture hash, run `python3 replay.py observations.json` in this directory. A second launch reproduced all thirteen sequences. The recorded Metro source map matched all 139 loaded library modules to their package archives. The simulator returned to Shutdown with the same application executable, debug library, Info.plist, and preferences.
