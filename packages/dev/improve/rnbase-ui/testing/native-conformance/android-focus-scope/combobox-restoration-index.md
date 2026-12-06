# Combobox restoration indexes in a mounted Android window

The replay reads the shipped `useComboboxRootContext` under the public Combobox and subscribes separately to `activeIndex`, `selectedIndex` and the selected value. The option highlight, ordered items, native IDs, input query and callback receipts come from the public parts and the stock Window exchange. [Pinned source](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx) · [Archive hashes and observations](combobox-restoration-index-observations.json)

| Pinned line | Portable checkpoint                                                                                                                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3124        | The trigger opens a blank editor. Apple and banana are selected, apple is first in rendered order, and `activeIndex` is 0. The first highlight reports `none` at 0 and the editor points to apple's mounted native ID.                                                                    |
| 3475        | Selecting the filtered banana deselects it. The query clears, full order returns, apple remains selected and receives `activeIndex` 0.                                                                                                                                                    |
| 3501        | Clearing the banana query without selecting restores apple at 0 and its mounted ID. Exactly one highlight reports `none` at 0 after the clear.                                                                                                                                            |
| 3537        | Selecting the filtered cherry retains the open list and both selected values. The same cherry host moves from index 0 to index 2. The blank editor resolves cherry's updated native ID and the highlight reports `none` at 2.                                                             |
| 3579        | An ordinary moved mouse click deselects banana. Apple stays selected, banana stays highlighted at 1 and the editor resolves banana's mounted ID.                                                                                                                                          |
| 3603        | Deselecting the only value while filtered clears the query and selection. The same banana host remains in the full list. Every option is unhighlighted and `activeIndex` is null.                                                                                                         |
| 3626        | Escape closes the filtered popup and the trigger reopens it with a blank query, full list, apple highlighted at 0 and its mounted ID. The open requests report trigger, Escape and trigger in order.                                                                                      |
| 2440        | Six stock edits produce `banana` while the controlled popup remains closed. Its hidden list still contains banana, the editor has no active descendant, the highlight callback stays silent and `activeIndex` is null.                                                                    |
| 2738        | Typing `a` highlights apple at 0. The caller removes banana from its rendered data before the clear, which restores the order apple, cherry with `activeIndex` null and no Banana highlight callback. The controlled query and the retained value `banana` stay independently observable. |
| 963         | Escape enters a retained native exit. Clicking the trigger reuses the popup and editor, ends the exit, restores the full order and blank query, and reports `selectedIndex` 1 with Banana highlighted and the editor pointing to its mounted ID.                                          |
| 1221        | ArrowDown on the focused portalled control produces a stock key event for that control, and the open list stays at `activeIndex` null. Moving focus to the editor and dispatching the same key produces Apple at 0 with the `keyboard` reason.                                            |

The mounted route uses API 35, stock RN 0.88.1 view managers and Android's InputConnection for text. The Window receives the mouse hover, down and up phases and both keyboard phases. The generic key profile delivers ArrowDown to an ordinary focused View and the archive's scoped keyboard event to the editor. Escape reaches the editor scope on release. The exchange projects committed Fabric hosts to Android and returns native payloads across a substituted JNI transport. The 963 row retains the CSS animation residual and the 1221 row retains the ReactDOM portal-to-body residual. Physical input and installed Fabric delivery remain outside the exchange.

A one-member control changes `AriaCombobox.native.js` to store the first out-of-range index when a controlled closed auto-highlight list has a nonempty query. It reproduces a stale index of 1 in line 2440 after filtering to a single rendered item. The hidden list, query, absent active descendant, absent visible highlight and silent highlight callback still satisfy the existing assertions. The new private subscription catches the stale index in both the renderer and mounted Window. The seven other restoration declarations and the absent-selection case still pass in the mutated renderer.

## Controlled input and inline blur

Two additional upstream cases ran against the public packages from `cdfcd244` in an Android API 35 Window with pointer delivery enabled. Both passed with generic key delivery on and off. The React archive SHA-256 was `2d894c13457a73dbbf8d2d8f1980706c5d2adae1395be31d395b7d1cb01f5c0d`. The Utils archive SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

- **ComboboxRoot 2055.** The editor's input connection selected the range 0–1 in `b` and committed an empty replacement. The controlled root requested the empty string once with reason `input-change`. The same focused editor restored `b`. The banana option stayed mounted and unhighlighted through an unrelated rerender. Making the editor uncontrolled left the native text empty. Restoring the selected highlight on the clear request emitted an unexpected banana highlight.
- **ComboboxRoot 1876.** A primary mouse click changed the value to cherry while Android retained editor focus and the banana highlight. In a fresh mount, Tab moved focus to the button and delivered a blur from the original editor. The active index, highlight and active descendant cleared and stayed clear when the button changed the value to cherry. Skipping the inline blur handler left the banana active descendant in place. The original click-induced blur remains open.

To replay just these rows, set `RNBASE_COMBOBOX_RESTORATION_FILTER='1876|2055'` in the Fabric process. For the generic-key-off run, also set `RNBASE_COMBOBOX_RESTORATION_GENERIC_KEYS=false` and pass `-PtextPopupFieldGenericKeys=false` to Gradle. These observations use the JVM Window and packed Fabric exchange. Installed input delivery remains unmeasured.

