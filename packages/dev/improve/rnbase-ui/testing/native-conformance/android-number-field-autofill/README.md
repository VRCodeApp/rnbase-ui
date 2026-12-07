# Android NumberField autofill validation

On Android 31 and later, opt in with the native `NumberField.Input validateNativeAutofill` prop. Supply an Android `autoComplete` hint when the OS should offer a dataset. The registration uses the stock ReactEditText and adds a plain-text receive-content listener only when the host has no pre-existing MIME registration. All content from other origins continues through the editor. With an unsupported OS, an older binary, or an unavailable event dispatcher, stock handling remains available.

Android's `TextView.autofill(AutofillValue)` delivers text with `ContentInfo.SOURCE_AUTOFILL` before the stock editor inserts it. NumberField checks that origin and sends the attempted text as a separate direct event. React can accept it as a numeric update or cancel it while still validating the attempted number. Typing and paste still use the TextInput change path. Android exposes one receive-content listener slot. Hosts that already advertise their own content MIME types retain ownership.

## Mounted Android and packed public replay

The Java test uses the packed manager and two mounted RN 0.88.1 stock ReactEditTexts under an API 35 Activity. It calls the framework `View.autofill(AutofillValue.forText("7"))` on the real editor. The editor remains empty and focused, and the React boundary captures one direct autofill event and zero ordinary text changes. The fixture replaces React's event dispatcher and JNI map factory. It also compares native clipboard paste and IME input on the opted-in editor and a stock editor, verifies stock autofill during fallback, and checks cleanup and MIME listener ownership.

Run Gradle 9.4.1 with JDK 17. Use the same API 35 SDK, Robolectric 4.14.1 instrumented API 35 SDK and RN 0.88.1 Android AAR classpath documented for the [Android NumberField wheel harness](../android-number-field-wheel/README.md).

```sh
gradle --offline --no-daemon -p packages/dev/improve/rnbase-ui/testing/native-conformance/android-number-field-autofill test \
  -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Compare the generated `build/autofill-events.json` with the [recorded payload](autofill-events.json). Run the `number-field-autofill` conformance suites against the same React and utils packs. The public Field and NumberField test for pinned NumberFieldRoot line 2647 uses that payload. It cancels attempted `7`, keeps the visible value empty, and calls validation once with numeric `7`. The accepted control validates once and displays `7`. The legacy suite checks Android without the manager. Set `RNBASE_TEST_AUTOFILL_API30=1` to exercise the older SDK gate with the manager present.

The replay begins at the framework's autofill call. On API 36 a real provider offered `7`, `42` and an empty dataset through the Android system picker. The installed Fabric app displayed, cleared, validated or canceled each fill as the matching NumberFieldRoot test expects. OS autofill highlights and save behavior after React's asynchronous update remain unmeasured. [Installed provider replay](../../device/android-autofill-provider/README.md#numberfield)

## Combobox and Autocomplete

Set `autoComplete` to an Android hint such as `country` or `postal-code` on either native Input. Android 31+ uses the existing `RnbaseNumberFieldAutofill` manager to identify a system fill on the stock editor. Set `enableNativeAutofill={false}` to use ordinary TextInput handling even with a hint, or set it to `true` to request autofill handling without a hint. An omitted hint and `autoComplete="off"` both leave the handler disabled by default. Earlier Android versions, binaries without the manager, iOS, and editors that already own their receive-content listener keep stock TextInput handling.

An identified autofill uses the existing value setters and cancelable `none` callbacks. Single Combobox matches serialized values and configured labels first, then registered rendered labels. `Combobox.createItems()` matches in the derived-value domain. A case-only autofill of the current label can update its spelling and keep the list unfiltered. An unmatched value or a scalar fill in multiple mode leaves Combobox unchanged. Autocomplete applies the scalar directly to its input value. The popup stays in its current open state.

The same JVM invocation produces `build/combobox-autofill-events.json`. Its repeated `AutofillValue` calls reach the mounted, unfocused stock editor while the sibling retains focus. The receiver publishes the attempted values while the editor remains empty. The JVM also exercises the stock `setTextAndSelection` command with the receiver attached. The [public replay](../combobox-autofill.native.test.tsx) uses the [captured payloads](combobox-autofill-events.json). The [coverage inventory entries](../combobox-autofill-cases.cjs) identify the pinned declarations, exact parameter rows and remaining browser assertions.

A popup-only editor must be mounted and open to receive native autofill. Rendered labels are available from registered list items. Virtualized or unmounted rows can supply matches through their serialized values or configured labels. HTML hidden-control delivery and Firefox's `insertReplacementText` event remain browser-specific. On API 36 the Android system picker delivered text to the installed editors for ComboboxRoot 4565 and 4663 and AutocompleteRoot 536. A separate tap opened the Combobox with the named options visible and only the filled option selected. Provider save behavior and OS highlights remain unmeasured. [Installed provider replay](../../device/android-autofill-provider/README.md)
