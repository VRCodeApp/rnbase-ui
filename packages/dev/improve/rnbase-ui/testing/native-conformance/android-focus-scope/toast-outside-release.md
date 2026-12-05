# Android Toast swipes outside the window

The pinned ToastRoot test moves a primary contact 5,300 points left, releases it on the document, and starts a new 50-point right swipe that dismisses the same toast. The second test moves a primary contact 100 points right and cancels it. The Android fixture invokes the public Add button, dispatches each motion through an API 35 Activity window and reads the tag, native translation and public state of the mounted Toast. Each run uses the stock React Native 0.88.1 event dispatchers. [Far release at line 1555](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L1555) · [Cancellation at line 1588](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L1588) · [Window fixture](../toast-swipe-window.native.test.tsx)

| Case                                | Observation with default flags and with pointer dispatch enabled                                                                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opposite-direction release          | Android hit testing finds no view at the far point. The toast translates approximately −72.80 points horizontally. Releasing resets both axes on the same host. The next 50-point right swipe calls `onClose` once and removes it. |
| In-window cancellation              | The root translates 100 points right. After Android sends `ACTION_CANCEL`, the same host returns to zero translation and stays open.                                                                                               |
| Rightward release beyond the window | The root follows the 5,300-point displacement and closes exactly once.                                                                                                                                                             |
| Cancellation beyond the window      | The root follows the same displacement, then clears the swipe direction and returns to zero translation without closing.                                                                                                           |

With pointer dispatch enabled, the parent receives a pointer down at the toast, then only the compatibility touch move and end at the original tag once the contact leaves the window. The next down reports `button = -1` with the primary-only `buttons = 1` mask. On the parent that second gesture leaves the toast open. The repaired component matches the outside touch to the pointer's identifier and starting target, uses its coordinates to track movement and ends or cancels the held swipe. An Android down with the primary-only mask can then start the next swipe. The default responder route already handled the original far release.

## Reproduction

Run the [packed Toast swipe exchange](toast-secondary-swipe.md) with `RNBASE_TOAST_SWIPE_FILTER='far-release|window-cancel|outside-'` and a fresh directory for each profile. Set `RNBASE_TOAST_SWIPE_POINTER_EVENTS=1` for the renderer and Gradle's `-PtoastSwipePointerEvents=true` for the pointer-enabled replay. Each summary records input source, button mask, original down time, hit tags, dispatched event targets, host identity, translation and close callbacks. Browser document listeners, CSS serialization, physical mouse delivery and installed Fabric transport remain outside these runs.

| Archive                    | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| Parent React at `4cef5929` | `6aba887059978e2da406458813960877acba08f8d6f2fdbeb61fe94809ea7586` |
| Repaired React             | `b84d0500173c73825c280db13191dd149850fd743822b77c953748ed27109e1e` |
| Utils for both             | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The matched packages passed all nine default-profile cases and all ten pointer-enabled cases, including primary, secondary, finger and caller-veto controls. All 453 neighboring packed Toast and swipe-dismiss tests passed across 35 suites. The two upstream titles retain their ordinary renderer bindings and have individual mounted Android evidence.

Each fault changes only `dist/native/toast/root/useToastSwipe.native.js` in the packed React archive. With pointer dispatch enabled, dropping outside movement prevented the far-left trace and both far-right traces from tracking the gesture. Dropping the outside release left the far-left translation on screen and prevented the far-right swipe from dismissing. Rejecting the next primary down with `button = -1` broke only the fresh rightward swipe in the original far-release sequence. The in-window cancellation passed for all three faults.
