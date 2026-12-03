# Native overlay focus replay

This fixture loads the built public native exports into a bare React Native iOS shell. Its event rows distinguish a focus request from an actual native focus event. Each focus event includes whether it originated on the observed host or bubbled from a descendant.

## Run the fixture

Use a disposable copy of the bare application with React Native 0.88.1 and its existing native dependencies. Install the React and utils packages built from the revision under test. Keep the copy's registered component and iOS bundle identifiers.

From the fixture directory, copy `App.tsx.txt` to the app as `App.tsx` and `metro.config.js.txt` as `metro.config.js`. The app entry should import `App.tsx`. From the app directory, run:

```sh
stim start --json > stim-metro.json
jq '{origin: ("http://127.0.0.1:" + (.port | tostring))}' stim-metro.json > connection.json
export AGENT_DEVICE_STATE_DIR=$(jq -r '.agentDevice.stateDir' stim-metro.json)
agent-device open "$APP_BUNDLE_ID" --platform ios --udid "$SIMULATOR_UDID" --session overlay-focus --metro-host 127.0.0.1 --metro-port "$(jq -r .port stim-metro.json)" --relaunch --foreground
agent-device wait text "Overlay focus evidence" --session overlay-focus
```

The fixture records native public-module resolutions in `resolution.ndjson` and ordered events in `overlay-focus.ndjson`. Close the agent-device session and run `stim stop` from the disposable app when the capture is complete.

## iPhone 17e results

The archived baseline loaded integrated package revision `4cf11ecffd1d94a6c16e86addb4ed87ed0a780e0`. The candidate used the native focus changes from this worker branch, based on `d491351aec37c19bba82ec31ecde319c3ccffe52`.

| Case                    | Replay and result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu source             | Tap **Menu source case**, **Source menu**, **Custom option**, then **Close source dialog**. The native trigger and item both activate. The baseline requests focus on the trigger when Menu closes, then on the Dialog popup, then issues no return-focus command when Dialog closes. Candidate rows 6–8 show Dialog popup focus requested, Dialog closed, then source trigger focus requested. The simulator tap does not focus the source trigger. The direct native Escape and default initial focus assertions remain outside this capture.                                     |
| Focused child removal   | Tap **Focused child removal case** and **Open removal dialog**. Tap the already focused TextInput and inspect **Removed inside input**. Tap **Outside removal**. The iPhone delivers touch start in this replay. Baseline rows 3–6 show the focused input removed, then the outside press closes the Dialog with no popup focus request. Candidate rows 11–15 show the same removal, a request to focus the popup, then the first outside press closes it. The popup's earlier focus event bubbled from the input. There is no direct UIKit focus event on the popup after removal. |
| Nonmodal input transfer | Select **Nonmodal input transfer case**, open the popover and tap the outside TextInput. Baseline rows 10–16 record the inside field focused, outside touch end, inside blur, outside focus, then the outside-press close. The original pointer-down timing needs a pointer-capable native replay.                                                                                                                                                                                                                                                                                  |
| Toolbar caret           | Select **Toolbar caret case**, open the popover, tap the left edge of the field, and type `X` with agent-device. Baseline rows 20–24 record focus in the field, selection zero, the tool moving the caret to two for append, value `abX`, and selection three. Outer Toolbar focus does not move. The original ArrowRight default action and Tab entry need hardware key delivery.                                                                                                                                                                                                  |

Raw rows are in [the Menu baseline](baseline-menu.ndjson), [the remaining baseline cases](baseline-device.ndjson), and [the candidate capture](candidate-device.ndjson).

The [per-original audit](remaining-originals.md) lists the remaining predicates and parameter rows.

The [Android keyboard replay](android.md) records stock Tab, Shift+Tab and Escape results for the public Dialog, Popover, Menu and Combobox components.

The [Dialog activation replay](dialog-activation.md) exercises the default initial focus for stock hardware Enter and touch.
