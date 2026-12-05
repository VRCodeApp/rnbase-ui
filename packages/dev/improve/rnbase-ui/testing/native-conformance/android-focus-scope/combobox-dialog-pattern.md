# Combobox dialog pattern on Android

The first six pinned declarations below are in the single and multiple dialog-pattern groups at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, test blob `a630eae0cecc4ec2c4e604c9b34211abe9ac9119`. The native catalog keeps the generated and dedicated renderer mappings and adds the mounted Android evidence to these six declarations. [Pinned cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L11744-L11915) · [Catalog](../selection-collections.cjs) · [Observations and archive hashes](./combobox-dialog-pattern-observations.json)

| Line  | Pinned assertion                                                                                                                                                                 | Mounted Android assertion                                                                                                                                                                                                                                                                                                                                                                               |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11744 | Typing `ap` shows Apple and Apricot and hides Banana. Clicking Apple clears the input, restores Banana and leaves `aria-activedescendant` present.                               | The stock editor types `ap`. A mouse press and release clicks Apple. The editor text clears, Banana returns, Android resolves the active ID to Apple and the public value callback emits `["Apple"]` once with `item-press`.                                                                                                                                                                            |
| 11766 | The same filtering and selection sequence leaves the relationship present, and typing `ap` again filters out Banana.                                                             | The same stock editor stays focused and filters again after selection. Its text returns to `ap` and Banana is absent.                                                                                                                                                                                                                                                                                   |
| 11794 | With the unfiltered editor focused, ArrowDown and Enter leave Apple as the same active descendant.                                                                               | Both key phases target stock editor 166. Android resolves the same ID to Apple View 172 before and after Enter. The pinned body makes no selection assertion. The stock Enter generates `topSubmitEditing` and the observed callback log contains the keyboard highlight with no value callback.                                                                                                        |
| 11819 | The initially closed dialog opens from the trigger. Filtering and clicking Apple remove the dialog and render Apple in the trigger.                                              | Stock mouse clicks hit trigger 216 and Apple 234. The dialog host disappears and the retained trigger renders Apple. The value callback emits Apple and the bound Combobox requests close once, both with `item-press`.                                                                                                                                                                                 |
| 11844 | Selecting Apple removes the dialog. Clicking the same trigger again yields an empty editor and Banana is visible.                                                                | The stock mouse clicks hit trigger 284, Apple 302 and trigger 284 again. The editor changes from 296 to 350. The new stock editor has empty text and the list contains Banana.                                                                                                                                                                                                                          |
| 11873 | Focus the editor and use ArrowDown to highlight Apple. Moving focus to Done removes the active descendant and highlighted marker. Refocusing the editor restores both for Apple. | Stock focus moves editor 416 → Done 454 → editor 416. The active ID first resolves to Apple View 422 and the public highlight style is active. Both clear at Done. The same ID, View and style return after refocus. The editor emits blur and focus for its own tag, the highlight callback clears then emits Apple with reason `none`, and the Dialog stays open with no selection or close callback. |

Line 11744's title says “removes filter and highlight.” Its body expressly checks that the relationship stays present. The replay checks the body. Line 11873 uses real native focus notifications in place of the pinned synthetic blur and focus. The native marker is a style callback reading `highlighted`. Browser DOM role/name queries, exact attribute and ID spelling, and the DOM `relatedTarget` events remain browser assertions.

## Matched archive runs

All three runs use the same stock API 35 Activity projection and packed public ReactFabric fixture. The original three runs used the stock false values for `enableKeyEvents`, `enableImperativeFocus` and `enableImperativeEvents`. Focus identity must agree across the Activity Window, decor and React root. KeyDown and KeyUp enter through `ViewRootImpl`. Pointer down and up use stock RN pointer and touch dispatchers. The two runtimes exchange native events, props and commands at the Fabric boundary. Android JNI transport in an installed app and iOS delivery remain unmeasured. General popup initial and final focus are outside these six declarations.

- The pristine trunk archive fails all eight cases with `Base UI: ComboboxRootContext is missing.` A hosted `Dialog.Portal` remounts under the `PortalHost` outlet. The generic native bridge now carries the Combobox root, item availability, derived items and input value providers through that outlet. Only the bridge changes in the packed runtime.
- The repaired archive passes six pinned cases and two independently authored negatives. Focusing Done and returning with no remembered option stays clear and emits no highlight or selection. Closing with Done after a remembered highlight, reopening and pressing Enter without a highlight leaves the new editor focused and emits no selection.
- The restoration control changes only `ComboboxInput.native.js` in the repaired React archive. It substitutes `null` for `lastActiveIndexRef.current` during input refocus. It preserves the actual focus transition and initial Apple highlight and fails only line 11873 because Apple stays absent after refocus. Both negatives and the other five pinned cases still pass. All three cases use a byte-identical Utils archive.

