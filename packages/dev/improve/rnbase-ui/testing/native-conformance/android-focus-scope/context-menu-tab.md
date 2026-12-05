# ContextMenu Tab focus in a mounted Android window

Both pinned `ContextMenuRoot` tests first tab to a button rendered by `ContextMenu.Trigger`. A secondary pointer opens one item in a portaled menu and gives the menu focus. Shift+Tab at line 286 and Tab at line 315 each dismiss the menu and return focus to the original Surface button. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.test.tsx#L286-L342)

The packed public fixture renders Surface as a stock `Pressable` between two stock `TextInput` controls. Starting on Before, ordinary window traversal visits Surface, After, Surface, Before, and Surface again. The replay then sends a secondary mouse press and an early release to the window at the measured Surface coordinates. It records native focus before and after each commit and input phase. The popup is an unstyled stock View, and the public positioner supplies its bounds. [Packed fixture](../context-menu-tab-window.native.test.tsx) · [Android window replay](src/test/java/com/rnbaseui/keyboard/ContextMenuTabTest.java)

| Replay                                                                            | Focus during Tab down                                                                                                | Focus by Tab up and after settling                                                                                                                        |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pinned secondary opening, generic keys off or on                                  | Neither popup nor Surface owns focus before Tab. Both Tab directions move to Before.                                 | Before stays focused and the popup stays mounted.                                                                                                         |
| Stock View focused directly, generic keys off                                     | Shift+Tab moves to the backdrop. Tab moves to Item.                                                                  | The same host stays focused and the popup stays mounted.                                                                                                  |
| Stock View focused directly, generic keys on                                      | The packed handler receives Tab on the popup. Android still traverses to the backdrop or Item during the down phase. | The popup unmounts with `focus-out`. Android briefly focuses Before during that commit, then the return command restores the exact Surface before key up. |
| Stock View focused directly, generic keys on, explicit `finalFocus` targets After | Same key delivery and traversal as above.                                                                            | The popup closes and After owns focus at key up and settlement. Both directions fail the Surface identity assertion.                                      |

On secondary down, the window enters touch mode and clears Surface focus. The packed menu issues a stock View `focus` command, and the window remains in touch mode with no focused View. Enabling generic key events in this path delivers key up to Before. The direct-focus probe uses the stock View's `requestFocusFromTouch` to isolate closing from that opening failure. The two exact titles remain `generated-partial`. [Archive hashes, View identities and key phases](context-menu-tab-observations.json)

The separate delayed secondary release exchange passed all five cases with matching archives. The packed renderer also passed all 46 adjacent ContextMenu tests, including the two exact-title generated cases that deliver the popup key handler directly.

## Reproduce

Stage matching React and Utils archives and use the existing Android JVM dependencies. Run Jest and Gradle in parallel with a fresh exchange directory per run. Pass `-PcontextMenuTabGenericKeys=true` for the generic-key capture run. [Packed resolver setup](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

The default Jest run checks the recorded outcomes. Set `RNBASE_CONTEXT_MENU_TAB_ASSERT_ORIGINALS=1` to require both pinned results. Set `RNBASE_CONTEXT_MENU_TAB_WRONG_FOCUS=1` with generic keys enabled to verify that the two directly focused controls fail only the Surface identity assertion.

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test --tests '*ContextMenuTabTest' \
  -PcontextMenuTabExchange="$exchange" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$androidJar" \
  -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_CONTEXT_MENU_TAB_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='context-menu-tab-window[.]native[.]test'
```
