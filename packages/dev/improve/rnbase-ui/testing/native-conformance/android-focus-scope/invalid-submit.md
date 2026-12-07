# Invalid RadioGroup and NumberField submit focus

All three pinned declarations pass on the packed `41a9e085` baseline. The Android API 35 Activity receives mouse presses through its window. Stock React Native 0.88.1 managers and the packed radio-group and keyboard managers mount the projected hosts. The exchange forwards recorded native events and applies commands issued by the packed public components. It uses React Native's default generic-key and imperative View focus flags, enables pointer dispatch for the mouse replay, and substitutes Fabric's JNI boundary. [Fixture](../invalid-submit-window.native.test.tsx) · [Activity](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java) · [Archive identities and checkpoints](invalid-submit-observations.json)

| Pinned declaration                                                                                                       | Replayed sequence and outcome                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RadioGroup 2307 · `<RadioGroup /> › Form › focuses the first enabled radio when all radios start disabled`               | Both original radios start disabled. Enable permits both to receive focus. Submit enters Android touch mode, blocks Form submission, and focuses the original `a` through the registered radio scope. Both radios remain unchecked.                                   |
| RadioGroup 2338 · `<RadioGroup /> › Form › validates and focuses the first radio after its ancestor fieldset is enabled` | Enable clears the inherited Fieldset disabled state. Submit mounts the projected error host and commits the text `required` in Fabric. The same radio `a` takes window focus.                                                                                         |
| NumberField 1825 · `<NumberField /> › Form › focuses the input when the field receives an error from Form`               | Submit reaches the public Form callback once with the real submitter ref. The callback prevents default and supplies `quantity: 'server error'`. After the error and invalid Field state commit, the original stock ReactEditText takes focus and still displays `1`. |

[Pinned RadioGroup source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/radio-group/RadioGroup.test.tsx#L2307-L2371) · [Pinned NumberField source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/number-field/root/NumberFieldRoot.test.tsx#L1825-L1854)

Leaving `a` disabled focuses `b`. Selecting `b` before a valid submit returns `{ test: 'b' }` to the public Form callback and emits no invalid-focus command. The same NumberField submit without the error prop update leaves the editor unfocused and emits no focus command.

The matched repeat uses the same React and Utils archives. Withholding the focus commands only at the submit commit leaves the invalid states and eventual error messages intact. Both original radio cases, the still-disabled first-radio case, and the NumberField error case fail at their window focus assertions. The valid radio and NumberField without error controls pass under both variants. The baseline showed no runtime defect in these sequences.

The 79 neighboring packed tests passed, including the three mapped renderer tests. The NumberField renderer checks its `aria-invalid` prop. The window verifies input focus on the original mounted View and checks visibility of the projected error host. The NumberField window fixture mounts the editor and Submit paths from the original. Stepper and scrub interactions, installed Fabric transport, other platforms, native accessibility services and literal browser attributes remain outside this replay. The audit used no APK build or installation.

## NumberField server-error accessibility

On the `8ecc760d` parent, the Form displayed `server error` and focused the original editor, but Android’s accessibility node still reported valid. NumberField now forwards the resolved input’s invalid state to the stock editor. Under both Android key profiles, submit focused the same editor, preserved its text `1`, and set `AccessibilityNodeInfo.isContentInvalid`. The submit without a server error left the editor valid and unfocused. Removing only the NumberField validity prop from the packed input reproduced the missing flag. The earlier installed replay verifies focus and error text. The accessibility flag was measured in the API 35 Activity. [Archive hashes and observed nodes](number-field-server-error.json)

## Keyed checkbox order

The pinned Form test reorders two required Checkbox fields from `a, b` to `b, a` outside StrictMode, then expects the original `b` to take focus on invalid submit. The packed replay on `d8594fda` preserves both checkbox host tags. The Android Activity measures the reordered stock View children and confirms the window focuses `b`. After checking `b`, a second submit focuses `a`. Both submits remain invalid and emit zero Form callbacks. [Pinned Form source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/form/Form.test.tsx#L151-L181) · [Archives and recorded host tags](form-keyed-order.json)

The control changes only the packaged `useNativeFormSubmit.native.js` to take the first invalid control in registration order. The same reorder still preserves the tags and produces `b, a` in the mounted tree. This time the window focuses `a` on the first submit. The new case fails and the preceding six scenes still pass. The baseline required no runtime change. Installed Android Fabric delivery of this scene remains open. The earlier iOS probe did not move input focus to a generic checkbox or deliver its focus event.

The subsequent installed API 36 replay verified those same checkbox identities and ordering, both RadioGroup focus cases, and the server-error NumberField editor. It also repeated the registration-order fault against the installed app. [Installed Form results and controls](../../device/invalid-submit-android/README.md)

## Registration order across portal destinations

Form 96 places required fields `a` and `b` in separate open browser shadow roots. The native replay uses two explicit public `PortalHost` destinations on independent Fabric surfaces. The source Form lives on a third surface. It registers `a` before adding `b`, and both public checkbox refs report a disconnected document position even while connected to their respective surfaces. The Activity mounts the projected destinations as separate branches in one window, with B's branch ahead of A's. The original shadow-root `activeElement` and browser form semantics remain browser assertions. [Pinned Form source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/form/Form.test.tsx#L96-L149)

The packed `df5566ac` replay focuses the original `a` after Submit, focuses it again after toggling it twice, and focuses the original `b` after `a` becomes valid. Each measured focus transition reaches the stock View inside its own PortalHost, with no submit callback while either field is invalid. The final valid submit delivers `{ a: true, b: true }` through the original submitter. Both the stock React Native defaults and the opt-in generic-key profile pass. The wrong-order archive prefers the last registered eligible field when document order compares equal. It focuses `b` in both of the original `a` checkpoints, and the separate keyed Form 151 control still passes. Installed Fabric input delivery and iOS focus remain unmeasured. [Archives and window traces](form-disconnected-registration.json)

## Reproduce

Stage the React and Utils archives using the [isolated package recipe](../composite-form-space.md#reproduce-with-isolated-package-archives). From the repo root, run the renderer and Android commands together with a new `exchange` directory. Use the same React archive for both halves. The [API 35 setup](README.md) lists the SDK and dependency inputs.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_INVALID_SUBMIT_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='invalid-submit-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchInvalidSubmitInTheActivity' \
  -PinvalidSubmitExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Set `RNBASE_INVALID_SUBMIT_WITHHOLD_FOCUS=1` for the renderer on a separate exchange directory to exercise the control. The fixture writes summaries with the original host tags, native pointer hits, focus transitions, Form callbacks and validity results.

Set `RNBASE_INVALID_SUBMIT_FILTER='^form-(96|151)$'` to select just the two Form scenes. For the opt-in generic-key profile, also set `RNBASE_INVALID_SUBMIT_GENERIC_KEYS=1` on the renderer and pass `-PinvalidSubmitGenericKeys=true` to Gradle. Repeat against a separately repacked archive with the first-invalid comparator changed from `< 0` to `<= 0` in `dist/native/form/useNativeFormSubmit.native.js` to replay the wrong-order control.
