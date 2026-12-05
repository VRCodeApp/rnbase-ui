# Shared popup initial focus on iPhone

The pinned helper opens each popup with a mouse click. The original uses two plain inputs. It expects the first for omitted `initialFocus`, `true`, and `null`, and the second for a ref or a callback returning its element. It also checks `false`, a callback returning `undefined`, and the callback count after closing. The helper runs for modal Dialog, nonmodal Dialog, and the default nonmodal Popover. Both unmodified upstream and generated web jsdom suites passed 94 tests with 7 skips. All 24 exact initial-focus executions passed in both web lanes. [Pinned helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupFocusPropsTests.tsx#L76-L193) · [Dialog registrations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/popup/DialogPopup.test.tsx#L104-L140) · [Popover registration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/popover/popup/PopoverPopup.test.tsx#L94-L109)

The packed native renderer runs the pinned bodies with stock React Native TextInput. Trunk failed the three default-discovery cases for each popup and passed the other 15 executions. The repair passed all 303 renderer tests across ten suites, including the exact 24 original executions and the neighboring Menu-to-AlertDialog focus test. The repair adds mounted stock editors to the existing tab order within the owning popup. It skips disabled, hidden, and nested-popup hosts. A discovered stock editor waits two frames for native mount and focus dispatch. The pending request checks popup ownership, the current editor, interaction changes, and target eligibility before delivering focus. [Exact outcomes](exact-originals.json) · [Native title mappings](../../native-conformance/shared-selection.cjs) · [Renderer fixture](../../native-conformance/shared-focus-default.native.test.tsx)

## Mounted results

The retained iPhone 17e simulator ran iOS 27.2, React Native 0.88.1 Fabric, React 19.3.1 and Hermes. Agent-device launched the existing app and started the matrix. The fixture sends mouse and touch metadata through the public trigger render handlers, and records React Native's focused editor alongside native focus and blur events. The standalone app loads the public Dialog, Popover, Input and PortalHost exports through Metro. [Fixture](App.jsx.template) · [Capture](capture.py)

| Trial                                                                       | Trunk                              | Repair                                          |
| --------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------- |
| Omitted prop, callback returning `true` or `null`                           | Second editor, an RNBase Input     | First editor, a stock TextInput                 |
| Noneditable stock editor and stock editor inside a hidden view              | No editor                          | First eligible stock TextInput                  |
| Explicit ref or callback returning an editor                                | Second stock TextInput             | Second stock TextInput                          |
| `false` or callback returning `undefined`                                   | Outside editor kept focus          | Outside editor kept focus                       |
| RNBase Input with an earlier position                                       | RNBase Input                       | RNBase Input                                    |
| Explicit outside ref                                                        | Outside target                     | Outside target                                  |
| Second editor with `autoFocus`                                              | Second editor                      | Second editor                                   |
| Already open sibling popup                                                  | Second editor in the opening popup | First editor in the opening popup               |
| Nested popup owning dismissal, omitted prop with touch, or unmounted opener | No editor focus request landed     | No editor focus request landed                  |
| Focus moved to the second editor after initial focus                        | Second editor                      | Second editor, after a native blur of the first |

The close controls used public Close parts. The functions returning `true`, `null`, an element or `undefined` each logged exactly one `mouse` call across open and close. The first two modal samples can report the focused editor in React Native state before delivering a native focus callback. The `null` case on the same modal path and the corresponding nonmodal Dialog and Popover cases emitted native focus callbacks. Physical mouse transport, mounted Android and other React Native versions were outside the device run. [Verified observations](observations.json)

## Reproduction

Build each revision with `vp run build:rn` and pack both public packages with `pnpm pack --ignore-scripts`. The trunk archive was built at `d5244cec42739cb0eeb107d5408f106313d06960`. The build and replay use the same standalone RN 0.88.1 consumer dependencies. The capture verifies staged package files and the Metro source map against both archives. It restores the retained app preferences and simulator power state and releases Metro.

| Archive             | SHA-256                                                            |
| ------------------- | ------------------------------------------------------------------ |
| Trunk React         | `e19ee047d44ad0ab6690441fa3db14b5a105897b0e4ef1da7d83a737c81cf106` |
| Repaired React      | `592d0d8ca23d6c3fcca777801b6e37e56703cd942d8bf0b48b68453df3429804` |
| Utils in both lanes | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

```sh
python3 "$fixture/../select-ios-page-scroll/stage.py" "$consumer_modules" "$lane/archives" "$lane/app" "$fixture/App.jsx.template"
(cd "$lane/app" && STIM_METRO_CACHE="$lane/metro-cache" stim start --json > "$lane/metro.json")
python3 "$fixture/capture.py" "$lane" --udid "$udid"
python3 "$fixture/verify.py" "$trunk/capture.json" "$repair/capture.json"
```

For the isolated renderer controls, use the packed resolver with the staged consumer. Run `shared-focus-default.native.test.tsx` for the original test bodies. The two mutations edit only one extracted native module per lane. Removing the `editable` check fails the noneditable-editor control. Removing the pending focus check fails the control that focuses a different editor while the frame is pending. Each mutation passes the other control. Run the same file with `--testNamePattern 'public popup editor discovery'` on each mutated stage. [Mutation script](mutate.py) · [Packed resolver](../../native-conformance/select-aligned-packed-resolver.cjs)
