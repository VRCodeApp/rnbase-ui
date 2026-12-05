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

### Default React Native flags at `538e554a`

Line 4247 delivers a trigger blur whose browser `relatedTarget` is the listbox, then delivers focus on that listbox. It expects zero validations, retained Field focus, and no touched or invalid state. Line 4288 then delivers a listbox blur whose destination is the outside button. It expects one validation, touched and invalid state, and cleared Field focus. The stock replay uses the same one-option Select with an on-blur validator. It repeats both originals and the controls with a named Field inside a public Form. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L4247)

| Checkpoint in both arrangements                  | Window focus and Field result                                                                                                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening press and release                        | Mouse down blurs the trigger without a related target. On release the existing `focusPopupView` command focuses the ScrollView itself. It holds focus through the next idle commit. The Field stays focused, untouched and valid throughout, with zero validations. |
| Plain focus request on the ScrollView            | Android returns success with `FOCUS_AFTER_DESCENDANTS` and sends an actual ScrollView blur and Option 1 focus. The Field still has zero validations.                                                                                                                |
| Outside focus after the plain request            | The window reports Option 1 blur and outside-button focus. The Select closes with `focus-out`. The validator runs once, the error appears, and the Field becomes touched and invalid with focus cleared.                                                            |
| Outside focus with the ScrollView itself focused | The existing native focus helper temporarily prioritizes the group. The ScrollView takes focus from Option 1. The next outside focus delivers a real ScrollView blur and produces the same one validation and close.                                                |
| Vetoed focus-out                                 | The outside button takes native focus. The veto keeps Select open and the Field stays focused, untouched and valid with zero validations.                                                                                                                           |
| Vetoed opening                                   | Each opening callback is canceled. The trigger's first real blur validates once while the popup stays closed. Requesting outside focus from touch mode moves focus through the trigger again. The trace shows a second real trigger blur and a second validation.   |

The focused item and the highlighted item can differ with stock flags. The two-option control records ArrowDown highlighting Option 2 while native focus stays on Option 1. After the window explicitly focuses Option 2, ArrowUp highlights Option 1 while native focus stays on Option 2. Both steps leave Field state intact, and exiting validates once. The opt-in key suite continues to cover managed item focus and keyboard order. The Field declarations showed the same portable behavior in both archives, so this follow-up changes the evidence and leaves runtime code byte-identical. Installed Fabric transport, iOS and browser DOM focus behavior remain open. [Default-flags checkpoints](select-field-popup-focus.ndjson)

The independently rebuilt parent and candidate React archives both have SHA-256 `c9cb5fc786bd0acbf61555cfb0c117eb0da0db495654a5990c1128ebe841be52`. Both Utils archives have SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. All 13 default-flags cases pass in each. The 28-case opt-in window suite also passes, including ordinary item navigation, initial focus, disabled options and popup keyboard order.

| Independent React archive control                                                                                   | SHA-256                                                            | Failed assertions                                                                                     |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Remove the opening-mouse trigger-blur guard in `dist/native/select/trigger/SelectTrigger.native.js`                 | `b00723f47b9b7b3279c6ca714b7bb5087cbaef34cb34c8fdaae6495da5c47298` | The validator runs on entry in both originals, with and without Form.                                 |
| Remove the `store.setOpen(false, …)` call inside popup blur in `dist/native/select/popup/SelectPopup.native.js`     | `7cc952d7942f441189d264fc4e10c27519aa9d77e0b742415749d49c7e274a34` | Neither accepted departure validates or closes. Both genuine blur origins fail with and without Form. |
| Remove the `eventDetails.isCanceled` return in `handleOpenChange` in `dist/native/select/root/SelectRoot.native.js` | `7098f8f627b9c404f0083e7dfa70a9ec08ea09694b93fcd9d35d6c794441f390` | The vetoes keep Select open but validation runs when it should stay untouched, with and without Form. |

The closed-trigger control passes in every modified archive. Start the default-flags exchange using the same two commands below. Add `RNBASE_SELECT_FOCUS_DEFAULT_FLAGS=1` and `RNBASE_SELECT_FOCUS_FILTER='^root-42|^control-field'` to the renderer environment and `-PselectFocusDefaultFlags=true` to Gradle. The test asserts that generic key events and imperative view focus and events use React Native defaults. For the three controls, modify one module at a time and use that same resulting tarball for both the consumer and the Java test. Filter respectively for `^(root-42|control-field-closed-blur|control-field-veto-open)`, `^(root-42|control-field-popup-self|control-field-closed-blur)` and `^(root-42|control-field-veto-close|control-field-closed-blur)`.

