# Changing selection without stealing list focus

At Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, line 1398 renders `ListboxFocus` already open with active index 1 and no selection. It waits until a DOM option has focus. Clicking the reference sets selection to index 1, and the original waits for that reference to have focus. The fixture's second option is Blueberry. The tests on either side use EmojiPicker and NestedMenu, and line 1398 is the only declaration that renders ListboxFocus. [Pinned case](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useListNavigation.test.tsx#L1398-L1413) · [Pinned fixture](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/floating-ui-tests/ListboxFocus.tsx)

The ordinary native test observes the initial focus request, delivers the list interaction's reference focus callback, presses the reference and checks selected index 1 with zero new requests. That focus callback clears the ordinary fixture's active index. The pinned reference only attaches its selection click handler. The API 35 replay also leaves the reference out of the interaction bindings, so the selected index changes while active index 1 is still live. It mounts the packed private hook with four native options and the shipped popup focus and key scopes. The scope mounts before the open list so its initial layout effect can use the attached scope in both profiles. The exchange focuses the reference with the stock Android focus action and then activates that same stock View. It measures Window and decor focus, native View identity, committed indices, navigation callbacks and focus commands around the click and subsequent render frames. [Ordinary fixture](../private-list-navigation.native.test.tsx) · [Packed window fixture](../private-list-selection-window.native.test.tsx) · [Android Activity exchange](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

| Checkpoint                                          | Active index | Selected index | Stock focus in both key profiles                                                                                                   |
| --------------------------------------------------- | -----------: | -------------: | ---------------------------------------------------------------------------------------------------------------------------------- |
| Mount and settle the open list                      |            1 |           None | Blueberry after one scope command. No later request.                                                                               |
| Focus the reference before activation               |            1 |           None | Reference. No renderer focus command.                                                                                              |
| Activate the reference and settle two frames        |            1 |              1 | Same reference View. No new command, navigation or focus transition.                                                               |
| Rerender with another selected option               |            1 |              3 | Same reference View. No new command, navigation or focus transition.                                                               |
| Focus Blueberry and rerender with another selection |            1 |              0 | Same Blueberry View. No new command, navigation or focus transition during the selection change.                                   |
| Independent ArrowDown control                       |        1 → 2 |           None | Stock dispatch targets Blueberry. The hook navigates once, then the scope focuses Watermelon. No additional request after release. |

The default profile disables generic keys, imperative events and imperative focus. The opt-in profile enables all three. Both pass line 1398 and the independent hardware control. The single-member fault adds `selectedIndex` as an input to the existing active-item focus effect. In each profile the reference still owns focus at click dispatch. The next packet picks up an extra command and actually transfers Window focus to Blueberry. Only the line 1398 replay fails. The independent keyboard case passes on both mutated replays. [Control repacker](mutate-private-list-mouse.py)

Public Select and Combobox each passed six cases in each key profile. They cover navigation and veto, opening down or up with a selection, selection versus highlight, and revealing the selected row. The private list mouse suite passed nine cases with the shipped focus bridge and nine with raw stock Views. The 168 neighboring ordinary tests include the existing popup portal and tree checks. The ordinary binding stays with the original renderer test and the catalog attaches the stock Window result at scene `1398`. Browser button and animation-frame timing and installed RN event delivery remain separate. [Public selected-row checks](../popup-list-scroll-window.native.test.tsx) · [Exact bindings](../selection-private-list.cjs)

## Reproduce

Stage the packed React and Utils archives and start both commands against the same fresh exchange directory. Use `RNBASE_PRIVATE_LIST_SELECTION_STOCK_FLAGS=1` in Jest and add `-PpopupFocusDefaultFlags=true` for the default profile. Omit both for the opt-in profile. [Archive staging](../composite-form-space.md#reproduce-with-isolated-package-archives) · [API 35 setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_PRIVATE_LIST_SELECTION_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --runTestsByPath "$fixture/private-list-selection-window.native.test.tsx" \
  --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --json --outputFile "$exchange/jest.json"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchPopupInitialFocusInputInTheActivity' \
  -PpopupInitialFocusExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Use `mutate-private-list-mouse.py refocus-on-selection-change "$react_archive" "$fault_archive"` and stage the control with the same Utils archive. The pristine package is from `c3cf1e150abd734d68bf845418af3cdaf8cd1e02`. The local results at `~/Library/Caches/rnbase-ui/private-list-selection-c3cf1e15/` include the full focus sequences, per-profile flags, and archive-member comparison.

| Archive                                                     | SHA-256                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Pristine React                                              | `3138bc68b212367e4c98e67fee4fd10da589b892435fd248a0eff2c2038381eb` |
| Utils in every stage                                        | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React with selection in the active-item effect dependencies | `ebdab293d90bfe693e7b21a0ff4ae1c2112a9a8bfd8c1a97f1af08a7590f059f` |
