# Empty composing edits in the stock Android Combobox editor

The pinned Base UI source is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The replay keeps the two originals' default-open popup, external input with query `x`, `filter={null}`, and single option `apple`. It focuses the stock React Native 0.88.1 `ReactEditText` in a Robolectric API 35 Activity and uses that editor's own `InputConnection`. The Android side mounts the tags and props committed by ReactFabric and returns the actual window and editor events to the packed public component. The fixture derives an accessibility label from the public item's `highlighted` state and reads that marker and the option's identity on the mounted native View. [Packed replay](../combobox-empty-composition-window.native.test.tsx) · [Android fixture](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Pinned original                                                                                                                                                   | Before the empty edit                                                                                                                                 | After the empty edit, before finish                                                                                                                                   | Public callbacks from the edit                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [ComboboxInput:974](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/input/ComboboxInput.test.tsx#L974)   | `openOnInputClick={false}`. Focused editor shows `x`, with the list and unhighlighted `apple` visible.                                                | Query becomes empty. The renderer removes the list, and the next Android commit removes it from the window.                                                           | Two input notifications with reasons `input-change` and `input-clear`. One null selection change and one close, both `input-clear`.      |
| [ComboboxInput:1009](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/input/ComboboxInput.test.tsx#L1009) | Default input click setting. Window ArrowDown highlights `apple` and the editor's committed active descendant matches the mounted option's native ID. | Query becomes empty and the active descendant clears. The next Android commit shows the same option without the highlight marker. The list and option remain visible. | The same two input notifications and one null selection change. One highlight clear with reason `none` and zero open or close callbacks. |

Each callback above receives the same native event object seen by the public input's change handler. Both rows retain focus on the original editor. In both Android key configurations the registered arrow scope delivers one `topHardwareKey` on down from the focused editor and emits nothing on release.

`setComposingRegion(0, 1)` marks the existing `x` without a JavaScript event. `setComposingText("", 1)` removes the text and leaves the stock editor's composing span at `[-1, -1]`. The mounted editor publishes one coalesced `topChange` with empty text, collapsed selection at zero, target and event count. The exchange adds Fabric's timestamp. It observes no composition metadata or separate key notification for this edit. A second empty replacement on the same connection, then two `finishComposingText()` calls, generate no additional events or public callbacks. Each original was also rerun in a fresh Activity with the other generic-key setting.

## Highlighting after composition

ComboboxRoot line 9734 starts closed with an empty external editor, `autoHighlight` enabled and `openOnInputClick={false}`. The Android API 35 input connection wrote `ch` with a composing span at offsets 0–2. The change opened the list once and filtered the three original options to cherry. After `finishComposingText`, the span was gone, the editor still had focus and its active descendant resolved to the mounted, visibly highlighted cherry option. Finishing emitted no second text change or selection. Both Android key profiles passed the case. [Upstream test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L9734-L9760)

The public packages from `487aa59b` had React SHA-256 `2d894c13457a73dbbf8d2d8f1980706c5d2adae1395be31d395b7d1cb01f5c0d` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Disabling input-change highlighting in the packed Combobox root preserved the edited text and open list but removed the active descendant. The other three composing-edit cases passed with that control. The exchange measures Android's stock editor and input connection. Input from an installed keyboard remains outside this run.

## Archive comparison

The shipped implementations in the starting trunk archive at `96908efb` and the rebased trunk archive at `595f54c7` pass both originals and the nonempty control with generic key events disabled and enabled.

The separate fault archive changes one generated file, `dist/native/combobox/input/ComboboxInput.native.js`. Its native change guard also returns on `text === ""`. The Android editor still delivers the identical empty-text payload shape. The public query stays `x` in both cases. Line 974 keeps the list open with zero close callbacks, and line 1009 keeps `apple` active with zero highlight clears. The nonempty control still passes. Its stock input connection marks `にほ` and then `日本`, with spans `[0, 2]` and one public `input-change` each. Finishing clears the span without another stock change or public callback. The earlier trunk React archive was `e0f05d20b850412717d3fd7b84049ce690daa9485581d1e73f966e59f2984013`.

| Archive at `595f54c7`             | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| React                             | `442fcb4c6d0feaf9e63ac0081a68306436346cd5787a3d58148de10266f58c96` |
| React with the empty edit ignored | `46b5a5976c741fa50633aa915b8830b1f491d5bbb467ab4471e40662043c3b5c` |
| Utils for all runs                | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

All 56 tests in the six neighboring packed Combobox and MenuFilter suites pass. The replay logs and per-step command and event JSON for the rebased archive are under `~/Library/Caches/rnbase-ui/empty-composing-edits-595f54c7`.

## MenuFilter and remaining evidence

[MenuFilterRoot:4912](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/filter-root/MenuFilterRoot.test.tsx#L4912) expects the editor to display `にほ` while `Rename` remains visible and the public query callback stays silent. On composition end the original filters to `日本語` and reports `日本` once. The nonempty control uses those two drafts on the same stock editor path and demonstrates that each marked edit arrives immediately and unchanged finish has no event. The native `FilterDropdownInput` adapter commits the text of each ordinary change. This path cannot distinguish marked drafts from committed text or detect unchanged finish, so the existing committed-edit Menu test stays partial. A composition-aware transport would be needed to replay the missing phase. [Native input adapter](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/filter-dropdown/input/FilterDropdownInput.tsx/+.ts) · [MenuFilter test](../menu-filter-tail.native.test.tsx)

Installed Fabric transport, installed Android keyboard IME behavior, iOS, and browser composition event delivery remain unverified.

## Reproduce

Use the [Android dependency paths](README.md) and [packed resolver](../README.md#native-useclick-phases). Point both processes at the same fresh exchange and React archive. Set `generic_keys` to `false` or `true` and use a different exchange for each run.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export RNBASE_EMPTY_COMPOSITION_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs     --resolver "$PWD/select-aligned-packed-resolver.cjs" --runInBand     --runTestsByPath combobox-empty-composition-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test   --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity'   -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar"   -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"   -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="$generic_keys"
wait "$renderer"
```