## Reproduce

Stage the React and Utils archives together under `$packed/node_modules/@rnbase-ui`. Run the JVM and Fabric halves with a common fresh exchange directory. A scenario filter accepts the pinned source lines. [Android JVM dependencies](README.md) · [Packed resolver](../README.md#native-useclick-phases)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*TextPopupFieldWindowTest.dispatchFieldInputInTheActivity' \
  -PtextPopupFieldExchange="$exchange" -PtextPopupFieldGenericKeys=true \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_COMBOBOX_RESTORATION_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='combobox-restoration-index-window[.]native[.]test'
```

## Opening a multiple selection from its trigger

With banana and cherry selected, Tab focuses the closed trigger and ArrowDown opens the popup. The editor takes focus and identifies banana at index 1 as its active option. Opening with the mouse anchors to the same option. Down and Up from the focused editor move the highlight to cherry and back to banana, with both values still selected. [Keyboard opening at line 3319 and continued navigation at line 3338](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L3319-L3364)

On `192e3ad8`, Android delivered Tab to the right trigger but the subsequent Down arrow never reached Fabric with generic RN key dispatch disabled. The closed trigger now registers its arrow keys when the editor is inside the popup, including before that editor mounts. Both key profiles emit a single opening request with reason `list-navigation`. Restoring the old key registration reproduces the stock failure. Forcing index 0 as the opening anchor breaks both the keyboard and mouse originals in both profiles.

With the popup open, the editor's input connection commits `app` and a mouse click selects apple. The caller cancels the item-triggered clear, so the same editor retains `app`. Escape closes the list. The subsequent cleanup clear succeeds and reopening shows a blank, focused editor with apple still selected. Removing the item's clear flag breaks this case in both profiles. [Retained input at line 7668](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/combobox/root/ComboboxRoot.test.tsx#L7668-L7714)

All 16 restoration cases passed in both Android key profiles. For line 1221, both Android key phases in the JVM Window target the focused portaled control. Generic key delivery sends its ordinary View the down and up callbacks. With generic delivery disabled it receives neither callback. In both modes the highlight stays empty until the editor receives its own Down arrow. The React archive SHA-256 is `0f4b400090d2447e2c144712bc9c4d712628d6033744a8f184b2bdd057888156` and Utils is `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Filter the restoration fixture with `RNBASE_COMBOBOX_RESTORATION_FILTER='^(3319|3338|7668|1221)$'` to repeat these sequences.

## External controlled selection

These cases click the editor and a button outside the popup in a mounted API 35 Activity. The button updates the controlled value. The fixture records the selected index from the live Combobox store, the native hit target, the visible list, and the selected state on each rendered option.

| ComboboxRoot line | Observed sequence                                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3738              | Opening shows Apple and Banana selected at index 0. Clicking Clear sets the index to null and the value to an empty array.                                                                                                                                                                         |
| 3784              | Clicking the external button replaces Apple with Cherry. The outside press closes the list. The index moves from 0 to 2 and stays at 2 after clicking the same editor to reopen. Only Cherry is selected.                                                                                          |
| 3840              | With individually registered items, Escape closes the list while the index is 0. Clicking Clear while closed sets the index to null. When the list reopens, all options are unselected and Banana has no native highlight. The literal HTML `data-highlighted` assertion remains browser-specific. |

The linked module identified the primary mouse press in both pointer configurations. The external editor received one Escape callback on Android key release. One isolated archive change kept the old index when selection became empty and failed lines 3738 and 3840. A separate change kept the old index for a nonempty replacement and failed only line 3784.

To reproduce the stock profile, filter the restoration fixture with `RNBASE_COMBOBOX_RESTORATION_FILTER='^(3738|3784|3840)$'`, set `RNBASE_COMBOBOX_RESTORATION_POINTER_EVENTS=false`, `RNBASE_COMBOBOX_RESTORATION_IMPERATIVE_FOCUS=false` and `RNBASE_COMBOBOX_RESTORATION_GENERIC_KEYS=false`, and pass `-PtextPopupFieldGenericKeys=false` to Gradle. The same three cases passed with all three flags enabled. The React archive SHA-256 was `0db6d060ae01e546c3b1dcbb57db5da697abe71a0b510658c628c4c7bdb7bbc3` and Utils was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Installed mouse and keyboard delivery remains unmeasured.

## Repeated requests to open the Combobox

At ComboboxRoot line 11031 the Activity focuses the closed editor, dispatches Android A and P key-down and key-up events, and clicks the editor with a primary mouse button. Typing A opens the list and notifies both the public callback and the interaction listener once. Typing P produces the native text `ap`. Clicking keeps the same list and editor with both notification counts still at one. This sequence passed in the stock and enabled configurations described above with the same archives.

Removing the store's repeated-open check produced a second public notification on P. Suppressing the interaction event for input changes left the public callback intact and missed the first interaction notification. The external replacement case at line 3784 passed with either single-member change. Use `RNBASE_COMBOBOX_RESTORATION_FILTER='^11031$'` to run the sequence.
