# Combobox and Autocomplete autofill on installed Android

On an API 36 emulator, the React Native 0.88.1 Fabric app received each fill from the Android system suggestion picker. A fixture autofill service offers the text named by the focused editor's placeholder, and the driver taps the system row. It checks Android's dataset-selection history, the public callbacks, the editor text, and the options exposed after opening the list. All 23 Combobox, Autocomplete and NumberField scenes passed, and the eight OTPField scenes passed later on a newer package. [Package hashes, served module hashes, callbacks, visible state and controls](observations.json)

| Upstream case          | Installed result                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| ComboboxRoot 1770      | The default-open list stayed mounted through the `apple` fill, with `apple` selected and no close request.                                       |
| ComboboxRoot 4744/4794 | Filling `CA` or `Canada` delivered the Canada object with reason `none`. The open list reported only Canada selected.                            |
| ComboboxRoot 4855–4962 | `canada`, `US` and `Canada` selected the item named by the serialized value first, then by rendered label, including beside an empty label.      |
| ComboboxRoot 5005      | The `CA` fill selected CA without mounting the list. Opening it showed CA selected.                                                              |
| ComboboxRoot 5043      | Field validated `CA` and its state changed from clean to dirty.                                                                                  |
| ComboboxRoot 4702      | Filling `B` over the selected `b` changed the editor to `B` without mounting the list. Opening it showed `a`, `b` and `c`.                       |
| ComboboxRoot 14424     | A scalar fill in multiple mode produced no value callback.                                                                                       |
| ComboboxRoot 14439     | The unmatched `orange` produced no value callback.                                                                                               |
| createItems 1149       | `2` and `Bob` each delivered the derived value `2` and showed `Bob`.                                                                             |
| ComboboxRoot 4600      | In all four arrangements the locked editor stayed empty with no callback, nothing selected, and the Field's server error unchanged.              |
| Autocomplete 567/699   | The read-only and disabled editors stayed empty with no value callback.                                                                          |
| NumberFieldRoot 1953   | Inside a Field, the locked editor kept `1` with no callback. The `test` error stayed, with `aria-invalid` for read-only and none for disabled.   |
| NumberFieldRoot 1995   | Outside a Field, the locked editor kept `1` with no callback.                                                                                    |
| OTPFieldRoot 1228      | Filling `12a34b56` put `1`–`6` in the slots, moved focus to the sixth and reported one change, one rejection of the raw text and one completion. |
| OTPFieldRoot 1263      | Filling `ab-12 cd!` with uppercase alphanumeric normalization did the same with `AB12CD`.                                                        |
| OTPFieldRoot 1300      | Inside a Field, locked slots stayed empty with no callback, `test` stayed, with `aria-invalid` on every read-only slot and on no disabled one.   |
| OTPFieldRoot 1344      | Outside a Field, locked slots stayed empty with no callback and no `aria-invalid`.                                                               |

The inputs set `autoComplete`, which is how a native Combobox editor opts into autofill. Upstream's hidden HTML input is only its way of injecting the fill.

## Filling a locked editor

Android does not offer suggestions to a locked editor. Each locked scene therefore focuses a plain anchor `TextInput`, and the accepted dataset also names the locked editor. Android attempts that fill: the anchor receives the text while the locked editor does not. The three `unlocked` scenes use the same route and receive `b` or `beta` once, so the route reaches a Combobox editor that accepts it.

## Controls

`make-control.py` packs the React tarball with one safeguard broken.

- `drop-fill` makes the root discard every fill. All twelve selection scenes failed.
- `commit-any` commits scalar and unmatched text. Both `multiple` and `unmatched` reported a value callback.
- `unlock` keeps read-only and disabled editors editable and registered. All six locked scenes received the fill. Removing only the React prop and registration was not enough, because the native key scope also locks the editor.

Packed files share one fixed timestamp, and Metro then reuses a previous transform even though the source map shows the new bytes. `stage-control.sh` touches the extracted files for that reason.

The NumberField scenes opt in with `validateNativeAutofill`. Android names a disabled NumberField as a fill target and offers a read-only one nothing. `number-unlocked-field` and `number-unlocked-plain` receive `42` once. The `unlock-number` control keeps locked editors editable and registered, and all four locked scenes receive `42`. Upstream's hidden number input is only where a browser writes an autofilled value, so these rows rest on the system dataset. Each assertion has a control that fails it: `unlock-number` fails the error text and the value calls, `inverted-invalid` the disabled field's invalid state, and `readonly-not-invalid` the read-only field's.

The OTPField scenes fill the first slot, which carries `autoComplete="one-time-code"`. `otp-unlocked-field` and `otp-unlocked-plain` receive the anchor route's text once. `drop-otp-fill` fails the two filled scenes, `unlock-otp` the locked scenes, `otp-inverted-invalid` the disabled field's invalid state and `otp-readonly-not-invalid` the read-only field's. See `otp` in `observations.json`.

ComboboxRoot 5084 and 5127 are not part of this replay: upstream fills while the popup editor is unmounted, and Android needs a mounted editor.

## Native code correction

Until 2026-12-08 the Android app here compiled the library's Java from a different scratch app, because a copied autolinking cache named it. The JavaScript was the recorded package. All matched scenes passed again on a correctly linked app. See `relinkedNative` in `observations.json`. The Android controls were also rebuilt on that app, and each failed on a behavior check. See `rebuiltControls`.

## Replay

Stage a React Native 0.88.1 Fabric app with matched tarballs as in the [installed Android harness](../upstream-e2e/navigation-hover-android.md), on a dedicated API 36 emulator. Set `FIXTURE` to this directory, `APP` to the staged app, `RUN` to an empty scratch directory and `SERIAL` to the emulator.

```sh
cp "$FIXTURE/App.jsx.template" "$APP/App.jsx"
sh "$FIXTURE/provider/build.sh" "$RUN/provider"
(cd "$APP" && stim start --json > "$RUN/metro.json")
adb -s "$SERIAL" install -r "$RUN/provider/provider.apk"
adb -s "$SERIAL" shell settings put secure autofill_service org.rnbaseui.audit.comboboxfill/.FixtureService
python3 "$FIXTURE/run.py" --app "$APP" --serial "$SERIAL" --metro "$RUN/metro.json" --evidence "$RUN/matched"

python3 "$FIXTURE/make-control.py" drop-fill "$PACKS/rnbase-ui-react-0.1.0.tgz" "$RUN/drop-fill.tgz"
(cd "$APP" && stim stop)
sh "$FIXTURE/stage-control.sh" "$APP" "$RUN/drop-fill.tgz"
```

Restart Metro and run the scenes the control targets with a new evidence directory. The driver exits unsuccessfully when a scene fails. Restore the emulator's autofill service when finished.
