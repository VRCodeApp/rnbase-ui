# Toast timers during Android window focus changes

The original five timer declarations are in `ToastViewport.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, blob `0d86248c30fd7dc186bdc832f91e6b9dfbc2291f`. The original dedicated renderer mappings stay in place. [Pinned Toast tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1262) · [Catalog](../selection-overlays.cjs) · [Window events, deadlines and archive hashes](toast-window-timer-observations.json)

| Line | Mounted Android result                                                                                                                                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1262 | The empty provider receives window blur. A subscriber registered after that blur adds the Toast when the stock AppState focus event arrives. It remains mounted at 4999 ms and closes once at 5000 ms.                                                                                                   |
| 1390 | The 5000 ms Toast runs for 1000 ms before the window blurs and stays mounted through a further 5000 ms without window focus. After focus returns it remains mounted for 3999 ms and closes on the final millisecond of its 4000 ms remainder.                                                            |
| 1456 | The stock mouse hovers the Toast and then hits the outside button while the window is blurred. The raw mouse leave clears expansion, while the Toast survives the following 10000 ms. Regaining window focus starts the full remaining 5000 ms.                                                          |
| 1505 | F6 release reaches the PortalHost scope and moves input focus from the outside button 78 to the viewport 80. After the window blurs, the same outside button takes focus and viewport 80 receives native blur. The collapsed Toast survives 10000 ms and closes once 5000 ms after window focus returns. |
| 1923 | Stock hover stays over the Toast through window loss and regain. The Toast is still mounted 650 ms after regain, past its 300 ms timeout. The mouse leaves at elapsed time 700 ms and the Toast closes once at 1000 ms.                                                                                  |

The separate Activity control pauses and resumes the Activity while its Window stays unfocused. The Toast survives another 5000 ms after the Activity is active and consumes its 4000 ms remainder only once window focus returns.

The six packed neighboring Jest suites passed 75 tests, including the original dedicated Toast renderer cases and the React Native AppState focus listener replay.

## Clicking a hovered Toast title

Line 1889 starts with no focused View. The public manager adds a Toast with a 300 ms timeout. A stock Android mouse moves over the committed title, then presses and releases at its center. Android hit testing returns the title's ReactTextView tag for both phases. RN dispatches a primary mouse release and click to that tag. The input focus command then reaches the containing Toast, and its root owns focus in the Activity, Window and React tree. Advancing the same timer by 600 ms leaves the Toast mounted with zero close callbacks. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1889)

On the parent package the title received the same input and the timer remained paused, but the focused tag stayed at Android's NO_ID. The mouse control with swiping disabled also measures title activation. A 20-point drag that returns to the starting point, cancellation, a secondary button, a finger, a child button and a consumer-vetoed release each exercise the boundary of the focus request. The fixture uses RN's pointer-dispatch option for mouse hover and keeps generic keyboard and imperative focus at their stock settings. Android receives the committed title text through the stock text manager in a supplied Window layout.

On `c718524a`, the 14 timer cases passed alongside all 26 Toast focus cases in each keyboard profile, nine default swipe cases and ten pointer-enabled swipe cases. The exact parent `84adca10` and a one-member rollback that removed the Toast focus command each failed both primary-click cases. Removing the drag threshold failed only the return-to-origin control. Allowing a child button to request root focus failed only the child control. These comparisons used the same Android classes. The matched React archive SHA-256 was `6035a07a2b75e740946cdff656ae1c7d860fd981aee4bc3d270105e9c5cc7117` and Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

Set `RNBASE_TOAST_TIMER_CASES=1889` on the Jest command below to replay just the upstream scenario. Omitting it runs the full timer and input matrix.

## Matched package controls

The baseline was packed from `41a9e085`. Each control repacks that same React archive with one change to `ToastNativeLifecycle.native.js`. All three runs use the same Utils archive and mounted exchange.

- Replacing `foreground && windowFocused` with `foreground` expires the Toast at elapsed times 5000 ms, 6000 ms and 6000 ms in lines 1390, 1456 and 1505. The Activity overlap case also expires early at 10000 ms. The focus listener addition and stationary hover cases pass.
- Calling `resumeTimers()` on active lifecycle delivery without consulting `expandedOrOutOfFocus` expires the hovered Toast at elapsed time 350 ms while the pointer is still over it. Only line 1923 fails.

## Platform boundary

The test sends focus loss and regain to the mounted Android API 35 Window through its ViewRoot. The Activity forwards its actual `onWindowFocusChanged` callback to the React context, which notifies the stock RN 0.88.1 Android `AppStateModule`. The bridge captures the module's `appStateFocusChange` payload. React Native's JavaScript AppState translates that payload into public focus and blur notifications. Toast receives them through its own listeners. The fixture verifies that window-only focus leaves AppState `active` and emits no app-state change event. A separate Activity pause and resume route delivers `appStateDidChange`.

The mounted Window supplies the mouse hover, F6, and View focus events. The ReactFabric process supplies the host tree and focus commands, then observes elapsed time with a deterministic JavaScript clock. The Android tree uses supplied layout frames, stock React View managers, and the shipped Toast key scope. The test substitutes JNI event transport. It enables RN's W3C pointer dispatch switch and keeps the stock generic keyboard and imperative flags disabled. The notification shade, installed Fabric transport, physical input, iOS, and browser focus and DOM behavior remain unmeasured.

## Repeat the exchange

Stage matching React and Utils archives and use a new exchange directory. Start Gradle and Jest separately with the same directory. [Packed resolver](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ToastWindowTimerTest' -PtoastWindowTimerExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_TOAST_WINDOW_TIMER_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='toast-window-timer[.]native[.]test'
```
