# ContextMenu Tab focus in a mounted Android window

Both pinned `ContextMenuRoot` tests first tab to a button rendered by `ContextMenu.Trigger`. A secondary pointer opens one item in a portaled menu and gives the menu focus. Shift+Tab at line 286 and Tab at line 315 each dismiss the menu and return focus to the original Surface button. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.test.tsx#L286-L342)

The packed public fixture renders Surface as a stock `Pressable` between two stock `TextInput` controls. Starting on Before, ordinary window traversal visits Surface, After, Surface, Before, and Surface again. The replay then sends a secondary mouse press and an early release to the window at the measured Surface coordinates. It records native focus before and after each commit and input phase. The popup is an unstyled stock View, and the public positioner supplies its bounds. [Packed fixture](../context-menu-tab-window.native.test.tsx) · [Android window replay](src/test/java/com/rnbaseui/keyboard/ContextMenuTabTest.java)

## Verified repair

The Android window records the focused View before the secondary press enters touch mode. The public popup takes focus at the opening commit and holds it through both Tab phases. The popup receives one Tab notification with the correct Shift state. The closing commit unmounts the popup and restores the same Surface View in both key modes. Ordinary traversal after close still visits the neighboring stock editors.

The packed exchange also checks a separate editor as the original focus owner, reopening a kept-mounted popup with a new focus owner, disabled and disconnected originals, key and close vetoes, an explicit `finalFocus` target with keyboard interaction type, `finalFocus={false}`, consumer focus during close, and a nested Dialog that owns its Tab traversal. [Archive hashes, native View identities and packet phases](context-menu-tab-repair-observations.json)

The repair-removed archive fails both original assertions while opening. Removing only the Tab registration lets Shift+Tab reach the backdrop and Tab reach Item, with the popup still open. Omitting only the return command lets the popup close in both directions and leaves the preceding editor focused, failing the original Surface identity checks. Each control changes one module of the React archive and uses the same packed Utils and Android keyboard code.

The exact titles remain `generated-partial`. This exchange covers real focus and key routing in a mounted API 35 window, with packed React rendering and Android window packets exchanged by the fixture. Installed Fabric input and event delivery still need verification.

## Recorded baseline

| Replay                                                                            | Focus during Tab down                                                                                                | Focus by Tab up and after settling                                                                                                                        |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pinned secondary opening, generic keys off or on                                  | Neither popup nor Surface owns focus before Tab. Both Tab directions move to Before.                                 | Before stays focused and the popup stays mounted.                                                                                                         |
| Stock View focused directly, generic keys off                                     | Shift+Tab moves to the backdrop. Tab moves to Item.                                                                  | The same host stays focused and the popup stays mounted.                                                                                                  |
| Stock View focused directly, generic keys on                                      | The packed handler receives Tab on the popup. Android still traverses to the backdrop or Item during the down phase. | The popup unmounts with `focus-out`. Android briefly focuses Before during that commit, then the return command restores the exact Surface before key up. |
| Stock View focused directly, generic keys on, explicit `finalFocus` targets After | Same key delivery and traversal as above.                                                                            | The popup closes and After owns focus at key up and settlement. Both directions fail the Surface identity assertion.                                      |

On secondary down, the baseline window entered touch mode and cleared Surface focus. The packed menu issued a stock View `focus` command, and the window remained in touch mode with no focused View. With generic key events enabled, key up reached Before. The direct-focus probe used the stock View's `requestFocusFromTouch` to isolate closing from that opening failure. [Baseline archive hashes, View identities and key phases](context-menu-tab-observations.json)

The separate delayed secondary release exchange passed all five cases with matching archives. The packed renderer also passed all 46 adjacent ContextMenu tests, including the two exact-title generated cases that deliver the popup key handler directly.

## Reproduce

Stage matching React and Utils archives and use the existing Android JVM dependencies. Run Jest and Gradle in parallel with a fresh exchange directory per run. Pass `-PcontextMenuTabGenericKeys=true` for the generic-key capture run. [Packed resolver setup](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

The default Jest run requires both pinned results and ten focus safeguards. Set `RNBASE_CONTEXT_MENU_TAB_ORIGINALS_ONLY=1` to run the same original assertions against each control archive. The [repair receipt](context-menu-tab-repair-observations.json) records the single-module edits used to construct those archives.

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
