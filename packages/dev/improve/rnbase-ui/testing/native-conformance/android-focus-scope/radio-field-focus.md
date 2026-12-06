# Android grouped Radio focus in Field

The mounted API 35 checks follow five declarations in the pinned RadioGroup test. Each scene renders two public Radio.Root controls inside RadioGroup and Field.Root, calls the forwarded refs, and reads the Field's public focused state. The Android Activity reports its focused View, the identity of that View, its accessibility state and the focus events produced by each commit or hardware key.

| RadioGroup line | Observation                                                                                                                                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1196            | After focus moves to the second radio, removing the first preserves the same focused Android View and the Field stays focused.                                                                                                                                                               |
| 1254            | Tab from the preceding View skips the initially disabled radio. Calling its ref's `focus()` reaches that exact View. Its accessibility node remains disabled and Field stays unfocused.                                                                                                      |
| 1272            | Disabling the focused radio clears Field before the fixture delivers a native blur. Its ref's `blur()` moves focus off it and produces a blur event. Calling `focus()` returns to the original View with Field still unfocused.                                                              |
| 1307            | The original View holds focus once disablement settles. Re-enabling it restores Field focus without another native focus event. During the disable commit Android briefly focuses the preceding View before returning to the radio. Uninterrupted focus through that commit remains partial. |
| 1356            | After disablement clears Field, Android dispatches ArrowDown from the disabled radio. The enabled sibling takes native focus and Field becomes focused again.                                                                                                                                |

The parent package at `a206fb72` passed sibling removal. It failed the four cases that exercise a disabled radio. The repaired pair passed all five cases with each combination of generic key delivery and imperative View focus enabled or disabled. Four independent single-member controls reproduced the corresponding failures. Restoring the previous Radio.Root lost all four disabled-radio cases. Leaving disabled targets eligible for Tab broke 1254. Suppressing native blur broke 1272. Clearing the sibling's Field ownership on removal broke 1196.

These results cover React Native's public Field state and Android Window focus in the JVM. Installed Fabric input delivery, physical keyboard input and UIKit require separate measurements.

## Reproduce

Install the matching archives in the packed stage and use the SDK and dependency paths from the [Android harness instructions](README.md). From the workspace root, set `packed`, `react_tarball`, `android_sdk`, `dependency_jars` and `instrumented_sdk_dir`. Use a fresh exchange for each combination of `generic_keys` (`false` or `true`) and `imperative_focus` (`0` or `1`).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_RADIO_GROUP_FIELD_EXCHANGE="$exchange"
export RNBASE_RADIO_GROUP_FIELD_IMPERATIVE="${imperative_focus:-0}"
(
  cd "$fixture" || exit 1
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath radio-group-field-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="${generic_keys:-false}"
wait "$renderer"
```
