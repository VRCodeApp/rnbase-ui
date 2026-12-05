# Menu focus ownership in an Android API 35 window

This replay starts at private cumulative revision `57c9080b147d83aa9c36354deaf47ed3278d1edf` and uses the public Menu and PortalHost from matched React and Utils archives. The Fabric renderer projects committed hosts into a stock Activity under Robolectric. Pointer and keyboard input enter through the window's native input dispatch. The receipt records the window's focused View, Android class, React tag, object identity, focus changes during mount, commands and input, and emitted events. Both React Native 0.88.1 profiles enable the replay's pointer dispatch. The default profile leaves generic keys, imperative focus, and imperative events at their defaults, while the generic key profile enables all three. [Packed fixture](../menu-focus-ownership-window.native.test.tsx) · [Activity replay](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

## Pinned cases

| Source                                          | Exact window result on the baseline                                                                                                                                                                                                                                          | Result after the repair                                                                                                                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MenuPopup 248, autofocus on Rename              | Open Other and dismiss with Escape, then open Actions and release a primary click on Rename. The close completion hides Actions and mounts Name. Stock ReactEditText autofocus happens during attachment before commands. The same editor retains focus after popup unmount. | Same result in both profiles.                                                                                                                                                                             |
| MenuRoot 114, controlled root ignores Shift+Tab | The item owns opening focus. Shift+Tab emits one focus-out request and the expanded trigger gains focus. The initial popup ownership assertion fails.                                                                                                                        | The popup owns initial focus. Shift+Tab emits one uncanceled request, the trigger owns focus while still expanded, ArrowDown focuses Item, and Escape closes the menu and restores the same trigger View. |
| MenuRoot 163, root cancels Shift+Tab            | The item owns opening focus. Shift+Tab emits one canceled focus-out and leaves the same item focused. The initial and retained popup ownership assertions fail.                                                                                                              | The popup owns initial focus and retains that same View after one canceled close through key release. The trigger stays expanded.                                                                         |

[MenuPopup 248](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/popup/MenuPopup.test.tsx#L248-L310) · [MenuRoot 114 and 163](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L114-L193)

The renderer counterparts manually establish the popup owner or call the editor's focus method. The Activity replay starts both Menus with public defaults and uses a stock editor with `autoFocus` as its only focus request. The no-autofocus control mounts the same Name editor through the same callback and keeps it unfocused. In the modifier control, Ctrl+Shift+Tab with a canceled release leaves the popup focused and expanded without a Menu Tab event. The next plain Shift+Tab closes it. The accepted backward control handles the event on down even if the subsequent release is canceled. In the ordinary enabled forward control, Tab moves from the item to the next stock editor with one focus-out callback.

The packed baseline eagerly requests the initial item during standalone default opening and during the held mouse path used by a controlled nonmodal trigger. The repair lets the existing popup focus path run before item navigation in those cases. Ordinary item navigation, the native Tab event handler and the secondary ContextMenu key path use their existing routing. Three renderer controls explicitly focus the item before testing inside and outside focus transfers.

The three exact source mappings retain their ordinary renderer fixtures and now identify the mounted Android evidence. The local `final/exact-title-mapping.json` compares each mapping against its passing ordinary result and the identical title in both mounted profiles. Installed Fabric input and mounting are outside this replay.

## Archive identity

| Package     | Baseline SHA-256                                                   | Repair SHA-256                                                     |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| React 0.1.0 | `b3f61df79d82fb0935fbfc2e2692d5ae2a390984c6bc5cc7986f3ca3cff310c7` | `bc5aeee83c7de556e68c4eee57fb1bbd1dffa9923a866e8b79c12b873a71015d` |
| Utils 0.1.0 | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The raw local receipts are under `~/Library/Caches/rnbase-ui/menu-focus-57c9080b.dP6PNBSm`. The baseline key profiles are `menu-focus-default-original` and `menu-focus-generic-original`. The repair profiles are `final/menu-focus-default` and `final/menu-focus-generic`. Each has resolver evidence, raw send and receive packets, a Jest result, Java output, and a summary per scene.

| View checked for identity                        | React tag | Default profile object identity | Generic key profile object identity |
| ------------------------------------------------ | --------- | ------------------------------- | ----------------------------------- |
| Name at attachment and after close               | 82        | 998657349                       | 1315636439                          |
| Trigger after ignored Shift+Tab and after Escape | 170       | 1430829614                      | 1635326479                          |
| Popup before and after canceled Shift+Tab        | 222       | 860605511                       | 2023377306                          |

The unpacked React archives differ only in the generated MenuRoot native source and runtime module. The Utils archives and the React Android host sources match.

## Adjacent checks

| Final archive check                                       | Result                                      |
| --------------------------------------------------------- | ------------------------------------------- |
| Exact cases and focus controls                            | 7 of 7 in each key profile                  |
| ContextMenu Tab, including pinned lines 286 and 315       | 12 of 12 in each key profile                |
| ContextMenu secondary release                             | 5 of 5                                      |
| Ordinary Menu release and item selection                  | 7 of 7 in each pointer profile              |
| Menu forward Tab                                          | 8 of 8 in each key profile                  |
| Menu keyboard opening and Enter selection                 | 8 of 8 with contained and detached triggers |
| Targeted ordinary and generated Menu and Menubar fixtures | 397 of 397 across 16 suites                 |
| Broader Menu, Menubar, and ContextMenu renderer sweep     | 1363 of 1363 across 85 suites               |

The baseline broad sweep passed 1359 assertions and timed out on four Menubar assertions. All four passed in the final targeted and broad runs. The TypeScript fixture check and repository tests passed. The repository check reported 53 warnings and zero errors.

## Reproduce

Use a fresh exchange directory for each profile. Stage the matching public archive pair, set `stock=true` for default React Native flags and `stock=false` for the generic key profile, and run the Jest and Gradle commands concurrently. [Archive resolver](../README.md#native-useclick-phases) · [Android dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchMenuFocusOwnershipInTheActivity' \
  -PmenuFocusOwnershipExchange="$exchange" -PpopupFocusDefaultFlags="$stock" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$androidJar" \
  -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_MENU_FOCUS_OWNERSHIP_EXCHANGE="$exchange" RNBASE_MENU_FOCUS_STOCK_FLAGS="$stock" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='menu-focus-ownership-window[.]native[.]test'
```
