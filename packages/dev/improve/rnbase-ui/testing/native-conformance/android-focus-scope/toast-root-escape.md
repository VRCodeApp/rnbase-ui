# Closing a focused Toast with Escape

The upstream test focuses and clicks Add, presses F6, Tab and Escape, and expects the toast root to disappear. The mounted Android API 35 replay follows those steps with a single public Toast and its stock button. [Pinned test at line 715](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/root/ToastRoot.test.tsx#L715-L735) · [Window fixture](../toast-focus-window.native.test.tsx)

Mouse down and up hit the same Add button. Android cleared input focus on mouse down. F6 then focused the viewport, and Tab focused the new toast. Escape reached that toast on key release. Its close callback ran once, its Fabric host disappeared and the Android window no longer contained that view. Both the default and generic-key profiles passed. The adjacent index-keyed close and portaled Escape cases passed in both profiles.

In an independent packed control, changing only the Escape comparison in `dist/native/toast/root/ToastRoot.native.js` preserved F6 and Tab traversal and delivered the same Escape to the focused toast. The toast stayed open with zero close callbacks. The active-root remount control still passed in each profile.

| Package on `8ff73df2`              | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| React                              | `a25686692a74786b58e35df12774998ea284d9f06bf32af47538a764c2f9bb03` |
| React with Escape handler disabled | `4269bfdf5258cac2375c4f6fbd9871c5fe807fb4a18b7a7925cd86b2a80f0edd` |
| Utils                              | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

Use a fresh exchange directory for each profile. Select `RNBASE_TOAST_FOCUS_FILTER='^root-(715|648|737)$'` for the positives and `'^root-(715|326)$'` for the control. The default profile uses `RNBASE_TOAST_FOCUS_STOCK_FLAGS=1`, `-PtoastFocusStockFlags=true` and `-PtoastFocusGenericKeys=false`. The generic-key run uses `0`, `false` and `true`, respectively. Each exchange saves the host identities, focus transitions and hardware packets. The measurement covers Android's JVM Window and packed React Native components. Installed hardware input and UIKit delivery remain unmeasured for this sequence. [Replay instructions](toast-focus-window.md#reproduce)
