# Android system autofill for Select, Combobox, Autocomplete and NumberField

On the Android 16 emulator, pressing Tab on a stock control displayed a suggestion from the fixture autofill service. Enter selected the dataset in the Android system picker. The app received the fill through its installed Fabric host while the component popup stayed closed. The driver checks the provider's advertised type and options, the picker's accessible row, Android's dataset-selection history, and the public callbacks. [Recorded callbacks, visible results and package hashes](observations.json)

| Upstream case              | Installed result                                                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SelectRoot 1256, 1377      | The service saw the `addressCountry` hint and the choices `a`, `b`. Picking `b` filled the closed trigger. Opening it showed `b` selected.                                   |
| SelectRoot 1399, 1447      | Picking `Canada` by its advertised index delivered the original country object to the callback. The trigger displayed its label and the option reported selected on opening. |
| SelectRoot 1289            | A multiple Select was offered nothing: no suggestion appeared and the value stayed empty.                                                                                    |
| SelectRoot 1318            | Accepting an index past the last option left the value `a` and sent no callback.                                                                                             |
| SelectRoot 1601            | Accepting `CA` validated once and changed the Field from clean to dirty.                                                                                                     |
| SelectRoot 1640            | Canceling the same offered value left the Field clean, preserved its server error and kept the option unselected.                                                            |
| ComboboxRoot 4565          | The editor displayed `b`. The selection and input callbacks both received `b` with reason `none`. Opening the list exposed the selected indicator beside `b`.                |
| AutocompleteRoot 536       | The editor displayed `beta` and Field validated `beta` once.                                                                                                                 |
| NumberFieldRoot 2637       | The empty editor displayed `7`, and `onValueChange` received `7` once with reason `none`.                                                                                    |
| NumberFieldRoot 2627       | An empty dataset cleared the editor from `5`, and `onValueChange` received `null` once.                                                                                      |
| NumberFieldRoot 1910, 1932 | Inside a Field named `quantity`, the editor displayed `42`. `onValueChange` and validation each received the number `42` once.                                               |
| NumberFieldRoot 2647       | Canceling `7` left the editor empty, and Field still validated `7` once.                                                                                                     |

Android list datasets deliver an index and text datasets deliver a string. This replay used the system picker with keyboard acceptance. Provider save UI, vendor-specific suggestions and touch acceptance across the six arrangements remain unmeasured.

For SelectRoot 1601 and 1640, the original tests check the trigger's dirty state, validation and server error. Both `field` and `veto` in the installed replay received the same Android dataset. The packed tests also checked the dirty prop on the same trigger before and after the fill. Forcing the field to stay clean failed only the accepted case. Ignoring cancellation failed only the vetoed case. [Installed responses and independent controls](select-field.json)

For SelectRoot 1289 and 1318, run `select multiple unmatched`. `unmatched` uses the `postalCode` hint, for which the fixture service returns the index `options.length`. `multiple` presses Enter after the empty Tab to show that the trigger had focus. Two controls failed on the same app: a package that offers a multiple Select to autofill filled `b`, and an APK whose `RnbaseSelectAutofillManager.java` clamps the index to the last option also reported `b`. The latter changes native code, so rebuild the app for it. [Offers, callbacks, package hashes and controls](select-ignored.json)

## NumberField

The NumberField scenes use the `postal-code` hint with `validateNativeAutofill`, and the provider offers text datasets `7`, `42` and an empty string. The empty dataset has a filter matching the starting value `5`, so the picker still offers it. Before `a91d1e8c` the NumberField clipboard paste registration replaced the autofill receiver on the same editor. The parent package reported the fill as `input-change` typing. Its canceled `7` stayed visible and was not validated. Disabling only the clipboard registration in that package made the fill, cancel and Field scenes pass. At `a91d1e8c` both registrations share one receive-content listener and all four scenes pass. The `$lockState` cases (NumberFieldRoot 1953 and 1995) were not part of this replay. [Installed fills, served module hashes and controls](number-field.json)

Run `number-fill number-clear number-quantity number-cancel` with the driver below.

## Opening the list after autofill

ComboboxRoot 4565 and 4663 and AutocompleteRoot 536 use a hidden HTML input to simulate a fill upstream. Their observable assertions concern the visible editor, the selection callback, and the options exposed on opening. On installed Android, the system picker delivers the value to the stock React Native editor. [Package hashes, provider offers, callbacks and option states](combobox-list.json)

With the Android `country` hint on the original package, accepting `b` produced an `input-change` callback and opened the popup immediately. At `3e67a502` the same hint delivered `b` once to both selection and input callbacks with reason `none`. The popup stayed closed. Tapping the editor then exposed named options `a` and `b` in the static list, or `a`, `b` and `c` in the function-rendered list. Only `b` was selected. The fixture places both lists inside the public portal host so Android exposes each option in the Activity accessibility tree. For Autocomplete, the `name` hint placed `beta` in the editor and validated it once.

Run `combobox-selection combobox-list autocomplete` with the driver below to repeat those three cases. For the filtering control, change only `dist/native/combobox/root/AriaCombobox.native.js` in the React tarball so `filterQuery` always uses `filterQueryProp ?? query`. Run `--filtered-list combobox-list autocomplete` with that package. The system still fills `b`, but opening the list exposes only `b`. Autocomplete still displays and validates `beta`.

## Replay

Use a dedicated API 36 emulator, the React Native 0.88.1 Fabric debug host `com.rnbaseui.hoveraudit`, and matched React and Utils tarballs. The staged app needs the resolution logger, archived packages and source-commit file used by the [installed Android harness](../upstream-e2e/navigation-hover-android.md). Set `FIXTURE` to this directory, `APP` to a disposable staged app, `RUN` to an empty scratch directory and `SERIAL` to the emulator. The service build uses a JDK on PATH and the API 36 SDK under `ANDROID_HOME`. The Combobox check reads the opened list screenshot with the Tesseract command-line reader.

```sh
cp "$FIXTURE/App.jsx.template" "$APP/App.jsx"
sh "$FIXTURE/provider/build.sh" "$RUN/provider"
cd "$APP"
stim start --json > "$RUN/metro.json"
agent-device install "$RUN/provider/provider.apk" --platform android --serial "$SERIAL" --session rn-autofill
previous=$(adb -s "$SERIAL" shell settings get secure autofill_service | tr -d '\r')
restore_provider() {
  if [ "$previous" = null ]; then
    adb -s "$SERIAL" shell settings delete secure autofill_service
  else
    adb -s "$SERIAL" shell settings put secure autofill_service "$previous"
  fi
  agent-device uninstall org.rnbaseui.audit.autofill --platform android --serial "$SERIAL" --session rn-autofill
  stim stop
}
trap restore_provider EXIT
adb -s "$SERIAL" shell settings put secure autofill_service org.rnbaseui.audit.autofill/.FixtureService
python3 "$FIXTURE/run.py" --app "$APP" --serial "$SERIAL" --metro "$RUN/metro.json" --evidence "$RUN/matched"
```

For the negative control, replace the lookup `options.find(({ id }) => id === optionId)` with `undefined` in the packed React member `dist/native/select/utils/nativeSelect.native.js`. Install this tarball in the same staged app and restart Metro. Pass `--dropped-select select combobox` and a fresh evidence directory to the driver. It requires Android to record the pick, the Select trigger to keep its placeholder, and Combobox to accept the same text as before. The driver checks the served fixture and package modules against Metro's source map and the local tarball.
