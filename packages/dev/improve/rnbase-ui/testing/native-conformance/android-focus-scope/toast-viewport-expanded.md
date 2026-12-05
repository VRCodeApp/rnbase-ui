# Toast viewport expansion across keyboard, mouse, and touch

The Base UI pin is `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Line 641 clicks Add, sends F6 and one Tab, then checks that mouse enter and leave keep the viewport expanded. The first Tab reaches the toast root. Two more Tabs exercise focus on Close and Action as supplemental controls. The held-swipe declaration starts at line 665, with its setup at 666. [Pinned ToastViewport tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/toast/viewport/ToastViewport.test.tsx#L641-L720)

The packed public Toast and Button parts commit through ReactFabric. The API 35 Robolectric Activity mounts the stock RN 0.88.1 host managers and sends key and pointer phases through Android's ViewRoot. The viewport's public style callback exposes `expanded`, and the root's callback exposes `swiping`. The window, decor, and React root agree on focus. Window focus, native identity, hit tag, events, and public state are recorded at each exchange.

| Stock line 641 checkpoint                                   |        Focused tag | Expanded |
| ----------------------------------------------------------- | -----------------: | -------- |
| Add mouse down and up, on hit tag 20                        |               none | false    |
| F6 down and up before the native command                    |               none | false    |
| F6 command and focus notification                           |        8, viewport | true     |
| First Tab down and up before the command                    |        8, viewport | true     |
| Tab command, then mouse enter and leave over the toast body |     48, toast root | true     |
| Second Tab down and up                                      |          40, Close | true     |
| Third Tab down and up, then mouse enter and leave           |         46, Action | true     |
| Outside native focus and resulting Action blur              | 14, outside button | false    |

The separate no-focus mouse control expands on hover and collapses on leave. These results hold with generic key events off and on, with imperative View focus and imperative events off in both runs.

## Held swipe and release

The Activity sends a touch down and a 20-point vertical move. The viewport expands and the toast enters its swiping state. A distinct mouse stream enters and leaves during the held swipe. The recorded mouse leave leaves both states active. Finger release then ends the swipe, leaves the toast mounted without a close request, and collapses the viewport. The mouse enters after the touch move so Android's pointer dispatcher records its subsequent leave in the mixed stream.

In the supplemental case the mouse stays over the toast while the same short swipe ends. The base archive receives `topTouchEnd` and a `topPointerLeave` with `pointerType: "touch"`. The viewport collapses even though no mouse leave occurred. The repaired handler excludes touch pointer-leave from mouse and pen hover state. The same touch release ends swiping and preserves expansion. A later mouse leave collapses the viewport.

## Archives and controls

All runs use Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

| React archive   | SHA-256                                                            | Result in each key mode                                                     |
| --------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Base `3baf52c3` | `e73e378891f42f2227e4e127ee6780814d1741f5a044668c9a9645398b57d371` | Three cases pass. Touch release incorrectly collapses the hovered viewport. |
| Repaired        | `8e8e1708179c2a78e9bf34e8562699dc6b9b6ee6c7a63a41c86949b6189f1a48` | All four cases pass.                                                        |

The one-member controls independently suppress the keyboard's focused state, clear the held touch on mouse leave, or re-enable handling of touch pointer-leave. The first collapses after the mouse leaves the keyboard-focused toast, while the Android focus tags remain correct. The second collapses during the active swipe. The third collapses only on the touch release while the mouse still hovers. Resolver logs, archive comparisons, commands, native event packets, and per-phase results are in the local verification receipt.

For replay, use the [existing archive and JVM commands](toast-focus-window.md#reproduce). Set `RNBASE_TOAST_FOCUS_FILTER='^viewport-(641|666)'` and `RNBASE_TOAST_FOCUS_STOCK_FLAGS=1` for Jest and `-PtoastFocusStockFlags=true` for Gradle. Repeat with `-PtoastFocusGenericKeys=true` in a new exchange. The renderer's existing exact title bindings remain in place as `dedicated-partial`. Browser `:focus-visible`, the literal `data-expanded` attribute, synthetic mouse events and DOM pointer capture remain separate. Installed Fabric delivery, physical input, and iOS remain outside the exchange.
