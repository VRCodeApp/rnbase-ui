# Menu focus ownership in an Android API 35 window

This replay starts at private cumulative revision `57c9080b147d83aa9c36354deaf47ed3278d1edf` and uses the public Menu and PortalHost from matched React and Utils archives. The Fabric renderer projects committed hosts into a stock Activity under Robolectric. Pointer and keyboard input enter through the window's native input dispatch. The receipt records the window's focused View, Android class, React tag, object identity, focus changes during mount, commands and input, and emitted events. Both React Native 0.88.1 profiles enable the replay's pointer dispatch. The default profile leaves generic keys, imperative focus, and imperative events at their defaults, while the generic key profile enables all three. [Packed fixture](../menu-focus-ownership-window.native.test.tsx) · [Activity replay](src/test/java/com/rnbaseui/keyboard/PopupFinalFocusTest.java)

## Arrow keys from custom popup content

The API 35 Window replays the three pinned MenuPopup cases against the public React and Utils packages. Each arrow enters through Android key dispatch. The checks record the focused View's identity and the key received by the custom Pressable.

| Upstream line | Focus and highlight sequence                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 106           | A mouse click opens the Menu. ArrowDown moves One to Two. After the custom button takes focus, ArrowDown returns to the original One View. |
| 136           | Enter opens with One highlighted. Focusing the Profile link preserves that highlight. Successive ArrowDown presses focus One and Two.      |
| 168           | ArrowUp opens with Three highlighted. Focusing Profile preserves that highlight. Successive ArrowUp presses focus Three and Two.           |

With stock key flags on the parent, Android's geometric focus search happened to reach One for ArrowDown. The custom control received no arrow event, and ArrowUp missed Three. The Menu now registers its navigation axis on the popup and on an explicit list. A custom control receives the key on its own host and can stop propagation to keep focus. Horizontal navigation and a control placed alongside an explicit list have separate checks.

On the repaired archives, all 20 Menu focus scenarios passed in each key profile. The generic profile uses the public host refs to put focus on the trigger, item, and custom content. With RN imperative View focus disabled, the stock profile uses an Android focus request for those setup steps. The six focused scenarios also passed with pointer dispatch disabled. Restoring only the parent’s packaged Menu registration removed the stock arrow event in all six scenarios. The two link cases retain the browser hyperlink and literal HTML highlight assertions. Installed-device input delivery is outside this Window replay.

To run these six cases, apply `RNBASE_MENU_FOCUS_OWNERSHIP_FILTER='^boundary-'` to the reproduction below. The matched archive SHA-256 digests are `b135c9cd9fad03b8629feb9b98a41f8a1473798a1c9472011985f252d50045e5` for React and `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` for Utils.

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

## Hiding a Menu trigger while a Dialog stays open

MenuPopup line 200 clicks Create, Template and Blank. The last click hides the Template step and closes its Menu. The Menu item detached and the original Dialog stayed visible. The Window had no focused View after the close in either arrangement. In the live-region variant, the stock parent of Create reported Android's polite live-region mode before and after opening. While the modal was open, that View had an ancestor marked `IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS`. The focus assertion passes, but the live-region exposure described in the original is still partial. [Pinned declarations](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/popup/MenuPopup.test.tsx#L200-L310)

Line 248 starts by opening Other and dismissing it with Escape. Clicking Rename in Actions then hides Actions and mounts the Name editor on close completion. Name took focus during attachment and kept it. Omitting autofocus left Name unfocused. Both source sequences passed with generic keys and pointer dispatch switched on and off independently. A single Android manager change that redirected a hidden focus target to the first visible clickable View moved focus to Create in both line 200 arrangements and to Other in the Rename case.

Use `RNBASE_MENU_FOCUS_OWNERSHIP_FILTER='hidden-trigger|autofocus'` to replay the four scenes. Both public archives matched `b43fffe6` byte for byte. These measurements cover mounted API 35 input focus and native View properties. TalkBack announcements and installed input delivery were outside this run.

## Backward Tab from the open standard trigger

