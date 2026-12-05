# Android focus when the Toast manager closes every toast

The two ToastViewport tests call the same public `manager.close()`. One starts with focus inside a toast. The other keeps focus on Add while two toasts are created and closed. The API 35 window records each global focus change, the Android view identity, the click events from the stock button, and the removal of the toast views. [Pinned cases at lines 1705 and 1780](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L1705-L1804) · [Mounted fixture](../toast-focus-window.native.test.tsx)

| Starting position               | Observed result with default and generic keys                                                                                                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inside the toast, line 1705     | Add received focus and one framework click. F6 moved focus to the viewport and Tab moved it to the toast. Closing the stack removed the toast, called its close callback once and restored the original Add view. The native Tab takes the place of the manually focused DOM guard in the pinned test. |
| Outside the viewport, line 1780 | Two framework clicks on Add created two distinct, visible toasts. Closing the stack removed both views and called each close callback once. Add kept the same view identity and input focus throughout. The global focus listener recorded zero transitions after the initial focus on Add.            |

Each Android control changes one packed Java member, `RnbaseToastKeyboard.java`. Recording the previous focusable sibling as the F6 origin sent focus to that sibling on close and failed only line 1705. Traversing backward when the last active viewport became empty without a keyboard visit moved focus off Add and failed only line 1780. Both controls gave the same result in both key profiles.

Suppressing only the JavaScript pre-close restore command still returned focus to Add on this fixture. The native manager also restores focus when the active viewport becomes empty. Requesting focus on the inactive viewport in JavaScript likewise left the outside Add button focused. Neither change reproduced the focus failures above.

| Package                                | SHA-256                                                            |
| -------------------------------------- | ------------------------------------------------------------------ |
| React on `8ff73df2`                    | `a25686692a74786b58e35df12774998ea284d9f06bf32af47538a764c2f9bb03` |
| Utils                                  | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
| React with displaced F6 origin         | `bf5f46de20a6db34e756818fcbcd547282f910862ad421f53dcdbc1ecd9b8eca` |
| React with external traversal on close | `f585312e88c1e46237d7a880f403acbff419f605164044e0eacce8b0004d79ef` |

Use `RNBASE_TOAST_FOCUS_FILTER='^viewport-(1705|1780|1813)$'` for the two cases and the neighboring replacement-toast control. Run the two fault archives with `'^viewport-(1705|1780)$'`. Each archive uses its own compiled Java member and the same Utils package. The results cover the stock API 35 JVM window and packed components. Installed Fabric and UIKit input for these sequences remain unmeasured. [Profile settings](toast-root-escape.md) · [Window exchange commands](toast-focus-window.md#reproduce)
