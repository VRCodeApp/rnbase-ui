# FilterDropdown popup focus on Android

Four FilterDropdown.Root declarations exercise the shared focus logic through the public Menu.FilterProvider, Menu.Popup, Menu.Input and Menu.List. The packed Fabric renderer projects those hosts and their Yoga layout into an Android API 35 Activity. Each press and hover uses Window coordinates. The replay checks the hit target, the focused Android View and its identity. It also asks the focused stock editor for an input connection.

| FilterDropdown.Root line | Native observation                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 53                       | Clicks move focus from an independent editor to the filter editor. Separate primary mouse clicks hit the list and the popup background. The same filter editor keeps focus and accepts an input connection after each release, with pointer dispatch enabled or disabled. |
| 75                       | With pointer dispatch enabled, hovering the popup moves focus from Outside to the editor. A second sequence focuses Outside, then the focusable popup View. The popup receives a native focus event and forwards focus to the editor in both pointer configurations.      |
| 105                      | A hit on the child popup in a separate portal transfers focus from the parent editor to the child editor when pointer dispatch is enabled. The parent popup's mounted subtree excludes the child.                                                                         |
| 133                      | The same mouse movement transfers focus to the child editor when the popup is inline. The mounted child is a descendant of the parent popup. Its relative position participates in the parent's layout, so the child background is reachable at the measured coordinates. |

React Native's stock Android configuration disables pointer dispatch. In this configuration the Window still hit-tests the idle mouse over the correct popup. No Fabric pointer event reaches the component. The outside View keeps focus in line 75 and the parent editor keeps focus in lines 105 and 133. These three declarations retain partial coverage. Line 53 has complete native coverage. The replay runs with generic keys both enabled and disabled and with stock imperative View focus settings.

The isolated hover control removes the native pointer handler's focus transfer. It breaks all three hover checks with pointer dispatch enabled and preserves the background-click case. Removing only the handoff after the popup receives focus breaks line 75 in either pointer configuration. The original renderer tests continue to check the public component handlers separately. The Window replay covers JVM input dispatch. Installed Fabric and physical peripherals require separate measurements.

## Reproduce

Use the same packed React and Utils stage and Yoga executable as the [filter resting mouse replay](filter-resting-mouse.md#replay), with the [Android SDK and dependency paths](README.md). Run the two commands against the same fresh exchange. Repeat with `pointer_events` set to `0` and `1` and `generic_keys` set to `false` and `true`.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
exchange="$(mktemp -d)"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_FILTER_POPUP_FOCUS_EXCHANGE="$exchange"
export RNBASE_FILTER_POPUP_FOCUS_YOGA="$yoga"
export RNBASE_FILTER_POPUP_FOCUS_POINTER="${pointer_events:-0}"
(
  cd "$fixture" || exit 1
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --runTestsByPath filter-popup-focus-window.native.test.tsx
) &
renderer=$!
gradle --offline --max-workers=1 -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys="${generic_keys:-false}"
wait "$renderer"
```
