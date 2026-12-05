# Composite editor focus and key origin on Android

`CompositeRoot.test.tsx:158` is “keeps native input behavior when the native target differs from the synthetic target.” The Base UI revision is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and the test blob is `5acc929c84add8862dda782a670dc46dddcce620`. The original fires `focusin` on a host with a supplied `composedPath()` starting at a disconnected HTML input, then checks selection `[0, 4]`. It focuses the first item, sets the input selection to `[1, 1]`, and fires ArrowRight on the host with the same supplied path. The first item retains DOM focus and the second remains unfocused. `selectionStart`, `selectionEnd`, the supplied path, and the disconnected element are browser assertions. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/internals/composite/root/CompositeRoot.test.tsx#L158-L208)

The existing packed Fabric test delivers a key to the wrapper whose payload names the editor's mounted tag. It checks that no focus command is issued at offset 1 and that the registered Toolbar.Input yields to its sibling at offset 4. These are assertions about the renderer's handling of distinct targets. The Android exchange uses the Window's focused stock `ReactEditText` as the input origin and uses committed host tags in the same packed public Toolbar. [Existing renderer](../utility-composite-editor.native.test.tsx) · [Mounted controls](../toolbar-focus-window.native.test.tsx)

| Mounted control                         | Observed input and focus                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registered Toolbar.Input                | Tab focuses the first button. ArrowRight enters the editor and selects `abcd` at `[0, 4]`. From a caret at `[1, 1]`, stock ArrowRight reaches `[2, 2]` on the same native object. The hardware character `a` inserts into the value, yielding `abacd` and caret `[3, 3]`. Two more arrows reach `[5, 5]`. The next ArrowRight reaches the sibling. ArrowLeft reenters the same editor and selects `[0, 5]`. |
| Ordinary TextInput in a Toolbar wrapper | Starting from actual editor focus, ArrowRight advances the caret from `[1, 1]` to `[2, 2]`. The hardware character updates the same editor to `abacd` without roving.                                                                                                                                                                                                                                       |
| Caller veto                             | At offset 4, the linked right-arrow key reaches the public Toolbar callback. `preventBaseUIHandler()` preserves the editor object and caret at `[4, 4]`.                                                                                                                                                                                                                                                    |
| Non-editor control                      | The stock Tab enters the first button. Right and left move between the two buttons with an ordinary View between them.                                                                                                                                                                                                                                                                                      |

Both runs use Android API 35 native text graphics and RN 0.88.1 imperative events and focus. The exchange verifies the actual Window, decor, and projected native object agree. With generic RN key capture enabled, the caret's `topKeyDown` names the editor in both dispatch and payload. With capture disabled, the same stock caret move emits no generic key event. The boundary presses and button presses carry the Toolbar's linked marker and the focused host tag in both modes. The driver gates generic capture before invoking RN's stock `JSKeyDispatcher`. [Android fixture](src/test/java/com/rnbaseui/keyboard/ToolbarFocusTest.java)

The public React and Utils archives built from private cumulative `57c9080b147d83aa9c36354deaf47ed3278d1edf` pass without a production change. The isolated fault drops the numeric origin lookup and editor fallback checks from only `dist/native/internals/composite/root/useCompositeRoot.native.js`. Both wrapper-origin renderer checks fail. In the mounted generic-key run, Android still advances the plain editor's caret to `[2, 2]` during key-down. Fabric then applies the faulty Composite focus command and the sibling receives focus before release. The registered editor, caller veto, and non-editor button routes pass under the same fault. The catalog keeps line 158 as one partial declaration. Installed Fabric scheduling and kernel input, iOS, and the DOM target retargeting scenario remain outside the Android replay.

## Replay

Use a fresh matched pair of the public archives and the [API 35 dependency paths](README.md). Start Gradle and Jest with the same fresh exchange directory. Run with `-PtoolbarGenericKeys=true` and `RNBASE_COMPOSITE_EDITOR_GENERIC_KEYS=1`, then repeat in a separate directory with `false` and `0`.

```sh
repo="$PWD"
fixture="$repo/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ToolbarFocusTest.exchangePackedCompositeEditorEvents' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PcompositeEditorExchange="$exchange" -PtoolbarGenericKeys=true
```

```sh
cd "$fixture"
SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$repo/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_TOOLBAR_FOCUS_EXCHANGE="$exchange" RNBASE_COMPOSITE_EDITOR_WINDOW=1 \
  RNBASE_COMPOSITE_EDITOR_GENERIC_KEYS=1 \
  node ./node_modules/jest/bin/jest.js --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath toolbar-focus-window.native.test.tsx
```
