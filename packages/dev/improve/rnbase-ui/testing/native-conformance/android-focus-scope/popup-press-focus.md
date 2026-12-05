# Dialog initial focus after accessibility activation and mouse press

Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` runs these two private `FloatingFocusManager` registrations with a default-closed popup and one initial Button. Both passed unchanged in the jsdom reference. The existing renderer rows keep their exact titles and now link to two Android executions using the packed public Dialog. [Pinned originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L245-L267) · [Focused exchange](../popup-press-focus-window.native.test.tsx)

| Pinned declaration                                                      | API 35 input and observed focus boundary                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 245 `focuses without a frame delay when a screen reader press opens it` | The stock React View exposes and accepts framework `ACTION_CLICK`. Its React Native accessibility delegate emits one `topAccessibilityAction` with `actionName: "activate"`. The public Dialog reports one `trigger-press` with the same payload. The first stock Button takes Android input focus from the outside `ReactEditText` while the renderer frame is held. |
| 257 `keeps the frame delay for a real mouse press`                      | `ViewRootImpl` receives a primary mouse down and release over the same stock View. The public trigger receives both pointer callbacks and opens on the press release. Input focus stays on the trigger while the renderer frame is held. The first stock Button takes input focus on frame one.                                                                       |

The same exchange with a public Input first measures the `ReactEditText` identity in the Activity and the corresponding focused TextInput ref after applying its command. The JavaScript ref can change as soon as it issues the editor focus command. The Activity still reports the old editor until it accepts the command. The Button setup also includes a later stock editor so focus falling into text input would fail the original destination check. The second frame produces no further focus transition. [Normalized observations](popup-press-focus-observations.json)

On `595f54c7`, the default React Native focus settings left the outside editor focused on accessibility activation even after two frames. The two editor trials and the Button mouse trial passed. The repair uses the existing popup focus scope for the accessibility activation's immediate View destination. TextInputs retain their stock focus command. All four trials pass with both default and opt-in React Native focus and event settings. The replay enables RN's pointer dispatcher in both configurations.

The Android Activity mounts the Fabric-projected tree with stock React Native 0.88.1 managers and the shipped popup scope. It dispatches real Android actions and replays the resulting React Native events through the renderer. The harness substitutes the JNI event boundary and drives the JavaScript animation frames individually. The action is a framework activation of a specific view. Browser `mousedown` with `detail: 0` or `detail: 1`, installed Fabric and mouse delivery, accessibility cursor behavior, and TalkBack speech remain outside the Android receipt. [Window driver](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

## Replay

Build and pack React and Utils and stage an isolated consumer as described in [the popup initial-focus replay](popup-initial-focus.md#reproduce). Set `fixture`, `app`, `exchange`, `react_archive`, and the API 35 dependency paths as in that replay. Run the renderer and Gradle concurrently.

```sh
RNBASE_POPUP_PRESS_FOCUS_EXCHANGE="$exchange" RNBASE_POPUP_PRESS_FOCUS_DEFAULT_FLAGS=true \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-press-focus-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --json --outputFile="$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupPressFocusInputInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PpopupFocusDefaultFlags=true -PpopupPressFocusExchange="$exchange"
```

The runner produces a tagged summary per scene and keeps the Android request and response packets. Use `popup-initial-focus-control.py` to create independent archives named `defer-accessibility-activation` and `focus-mouse-before-frame`. Each changes one generated native JavaScript module. The first shifts both accessibility destinations to frame one and fails their held-frame assertions. The second focuses both mouse destinations while the frame is held and fails the mouse delay assertions. In each run the other two trials pass. Use a fresh staged consumer and exchange directory for each archive, and run the exchanges sequentially because Gradle writes a shared test-results directory.

The four related packed renderer suites passed 59 tests. The inventory still maps each of the two pinned titles to one renderer registration and records the mounted Android results on those same rows.
