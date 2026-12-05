# Hover trigger focus on Android window return

The pinned Tooltip and PreviewCard trigger cases tab to the trigger, dismiss with Escape and wait for the popup to unmount. They then replay browser trigger and Window blur and focus and verify the popup stays absent after 50 ms. This audit keeps their existing renderer registrations and checks the corresponding Android sequences through packed public components. [Tooltip line 148](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tooltip/trigger/TooltipTrigger.test.tsx#L148-L181) · [PreviewCard line 28](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/preview-card/trigger/PreviewCardTrigger.test.tsx#L28-L63) · [Exact events and archive hashes](hover-trigger-window-return-observations.json)

The replay starts at the stock outside button and sends both Tab phases through the Android Window. It verifies the destination View and the public `trigger-focus` open callback. It then sends both Escape phases to that same View, verifies a single `escape-key` close, and checks that the old popup tag is gone from both Fabric and the Window hierarchy. Each route finishes by moving focus to the outside button and sending a new Tab to the same trigger. This must open a new popup host.

| Route    | Input boundary                                                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Window   | The same stock trigger retains View focus during Window loss and gain. The Activity stays active and the stock AppState module emits only `appStateFocusChange`.                                                                |
| Restore  | The Window loses focus, the same stock View actually blurs, and the fixture prevents any intervening View from taking focus. The Window regains focus and that same trigger receives stock View focus before the next JS frame. |
| Activity | Activity pause and resume emit `appStateDidChange`. A stock View blur and immediate refocus accompany those lifecycle changes. The fixture holds Window focus to exercise the separate lifecycle path.                          |

Both families passed all three routes with stock key flags and again with generic key events enabled. In the stock Window routes, the Tooltip View 12 and PreviewCard View 156 each retained input focus through blur and regain. Neither Window signal produced a View blur or focus event. The restoration routes produce both stock View events. The browser tests deliver View blur before Window blur. The mounted restoration route delivers Window blur first.

The prepared archive from `b9484b85` supplies Android Escape. With stock flags its scope emits one `topKeyDown` on hardware release. With generic key events enabled, stock RN emits `topKeyDown` and `topKeyUp` for the focused trigger. In both modes one public callback closes the popup with `escape-key` and the trigger's own tag. The earlier `ce08fca0` archive opened both Window cases by Tab but neither Escape phase reached React.

The matched control changes only `return restoring` to `return false` in the packed `useFocus.native.js`. Both Window-only routes still pass. Both View restoration routes and both Activity routes reopen on the restored stock focus, before the separate Tab from the outside button. The six neighboring packed suites also pass 58 tests.

The mounted replay uses Android API 35 and stock React Native 0.88.1 Views. It forwards the Activity's window focus callback and pause and resume to the React context. The stock Android AppState module supplies the device events and React Native's JS AppState translates them for the public components. Fabric host layout and JNI transport are supplied by the exchange. Its clock advances 50 ms at the return checkpoints. Installed notification-shade delivery, hardware input in an installed app, iOS and the browser's DOM focus sequence remain open.

## Repeat the exchange

Stage matching packed archives and start the two processes against a fresh exchange directory. Set `genericKeys` to `false` for stock defaults or `true` for RN generic key events. [Packed resolver](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*HoverTriggerWindowReturnTest' -PhoverTriggerWindowReturnExchange="$exchange" \
  -PhoverTriggerWindowReturnGenericKeys="$genericKeys" -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_HOVER_TRIGGER_WINDOW_RETURN_EXCHANGE="$exchange" \
  RNBASE_HOVER_RETURN_GENERIC_KEYS="$genericKeys" node "$fixture/node_modules/jest/bin/jest.js" \
  --runInBand --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='hover-trigger-window-return[.]native[.]test'
```
