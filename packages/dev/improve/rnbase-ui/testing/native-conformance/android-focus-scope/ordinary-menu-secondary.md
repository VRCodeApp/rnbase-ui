# Ordinary Menu item mouse activation on Android

The pinned ordinary MenuItem test at line 36 delivers a primary click and expects one consumer callback. The native press tests beginning at line 62 check focus before release, and the mouse and Enter tests at line 107 verify that activation preserves focus chosen by the consumer. The ordinary trigger's click interaction only accepts a primary mouse down. The shared item handler calls a synthetic click on release only for a press that was armed by a trigger gesture. A standalone secondary press on an already open ordinary item has no such activation route. [Pinned MenuItem tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/item/MenuItem.test.tsx#L36-L144) · [Primary trigger filter](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useClick.ts#L139-L155) · [Item release handling](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menu/item/useMenuItemCommonProps.ts#L104-L148)

ContextMenu has a separate gesture. The pinned Mac test opens on a secondary press, moves to a different coordinate, and releases over an item to close the menu. The stationary release is ignored, and the non-Mac test keeps the menu open on a secondary mouseup even after movement. The native port's explicit ContextMenu tracking still owns that path. The mounted checks below add a supplemental native contract for the ordinary item. [Mac movement test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.test.tsx#L151-L183) · [Mac release test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.test.tsx#L223-L258) · [Non-Mac guard](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.non-mac.test.tsx#L39-L74)

On packed `63995472`, the stock RN window delivered `topTouchEnd` ahead of `topPointerUp` and `topClick`. The item had already fired its consumer callback and closed with `item-press` at the end of the responder event. Withholding `topClick` reproduced the activation. Withholding only `topTouchEnd` left the popup open through the remaining events. The original packet payloads, targets, responder delivery order and package hashes are retained. [Original responder trace](ordinary-menu-secondary-original-responder.json)

Android clears the button state on release. The existing Android mouse modifier module now records the nonprimary down for the relevant surface, device and time. It relates the native release to the Fabric responder payload through the surface, tag, pointer and timestamp it already records. The ordinary Menu.Item checks that ownership before dispatching a consumer press or click. Native cancellation discards the pending down. The explicit ContextMenu gesture and keyboard activation use their existing dispatch paths. [Android mouse module](../../../../../../../npm/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseMouseModifiers.java) · [Public fixture](../ordinary-menu-release-window.native.test.tsx)

## Results

The repaired archive passed all seven mounted cases in each profile. Secondary input delivered zero press or click callbacks and left the popup open with either `closeOnClick` setting. Primary mouse input, touch, and Enter each activated once. Canceling a primary press activated nothing. A fresh primary press after a canceled secondary press activated once on the same item.

The published `4a96f959` renderer failed both secondary cases in both profiles with one click each although the Java recorder correctly classified the release. The repaired run queried the same responder identity and suppressed both consumer callbacks. All five adjacent mounted ContextMenu release cases, 52 mounted choice modifier trials, and 55 packed renderer cases passed.

The published React archive SHA-256 is `4ef5b242c36e81e203de9e4cf4d78313acafa9d03d5712175b784f4c9fc56972`. The repaired React archive SHA-256 is `55f5e354176eb41f842295fa8ab3276d22ac0e6bbd905ee686581d937821aeb3`. Both used Utils SHA-256 `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`.

## Reproduce

Stage matching React and Utils archives. Run both halves using a fresh exchange directory and the cached API 35 SDK, RN 0.88.1 Android dependencies and JDK 17. This is a mounted Android window with a projected packed Fabric tree. The Java module listens to the stock dispatcher before the fixture serializes the responder event. Fabric replays the full event sequence and consults the Java classification by the original payload identity. The exchange covers a primary mouse press, a finger press, Enter, canceled primary and secondary contacts, and primary activation after cancellation on the same item. [Android setup](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
RNBASE_ORDINARY_MENU_RELEASE_EXCHANGE="$exchange" \
  SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --testPathPattern='ordinary-menu-release-window\.native\.test\.tsx$' \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ContextMenuReleaseTest.dispatchesOrdinaryMenuActivationThroughTheActivityWindow' \
  -PordinaryMenuReleaseExchange="$exchange" -PrnbaseTarball="$react_tarball" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" \
  -ProbolectricSdk="$instrumented_sdk_dir"
```

Set `RNBASE_ORDINARY_MENU_POINTER_EVENTS=1` on the Fabric command and `-PordinaryMenuPointerEvents=true` on Gradle for the pointer-enabled profile. To expose the original, stage the published `4a96f959` React and Utils for Fabric, keep the same Java recorder, and select the two secondary cases with `RNBASE_ORDINARY_MENU_RELEASE_FILTER='^secondary(-kept-open)?$'`.
