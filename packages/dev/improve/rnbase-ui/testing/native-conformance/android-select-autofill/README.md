# Android Select list autofill

On Android API 26 and later, set `Select.Root`'s `autoComplete` to an Android autofill hint such as `addressCountry` and provide the `items` catalog. The stock trigger mounts a private, pointer-transparent autofill view. It uses the trigger's bounds and reports the trigger's focus to `AutofillManager`. Its view structure exposes `AUTOFILL_TYPE_LIST`, labels and the index of the committed selection. Android's list value contains one zero-based index. The native view rejects other value types, invalid indexes and delivery while disabled, read-only or multiple. [Android autofill hints](https://developer.android.com/reference/androidx/autofill/HintConstants#AUTOFILL_HINT_POSTAL_ADDRESS_COUNTRY) [Android View autofill contract](https://developer.android.com/reference/android/view/View#AUTOFILL_TYPE_LIST)

Use `itemToStringValue` to give object options unique, stable identities. The ordered catalog determines what the provider sees, including while the popup is closed. Include eligible options in `items`. An array entry can declare `disabled: true` to exclude the option even while its `Select.Item` is unmounted. A registered disabled `Select.Item` also blocks a queued attempt. Duplicate or empty identities disable the catalog. If the order, identities, labels or hint change, a fresh autofill view gets a fresh Android `AutofillId`. The stock Pressable remains the public ref and keeps its accessibility, press, keyboard and focus handling. Custom trigger renders, iOS, older Android versions and builds without the optional manager retain their ordinary hosts.

The framework's `View.autofill(AutofillValue)` entry point emits a dedicated attempt containing the trigger tag and stable option identity. The existing `onValueChange` receives the `none` reason. A canceled attempt or a controlled value whose owner declines the change keeps the committed value and Field state. A committed value updates the Android autofill value and calls `notifyValueChanged`. The text-input receive-content manager used by NumberField and Combobox only attaches to a stock `ReactEditText` and consumes `SOURCE_AUTOFILL` text. It cannot expose list options or intercept a dataset on a stock React Native View. [Android custom autofill views](https://developer.android.com/identity/autofill/autofill-optimize)

## Exact originals

The catalog pins `SelectRoot.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The native fixtures use the same choices and state assertions, with explicit provider hints and an `items` catalog. The listed partial rows cover the mounted Android list entry point and packed renderer. HTML controls and scalar matching remain browser assertions.

| Original line | Original behavior                                  | Coverage           | Mounted Android and renderer evidence                                                                                                     |
| ------------- | -------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1256          | Single selection                                   | Partial            | Index 1 selects `b` while closed. Opening the stock trigger shows `b` selected.                                                           |
| 1289          | Ignore fill in multiple mode                       | Partial            | The target advertises `NONE`, rejects a list attempt and preserves both values.                                                           |
| 1318          | Unmatched fill                                     | Partial            | The native view rejects out-of-range indexes. React drops an unknown option identity and keeps `a`.                                       |
| 1347          | Redirect focus from the hidden input               | Browser-only       | The original focuses a hidden HTML input. Native form focus targets the visible trigger directly.                                         |
| 1377          | Forward `autoComplete`                             | Partial            | The view structure exposes the Android hint.                                                                                              |
| 1399          | Object value                                       | Partial            | Index 1 selects the actual `CA` object from the catalog.                                                                                  |
| 1447          | Object label                                       | Partial            | The catalog advertises `Canada` at index 1. The installed fixture service matched the advertised options and supplied that index.         |
| 1499          | Primitive rendered label, case-insensitive         | Partial            | The label is advertised and its index selects `CA`. Scalar `canada` is rejected; case-insensitive rendered text matching is browser-only. |
| 1532          | Serialized value before a colliding rendered label | Partial            | The index for `US` selects that value despite an earlier label `US`. Browser text precedence is browser-only.                             |
| 1568          | Earlier option has no rendered label               | Partial            | The catalog falls back to `US` for the earlier label and can still address `Canada`.                                                      |
| 1601          | Mark dirty and validate a committed fill           | Partial            | `CA` commits, sets dirty state and validates exactly once.                                                                                |
| 1640          | Cancel fill without updating the field             | Partial            | The callback cancels `CA`. The trigger, dirty state, error and validation count stay at their prior values.                               |
| 1842          | Disabled or read-only inside or outside Field      | Partial, four rows | Locked targets reject delivery. A queued event is ignored and any existing Field error persists.                                          |

## Reproducing the off-device evidence

Build and pack React and utils. Run Gradle 9.4.1 and JDK 17 with the API 35 SDK and RN 0.88.1 AAR classpath described in the [NumberField wheel harness](../android-number-field-wheel/README.md). Run this first with the React archive from `7d4f2a41` and then with the candidate archive.

```sh
gradle --offline --no-daemon -p packages/dev/improve/rnbase-ui/testing/native-conformance/android-select-autofill test \
  -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

The JVM harness compiles the Android sources directly from each React archive. It mounts the stock RN `ReactViewGroup`, the optional native target and a sibling under a real Activity, applies the manager's React props, inspects the parent's dispatched Android `ViewStructure`, and calls `View.autofill` on the mounted target. The test intercepts React's event dispatcher and JNI map factory. The baseline fails on `AUTOFILL_TYPE_NONE` and zero direct events while its ordinary stock click, keyboard and focus control passes. The candidate also verifies retirement of an old `AutofillId`, a detached target and unavailable React dispatch. Compare `build/select-autofill-events.json` with the [captured payloads](select-autofill-events.json).

Use `select-autofill.native.test.tsx` with the same packed React and utils native exports. The [public replay](../select-autofill.native.test.tsx) retargets the saved Android payloads to the renderer's trigger tags. It checks the published configuration, callback reason, stock trigger behavior, cancellation, controlled ownership, validation and catalog replacement. From the workspace root, stage both archives and run the packed resolver:

```sh
conformance=packages/dev/improve/rnbase-ui/testing/native-conformance
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_STAGE="$(mktemp -d)"
export SELECT_PACKAGE_RESOLUTION="$SELECT_PACKAGE_STAGE/resolution.ndjson"
mkdir -p "$SELECT_PACKAGE_STAGE/node_modules/@rnbase-ui/react" "$SELECT_PACKAGE_STAGE/node_modules/@rnbase-ui/utils"
tar -xf "$react_tarball" -C "$SELECT_PACKAGE_STAGE/node_modules/@rnbase-ui/react" --strip-components 1
tar -xf "$utils_tarball" -C "$SELECT_PACKAGE_STAGE/node_modules/@rnbase-ui/utils" --strip-components 1
node "$conformance/__run.cjs" --testPathPattern='select-autofill[.]native' \
  --resolver="$PWD/$conformance/select-aligned-packed-resolver.cjs"
```

Run the ordinary-trigger controls with `RNBASE_TEST_SELECT_AUTOFILL=old-bridge`, `api25` and `ios` using `--testNamePattern='keeps ordinary|keeps an unconfigured'`.

The candidate passed all four JVM tests and all 20 focused renderer tests, including 15 mapped rows and five independent controls. The baseline passed the stock JVM control and the two ordinary renderer controls. Its three JVM failures show the missing list transport, and its 18 renderer failures show the missing autofill target. A packed regression run passed 231 tests across the adjacent Select, Field, Combobox and NumberField suites.

On API 36, the Android system picker delivered index 1 to the installed Fabric app for the primitive, country object and Field cases. The Field validated an accepted fill and retained its existing error on a canceled fill. Other catalog arrangements, provider save behavior and system highlights have JVM or renderer coverage only where described above. [Installed provider replay](../../device/android-autofill-provider/README.md)
