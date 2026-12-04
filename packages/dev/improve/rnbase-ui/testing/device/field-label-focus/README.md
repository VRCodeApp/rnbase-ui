# Field.Label focus on iPhone

The packed public Field ran on an iPhone 17e simulator with iOS 27.2. Every trial started with Outside focused. After each label tap, the automation read the focused editor from the native accessibility tree, typed a digit, and checked the resulting text and public callbacks. [Measurements and archive hashes](observations.json)

| Upstream line | Observation                                                                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 19            | The default label focused the single editor with an automatically assigned ID. It received `1`.                                                                                                                                                                    |
| 30            | With `nativeLabel={false}` and a custom View, the label focused the associated editor. It received `2`. Preventing the label press kept focus and the next digit in Outside. The packed renderer also checks that the custom label has no `for` or `htmlFor` prop. |
| 61            | With two editors, the label chose A. After B unmounted, the same native A received the next digit, changing `3` to `34`.                                                                                                                                           |
| 71            | The label first chose A. After A unmounted, B received the next digit, `6`. The two focus notifications carried distinct Fabric tags.                                                                                                                              |

The disabled label control also left the next digit in Outside. Lines 19, 61 and 71 assert the value of an HTML attribute. The simulator verifies which mounted editor the native label activates. [Original assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/field/label/FieldLabel.test.tsx#L19)

## Reproduce

Run `python3 verify.py` for the recorded checks. For a live replay, stage [the fixture](App.jsx.template) in an isolated Stim workspace with the two packed archives in `$run/archives` and the pinned React Native 0.88.1 standalone consumer dependencies. The simulator starts in Shutdown with a compatible retained Fabric debug app. The runner restores its original app preferences, checks the product hashes, shuts down the simulator and releases Metro.

```sh
python3 ../select-ios-page-scroll/stage.py "$consumer_modules" "$run/archives" "$run/app" "$PWD/App.jsx.template"
(cd "$run/app" && STIM_METRO_CACHE="$run/metro-cache" stim start --json --reset-cache > "$run/metro.json")
python3 capture.py "$run" --udid "$udid"
```