## Focus returns to the selected option on reopening

The original at Select.Item line 493 activates the trigger, selects the third option with the mouse, activates the trigger again, and checks focus. In the mounted Android API 35 window, Android's stock trigger click emitted one Fabric click on each opening. A primary mouse release on `three` selected it exactly once. When the popup reopened, the window reported focus on `three` and the public option reported selected. Opening both times with mouse presses or Enter produced the same result. All three sequences passed with React Native's default flags and with generic key events and imperative focus enabled. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/item/SelectItem.test.tsx#L493) · [Fabric and Android exchange](../select-focus-window.native.test.tsx)

The packages built from `ce08fca0` had SHA-256 digests `1666ff606108b6e97f018f69ab5d98b3b0100265a24b866866eb5f5fd16d8753` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils. A separately packed React archive changed only the initial navigation from the selected index to index zero in `useListNavigation.native.js`. All three sequences still selected `three` once and reopened. Each failed the focus assertion with `one` focused. The neighboring line 152 keyboard sequence still passed. The React control digest was `edae3c233314cc0688f9e79d5adc8b22dc51ed9e0340bab2147c6f0ebe1ef688`.

Use the exchange commands below with `RNBASE_SELECT_FOCUS_FILTER='item-493|^item-152$'`. Set `RNBASE_SELECT_FOCUS_DEFAULT_FLAGS=1` for the renderer and `-PselectFocusDefaultFlags=true` for Gradle to run the stock flags. Omit both for the generic-key configuration. The measurements cover stock Android input focus under Robolectric and the packed JavaScript Fabric renderer. Input delivery in an installed app and iOS traversal remain unmeasured.

## Focus follows a held mouse release in multiple selection

Select.Item line 956 holds the primary mouse button on the trigger and moves over `two` with hover highlighting disabled. It expects `two` to receive selection and focus only after release, then expects ArrowDown to focus `three`. The mounted API 35 window sends primary `ACTION_DOWN`, two held `ACTION_MOVE` events eight points apart over `two`, and `ACTION_UP` after the 500 ms wait. The stock window initially focuses the popup and then focuses `two` after release. ArrowDown reaches `three` and the public value callback still contains one `item-press` for `["two"]`. The same sequence runs with stock and generic key flags. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/item/SelectItem.test.tsx#L956)

On the `d8594fda` archive, release selects `two` once but focus stays on the popup. ArrowDown goes to `one`. The repaired item uses the existing scoped popup focus command for an accepted held release in a non-filterable multiple Select. The repaired archive differs only in the generated native `SelectItem` source and JavaScript. The fast release with no movement leaves `two` unselected and unfocused, and the line 152 keyboard control still advances across all three rows.

Use `RNBASE_SELECT_FOCUS_FILTER='item-956|^item-152$'` with the exchange below and repeat with both flag profiles. The exchange supplies layout and substitutes for Fabric JNI delivery. Installed Fabric delivery, hardware on a physical device, iOS, and browser DOM behavior remain outside the replay.

## Multiple selection anchor and keyboard deselection

On `3f20d1ac`, a primary Android mouse down and up at the measured Select.Trigger center hit the trigger at the same point and produced one mouse click. The original multiple Select opened on the same attached B option that reported selected alongside C. Line 6488 sent Down from B and Up from C. The window and the public highlight both moved B → C → B, and the selection stayed B and C. Line 6529 sent Enter from B. Android emitted one click on release, the packed Select emitted one `item-press` callback with C, and the original B View stayed attached, focused and highlighted with its selected state cleared. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L6488) · [Measured receipts](select-multiple-focus-observations.json)

The ArrowDown keyboard open also focused B. Reversing the selected value order to C, B kept the mouse anchor on B in rendered order. With no selected options the mouse open focused A and the next Down moved to B. Forcing the initial navigation index to zero rejects both originals and the two B-anchor controls. A separate item repack that advances the active index after deselection retains C as the only selected option and rejects the retained B highlight and focus. Both discriminators preserve the corresponding neighboring behavior. The fixtures verify Android window focus and public native state. Literal HTML `data-highlighted` and `aria-selected`, installed Fabric transport, physical key delivery and iOS traversal remain open.

Use the exchange below with `RNBASE_SELECT_FOCUS_FILTER='^(root-6488|root-6529|control-multiple-)'` in both key modes. The repair was unnecessary on the pinned package. The two repacks each differ by one JavaScript archive member.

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
