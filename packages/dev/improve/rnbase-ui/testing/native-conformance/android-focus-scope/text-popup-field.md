# Combobox and Autocomplete Field behavior in an Android window

The audit covers seven Combobox root declarations, including the Autocomplete popup-exit case in that suite, and three Autocomplete root declarations from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The receipt records exact titles, pinned lines, packed archive hashes, validation values, focus transitions, and residual assertions. [Exact declaration receipt](text-popup-field-observations.json)

The Fabric renderer loads the public packed Combobox, Autocomplete, Field, Form, Button, Input, and Host exports. An API 35 Robolectric Activity mounts the corresponding hosts using React Native 0.88.1 view and editor managers and the archive's hardware key scope. The window dispatches Enter, arrows, Tab, and mouse contacts. The focused stock editor's input connection commits and replaces typed text. The exchange returns native notifications and actual window focus to the renderer, which applies the public components' commands to the next Android commit. The projection records synthetic initial text updates separately because stock Fabric applies that text as initial state and suppresses the text watcher for that update. [Fabric fixture](../text-popup-field-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

| Pinned declaration         | Mounted result                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Combobox 13091             | Window focus reaches the popup host from the trigger. Field keeps its focused state without touching or validation.                                    |
| Combobox 13134             | Moving window focus from the popup to the outside control closes with `focus-out`, marks touched, and validates the empty selection once.              |
| Combobox 12221             | Mouse submit blocks the required empty form and focuses its invalid trigger. Reopening focuses the popup editor with its own validity state clear.     |
| Combobox 13312             | Submit shows the required error. ArrowDown twice and Enter select b and clear it. Clear restores editor focus, and Tab leaves the empty field invalid. |
| Combobox 13359 and 13398   | ArrowDown and Enter select 1. Change mode validates on selection. Blur mode waits for Tab to move window focus outside.                                |
| Combobox 14500             | An outside press closes the default-open Autocomplete and validates the committed `query` once.                                                        |
| Autocomplete 3182          | Required submission shows an error. Editor edits and replacements produce valid `two`, invalid `one`, and valid `three`.                               |
| Autocomplete 3227 and 3260 | Change mode validates during entry. Blur mode waits for Tab to leave the editor before validating `invalid`.                                           |

The pristine archive focuses the first option in place of the trigger-only dialog. React Native omits the destination from the trigger's blur, so the Field marks itself touched and validates before focus enters the popup. The subsequent outside transition validates again. Separately, invalid Form submission requests plain focus from the trigger while Android is in touch mode and leaves the window without a focused view.

The candidate makes the open trigger-only dialog focusable and defers the trigger's blur decision until the captured window focus can identify the destination. A trigger that represents an enabled Form field registers with the existing native focus command. The extracted runtime differs in the native Combobox popup and trigger modules.

Two controls exercise the same popup boundary. The onSubmit control moves outside and becomes touched with validation still idle. The wrong-focus control delivers an outside focus notification, touches the field and invalidates the untouched entry claim. Independent keyboard controls use arrows and Enter to select valid b then invalid a in Combobox and valid two then invalid one in Autocomplete.

The candidate passes all 14 window scenarios and controls. The adjacent packed renderer run passes 2,547 tests across 173 suites, including the Combobox test that disables an already-focused trigger. The integrated source at `b8632d6e` passed the conformance typecheck, all 14 mounted cases and 109 neighboring renderer checks.

The replay leaves installed Fabric event transport, physical input and installed IME delivery, and other native platforms open. It ran without an APK build.

## Autocomplete List focus and form submission

Both pinned originals type `al` into the editor outside the popup, highlight `alpha` with ArrowDown, call `focus()` on the rendered listbox, and press Enter. Line 2275 also checks that the editor has focus. Line 2787 checks submission after the focus request. The browser popup redirects list focus to the editor in this composition. The Android replay calls `focus()` through the public List ref and uses the public native Form in both originals. A separate Form with its own submit button serves as the control. [Line 2275](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L2275) · [Line 2787](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L2787)

The packed baseline at `7d43437a` issues a focus command with the mounted list's Fabric tag. The list is a stock `ReactViewGroup`. Android resolves that request to its `alpha` descendant, emits editor blur and option focus, and leaves the option focused before Enter. The repair restores the pinned popup's keyboard-focus redirection for Android list descendants. The fixture observes the tag and native ID on both sides of the request and checks the window's focused host before dispatching Enter. [Window assertions](../text-popup-field-window.native.test.tsx) · [Android fixture](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