Both variants of [MenuTrigger line 41](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/trigger/MenuTrigger.test.tsx#L41-L79) mount an ordinary Before button followed by the public Menu with Toggle, a Portal, Positioner, Popup and Item. Both React Native key profiles send primary mouse down and up to Toggle at the same measured window point. The Java receipts identify the popup, trigger and Before by committed tag and View identity.

On `8ff73df2`, the held opening scheduled item focus even after the press finished on Toggle. Item owned Window focus for both modal values. A native focus request already reached the same expanded Toggle, and stock Shift+Tab from Toggle already reached Before and closed the Menu once with `focus-out`. The repair pairs the accepted release with the popup's original mouse press. A release on the opening trigger focuses the popup and cancels its pending item focus. Drag releases, a caller's explicit initial focus and a canceled release keep their existing focus paths. The held-release veto control observes the same Item View before and after its canceled release. The adjacent accepted forward-Tab control enters Item using a real ArrowDown when the opening click focuses the popup.

The mounted trigger commits `accessibilityState.expanded` in Fabric. The Java fixture also reads React Native's native state tag and the actual `AccessibilityNodeInfo` actions. On API 35 the focused, expanded Toggle offers Collapse and the closed node offers Expand. Both exact originals and the already-qualified MenuRoot 114 and 163 run in each key profile. The single-member negative restores the pinned base `MenuPopup.native.js`: both line 41 variants again settle on Item, while the seven earlier ownership cases and the release veto remain available.

With Android pointer delivery disabled, the raw input is still a primary mouse press. React Native exposes TouchStart and TouchEnd and opens on release, without a PointerUp or pointer-backed click for the watcher. Both fallback controls settle on Item before the same trigger refocus and one Shift+Tab dismissal. This is a capability control on the current archives.

The [earlier installed record](../device/menu-tab/observations.md) is from Android API 36 and combined checkout `72b32e6`. It observed Item after opening and an Android snapshot without an explicit expanded field. The API 35 Window replay measures current accessibility actions separately from snapshot serialization. It leaves browser `aria-expanded`, browser DOM focus and installed delivery with the current React package open.

## Switching a nested Menu between two Popover triggers

The pinned PopoverRoot tests at lines 3654 and 3674 open a parent Popover with two detached Menu triggers that share a handle. Each primary mouse press and release hit its intended trigger in the stock API 35 window. The first click displayed Item 1. The second displayed Item 2 on the same parent popup. The parent received no open-change callback during either click.

| Window state   | Menu 1 accessibility action | Menu 2 accessibility action |
| -------------- | --------------------------- | --------------------------- |
| Parent open    | Expand                      | Expand                      |
| Item 1 visible | Collapse                    | Expand                      |
| Item 2 visible | Expand                      | Collapse                    |

The replay reads the React Native expanded tag and the actions from each stock View's `AccessibilityNodeInfo`. Both Views keep their identities across the switch. The ordinary renderer also checks their public accessibility state. Line 3654 retains the literal HTML attribute assertion.

For line 3674, the first Escape starts with the Menu popup focused. It closes only the Menu and returns Window focus to the same second trigger. The next Escape starts there, closes the Popover once with reason `escape-key`, and returns focus to its trigger. The native replay exercises the complete upstream sequence in both keyboard profiles. Installed Fabric key transport and assistive speech have separate evidence requirements.

Forcing the public host's expanded state to false failed line 3654 while both Escapes still worked. Making the Menu store ignore Escape failed line 3674 while the accessibility actions still followed the active trigger. A separate trial that set the trigger's earlier props to the global open value left both final accessibility states correct and passed both tests.

The source was `73edb22307f5d03412a0ec7ade04307218597497`. The React archive SHA-256 was `3fbae51152ce86fd72922f7db85e4e6e72b431b0bdbebba2698eaf494e09245a` and the Utils archive SHA-256 was `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Set `RNBASE_MENU_FOCUS_OWNERSHIP_FILTER='^nested-'` in the Jest command below to run the two originals. Omitting the filter runs all twelve cases. [Pinned Popover tests](../../../../../../../repos/com/github/mui/base-ui/packages/react/src/popover/root/PopoverRoot.test.tsx) · [Window fixture](../menu-focus-ownership-window.native.test.tsx)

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

For the responder-only comparison, filter with `RNBASE_MENU_FOCUS_OWNERSHIP_FILTER='^trigger-(modal|nonmodal)$'` and set `RNBASE_MENU_FOCUS_POINTER_EVENTS=false` in Jest and `-PmenuFocusOwnershipPointerEvents=false` in Gradle.
