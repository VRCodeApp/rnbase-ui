# Invalid Form submission on installed Android

An Android API 36 emulator ran the public React Native components from the matched React and Utils archives. The driver pressed each control through agent-device, read the visible accessibility tree, and matched each control's Fabric ref tag to its Java View identity and input-focus flag in the Activity. The fixture issued no focus requests. Metro's source map identified the fixture, Form submit handler, document-order comparator, Radio and NumberField modules used for the replay. [Fixture](App.jsx.template) · [Observations and package identities](observations.json)

| Pinned original  | Initial condition                                                         | Result after Submit                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Form 151         | A keyed reorder moved checkbox b above a while preserving both Views      | The original b took focus. After b was checked, the next submit focused a. Neither invalid submit reached the Form callbacks.                   |
| RadioGroup 2307  | Both radios started disabled. Enable re-enabled both original Views.      | The original a took focus and both radios stayed unchecked. Selecting a and submitting again delivered its value once.                          |
| RadioGroup 2338  | The parent Fieldset disabled both radios. Enable re-enabled the fieldset. | The original a took focus and a visible TextView inside Field.Error displayed “required”. Selecting a cleared the error and allowed submission. |
| NumberField 1825 | The unfocused number editor displayed 1 and the Form had no error         | The submit callback supplied “server error”. The error became visible and the original ReactEditText took focus while retaining 1.              |

The two RadioGroup originals assert the identity of the focused radio and, for the inherited fieldset, visible required feedback. Both have complete native equivalents on Android. In a separate control, leaving a disabled focused b and selecting b submitted its value. Submitting the NumberField without supplying an error left its editor unfocused. The Form reorder declaration retains its documented iOS generic-checkbox focus gap. The NumberField original also checks the literal HTML `aria-invalid` attribute. [Pinned RadioGroup cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio-group/RadioGroup.test.tsx#L2307-L2371) · [Form case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/form/Form.test.tsx#L151-L181) · [NumberField case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L1825-L1854) · [Android API 35 window checks and earlier iOS findings](../../native-conformance/android-focus-scope/invalid-submit.md)

## Reproduce

Stage the public tarballs in the existing emulator host, copy the fixture to the staged app as `App.jsx`, and start Metro with Stim. Use agent-device to open the installed app on the assigned Metro port. Start each replay from a fresh app launch. [Staging and emulator setup](../upstream-e2e/menu-router-android.md)

```sh
python3 run.py --app "$staged_app" --metro "$metro_json" \
  --evidence "$new_output_directory" --serial "$emulator_serial" \
  --session "$device_session" --bundle-id "$app_id"
```

For the order control, change the candidate selection in the packed `dist/native/form/useNativeFormSubmit.native.js` from `!firstControl || compareNativeOrder(control, firstControl) < 0` to `!firstControl`. The same pair of Views changed places, but the first submit focused a. The inherited-fieldset scene still passed. For the focus control, skip the `if (firstControl)` block in that same function while retaining its `hasInvalid` result. The receipts identify each archive and include the native focus and error observations. [Control results](observations.json)
