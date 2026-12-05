# ContextMenu secondary dispatch in a mounted Android 35 window

The pinned `ContextMenuRoot.test.tsx` at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` uses a macOS platform policy for all five declarations. Each manually sends a DOM `contextmenu` to open, then sends `mouseup` to its chosen target. Lines 101 and 223 send `pointermove` to `document.body`. The neighboring non-Mac declaration expects a moved secondary release over the item to leave the popup open. [Pinned originals](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.test.tsx#L41-L258) · [Non-Mac original](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/root/ContextMenuRoot.non-mac.test.tsx#L39-L74)

The packed public ContextMenu and PortalHost commit to the RN 0.88.1 Fabric JS renderer. The existing Robolectric API 35 Activity mounts the projection with stock React Android View managers and uses the committed styles plus measured layout to place the hosts. `ViewRootImpl` dispatches one `SOURCE_MOUSE` stream per contact, including compatibility touch and click events. RN's stock pointer dispatcher supplies the addressed tag and payload. The fixture checks the actual Android ancestor path, coordinates, timing and callbacks. The second policy run changes only `platform.os.mac` in the packed Utils module at runtime. Android still performs native hit testing and window dispatch in both runs. [Fabric fixture](../context-menu-pointer-window.native.test.tsx) · [Android exchange](src/test/java/com/rnbaseui/keyboard/ContextMenuReleaseTest.java)

| Original line and exact title                                                             | Window result under the pinned macOS policy                                                                                      |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 41 `closes nested submenus when releasing the context menu pointer over an item`          | Moving through More options and releasing on Deep action reaches the separate submenu host. Both popups close with `item-press`. |
| 101 `does not activate a submenu trigger when releasing the context menu pointer over it` | Release reaches the submenu trigger directly. The root stays open and the submenu sends no callback.                             |
| 151 `ignores mouseup directly under the cursor when the context menu spawns there`        | The item takes the hit at the original point `(112, 82)`. The popup begins at `(112, 77)` and stays open.                        |
| 187 `ignores mouseup directly under the cursor when alignOffset is negative`              | The item takes the hit at `(118, 88)`. The popup begins at `(113, 83)` and stays open.                                           |
| 223 `allows mouseup after leaving the initial cursor point`                               | The down at `(120, 90)` and up at `(124, 94)` hit the trigger and item respectively. The item fires once and the root closes.    |

The ordinary Android policy passes all 12 cases with and without the repair. With that policy the moved release reaches the same measured item or descendant and leaves the menu open. No Android policy change was needed. The five upstream mappings remain partial because browser `contextmenu`, document propagation, macOS OS release routing and DOM synthetic click dispatch are separate from the measured exchange. An installed Fabric app was outside this run.

The baseline macOS-policy run exposed two defects. The rebased item event lost Fabric's prototype `nativeEvent` getter. Moved releases on the root item, nested item and item child threw before consumer activation. Explicitly copying that value preserves the identical payload seen by the item pointer handler, click handler and close callbacks. With only that change, an early release to bare popup content or the backdrop still left the initial secondary contact eligible. A later contact beginning over bare popup content reused the pointer ID with a new `downTime` and incorrectly activated the item on release. The release watcher now records the captured release event for the opening contact and accepts that event only. The canceled-contact comparator preserves the popup during the same follow-up. [Both controls, archive hashes and recorded phases](context-menu-pointer-observations.json)

The opaque View control distinguishes the physical hit target from the item receiving the bubbled pointer event and consumer callback. The one-point diagonal and return-to-start controls keep the popup open. The same outside coordinates hit the modal backdrop at 499 and 500 ms. The first stays open with zero item calls and the second closes with `cancel-open`.

The final pack passed all 24 new mounted cases, 43 mounted neighbor cases and 75 packed renderer cases. The neighbors include five delayed-release cases, all seven ordinary Menu.Item cases in each pointer profile, and all 12 ContextMenu Tab and final-focus cases in each key profile. The payload rollback failed only lines 41 and 223 and the opaque child control. The capture rollback failed only the two follow-up contacts. [Delayed release](context-menu-release.md) · [Ordinary Menu suppression](ordinary-menu-secondary.md) · [Tab and final focus](context-menu-tab.md)

The base React archive SHA-256 is `8bb3b51c3fb25cec46df7728f3feb664d36d097da1e783f27d30c001da34dbd7`. The repaired React archive is `942cee1efe73a38ae0968feaedf2eae6bb3da51c99ff4fd0d17deda6981894d1`. Both archives and both controls use Utils `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0`. The archive diff changes only the two native runtime modules and their shipped source entries, plus the private ContextMenu trigger declaration. The browser runtime, public declarations and Android Java sources compare byte for byte.

## Reproduce

Pack the React and Utils packages after `vp run build:rn`, then extract them under `$packed/node_modules/@rnbase-ui`. Use a fresh `$exchange` per run and start both halves concurrently. [Packed resolver setup](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/fabric.ndjson" RNBASE_CONTEXT_MENU_POINTER_EXCHANGE="$exchange" \
  node "$fixture/__run.cjs" --runInBand --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='context-menu-pointer-window[.]native[.]test' --json --outputFile="$exchange/results.json"
```

```sh
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ContextMenuReleaseTest.dispatchesSecondaryMouseThroughTheActivityWindow' \
  -PcontextMenuReleaseExchange="$exchange" -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$instrumentedSdkDir"
```

Set `RNBASE_CONTEXT_MENU_MAC_POLICY=1` for the pinned-policy Fabric run. Use the second-stage archive with only the rebased payload fix to isolate the stale-contact regression. Use the payload rollback script to restore the baseline item module in the repaired archive and isolate the three activation crashes. `verify-context-menu-pointer.py` checks the source pin, archive differences, packed resolutions and Android packets before emitting the receipt. Store raw exchanges and archive stages under the path passed as its first argument. The receipt generator lists the expected exchange and stage names. [Payload rollback](rollback-context-menu-pointer-payload.py) · [Receipt verifier](verify-context-menu-pointer.py)
