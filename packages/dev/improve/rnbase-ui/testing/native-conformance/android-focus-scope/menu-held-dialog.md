# Held Menu release to a hosted Dialog on Android

At Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`, MenuRoot line 3423 is named `keeps the dialog open after a press-drag-release activation`. The original uses Blink CDP input to hold primary mouse down on the trigger, wait 200 ms, and drag and release over the item in a kept-mounted portal. It checks that the menu closes, the controlled Dialog opens, the document capture listener sees a trusted click, and the Dialog stays open with zero `outside-press` requests. The pinned test requires a connected item for Blink's common-ancestor click synthesis. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/root/MenuRoot.test.tsx#L3422-L3551)

The mounted API 35 replay uses stock RN 0.88.1 pointer and touch dispatchers with packed public Menu, Dialog and PortalHost. The Window receives one primary `SOURCE_MOUSE` down, held move and up at the centers of the committed trigger and item frames. The opening down hits `(136,105)` and the release hits `(136,144)`. Both clocks advance 200 ms. The positioner, trigger and popup bounds come from the same committed tree, projected with stock View managers. [Mounted input](src/test/java/com/rnbaseui/keyboard/PopupListOutsideMouseTest.java) · [Packed public fixture](../menu-held-dialog-window.native.test.tsx)

| Event emitted by the Android Window       |   Tag in the retained case | Repaired result                                                                                                                                                                                                                                                           |
| ----------------------------------------- | -------------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compatibility `topTouchEnd`               |        6, original trigger | Keeps the Menu open and leaves the opening contact available to the item.                                                                                                                                                                                                 |
| `topPointerUp`                            |                   22, item | Activates the item once, closes Menu with `item-press`, and opens the Dialog. The item callback and close details share the release payload.                                                                                                                              |
| Pointer-backed `topClick`                 | 12, actual common ancestor | The Window produced this click with the same pointer ID and release timestamp. The exchange mounts the Dialog before delivering the already captured click to Fabric. The retained item is attached but hidden and the Dialog is shown. No outside-close request follows. |
| New independent contact at the same point |        50, Dialog backdrop | Both phases hit the mounted backdrop with a new `downTime`. The Dialog closes once with `outside-press`, carrying this contact's original `topTouchEnd` payload.                                                                                                          |

The baseline closed Menu with `trigger-press` during the compatibility `topTouchEnd`. Its subsequent pointer-up still reached the original measured item but could no longer activate it. The fix associates the trigger's stock touch start with the accepted mouse down using pointer identity, timestamp and initial coordinates. A matching compatibility responder release is ignored. A later independent finger contact at the same trigger coordinates opens Menu after the Dialog has closed. Menu also stays open at 199 ms and an ordinary held Menu item activates once at 200 ms.

The unmount control shows the Android dispatcher already emitted its common-ancestor click at release. Fabric can unmount the item before the queued click arrives. The native result covers that stock compatibility ordering. Blink's literal trusted document click, DOM connection and delivery by an installed mobile app remain outside this audit.

Restoring the old compatibility-responder handling reproduced the four baseline failures. Removing the delay failed only the 199 ms case. Assigning the trailing click to the newly active overlay closed the Dialog in both opening variants and closed the still-open early Menu. The four repaired cases, 48 mounted neighboring cases and 57 packed renderer tests passed. The neighbors include ordinary and secondary mouse activation, ContextMenu timing and routing under both policies, Dialog focus and outside presses. [Exact packets, native tags, timeline and hashes](menu-held-dialog-observations.json)

The base React archive has SHA-256 `25cd2c6642f7d4dba08d80b7db9a42a47b05739eceb2d295566c72e8c78c6145`. The repaired React archive is `4ac421e43b5e05a13f92c48f2751686c1ef28472657c29a16d6a42fb6c35a09e`. All stages use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. Bundled changes are limited to the native Menu open-method implementation, its shipped source, and its private declaration. Each control changes one emitted native module.

## Reproduce

Build and stage matching React and Utils archives using the packed resolver. Run both halves with a fresh exchange directory. [Packed resolver](../README.md#native-useclick-phases) · [API 35 dependencies](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_MENU_HELD_DIALOG_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$packed" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='menu-held-dialog-window[.]native[.]test' --json --outputFile="$exchange/jest.json"
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupListOutsideMouseTest.dispatchesCoordinateMouseClicksThroughTheActivity' \
  -PpopupOutsideMouseExchange="$exchange" -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$instrumentedSdkDir"
```

The control packer takes `no-responder-match`, `early-release` or `late-owner`, the repaired React archive and a fresh output path. Pair each with the same Utils archive. The receipt verifier lists the expected lane names and checks the pinned source, archives, real hit paths and before-and-after state. [Control packer](mutate-menu-held-dialog.py) · [Receipt verifier](verify-menu-held-dialog.py)
