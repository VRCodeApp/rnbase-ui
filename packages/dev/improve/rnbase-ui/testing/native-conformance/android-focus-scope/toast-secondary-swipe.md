# Android Toast secondary swipe

The pinned declaration at `ToastRoot.test.tsx:1245` is “does not start a swipe from a non-primary pointer button.” It adds one right-swipe toast, presses button 2 at (100, 100), checks that the root lacks `data-swiping`, then moves to (200, 100) and releases. The toast remains mounted. [Pinned Base UI test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L1245-L1267)

The API 35 Activity dispatches all three input phases through ViewRoot to stock React Native 0.88.1 hosts projected from the packed public Toast tree. Hit testing and the stock touch and pointer events report the same Toast root tag and object. The replay checks public `swiping` and direction, the transform committed by Fabric, the translated bounds of the mounted View, and the actual Add and `onClose` callbacks. The fixture supplies layout and applies the committed two translation values through the View setters. The JNI transport and transform helper are outside this exchange. [Packed renderer](../toast-swipe-window.native.test.tsx) · [Window fixture](src/test/java/com/rnbaseui/keyboard/ContextMenuReleaseTest.java)

## Recipient and repair

With RN pointer dispatch off, Android reports mouse source and secondary button mask 2 on down and move. The matching `topTouchStart`, `topTouchMove` and `topTouchEnd` all go to the Toast root. Their payloads lack mouse button and pointer type. The base root sees the start through its touch handler. PanResponder grants on the move, applies 100 points of translation, and closes once on touch release. With pointer dispatch on, `topPointerDown` follows `topTouchStart` and supplies browser-style button 2. The existing pointer path already rejects that contact before it can swipe.

Toast now uses the shared Android mouse-start classification at its touch handler. The native listener identifies the original start by Fabric surface, leaf target, pointer identifier and timestamp. An identified secondary compatibility touch marks Toast's provisional swipe contact ineligible, so its PanResponder cannot claim it. The existing pointer path and caller veto continue to run. The shared recorder is identical to the sibling Slider repair. The Toast-specific guard runs where Toast creates its touch contact.

Primary mouse and finger controls start and release at the same measured coordinates. Both move 100 points, keep the toast mounted while held, and close it once on release. Both are also tested as the very first independent contact after secondary release on the same toast View. A consumer vetoes the real primary pointer down in the pointer-enabled control, leaving the toast and its position unchanged.

## Archives and replay

| React archive                     | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| Original `c3cf1e15`               | `34c2c11c4446c41af58263d0566979da65205bbcdd6515a8051baf0d03c4e492` |
| Repaired                          | `613cd09dfbf4f1f3a7522d98b381129827ad2b956833ee629b99e01c9525c5c8` |
| Ignores the recorded start result | `5e15a8f7ba4db176247147b67a1c40a3ad584cfd6ccbbfd88ed05ec2bad3ef3d` |

All use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The negative changes only generated `ToastRoot.native.js`. The classifier still observes the correct down event, but Toast disregards the result. This reproduces translation and dismissal without pointer events. With pointer events on the existing pointer guard still prevents the swipe. Exact commands, package resolution and full phase packets are in the local receipt.

Use the [packed resolver](../README.md#native-useclick-phases) and [API 35 setup](README.md) with a fresh exchange directory. Point `RNBASE_TOAST_SWIPE_EXCHANGE` to it for Jest and select `toast-swipe-window.native.test.tsx`. Run `ContextMenuReleaseTest.dispatchesToastSwipeThroughTheActivityWindow` with `-PtoastSwipeExchange` set to the same directory. Repeat with `RNBASE_TOAST_SWIPE_POINTER_EVENTS=1` for Jest and `-PtoastSwipePointerEvents=true` for Gradle.

The existing renderer exact-title mapping remains `dedicated-partial`. Browser event synthesis, literal DOM attributes and pointer capture remain separate. Installed delivery, physical mouse hardware, and iOS remain unverified. The stock path requires the shared native module's start lookup in the installed host.
