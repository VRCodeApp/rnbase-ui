# Autocomplete and Combobox editors inside a popup on Android

Base UI is pinned to `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The replay covers the two Autocomplete declarations and the two Combobox declarations with the same trigger, portal and popup-editor structure. The Combobox originals verify a blank query on reopen and separately inspect the selection. The Autocomplete and Combobox test blobs are `73dc6e473b9d420954f66aca58614001f11d1c4c` and `a630eae0cecc4ec2c4e604c9b34211abe9ac9119`. [Autocomplete originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L435-L534) · [Combobox originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L822-L916)

| Pinned declaration | Key sequence and result                                                                                                                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autocomplete 441   | Type `al`, verify that `alpha` is highlighted, and press Enter. The popup closes and the same trigger takes focus with `alpha` displayed. Reopening focuses the editor with `alpha` and its matching option. The final Escape closes the popup and returns focus again. |
| Autocomplete 488   | Type `al` and dismiss with Escape. The same trigger takes focus and displays `al`. The last value change is `al`. Reopening focuses the editor with `al` and shows `alpha` and `alpine`. The final Escape closes the popup and returns focus again.                     |
| Combobox 823       | Type `ban`, press ArrowDown, and press Enter. The trigger takes focus and displays `Banana`. Reopening focuses the blank editor with the full list and `Banana` selected and highlighted.                                                                               |
| Combobox 870       | Start with `Apple`, type `ban`, and dismiss with Escape. The trigger takes focus and still displays `Apple`. No selection callback fires. Reopening focuses the blank editor with `Apple` selected and `Banana` available.                                              |

The Activity mounts the committed packed ReactFabric tags through the stock React Native 0.88.1 View and TextInput managers. Android mouse events activate the public trigger. The focused stock editor receives characters from its input connection. The window receives both phases of ArrowDown, Enter and Escape. Enter produces one stock `topSubmitEditing` on down. The linked Android Escape route holds focus on the editor through down and delivers `topHardwareKey` on release. ReactFabric applies each native payload and returns its focus and text commands before the next checkpoint. The renderer supplies no initial or return focus command on behalf of the test.

The original Autocomplete tests retain the portal in the browser and remount it in jsdom. The Android replay runs both mount modes with default and generic key capture. It checks the same editor tag across retained closes and a new editor tag after remount. The two Combobox originals use the remount route. A veto control cancels the first Escape and checks the same focused editor, query and visible popup. A second Escape follows the ordinary close path. [Fabric fixture](../popup-editor-composition-window.native.test.tsx) · [Android window](src/test/java/com/rnbaseui/keyboard/TextPopupFieldWindowTest.java)

The stock View's ordinary `focus` command leaves no focused host after the linked editor consumes Escape following a mouse open. Android stays in touch mode through the release. The native trigger now uses the same registered focus command already used by popup-editor triggers associated with a Form. The Activity applies `focusMenuTarget` to the original trigger, records real focus there, and reports touch mode off. A plain Enter selection on the pristine archive already moves focus to the trigger.

The mounted exchange supplies fixture layout and substitutes for JNI delivery. Installed Fabric, physical keyboard and IME delivery, iOS, and browser DOM focus remain open. [Exact native mappings](../combobox-portable.cjs) · [Combobox selection mapping](../selection-collections.cjs)

## Packed comparison

Both archives were built from the `36abde7d738557cb747dbe872b388319cced59d2` basis. The only changed members are the generated native `ComboboxTrigger` source and its JavaScript output. Utils SHA-256 is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for both stages.

| React archive | SHA-256                                                            | Result                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pristine      | `9473a3db874687f9629027aa4e0d38f1bd52ddf3bc1c05c83d118bf23b5f602d` | Two Combobox Enter cases pass. The other 12 runs fail when Escape leaves no focused host. Enter still commits and the editor contents follow the original retention or reset behavior. |
| Repaired      | `a7c34ee7c67384b259dfb1cc5f24a295e474062bdf727e65faa0c3ee0e6573c1` | All 14 runs pass. They cover 12 original variants and two Escape-veto controls.                                                                                                        |

The repaired archive also passes 356 neighboring packed renderer tests in 11 suites, including keyboard interaction, canceled selection and popup reopening, Autocomplete Form ownership, and invalid selection focus.

## Replay

Stage the archives under `$stage/node_modules/@rnbase-ui` using the [archive instructions](../composite-form-space.md#reproduce-with-isolated-package-archives). Use the dependencies in the [API 35 setup](README.md) and a separate `$exchange` for each archive. Start Gradle while Jest waits for the first Android window. `RNBASE_POPUP_EDITOR_COMPOSITION_FILTER` selects case names by regular expression.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
mkdir -p "$exchange"
RNBASE_POPUP_EDITOR_COMPOSITION_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$stage" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='popup-editor-composition-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk" \
  -PtextPopupFieldExchange="$exchange"
```