The repaired archives also pass 582 neighboring tests across 48 packed suites, including the earlier four single/multiple keep-mounted query variants, the unbound dialog unmount case, the async editor focus case, the three dedicated single cases, the three generated multiple cases, and the Dialog and generic portal tests. Those neighboring checks use their existing renderer or recorded input boundaries.

## Closing and reopening inline editors

The mounted Android fixture also runs the four single/multiple and empty/filtered variants at line 11460 and the unbound Dialog at line 11548. Opening a hosted Dialog by mouse focuses its stock editor. The Activity records the actual focused tag, editor visibility and option resolved by the active ID after each input. [Pinned originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L11460-L11601)

- With the retained Dialog, Enter selects Banana once and clears the highlight once. Each of three subsequent opens focuses the same editor with no highlight. Enter leaves the selection unchanged. After another ArrowDown, Escape dismisses the first time and the Done button dismisses the next two times. The four variants run this sequence with an empty query or with `Ba`, typed into the editor. A separate React Native Modal presentation recreates its editor when reopened.
- With the unbound Dialog, two ArrowDown presses highlight Banana. Escape unmounts the editor. Reopening focuses a fresh editor with an empty active ID, and ArrowDown highlights Apple. The exact renderer test also checks the public highlight state and accessibility relationship.
- With the retained editor focused, either `preventDefault()` or `stopPropagation()` on its first Escape keeps it visible with Apple highlighted. The following uncanceled Escape dismisses it. Forwarding Escape to the owning overlay before running the editor handler fails exactly those two cancellation controls.

On the packed parent at `1bb52d4d`, the editor received Escape in all four retained cases and the Dialog stayed visible. A linked Android key is delivered directly to the editor. The repair invokes its handler first and forwards an unconsumed Escape from the inline editor to the enclosing native overlay. All 15 mounted cases passed with stock keyboard flags and again with generic keyboard capture enabled. Both runs keep imperative focus and imperative events at their stock defaults. The six neighboring popup-list cases also retained their inner and outer Escape handling. The Activity exchange measures Android window input and packed Fabric dispatch. Installed JNI transport, iOS hardware input and browser exit animation were outside these runs.

| Package | Parent SHA-256                                                     | Repaired SHA-256                                                   |
| ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| React   | `3206e2fb4d6f7d1e7f46cb5effe3ce991128d7ec312e7d8ec7bd385f50ea95f9` | `11d66e02cb2b9747d022fe05438e75bdd20ffe31ad06332b80e64e24976fd76b` |
| Utils   | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

## Initial focus after asynchronous enable

The test at line 11703 holds the Dialog’s initial-focus frame, enables the Name and Fruit editors, clicks Fruit, then releases the frame. The shared public fixture preserves that ordering and also flushes the two frames a deferred native editor lookup can schedule. The ordinary renderer uses the original timer. The Activity exchange commits the loading state and its completion separately so the Android window can measure both. [Pinned timing and assertions](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L11703-L11742)

On Android API 35 at `422bcb86`, the same stock Fruit editor changes from disabled to enabled. Name initially has input focus. Mouse release on Fruit opens the list and moves actual window focus to Fruit. After the pending frames, the same editor remains focused and the same mounted list is visible. Without that mouse press, Name keeps focus and the list stays closed.

The React archive SHA-256 was `468f3f80e57feadb050490db728f7d455f7a4c4fc7a36e964f959ed3235872f3` and the Utils archive was unchanged. In an independently packed control, the pending callback always focuses the first eligible editor. That one change moved window focus from Fruit back to Name after the press and preserved the no-press control. Removing only the inner already-focused check did not reproduce the failure. The Activity exchange covers the focus and list visibility assertions on Android. It does not measure an installed app or iOS.

## Repeat the exchange

Stage the extracted React and Utils packages under `packed/node_modules/@rnbase-ui/` with their published names. Set `checkout` to the root of this checkout and `exchange` to an empty directory for each run. Start Gradle and the Jest command in separate terminals. The two processes pair through the exchange directory. [Packed resolver](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ComboboxDialogPatternTest' -PcomboboxDialogExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_COMBOBOX_DIALOG_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='combobox-dialog-pattern-window[.]native[.]test'
```

For the generic keyboard configuration, use a fresh exchange directory and pass `-PcomboboxDialogGenericKeys=true` to Gradle.
