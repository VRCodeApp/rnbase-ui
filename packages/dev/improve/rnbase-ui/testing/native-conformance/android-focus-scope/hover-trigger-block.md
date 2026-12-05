# Hover trigger ownership and pointer hit testing

The pinned declaration at line 16 renders a `safePolygon` option with `blockPointerEvents` set to `false`, rerenders with `true`, and reads `handleCloseOptions` from the browser hover intent during render. It sends no pointer input. All 16 declarations in the reference file passed in jsdom at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. [Pinned declaration](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/useHoverTriggerInteraction.test.tsx#L16-L35)

On the web, the active trigger publishes the options. Ordinary Menu enables blocking, Menubar disables it, and SubmenuTrigger enables it. Hover intent can then disable pointer events on a document or menu scope, exempt the trigger and positioner, and restore the inline styles when the scope ends. The native Menu triggers omit those options. Preview Card still runs the native polygon for measured transit. The native hook probe supplies the actual exported polygon with `false`, `true` and `false` on a stable trigger and store. Neither value invokes the handler or removes the unrelated View from Android hit testing. The unrelated View receives both primary presses, and the normal hover close fires at 80 ms. The catalog retains the browser-only disposition and links the separate mounted evidence. [Exact outcomes and inputs](hover-trigger-block-observations.json)

| Mounted Android route                                | Result                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two triggers, one Menu                               | Android reaches the inactive trigger while the old one remains active. The old owner survives its 80 ms close deadline while the candidate's 110 ms hover is pending. When the candidate opens, it takes ownership. Reverse hover returns ownership to the first trigger. An unrelated primary click still reaches its own View and dismisses the menu. |
| Candidate abandoned before or after the old deadline | On `f2198b5f`, entering the candidate cancels the old close and the old menu stays open on both routes. The repaired hook retains the close through the pending handoff. An early abandonment closes at the old deadline. A late abandonment closes on that move, when the candidate leaves.                                                            |
| Return to the active trigger after the old deadline  | The native leave and re-entry arrive in order from one move. The active trigger keeps the menu open through both timers. The subsequent outside press closes it once.                                                                                                                                                                                   |
| Submenu                                              | The existing native boundary temporarily excludes the sibling row from Android hit testing. Its coordinates hit an unnamed content host within the parent popup. The unrelated View still receives hover. Landing on the submenu item restores the sibling's hit eligibility.                                                                           |
| Menubar                                              | A real primary click opens the first menu. Hover opens the second and closes the first with `sibling-open`. The reverse route opens the first through `trigger-focus`. An independent primary click reaches its own View.                                                                                                                               |

`Menu.Trigger` now uses the shared hover handoff for actual close ownership. A candidate can delay the old close until it commits or leaves. Cancellation and resumption check the original trigger and open request. Submenu's existing View-level boundary continues to supply its narrower pointer contract. Document styles stay with the browser hover intent.

The fixture projects committed Fabric styles through RN 0.88.1 Yoga and mounts the resulting frames with stock Android View managers in an API 35 Activity. Coordinates flow through `ViewRootImpl` as mouse-source `MotionEvent`s with pointer ID 0. The public scenes use nonmodal roots to isolate hover handling from the modal backdrop. The replay forwards Android's emitted targets to the packed hook and components and advances JavaScript time explicitly. Installed Fabric delivery, hardware timing, iOS and inline CSS restoration remain outside this run. [Mounted fixture](../hover-trigger-block-window.native.test.tsx) · [Window exchange](src/test/java/com/rnbaseui/keyboard/PopupListOutsideMouseTest.java)

The same repaired archives pass 13 mounted Preview Card safe-polygon checks, 11 Tooltip handoff checks, nine retained Tooltip checks, six outside-mouse checks across Menu, Select and Combobox, and 104 ordinary neighbors. The exact base fails the two abandoned-handoff routes and passes the other five new routes. [Archive digests and outcomes](hover-trigger-block-observations.json)

## Reproduce

Stage matched archives and compile the RN Yoga helper shown in the [safe polygon replay](../android-drawer-text-selection/safe-polygon-window.md#reproduce). Run the two processes against a fresh exchange directory. [Android JVM dependencies](README.md)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*PopupListOutsideMouseTest' -PpopupOutsideMouseExchange="$exchange" \
  -PrnbaseTarball="$react_archive" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
```

```sh
SELECT_PACKAGE_STAGE="$packed_app" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  RNBASE_HOVER_TRIGGER_BLOCK_EXCHANGE="$exchange" RNBASE_HOVER_TRIGGER_BLOCK_YOGA="$yoga" \
  node "$fixture/__run.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='hover-trigger-block-window\.native\.test\.tsx$' \
  --json --outputFile "$exchange/jest.json"
```
