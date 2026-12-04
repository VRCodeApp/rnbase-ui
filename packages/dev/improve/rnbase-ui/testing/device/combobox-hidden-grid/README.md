# Keyboard selection in a native Combobox grid

Base UI’s grid test moves down from item 9. Item 14 sits directly below it. When that item has no layout box, the expected destination is its left neighbor, item 13. The public native Combobox previously highlighted and selected item 14 even when its rendered View had `display: "none"`. [Pinned grid assertion](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx#L1177) · [Public Combobox renderer test](../../native-conformance/combobox-keyboard.native.test.tsx)

The same iPhone 17e simulator and retained Fabric app ran baseline `460c4e39` and repair `f81cf293`. Each trial focused the stock editor. Taps on the fixture’s Down and Right controls delivered arrow events to its mounted key handler. The simulator keyboard then submitted Return. The table shows the last item reported by both the public highlight and selection callbacks. [Fixture](App.jsx.template) · [Measurements and archive hashes](observations.json)

| Style on item 14      | Item 14 in the iOS accessibility snapshot | Baseline selection | Repaired selection |
| --------------------- | ----------------------------------------- | -----------------: | -----------------: |
| Visible               | Yes                                       |                 14 |                 14 |
| `display: "none"`     | No                                        |                 14 |                 13 |
| `display: "contents"` | No                                        |                 14 |                 13 |
| `opacity: 0`          | No                                        |                 14 |                 14 |

The transparent item keeps its layout box and remains eligible for keyboard selection. A separate mounted Fabric test checks that a child inside a `display: "contents"` group also remains eligible. In the grid replay the arrow events were fixture-delivered. Physical arrow-key routing and CSS `content-visibility` are outside its scope. [Mounted Fabric assertions](../../native-conformance/utility-composite-disabled-indices.native.test.tsx)

## Reproduce

Run `python3 verify.py` to check the saved trials. For a live replay, stage each pair of archives separately with the React Native 0.88.1 consumer dependencies and the retained debug app in Shutdown. From this directory, run the following commands for each package pair.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json --reset-cache > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
```

Compare both runs with `python3 verify.py "$baseline/capture.json" "$candidate/capture.json"`. The capture checks the fixture and package bytes against the live Metro source map, restores the simulator preferences and original power state, and stops Metro.
