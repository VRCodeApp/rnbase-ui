# Tabs pointer activation in a mounted Android window

The upstream pin is Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The TabsRoot test blob is `991f80daee5590c0de4f09adf5ca926ce7fd410d` and the TabsTab test blob is `facf008d28fa9f1b4b7e605fa41c066c1ccf5be8`. The mounted replay uses the same controlled value in the six Tabs.Root registrations. [Pinned TabsRoot tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/root/TabsRoot.test.tsx#L521-L632) · [Pinned TabsTab tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/tabs/tab/TabsTab.test.tsx#L119-L211)

| Line     | Original title                                                                               | Mounted result                                                                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root 522 | when `activateOnFocus = true` should call onValueChange on pointerdown                       | The consumer receives pointerdown before one value request. The tab takes input focus while the button is held. The controlled active value stays at 0 and release adds no request. |
| Root 539 | should call onValueChange when clicking                                                      | Android focuses the pressed tab while the button is held. The stock release yields the public click and one value request with direction `right`, followed by the public pointerup. |
| Root 557 | should not call onValueChange on non-main button clicks                                      | A secondary press and release sends no value request.                                                                                                                               |
| Root 573 | should not call onValueChange when already active                                            | A click on the active tab retains focus on that tab without a request.                                                                                                              |
| Root 589 | when `activateOnFocus = true` should call onValueChange if an unactive tab gets focused      | Hardware ArrowRight focuses the second tab and produces one value request.                                                                                                          |
| Root 614 | when `activateOnFocus = false` should not call onValueChange if an unactive tab gets focused | An explicit native focus request focuses the first tab while the second remains selected, with zero value requests.                                                                 |
| Tab 136  | does not re-commit the value when the active tab is pressed                                  | Automatic mode keeps the active tab focused through release, with zero value requests.                                                                                              |
| Tab 147  | does not activate a disabled tab that is pressed and focused                                 | The disabled tab accepts the original explicit focus request after the mouse sequence and stays unselected.                                                                         |
| Tab 164  | does not activate a tab focused by a held secondary-button press                             | Explicit native focus on the pressed tab produces zero value requests.                                                                                                              |
| Tab 178  | activates on focus again once a secondary-button press has ended                             | After release, ArrowRight focuses and selects the second tab.                                                                                                                       |
| Tab 196  | activates on focus again once a secondary-button press is cancelled                          | After Android sends pointercancel, ArrowRight focuses and selects the second tab.                                                                                                   |

The baseline delivered the automatic value callback on down and the manual callback on release. Stock Android entered touch mode on mouse down and cleared input focus. The tab stayed unfocused through release, including after successful and canceled value requests. The candidate sends a scoped focus request during an accepted primary mouse down. The Android scope checks that the registered tab belongs to the list and requests focus even when the window entered touch mode. Existing keyboard commands still require their matching focused source. Different mouse buttons and finger contacts retain their existing paths.

The controls observe automatic uncontrolled selection on down, the Android selected View while the button is still held, and manual selection only after release. Calling `details.cancel()` once on down or release keeps the original selection. The canceled down request is never retried on release. Android mouse cancel keeps the held tab focused and emits no click or value change. An ArrowRight immediately after a manual mouse selection starts at the clicked tab and wraps focus without changing selection. A finger contact activates once on release and a canceled finger contact leaves the original selection.

Gradle compiles the keyboard scope from the packed React archive and mounts the projected Fabric hosts in a Robolectric Android API 35 window with stock React Native 0.88.1 View managers and pointer/touch dispatchers. The fixture uses Android's hit testing at the mounted tab center and records each `MotionEvent` or `KeyEvent` phase. A neutral packet applies the packed component's focus command before release. The replay gives the renderer the measured tab coordinates and original event batch, then applies its next committed accessibility state to the same native Views. The exchange supplies the JNI boundary and layout frames. Installed Fabric scheduling and physical pointer and key delivery remain unverified. [Mounted activity](src/test/java/com/rnbaseui/keyboard/TabsPointerWindowTest.java) · [Packed Fabric replay](../tabs-pointer-window.native.test.tsx)

## Packed results

| React archive          | SHA-256                                                            | Pointer replay                              |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| Baseline at `d47a0424` | `07592838f3f0b62253bd78567142747130e4e847f216faea5c75aaad327bd583` | 9 passed and 9 failed in each keyboard mode |
| Candidate              | `a58064d9e39c77da6ca85a7190a6d2f7b9376433b83c9f628d9232e2e7804338` | 18 passed in each keyboard mode             |

Both packs used Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. React archive contents differ in the Android scope and the generated native TabsTab source and executable module. The same candidate archives passed all 62 existing mounted Tabs keyboard cases in each mode and 275 ordinary neighboring tests across ten suites. The ordinary inventory matched 213 upstream runs and 62 native contracts, including one match for each of the 11 titles above.

## Primary and secondary callback counts

TabsRoot lines 522 and 557 assert public callback counts. In the API 35 replay the primary down event hit the second tab with mouse button 0 and buttons mask 1. The tab received one caller pointerdown and the controlled root requested value 1 once during that down. The secondary release hit the same second tab and generated one compatibility click with button 2 and buttons mask 0. The caller received one click and the root made zero value requests. These two declarations now have dedicated native coverage.

React archive `0d38f0d799c1b3329e3091cc726e0c01f58c420067fd14f69da9340549e69a92` from `b51e44df` and the Utils archive above passed all 18 mounted cases in each key profile and 107 adjacent packed checks. In a separate four-case replay, disabling activation on primary down moved the value request to release and failed only line 522. Allowing a secondary click to activate made the same request on release and failed only line 557. Each control changed only the packed TabsTab module. The window and Fabric fixture exercise Android input dispatch and public callbacks. Installed-device delivery remains unmeasured.

## Keyboard activation on the focused tab

TabsTab line 215 sets focus through the first public tab ref, moves to the second tab with ArrowRight and then presses Enter or Space. At `e6e214f3` the ref left focus on the preceding View with imperative focus disabled. Hardware Tab reached the first tab under the same settings. With generic key events enabled, one Space release on the second tab requested the value twice.

The repaired stock tab routes its public focus request through its list's existing Android focus command. Android's click on Space release now owns activation for the default tab host. The API 35 exchange confirms that the same second View has focus while the first is still selected after ArrowRight. Enter or Space produces one click and one value change on release. The next committed Android state has the first tab unselected and the second selected. Canceling the value change retains the first selection and keeps focus on the second tab.

Both original variants passed with imperative focus and events on and off and generic key events on and off. The hardware Tab and cancellation controls passed in each configuration. Restoring the previous Space handling reproduced duplicate change requests only with generic key events enabled. Bypassing the composite focus command reproduced the failed ref entry with imperative focus disabled. The paired processes exercise packed Fabric callbacks and Android Window input in Robolectric. Installed keyboard transport and UIKit were outside this replay.

React archive `494524dccae5b4c5253eff0a786fc1a73e5594fc81a979eaa534035ba304f21d` and Utils archive `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` passed all six keyboard cases in each of the four configurations. With pointer events enabled, all 24 pointer and keyboard cases passed in each key profile. The same archives passed 68 roving-focus cases per profile and 401 packed renderer tests in 20 suites.

## Public tab focus during a mouse press

TabsTab lines 147, 164, 178 and 196 start on a preceding View and use the public tab ref for the original focus request. The Android Window reports the focused View and selected state. A disabled second tab accepts focus after a primary click and stays unselected. Focusing an enabled tab during a held secondary press leaves the first tab selected. After secondary release or cancellation, focusing the first tab and pressing ArrowRight selects the second exactly once.

With pointer dispatch off, the parent at `ee8ca9f4` selected the second tab when the ref focused it during a secondary press. It also selected on the responder click after release, before ArrowRight. The tab now recognizes secondary responder events through the Android mouse module using the event surface, target, contact ID and timestamp. It clears the held contact on its own end or cancel. A finger held on the same tab still allows ref focus to select it. With an older bridge lacking the mouse methods, the two parent behaviors remain reproducible when pointer dispatch is off.

All four originals and the finger control passed in five configurations covering pointer dispatch, imperative focus and generic keys. All 25 mounted cases passed with pointer dispatch on in both key modes. Five separate changes to the packed TabsTab module independently removed the held-focus guard, allowed the secondary responder click, retained the contact past release or cancellation, or misclassified a finger. Each failed only its corresponding case. The same React and Utils archives passed 425 ordinary tests and eight mounted Popover and Dialog checks. These results measure the Android API 35 Window and packed Fabric replay. Installed input delivery and UIKit mouse focus remain unmeasured.

React SHA-256 was `7cf74a0db0904bd881c6705b65a6377855387a4af923f34c4c9be857dec806a1`. Utils SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Use `RNBASE_TABS_POINTER_FILTER='^(disabled|secondary-(held|up|cancel)|finger-held-ref)$'` and set `tabsPointerEvents` for each pointer configuration.

## Reproduction

Build and stage the packed React and Utils archives using the [Tabs window setup](tabs-roving.md#repeat-the-exchange). Set `RNBASE_TABS_POINTER_EXCHANGE` to a fresh directory and leave the packed resolver environment configured. Start the renderer, then run the JVM harness against the same React archive.

```sh
node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='tabs-pointer-window\.native\.test\.tsx$'

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TabsPointerWindowTest' -PtabsPointerExchange="$RNBASE_TABS_POINTER_EXCHANGE" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `-PtabsPointerGenericKeys=true` and a fresh exchange to repeat with generic RN key dispatch. The phases, native focus and selection, public callback order and original titles are in the `*-summary.json` receipts.

For the keyboard cases use `RNBASE_TABS_POINTER_FILTER=^key-` and `-PtabsPointerEvents=false`. To exercise the imperative RN configuration, set `RNBASE_TABS_POINTER_IMPERATIVE=1` and `-PtabsPointerImperative=true` together.
