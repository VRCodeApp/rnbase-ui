# Escape when an Android composition spans popup reopen

The four original declarations ran unchanged from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The jsdom trace records the actual event dispatch, target, composing flag and default prevention. The unmodified tests check whether the popup is present after React processes the event. [Pinned original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useDismiss.test.tsx#L148-L277)

| Original line and title                                                              | Original sequence                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 148 “does not dismiss with escape key if IME is active”                              | The focused textbox receives あ and composition starts. The marked Escape leaves the popup open. After composition ends and a timer tick passes, the next Escape closes it.    |
| 180 “does not dismiss with escape key while a composition spans a reopen”            | Document composition starts. Close and reopen keep the dismiss hook and reference mounted. The marked Escape leaves the popup open.                                            |
| 210 “does not dismiss with the escape key that ends a composition spanning a reopen” | Document composition starts across the same close and reopen. A document `compositionend` immediately before an unmarked Escape keeps the popup open.                          |
| 241 “dismisses with escape key after closing during IME composition”                 | Composition starts in the popup editor. Closing removes that editor. The document receives `compositionend` while closed, then the first Escape after reopen closes the popup. |

Removing the web composition-end guard failed only line 210. Removing the native event's `isComposing` check failed lines 148 and 180. The original zero-delay branch ran in jsdom. The five-millisecond WebKit branch remains in the pinned source. The trace exercises Safari's event order as supplied by the original test. [Reference trace and controls](popup-ime-reopen-observations.json)

## Mounted Android observations

The public Combobox runs in packed RN 0.88.1 JavaScript Fabric and projects its committed hosts and key binding props into a mounted API 35 Android Window. The fixture obtains the stock ReactEditText input connection and calls `setComposingText("あ", 1)` and `finishComposingText()`. A controlled external draft retains its text when the suggestions close, allowing the test to follow the same editor, focus and composing span through close and reopen. The detachment control uses an editor inside the popup. The Window receives paired hardware KeyEvents and the recorder observes the pre-IME and normal dispatch stages. The exchange forwards the emitted RN payloads and applies the commands produced by Fabric.

| When the stock input connection finishes                 | Window and popup result                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before the first down the Window sees                    | The same reference editor was marked across close and reopen and is now unmarked. The unmarked down and up are both handled in pre-IME. The release emits one `topHardwareKey` and closes the popup with `escape-key`.                                                                                                |
| Between down and up                                      | The marked down passes pre-IME. The package consumes its normal dispatch and remembers the device and down time. After the mark clears, its matching up passes pre-IME and is consumed in normal dispatch. The same editor stays focused and the popup stays open. The next independent unmarked release closes once. |
| After up                                                 | Both phases see the mark, pass pre-IME, and emit no popup key. Finishing the mark keeps the same editor focused. The next independent unmarked release closes once.                                                                                                                                                   |
| After closing and reopening during the held marked press | The same reference editor keeps the mark and focus through both commits. Clearing the mark before release still leaves the matched release with the original press. The next independent release closes once.                                                                                                         |
| After the popup editor detaches                          | The old editor's stock input connection finishes the composing span after detachment. The reopened popup has a different unmarked editor. Its first Escape closes on release.                                                                                                                                         |

Finishing the mark preserves the stock editor text and emits no RN composition-end or editing-end event in these transitions. The app can correlate a key whose marked down it saw with the same device and down time. When the mark ends before any observed down, the Window and RN key bridge expose the same kind of unmarked press as a fresh Escape. Carrying the browser timeout over to that case could suppress independent input. The audit leaves production behavior and the browser timing guard intact. It uses Android's real editor and Window dispatch with scripted input-connection operations. An installed IME's decision to consume or forward a physical key, installed Fabric transport and iOS input remain open. [Window](src/test/java/com/rnbaseui/keyboard/PopupImeReopenWindowTest.java) · [Fabric](../popup-ime-reopen-window.native.test.tsx)

The Java controls each use a re-packed React archive. Removing mark detection breaks the protected paired-input runs. Dropping the down-time match lets an older composing Escape block the next independent press. The before-down and detached-editor checks cover the paths without a previously observed marked down.

## Repeat the comparison

Use `vp install` and `vp run build:rn` at the audited source. Set the Android SDK, JDK and dependency jars as in the [Android fixture setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
harness="$fixture/android-focus-scope"
audit="$(mktemp -d)"
mkdir "$audit/baseline"
pnpm -C npm/@rnbase-ui/react pack --ignore-scripts --pack-destination "$audit/baseline"
pnpm -C npm/@rnbase-ui/utils pack --ignore-scripts --pack-destination "$audit/baseline"
python3 "$harness/popup-list-mouse-leave-evidence.py" stage "$audit/baseline" "$audit/baseline/app"
packed_app="$audit/baseline/app" react_tarball="$audit/baseline/rnbase-ui-react-0.1.0.tgz" \
  exchange="$audit/final-baseline" android_jar="$android_jar" dependency_jars="$dependency_jars" \
  instrumented_sdk_dir="$instrumented_sdk_dir" sh "$harness/popup-ime-reopen.sh"
```

For the two Java controls, stage baseline into separate temporary apps. Edit `android/src/main/java/com/rnbaseui/keyboard/RnbaseHardwareKeyScope.java` inside each extracted React package. Repack that package with `pnpm pack --ignore-scripts`, copy the original Utils archive, and stage from those new archives. Use the same command with the control's new archive, app and exchange path.

| Directory        | Single replacement                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `drop-mark`      | Replace `if (RnbaseOtpComposition.hasMark(((EditText) focused).getText()))` in the Escape branch with `if (false)`. |
| `forget-contact` | Replace `composingEscapes.get(device, -1) == event.getDownTime()` with `composingEscapes.indexOfKey(device) >= 0`.  |

The original and web controls use the repository's jsdom configuration. Repeat with `mode=original`, `mode=drop-end-tick`, and `mode=drop-mark`. The latter two apply distinct in-memory edits to the pinned source.

```sh
web="$fixture/../web"
run="$audit/web-$mode"
mkdir "$run"
mutation="$mode"
if [ "$mode" = original ]; then mutation=""; fi
RNBASE_UI_WEB_LANE=jsdom RNBASE_UI_WEB_WORKERS=1 RNBASE_UI_WEB_FILTERS='["useDismiss.test.tsx"]' \
  RNBASE_UI_WEB_RUN_DIRECTORY="$run" RNBASE_DISMISS_IME_WEB_TRACE="$run/trace.jsonl" \
  RNBASE_DISMISS_IME_WEB_MUTATION="$mutation" "$web/node_modules/.bin/vitest" run \
  --config "$web/use-dismiss-ime-reference.config.mjs" --reporter=json --outputFile="$run/jest.json" \
  -t 'does not dismiss with escape key if IME is active|does not dismiss with escape key while a composition spans a reopen|does not dismiss with the escape key that ends a composition spanning a reopen|dismisses with escape key after closing during IME composition'
```

The receipt script reads `final-baseline`, `final-drop-mark`, and `final-forget-contact` and the three web exchanges under the same audit directory.

```sh
python3 "$harness/popup-ime-reopen-evidence.py" "$audit"
```
