# NumberField caret and key delivery in an Android window

The packed public NumberField runs in the React Native 0.88.1 Fabric renderer. A separate Robolectric API 35 Activity mounts its committed host tree with the stock `ReactTextInputManager` and the archived hardware-key scope. The Activity dispatches mouse and keyboard input through its window. The renderer receives the native events and returns the commands it actually issued. Native focus and selection are read from the window and `ReactEditText`. [Fabric replay](../number-field-caret-window.native.test.tsx) · [Android replay](src/test/java/com/rnbaseui/keyboard/NumberFieldCaretWindowTest.java)

| Pinned declaration                                                                                                                                                                    | Existing renderer mapping                                        | Mounted Android result                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Increment line 133](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/increment/NumberFieldIncrement.test.tsx#L133-L149)  | [number-field-hold](../number-field-hold.native.test.tsx#L174)   | A primary pointerdown moves focus from Outside to the editor and steps `100` to `101`. The native caret is at `[3, 3]` before release. The `99` to `100` control also ends at `[3, 3]`.                                                                                      |
| [ScrubArea line 128](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/scrub-area/NumberFieldScrubArea.test.tsx#L128-L147) | [number-field-scrub](../number-field-scrub.native.test.tsx#L105) | The editor first focuses with the caret at `[3, 3]`. The consumer's onFocus command changes it to `[0, 3]` before release. The same press without that command leaves `[3, 3]`.                                                                                              |
| [Root line 3027](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L3027-L3037)              | [number-field-keys](../number-field-keys.native.test.tsx#L432)   | At value `5`, Home moves the caret from `[1, 1]` to `[0, 0]`, and End restores `[1, 1]`. Focus and text stay in the editor and both numeric callbacks stay quiet. With bounds `0` and `9`, the same keys reach the scoped numeric handler and change and commit both bounds. |
| [Root line 3039](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L3039-L3048)              | [number-field-keys](../number-field-keys.native.test.tsx#L436)   | PageUp and PageDown move the caret to `[0, 0]` and `[1, 1]`. Insert and F5 keep `[1, 1]`. The native results match a plain stock editor with the same text and selection. All four preserve value `5` and emit zero numeric callbacks.                                       |

The stock editor handles Home, End, PageUp and PageDown on keydown. Insert and F5 reach the same window dispatch and return unhandled. With the React Native generic key-event flag enabled, the NumberField and plain editor consumers receive both phases of all six inputs, with `Unidentified` for both key and code. The default flag profile emits no generic callbacks in either editor. Both profiles preserve the editor's native key handling. The mounted replay supports the same existing production behavior.

The archive control removes only `nativeInput?.focus();` from `dist/native/number-field/root/nativeNumberInput.native.js`. Both mouse cases leave the window without a focused view after the pointerdown, even though the editor still receives the end-selection command. The two keyboard controls still pass. The modified React archive SHA-256 is `f87ca84f6ff519693d0cede708bab1ca76b6d6fa047beba23de42e0814fac39a`. The Utils archive is shared across all runs.

The supported evidence ends at Android window dispatch, the mounted stock editor, and the exchanged renderer callbacks. Installed Fabric transport, physical peripherals and the literal DOM cancellation assertions remain outside this replay. All eight scenarios pass in each key profile and 123 neighboring tests pass against the same package archives. [Pinned source hashes and mounted results](number-field-caret-window.json)

## Composing text and committing a numeral

The original at NumberFieldRoot line 352 checks the numeric callbacks for two composing drafts, a parseable Han numeral and blur. In both Android key profiles the focused stock editor accepted each edit through its `InputConnection`. The exchange uses the existing Fabric event coalescing helper for consecutive changes from the same editor. The packed public NumberField produced these results. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L352-L378)

| Stock editor operation  | Text  | Composing span | New numeric callback                   |
| ----------------------- | ----- | -------------- | -------------------------------------- |
| Set composing text      | `n`   | 0–1            | None                                   |
| Replace composing text  | `ni`  | 0–2            | None                                   |
| Finish composition      | Empty | Cleared        | None                                   |
| Commit replacement text | `一`  | Cleared        | One change to 1, reason `input-change` |
| Move focus outside      | `一`  | Cleared        | One commit of 1, reason `input-blur`   |

The controlled input cleared the invalid draft during reconciliation. Finishing composition emitted no new text change. Repeating the sequence with ASCII `1` gave the same callbacks. In a control archive, making only the input-change parser reject `一` delayed the first numeric change until blur. The Han case failed at replacement and the ASCII case passed. The two package profiles each passed all ten scenarios, including the eight earlier caret and key cases. The replay covers the stock input connection and public callbacks. Installed Fabric scheduling and individual keyboards remain unmeasured.

The package source for this measurement was `1aa74d778a9827ab21e810a588557500a8700279`. React SHA-256 was `059a89f7b903a8af0c49cc0268f80fff48baa90bb6e7478731829b7ad4432fab`, Utils SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`, and the control React archive SHA-256 was `c3d3f3de9d8b46e4352acbc5fb3042c9243c7f48fd86b42b4d610855ed2e2f7d`. Select the Han and ASCII cases with `RNBASE_NUMBER_FIELD_CARET_FILTER='^root-352'` in the replay below.

## Replay

Use the React and Utils 0.1.0 archives staged for package source revision `478c39cf2e377fad372857a694f2a86364ee3784`. Its package sources match the worker basis `41a9e0856e97d783e12ceacc10f47343d69fbf3e`. The React SHA-256 is `468f3f80e57feadb050490db728f7d455f7a4c4fc7a36e964f959ed3235872f3`. The Utils SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Use a fresh exchange for each profile. The resolver log identifies the public entry, packaged renderer sources and peer dependencies used by the test. [Dependency and staging paths](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
key_profile=false # use true for generic key events
mkdir "$exchange"
(
  cd "$fixture"
  RNBASE_NUMBER_FIELD_CARET_EXCHANGE="$exchange" \
    RNBASE_NUMBER_FIELD_CARET_GENERIC_KEYS="$key_profile" \
    SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$repo/npm/@rnbase-ui" \
    SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
    pnpm exec jest --config jest.config.cjs --resolver ./select-aligned-packed-resolver.cjs \
      --runInBand --testPathPattern='number-field-caret-window\.native\.test\.tsx$'
) &
fabric_pid=$!
gradle --offline -p "$fixture/android-focus-scope" test --tests '*NumberFieldCaretWindowTest' \
  -PnumberFieldCaretExchange="$exchange" -PnumberFieldCaretGenericKeys="$key_profile" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
wait "$fabric_pid"
```

Set `RNBASE_NUMBER_FIELD_CARET_FILTER='increment-133|scrub-128|root-3027|stock-editor'` for the four-scenario archive control. Run it with the default key profile and the repacked React archive. The fixture keeps JavaScript's press timers at the short-press boundary while transferring the native phases between processes.

## Read-only focus and navigation keys

The line 938 fixture mounts the stock `NumberField.Input` inside `Field.Root`. After the outside View takes focus, the public editor ref focuses and blurs the original Android `ReactEditText`. Its focus and blur callbacks each run once. The input style callback observes `focused` switching on and off. A subsequent mouse release focuses the same editor again. Typing 4 leaves its text empty and fires no numeric callback. An enabled editor accepts 4, while a disabled editor rejects both focus routes and editing. Omitting the read-only editor's registration from the packed NumberField input breaks only the read-only case. The retained iPhone capture still shows a stock read-only editor declining tap focus. [Original at line 938](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L938) · [Android fixture](../number-field-paste-window.native.test.tsx) · [iPhone observations](../../device/number-field-stepper-ios/README.md)

The line 3014 fixture focuses the editor, enters `123` through its input connection, and delivers Backspace, forward Delete, Left, Right, Tab and Enter through the Activity. It repeats the sequence on a plain TextInput. Backspace reduces both editors to `12`. Forward Delete leaves both texts intact. Left moves the caret from 1 to 0. Right is handled with the caret still at 0 in this Window replay. Tab moves focus outside. The fixture restores editor focus for Enter, which moves it outside again. Both key profiles agree on the text, caret, focus and native handling for all six pairs. With generic keys enabled, the input sees uncanceled key-down events for all six, including `Unidentified` for forward Delete. The two keys that move focus deliver their release elsewhere. Adding Left to NumberField's hardware key registration fails the NumberField sequence while the plain editor and the Home/End control pass. [Original at line 3014](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L3014) · [Android fixture](../number-field-caret-window.native.test.tsx)

These observations use the React and Utils archives built at `2d1816ec`, with SHA-256 digests `bed9aaabf7a3b761f8ea0d53cfe37528478879d88b610d79737b427a6bf0fc22` and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Run the caret command above with `RNBASE_NUMBER_FIELD_CARET_FILTER='^(root-3014|stock-navigation)$'`. For read-only focus, use the paste fixture with `RNBASE_NUMBER_FIELD_PASTE_FILTER='^938-'` and the same Activity. Installed Android event transport and browser key cancellation are outside these runs. [Paste fixture command](number-field-paste.md)
