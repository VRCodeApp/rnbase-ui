# Focus when an empty modal becomes enabled

The two pinned `FloatingFocusManager` declarations check which host owns input focus. The Android fixture mounts the private manager directly over one empty React Native `View`. It opens through a stock reference click. Line 1461 also clicks a separate button to enable the manager while the same popup stays mounted. Line 1500 uses the packed `useClick` interaction on the reference. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/focus/FloatingFocusManager.test.tsx#L1461-L1534)

| Declaration            | Stock Android API 35 focus sequence                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1461, disabled at open | The reference kept focus through opening and the first frame. Clicking Toggle enabled the manager. On the next frame one scoped command moved focus from the reference to the original popup View. |
| 1500, enabled at open  | The reference kept focus at mount. On the first frame one command moved focus to the empty popup. The popup kept focus on the next frame.                                                          |

On the parent revision the reference kept focus in both cases. Android needs a keyboard-eligible View and a focus request addressed to it. The manager gives its directly rendered empty modal View focus eligibility while enabled and sends the request through its owning PortalHost. A caller can opt out through `initialFocus` or the View's focus properties. The test also covers disabling the manager before the pending frame and leaving an empty nonmodal popup open. [Mounted replay](../private-floating-initial-focus-window.native.test.tsx)

## Reproduction

Run the private initial-focus exchange once with stock React Native flags and once with generic key and imperative focus delivery enabled. The runner records the actual focused Android tag, every package command, and the focus transitions across mount, action and command delivery. Each open case also checks the popup's identity after the following frame. The measured window runs on the API 35 JVM. Installed Fabric transport and iOS keyboard focus remain unmeasured for these declarations. [Archive setup and commands](private-floating-initial-focus.md#reproduce)

The control repacker accepts `omit-empty-modal-focus-command`, `omit-empty-modal-view-eligibility` and `focus-empty-nonmodal-view`. Run each against the repaired React archive with the matching Utils archive. The first two controls isolate command delivery and native focus eligibility. The third exposes unwanted focus movement in a nonmodal popup. [Control repacker](popup-initial-focus-control.py)

Both key profiles passed all 13 private cases. In the stock profile, removing the command broke both pinned cases and the explicitly eligible keyboard target. Removing the eligibility change broke just the two bare View cases. Broadening the change to nonmodal managers moved focus away from the reference in that control. Each fault changed one generated module. Across the seven ordinary renderer suites, all 87 tests passed and all result titles mapped exactly.

| Package used in the replay              | SHA-256                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| React on the parent `431a2e19`          | `1f7f8b95a141a5cfd88cc4777437d7fb632b1fcfbd9907e1d362a0efac6c3f90` |
| React with the empty modal focus repair | `b1c3dd2be79d8c275f62d85b7f06dff294a20c22a5368fbd0de99bfade3d658a` |
| Utils on both revisions                 | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
