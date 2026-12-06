# Escape on Android hover overlays

The pinned declarations are `TooltipRoot.test.tsx:1688` and `PreviewCardRoot.test.tsx:885` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. Both are named “reports the active trigger for an Escape close.” They render an initially open overlay, then press Escape without focusing the trigger. The existing `hover-overlay-close-ownership.native.test.tsx` checks the same callback through the registered BackHandler.

The mounted exchange uses packed public components and the API 35 Activity's ordinary window input pipeline. It checks the exact original with the window focused and no focused View. It separately moves a stock mouse onto the trigger from the preceding View, then sends Tab to that same trigger. Both families report hover open and keyboard focus before Escape. The close must report `false`, `escape-key` and the exact public trigger ref once. The measured window focus must stay where it started.

Two controls exercise the same Escape sequence. If the focused trigger calls `preventDefault()`, it receives one Escape and the popup stays visible. If a different PortalHost owns the focused View, the popup stays visible.

On the baseline, neither default-open original closed in either flag mode. With stock generic key events disabled, Escape also failed from the hovered and Tab-focused trigger. Enabling generic key events delivered Escape from the focused trigger, but there was still no native target for the original no-focus case.

The host registers the current topmost Tooltip or PreviewCard layer only when it owns that layer's portal. The Android fallback preserves inner keyboard handling and forwards one Escape on release from the real focused View or, when no View has focus, the owning host. The same consumer veto path applies. With generic key capture enabled, a focused trigger keeps its existing stock key-down and key-up delivery. A layer registration ID prevents a delayed event from dismissing a replacement layer.

This exchange covers Android API 35 native input and public React Fabric state. Installed transport, iOS hardware Escape, and the no-focus listener on Android versions below API 28 are outside the measured scope. The separate focus-return-after-window-blur originals are not part of this exchange.

## Results

| Packed React archive                                                                     | Stock keyboard defaults | Generic key events enabled |
| ---------------------------------------------------------------------------------------- | ----------------------: | -------------------------: |
| Baseline `41a9e085` (`468f3f80e57feadb050490db728f7d455f7a4c4fc7a36e964f959ed3235872f3`) |                  2 of 8 |                     6 of 8 |
| Candidate (`fd5f6c85ac0503553c6cf4c85eace68d60cf6e8cae9c76dca8d2530f244fa434`)           |                  8 of 8 |                     8 of 8 |

The stock baseline passes the separate-host controls. It never delivers Escape to the focused trigger, so it also fails the veto controls' delivery assertion. The opt-in baseline fails only the two no-focused-View originals. Both candidate runs preserve the consumer veto and separate-host controls. The focused renderer also passes 275 tests across 20 suites. Both archives use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

## Escape followed by delayed hover

The shared popup helper at lines 314 and 346 retains the initially open host using `preventUnmountOnClose()`. For both Tooltip and PreviewCard, the API 35 Window delivered Escape on release with no focused View, then delivered mouse entry to the trigger. The closed popup kept its original Fabric tag. Calling `actionsRef.close()` at 99 ms suppressed reopening through 200 ms. Without that call, the same popup opened at 100 ms and reported exactly one `trigger-hover` request from its trigger. The public `open` state drove the host's opacity across the sequence. The upstream `data-open` assertion remains browser-specific. [Shared hover declarations](../android-drawer-text-selection/popup-hover-delay.md)

The packed production code from `4e4e0204` passed all 12 cases with stock keyboard flags and all 12 with generic keys enabled. Both runs enabled RN pointer dispatch and used the same React archive (`b135c9cd9fad03b8629feb9b98a41f8a1473798a1c9472011985f252d50045e5`) and Utils archive (`0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`).

Removing the native hover hook’s `droppedClose` subscription from the packed module made both cancellation cases reopen at the deadline. The other ten stock cases passed with that fault.

## Reproduce

Pack and extract matching public React and Utils tarballs using the [packed setup](../composite-form-space.md#reproduce-with-isolated-package-archives) and the [API 35 dependency paths](README.md). Start the renderer and Gradle against the same fresh exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_HOVER_POPUP_ESCAPE_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$packed" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='hover-popup-escape-window\.native\.test'
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchHoverPopupEscapeInTheActivity' \
  -PhoverPopupEscapeExchange="$exchange" -PpopupFocusDefaultFlags=true \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

Use `-PpopupFocusDefaultFlags=false` and a fresh exchange directory for the opt-in flags.
