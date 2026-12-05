# Dialog controlled exit

Base UI pins `<Dialog.Root /> › when using $name › waits for the exit transition to finish before unmounting` at `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, `DialogRoot.test.tsx:803`. Each of the contained, detached, and multiple detached trigger arrangements starts with `open=true`, `modal=false`, and `Portal keepMounted`. The parent renders `open=false` independently. The browser sees a dialog immediately after that update, then loses it from the role query and receives one `transitionend` after the 200 ms CSS opacity transition. [Pinned test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/dialog/root/DialogRoot.test.tsx#L803-L838)

The native replay uses the packed public `Dialog` and `PortalHost`, the same trigger arrangements, and the real React Native 0.88.1 Fabric renderer. The popup's public `render` slot forwards the host and registers a `getAnimations()` method on its ref before entry. The method advertises the finished promise of a stock `Animated.timing` running on the JS driver. Its ending animation starts on the independent close prop, and its promise resolves or rejects from the corresponding Animated completion. This is an explicit custom-host integration. The previous action-driven fixture still covers `preventUnmountOnClose()` and explicit release. [Controlled exit fixture](dialog-controlled-exit.native.test.tsx) [Action-driven fixture](dialog-exit-backdrop.native.test.tsx)

## Measured timeline

| Time from `open=false` | Committed popup in all three arrangements                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Immediately            | Connected and shown, same ref and Fabric tag, opacity `1`                                                                                                                   |
| 80 ms                  | Still shown, opacity `0.654183`, discovered exit pending                                                                                                                    |
| 199 ms                 | Still shown, opacity `0.0000934`, zero close completions                                                                                                                    |
| 247 ms sample          | Hidden with opacity `0`, still connected with the same ref and tag because `keepMounted` is set. One successful Animated finish precedes one `onOpenChangeComplete(false)`. |

Each independent prop change issues zero `onOpenChange` requests. With the same Animated view and no advertised method, all three controls hide the connected host and complete the close during the prop update. Reopening after 80 ms cancels the exit, restores opacity `1` on the same host and suppresses the old close completion. A subsequent independent close finishes once. An explicit `actionsRef.unmount()` during an advertised exit reports the close before returning and cancels the running animation without a second close notification.

The baseline (`b736253b9c7d9e0a3743aa316020327126541c30`) throws from `useAnimationsFinished` as soon as it sees a registered host during entry. Fabric's host has `getRootNode()` and lacks HTML `hasAttribute()`. The native patch takes the existing next-frame discovery path when that method is absent. It preserves the animation queue and the inline paths. The packaged web implementation is byte-identical to the baseline. Removing the guard only from the packaged native JavaScript member reproduces all seven registered failures, while all three unregistered cases still pass.

## Evidence

| Archive                                   | SHA-256                                                            |
| ----------------------------------------- | ------------------------------------------------------------------ |
| Baseline React                            | `642098dd8ad7ec337490986bd84d9b4d15e120a6688639a0c1884dcdd5969788` |
| Fixed React                               | `594806359a9521826cc878dcde29781222f933247960e3f00ccc998a893b5ee1` |
| Fixed React with the native guard removed | `9658310f53fd821d35877ef296cb76c7b4a158c8653a3620211be45e54188434` |
| Shared Utils                              | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |

The rebuilt pair passes 10 focused and 86 adjacent renderer cases, including discovered completion ordering at `useAnimationsFinished.test.tsx:327`. The adjacent stock Android API 35 window and Fabric exchange passes 64 lifecycle cases, including all 28 exact lifecycle bindings. The workspace and packed fixture compiler each check 445 fixtures. Strict public native types pass in both NodeNext and bundler resolution modes.

Use the [packed resolver](README.md#native-useclick-phases) with `dialog-controlled-exit.native.test.tsx`. Set `RNBASE_DIALOG_CONTROLLED_EXIT_REPORT` to an existing directory to save the checkpoints. The fresh archives, case traces, and exact binding audit are under `~/Library/Caches/rnbase-ui/dialog-controlled-exit-b736253b.JKzXE7US`.

Line 803 remains `dedicated-partial`. The native observations are committed Fabric visibility props, opacity, and host identity. Browser CSS discovery, `data-open`, the literal role query and `transitionend`, installed painting, and the native animation driver remain outside the measured scope.