With generic capture off, neither baseline original submits and the editor keeps `al`. The repaired popup issues the editor focus command on the next commit. Its stock `ReactEditText` then emits `topSubmitEditing` with `al`, and the form receives one submission of `{ q: "alpha" }` without a submitter. The editor displays `alpha`. The independent control focuses the unrelated submit button and receives one stock `topClick` on Enter release. Its form receives only `{ other: "unrelated" }` and identifies that exact button as its submitter.

| Pinned line | List tag and native ID | Baseline focus at Enter | Repaired focus at Enter | Repaired Form tag |
| ----------- | ---------------------- | ----------------------- | ----------------------- | ----------------- |
| 2275        | `42`, `_r_3_`          | Option `34`             | Editor `2`              | `6`               |
| 2787        | `96`, `_r_d_`          | Option `88`             | Editor `56`             | `60`              |

The two originals and the control passed in both key modes. With generic capture on, all 14 earlier mounted scenarios also passed. The packed neighboring renderer run passed 124 tests across 16 suites. The inventory maps one passing renderer result to each exact title as `dedicated`. A subsequent replay verified line 3182 and five related validation declarations against the stock editor accessibility node in both Android key profiles. [Editor validation results](../../device/text-popup-validation-android/README.md#editor-accessibility-on-the-repaired-android-module)

| Archive               | SHA-256                                                            |
| --------------------- | ------------------------------------------------------------------ |
| Baseline React        | `9473a3db874687f9629027aa4e0d38f1bd52ddf3bc1c05c83d118bf23b5f602d` |
| Repaired React        | `ad9e6e0c202b8d9bd758695c9fbc5e1086006874d7737dd7b84f64199f4379e6` |
| Utils in both replays | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Use the exchange below with `RNBASE_TEXT_POPUP_FIELD_FILTER='^(autocomplete-(2275|2787)|control-autocomplete-list-submit)$'`. Repeat with `-PtextPopupFieldGenericKeys=false` to use the editor's default Enter transport without the stock generic key dispatcher. Imperative focus stays enabled in both runs so the List ref sends its focus command to Android.

## Escape from an editor outside the popup

In the packed Android API 35 replay, clicking the stock editor gives it window focus. Escape travels through Fabric from that editor when Android delivers the matching key release. With the editor inside a popup, the existing popup scope continues to own dismissal. The tests record the editor tag in both the enclosing View's capture handler and the editor's own handler.

| ComboboxRoot declaration | Mounted arrangement                                                     | Result at the enclosing View                                      |
| ------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 4192                     | Inline list with two options                                            | Receives Escape once                                              |
| 4253                     | Mounted, empty popup hidden by setting the Positioner's display to none | Receives Escape once after the popup requests closure             |
| 4293                     | Same hidden popup with a mounted Empty component                        | Receives zero bubbling events and the popup requests closure once |

The original package at `e8464e7f` lost both expected bubbling events with generic keys enabled and disabled. The corrected pair passed all 25 field scenarios and 17 nested Combobox dialog scenarios in each key profile. A populated popup also stops propagation. Capture can stop delivery before the editor, and the editor's own handler can veto dismissal and stop propagation. Removing the editor event route breaks all six capture or target checks. Allowing every empty or populated popup to bubble breaks only the Empty and populated cases in each profile.

Run the exchange below with `RNBASE_TEXT_POPUP_FIELD_FILTER='^escape-'` and repeat with `-PtextPopupFieldGenericKeys=false`. The matched React archive has SHA-256 `5dba3981170e63b8c785abcc02f34c6995fc35cbe40f58296de7fc689d8a24d7` and Utils has `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The replay measures mounted Android Window and Fabric behavior. Installed hardware input and UIKit delivery remain unmeasured for these cases.

## Reproduce

Build and pack React and Utils from the pristine and candidate sources into separate staging directories using the [archive recipe](../composite-form-space.md#reproduce-with-isolated-package-archives). Use a new exchange directory for each run. Set the SDK and dependency paths using the [Gradle setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export RNBASE_TEXT_POPUP_FIELD_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$app"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"

node "$fixture/__run.cjs" --testPathPattern='text-popup-field-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

Start the Android half while the renderer waits for its first response.

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PtextPopupFieldExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$robolectric_sdk"
```

Set `RNBASE_TEXT_POPUP_FIELD_FILTER` to a case ID pattern for a smaller run. The pristine run fails four cases by design. The candidate must pass every scenario and control.
