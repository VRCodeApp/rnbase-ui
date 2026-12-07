# Android text popup field validation

The installed API 36 Fabric consumer showed the expected validation feedback in six upstream cases. UI Automator inspected the same stock ReactEditText through every step of each case. Across all 24 checkpoints, its accessibility node reported `isContentInvalid() == false` and `getError() == null`, including when the visible Field.Error said “Required” or “Error”. An accessibility client could read the separate error message but could not discover the invalid state on the editor itself. [Measurements and package hashes](observations.json)

| Mode   | Autocomplete                                                                                                              | Combobox                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submit | Submitting empty showed Required. Typing `two` cleared it, `one` produced the custom error, and `three` cleared it again. | Submitting empty showed Required. Down, Down, Enter selected `b` and cleared the error. Clear restored the empty, focused editor and Tab left it invalid. |
| Change | The prefix `invali` was valid. The final `d` made the focused editor invalid.                                             | Down and Enter selected `1` and immediately validated it once while focus stayed on the editor.                                                           |
| Blur   | Completing `invalid` left validation idle until Tab moved focus away.                                                     | Selecting `1` left validation idle until Tab moved focus away.                                                                                            |

The installed test IME delivered the Autocomplete edits through the editor’s input connection. Android keyboard events delivered deletion, navigation, selection and Tab. Swapping only the onChange and onBlur branches of the packed Field.Root configuration moved the error to the wrong side of blur in all four cases. Both submit cases still passed. The upstream originals assert the invalid attribute on the editor. [Autocomplete cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/autocomplete/root/AutocompleteRoot.test.tsx#L3182-L3296) · [Combobox cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L13312-L13450)

## Reproduce

Stage both public archives in a compatible installed Debug consumer with the upstream e2e staging script. Copy `App.jsx.template` to its `App.jsx`. Start Metro with Stim and save its JSON output. Use the same SDK 36 Java and D8 commands as the Slider service observer, substituting `FieldValidityTest.java` and a session-specific JAR. The observer reads the accessibility service's editor node and sends its result back to the driver. [Staging script](../upstream-e2e/stage.sh) · [Observer compilation](../slider-range-android/README.md#reproduce)

```sh
python3 -B run.py --app "$staged_app" --metro "$metro_json" --evidence "$new_directory" \
  --serial "$emulator_serial" --session "$session" --bundle-id "$application_id" --jar "$remote_jar"
```

For the control, repack only `dist/native/field/root/FieldRoot.native.js` so that a requested onChange mode uses onBlur and a requested onBlur mode uses onChange. Keep the onSubmit branch and all other members. Run each arrangement independently with `--scene`, using the same fixture and Utils archive. Remove the session JAR from the emulator after the replay.
