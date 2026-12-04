# Select focus and activation in an Android window

The audit covers the 19 targeted declarations from Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, two neighboring Field declarations, and four controls. The receipt gives each declaration's exact title, source line, focus observations, and remaining assertions. Shared opening and final-focus helper declarations retain their existing coverage. [Exact declaration receipt](select-focus-observations.json)

The packed public Select, Toolbar, Field, Form, and Popover exports run in the live Fabric renderer. An API 35 Robolectric Activity mounts their committed host tags with stock React Native 0.88.1 managers and the corresponding archive's keyboard managers. Android dispatches Tab, Enter, Escape, arrows, mouse presses, and hover through the window. The renderer receives the native events and queues commands for the next window commit. The fixture supplies layout and emulates Fabric's JNI event boundary, including the timestamp that Fabric attaches to stock clicks. The window measures the trigger bounds used for the mouse release guards. [Fabric fixture](../select-focus-window.native.test.tsx) · [Mounted Android exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

| Pinned declarations          | Window result                                                                                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Item 152, 220, 281           | Keyboard opening and arrows focus the original rows, including the disabled row. Enter on the disabled row emits no click. Enter on the enabled neighbor emits one click and selects it. The Item 191 control also selects the second row. |
| Popup 49, 96                 | ArrowRight remains inside the inline Toolbar popup. It reaches Next after dismissal. In the embedded-button case, ArrowDown returns to the already-highlighted row and then advances to the next row.                                      |
| Popup 1734                   | Stock Enter release selects the focused item once. The pristine archive reports `touch` to `finalFocus`. The candidate reports `keyboard`. The mouse control reports `mouse` on both archives.                                             |
| Trigger 29, 72 and Root 2906 | Native focus on the trigger closes the aligned popup and keeps the non-aligned popup open. The first Escape dismisses the nested Select and the second dismisses the parent Popover.                                                       |
| Root 3120, 3150, 3202        | Tab skips the disabled trigger, reaches it after re-enabling it, and reaches a read-only trigger.                                                                                                                                          |
| Root 4447, 4533, 7419        | A native key selection validates on change. Tab out after selection validates on blur. A mouse reopen after clearing the selected value does not reuse the earlier ArrowUp.                                                                |

On the original comparison archives, four targeted declarations had mounted mismatches. On line 4399 the required empty field became invalid, then the window lost focus and the keyboard sequence selected a single value. The Form follow-up below reproduces the full sequence. Line 6198 loses the highlight on the second stock mouse release. React Native clears its hovering pointer after a release, and the isolated fresh-hover control preserves the highlight on both clicks. On line 7019, the first four highlight reports and the final clear match. ArrowUp after mouse exit lands on b and reports `none` where the original expects c and `keyboard`. On line 7195, the stock ScrollView manager rejects the default-open popup's initial plain focus command. The two neighboring Field declarations at lines 4247 and 4288 receive an early trigger blur without a related target. The field is touched and validation runs before focus enters the option. [Remaining assertions by declaration](select-focus-observations.json)

The production change classifies the stock Android View click payload for Select item closing. Mouse, pen, and responder payloads retain their existing classification. The extracted pristine and candidate runtime packages differ in two JavaScript files, `SelectItem.native.js` and `nativePopupItemMetadata.native.js`. The other 18 targeted declarations, the two neighboring declarations, and all four controls have the same assertion outcomes across archives. Withholding focus commands in a separate scenario leaves the trigger focused while the renderer highlights the first row. That control checks that the window assertion depends on a real focus transition. [Archive identities and controls](select-focus-observations.json)

The audit leaves installed Fabric transport and platform behavior outside the mounted window open. It ran without an APK build.

## Invalid Form submission

On `d247279b` the required empty Select became invalid, but the plain focus command left the Android window without a focused View. The Form now uses the registered Select trigger's focus command when available. The mounted window focused the trigger after submission. The original click and key sequence then selected 1, 2 and 1 and exposed the expected invalid, valid, invalid and valid states. The on-change and on-blur controls also passed on this archive. Each previously failing line 4399 assertion is enforced in the default exchange. [Archive hashes and window results](select-focus-observations.json)

## Field validation while focus moves through a Select

On Android API 35, pressing the trigger sends a blur without a related target before the opening pointer event. In the packed parent, this marked the Field as touched and validated it while the popup was opening. The repaired Select resolves the destination after the native events for that interaction arrive. On lines 4247 and 4288 the popup and then Option 1 received window focus, and the Field stayed focused, untouched and valid. Moving focus to the outside button on line 4288 validated once and closed the popup with the reason `focus-out`. Moving directly from a closed trigger to the outside button also validated once.

A direct Android focus request on the popup ScrollView still resolved to Option 1. The exchange records that difference for both originals. All 26 window cases passed their recorded expectations. Removing the opening-press guard broke both Field cases. Removing the outside-blur close broke only line 4288. The closed-trigger control passed in both modified archives. [Per-declaration results and archive hashes](select-focus-observations.json)

## Reproduce

Build and pack the pristine and candidate React and Utils in separate staging directories as in the [archive recipe](../composite-form-space.md#reproduce-with-isolated-package-archives). Set `app` to the extracted consumer and `react_archive` to the same React archive. Use a fresh `exchange` directory for each run. Set the API 35 SDK and dependency paths described in the [Gradle setup](README.md).

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export RNBASE_SELECT_FOCUS_EXCHANGE="$exchange"
export SELECT_PACKAGE_STAGE="$app"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"

node "$fixture/__run.cjs" --testPathPattern='select-focus-window\.native\.test\.tsx$' \
  --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

Start the Android half while the renderer is waiting for its first response.

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchSelectFocusCasesInTheActivity' \
  -PselectFocusExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$robolectric_sdk"
```

Set `RNBASE_SELECT_FOCUS_FILTER` to a case ID pattern for a smaller run. `RNBASE_SELECT_FOCUS_ASSERT_ORIGINALS=1` requires every remaining window assertion to pass. The default checks the recorded residuals as well as the passing assertions. The pristine archive fails Popup 1734 in either mode.
