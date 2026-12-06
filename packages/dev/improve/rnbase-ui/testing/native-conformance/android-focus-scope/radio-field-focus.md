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

## Disabled Radio Tab stops

Three additional scenes send Tab and Shift+Tab through the RadioGroup between two focusable Views. Each scene also reads the group's forward and backward focus candidates and the checked and enabled states from Android accessibility nodes.

| Upstream declaration | Forward and reverse traversal on Android API 35                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RadioGroup 233       | A disabled group contributes no Tab stops. Tab goes directly from Before to After, and Shift+Tab returns to Before.                                                      |
| RadioGroup 255       | An explicit `tabIndex={0}` makes the disabled radio the group's sole Tab stop in both directions. Space and Enter preserve the value.                                    |
| RadioRoot 277        | The checked, disabled radio is the sole Tab stop in a group with an enabled sibling. Shift+Tab returns to the same Android View. Space and Enter preserve its selection. |

All three passed with generic keys and imperative View focus independently enabled and disabled. Three isolated changes to the packed Radio.Root each failed one case. allowing a default Tab stop in a disabled group failed 233, discarding the explicit override failed 255, and skipping the disabled checked radio failed 277. The original declarations retain partial coverage for their literal HTML `tabindex` assertions.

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

## Checkbox mount focus in Strict Mode

CheckboxRoot line 1477 calls `ref.current.focus()` from a mount effect and expects the containing Field to stay focused after Strict Mode replays that effect. The packed Fabric fixture mounts the default Checkbox and Field under `React.StrictMode`. It observes setup, cleanup and setup on the same public host ref. The API 35 Window focuses the checkbox and delivers one native focus event. The Field's committed `data-focused` prop is the empty string. Omitting the focus call keeps the Window's focus empty and leaves the prop absent. [Original Strict Mode test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/checkbox/root/CheckboxRoot.test.tsx#L1477)

Both cases passed with the Android imperative-focus flag enabled and disabled. In the stock profile, removing the Checkbox's scoped focus command lost Window focus. Independently disabling its Field focus update left the same checkbox focused and the Field prop absent. Each single-member control failed only the positive mount test. The two cases run with the Radio cases above on React SHA-256 `70d1c4f77f826cfa713cd44f63ecb18679a1961d46171bef9697169d4ce06b7f` and Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.
