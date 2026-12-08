# OTPField editor focus and keys in an Android window

The replay uses the packed public `OTPField.Root` and `OTPField.Input` from the workspace pinned to Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Each row retains its individual source inventory entry and uses the named original title in Jest. [Pinned Input tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/input/OTPFieldInput.test.tsx#L548-L692) · [Pinned Root edits](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/root/OTPFieldRoot.test.tsx#L845-L1016) · [Pinned Root focus state](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/root/OTPFieldRoot.test.tsx#L1742-L1784) · [Inventory](../selection-controls.cjs)

| Pinned declaration  | Repaired Android checkpoints                                                                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input 548           | The public read-only ref focuses slot 2 and selects its character. Right, Home, End, Up and Down land on slots 3, 1, 5, 1 and 5. Filled slots select their full character. All six values stay unchanged.                                                                                                                     |
| Input 600           | Delete and Backspace reach the scoped editor. Their down and up phases keep focus and the selected `2` in slot 2, preserve all six values and deliver zero native or public change events.                                                                                                                                    |
| Input 672           | The stock editor reports the hardware digit `1` and the field focuses slot 2. Tab down moves directly to Next and stays there on release. Shift+Tab returns to slot 2, then moves directly to Before. Android reports one OTP candidate in forward focus search.                                                              |
| Root 845, cleared   | Slot 6 starts focused with its digit selected. Clearing focuses slot 1 as the only OTP candidate. All six original editors remain mounted and Tab moves directly outside the field.                                                                                                                                           |
| Root 845, shortened | Shortening `111111` to `12` focuses slot 3 as the only OTP candidate. The first two values remain and Tab moves directly outside the field. The public callback ref changes in both variants while the editor identities remain.                                                                                              |
| Root 872            | Clearing removes the leading three editors and retains their three siblings. The retained public callback refs change and the Fabric host objects and Android editor identities stay the same. Focus moves from the last retained editor to the first, the only OTP Tab candidate. Tab moves directly to the outside control. |
| Root 957            | A stock InputConnection commits `111111`, producing one completion and focus on slot 6. The controlled clear at 300 ms moves focus to slot 1. Hardware 9 and 8 produce `98` and focus slot 3. Two Backspaces yield `9` and then an empty value, with focus on slots 2 and 1 and one public change per edit.                   |
| Root 1742           | Android moves focus from the filled first slot to its sibling. Removing the old editor preserves the sibling's host, focus, and the focused state of both Field and OTP. The same sibling now displays `1`. Both focus states clear on exit.                                                                                  |

The neighbors verify that a reachable editor keeps focus during a controlled shrink, that the focused outside Clear button retains focus when activated, and that Delete replaces the selected character in place. The canceled Backspace, consumer keydown veto, focus veto, and blur veto preserve the relevant values and states. A disabled OTP keeps its code and is skipped by Tab and the public focus ref.

The API 35 Robolectric Activity mounts stock RN 0.88.1 editors and views using their managers and loads the key scope from the same React archive. Android dispatches each keyboard down and up through its window. Fabric supplies the committed tags and commands, and receives the captured Android events. The exchange seeds initial editor text through React Native's controlled update path and combines adjacent coalescible text events from a single phase as Fabric's native event queue does. It records Android focus, native editor identity, text, selection, forward focus candidates and event tags. A stock Pressable supplies each outside control. [Fabric fixture](../otp-editor-window.native.test.tsx) · [Android Activity](src/test/java/com/rnbaseui/keyboard/OtpEditorWindowTest.java)

## Archive comparison

The original archive moves focus correctly on controlled shrink, then Android Tabs through another OTP editor because every slot participates in focus search. In the generic RN key configuration, one Backspace reaches both the stock and scoped keydown handlers. The controlled-clear row reports two changes per Backspace and both cancellation controls run twice. Registering the root with the existing Android composite scope gives OTP a single real Tab stop and routes claimed keydowns through the scope before generic capture. [Product patch](../../../configs/patching/com/github/mui/base-ui/files/packages/react/src/otp-field/root/OTPFieldRoot.tsx/+.ts)

| React archive                              | Generic events disabled                                             | Generic events enabled                                                | SHA-256                                                            |
| ------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Original `cd24d3af`                        | 12/16. Tab fails in Input 672, both Root 845 variants and Root 872. | 9/16. The same four Tab cases and three Backspace cases fail.         | `ed1c5fe566798da1814230416f5997d3d2235ef836e48438196169e01107c457` |
| Repaired                                   | 16/16                                                               | 16/16                                                                 | `30fe63da9d4404d6102e03be09d3c61cc50cc6b11b885da144cf570e499e3cb0` |
| Repaired without composite Tab orientation |                                                                     | 12/16. All four Tab cases fail again. The Backspace cases stay green. | `658b4871d917e79e66b25c5fa7c53cb0fbe36f8df14c43447085c561c5299b46` |

All runs use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The negative control and 193 packed renderer assertions in 15 neighboring OTP, Field, Form, range and server suites used the initial repair archive at `7e93c59d737ab9880e9e7130244dcbdbc1897fadc4a21f789fff3de26a21f0ad`. Its Android sources and native JavaScript are byte-identical to the final archive. The exchange verifies Android window dispatch and stock editor state at the Fabric event and command boundary. Installed JNI transport, physical keyboard delivery, iOS hardware behavior and literal HTML attributes remain outside the exchange.

The final archive also passes all 15 Android OTP composition and Combobox editor key neighbor tests. Strict conformance types and the public native type checks pass.

## Native pointer and direct focus at `e9f25f98`

The Android window sends primary mouse down and up over the actual stock `ReactEditText`. The fixture checks the target tag and the native mouse pointer payload. Touch-responder events reach the public `onPressIn` and `onPress` through Fabric. Each checkpoint reads the window's focused view and the editor's native selection start and end. The fixture disables soft-keyboard presentation to measure editor focus and selection independently. [Pinned Input declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/input/OTPFieldInput.test.tsx#L298) · [Earliest slot original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/otp-field/input/OTPFieldInput.test.tsx#L93)

| Input declaration                                                              | Mounted result                                                                                                                                                  |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 93, redirects focus to the first empty slot when a later empty slot is focused | With `12`, the public fifth-slot ref first focuses slot 5. The delivered focus transfers to slot 3 with caret `[0,0]`, original values and no change callback.  |
| 298, selects the slot value on mousedown                                       | With `1` and a collapsed caret at `[1,1]`, accepted mouse down selects `[0,1]` before release. No editor has focus until the release focuses slot 1.            |
| 309, allows a composed mousedown handler to prevent focus                      | With two empty slots, the consumer's `onPressIn` calls `preventDefault()`. Input focus stays empty through mouse down and release.                              |
| 327, allows a composed focus handler to prevent internal focus state           | The public ref focuses the stock editor at `[0,0]`. The delivered focus veto leaves both the OTP and Field focused state unset.                                 |
| 349, allows a composed blur handler to preserve internal focus state           | The public ref focuses the editor and sets both focused states. The outside Pressable acquires native focus, and the delivered blur veto preserves both states. |

On the pristine archive, the first populated slot stayed collapsed through mouse down. It selected only after stock mouse-up delivered focus. Pressing an already focused slot left its caret collapsed through both phases. The repair selects an accepted populated press-in and restores its digit selection on the matching press completion. The stock mouse-up can temporarily collapse the caret, so the fixture checks both the raw `[1,1]` and the settled `[0,1]` while the same editor remains focused. A canceled press on the already focused populated slot retains `[1,1]` in both phases.

In the later-slot controls, an ordinary press on slot 3 with value `1` moves from slot 1 to slot 2 during press-in; its release focuses slot 3 from `TextInput`'s press handler and OTP moves back to slot 2. A veto keeps slot 1 through down and release. A slot with a consumer `onPressIn` leaves release focus to that press handler, which ignores it after a veto. [Native checkpoints](otp-pointer-focus.ndjson)

| Archive or independently removed behavior | React SHA-256                                                      | Result                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Pristine `e9f25f98`                       | `c0946f8f13157048026c252275f80797129ba637b39d14b26a8a35fdc6a09c8f` | Seven of nine scoped cases pass. Both populated mouse-down selection checks fail.                              |
| Repaired                                  | `6f6cb0ab25b19ff7feb1300465e049113c2d1fc88551cff2694f6939350770ff` | All 23 window cases pass in each generic-key mode, including all pointer controls and existing keyboard cases. |
| Press-in selection                        | `fe5c2459c8c9c86157d29456cf5d471ab4c638a497ffe739192c14adddaab7c1` | Line 298 and the populated re-press fail at mouse down.                                                        |
| Press completion selection                | `d132021baaa9a3433a1241936d9ae48783c5980c4621a78878e964a0b0e74611` | The populated re-press fails after release. Line 298 still passes.                                             |
| Press-in veto guard                       | `2479e9e5d12ced57977f32284058fb7edc4b00dbb52f60ae25f120b9f687cbc6` | The collapsed caret changes on a vetoed filled press. The vetoed later-slot press redirects early.             |
| Focus veto guard                          | `3134bde32456d162564f1a2d3f736bb0aea0f0efec56c7e276089608661f4e4d` | Line 327 incorrectly sets focused state with the same actual editor focused.                                   |
| Earliest-slot focus redirect              | `086c39ce00f89f4a78ffe8de07fba389e88241424c45f9ddb1d8d5ffff2686bb` | Line 93 leaves stock focus on the fifth slot.                                                                  |

Utils keeps the digest above. All 113 packed OTP renderer checks pass. The native public type assertions pass in NodeNext and Bundler modes. Installed JNI transport, iOS pointer delivery and literal DOM focus, event cancellation and selection behavior remain outside the exchange.

## Replay

[Stage matching React and Utils archives](../composite-form-space.md#reproduce-with-isolated-package-archives) and use the [API 35 dependency paths](README.md). Start the commands in separate terminals with a fresh exchange directory. Use `true` for both generic-key settings to exercise generic capture. Each scenario writes a summary of the measured checkpoints beside its request and reply packets. Set `RNBASE_OTP_EDITOR_FILTER` to select case IDs such as `^root-845-`.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
mkdir -p "$exchange"
RNBASE_OTP_EDITOR_EXCHANGE="$exchange" RNBASE_OTP_EDITOR_GENERIC_KEYS=false \
  SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='otp-editor-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*OtpEditorWindowTest.exchangePackedOtpEditors' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PotpEditorExchange="$exchange" -PotpEditorGenericKeys=false
```

For the negative control, replace `compositeTabOrientation: 'horizontal'` with `compositeTabOrientation: undefined` in the staged `dist/native/otp-field/root/OTPFieldRoot.native.js` and repack that archive. This keeps the same mounted root and key scope.

To replay the pointer and direct focus batch, set `RNBASE_OTP_EDITOR_FILTER='^input-(93|298|309|327|349)$|^control-(populated|late)'`. The pointer archive controls each remove one behavior from the repaired package and stage the same modified archive for Java and Fabric. Remove the call to `selectNativeOTPSlot` in `onPressIn` or `onPress`, the `isNativeEventPrevented` check in `onPressIn`, or the `event.defaultPrevented` check in `onFocus` from `dist/native/otp-field/input/OTPFieldInput.native.js`. For the direct redirect control, remove the early `index > valueRef.current.length` redirect in `handleInputFocus` in `dist/native/otp-field/root/OTPFieldRoot.native.js`.
