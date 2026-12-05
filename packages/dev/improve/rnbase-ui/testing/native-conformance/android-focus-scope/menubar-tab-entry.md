# Closed Menubar Tab entry on Android

| Pinned declaration                                       | Mounted API 35 result                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 398, contained, detached and multiple contained triggers | Tab goes from a focused Window with no focused View to File. The menu stays closed through release and the original delay. Enter release emits one stock click. File opens once with `trigger-press`, and its first item keeps input focus through the next frame. |
| 1298, File disabled and Edit enabled                     | The same Tab skips disabled File and focuses Edit. Fabric commits `focusable: false` and the disabled accessibility state on File. The stock View remains focusable but Android excludes it because it is disabled.                                                |

The fixture recreates the three arrangements from the original. The contained case has one root per trigger. The detached case places the shared handle's root outside the Menubar. The multiple-contained case places one root and all its payload-bearing triggers inside the Menubar. The original entry cases start without an outside focusable host. Separate controls add surrounding Views and check both phases of Tab and Shift+Tab, focus identity, and closed menu state. [Pinned focus test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menubar/Menubar.test.tsx#L397-L415) · [Pinned disabled test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/menubar/Menubar.test.tsx#L1297-L1336) · [Mounted fixture](../menubar-tab-window.native.test.tsx)

At `3d398b15`, both key profiles passed Tab entry. Enter opened File in all three arrangements. As Android focused the first item, it emitted a trigger blur without a related target. The Menubar sent a `trigger-focus` close request in that packet, and the next Window commit removed the menu. The repair lets the Android Menubar wait one frame for an unknown blur destination. If focus arrives in the same open popup, its portal focus event prevents the deferred dismissal. A change in opening event or anchor supersedes the pending blur. An inline control also passes without a `PortalHost`. In a separate nonmodal control, the following View actually receives input focus, the existing scope closes File once with `focus-out`, and the same outside View retains focus.

Both profiles passed all 11 cases against the same packed React and Utils pair. Restoring immediate Menubar blur handling in only the generated MenuTrigger module fails all three line 398 variants and leaves line 1298 passing. A public opening veto leaves File closed after the same stock Enter click. The disabled-trigger control re-enables just the actual File View, focuses the preceding View and then sends Tab. That Tab takes focus to File while Fabric still reports it disabled.

The packed ordinary sweep passed 416 tests across 19 suites. The adjacent toolbar exchange passed 20 cases in each generic-key profile, and Menu focus ownership passed seven in each profile. Both type gates passed. The Android evidence applies to the stock API 35 JVM Window with projected Fabric events. Installed hardware delivery, browser HTML attributes and literal DOM focus remain open. The existing iOS pan and touch-scroll evidence has its own mappings.

## Reproduce

Stage both packages following the [archive setup](popup-initial-focus.md#reproduce). Run the renderer and the Activity concurrently in a fresh exchange directory. Set `RNBASE_MENUBAR_TAB_DEFAULT_FLAGS=1` on Jest and `-PpopupFocusDefaultFlags=true` on Gradle for the default RN profile.

```sh
RNBASE_MENUBAR_TAB_EXCHANGE="$exchange" SELECT_PACKAGE_STAGE="$app" \
  SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
  node "$fixture/__run.cjs" --runTestsByPath "$fixture/menubar-tab-window.native.test.tsx" \
    --resolver "$fixture/select-aligned-packed-resolver.cjs"

gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*PopupFinalFocusTest.dispatchMenubarTabInTheActivity' \
  -PmenubarTabExchange="$exchange" -PrnbaseTarball="$react_archive" \
  -PandroidJar="$android_jar" -PdependencyJars="$dependency_jars" -ProbolectricSdk="$robolectric_sdk"
```

Use `RNBASE_MENUBAR_TAB_CANCEL_OPEN=1` for the Enter veto and `RNBASE_MENUBAR_TAB_KEEP_ENABLED=1 RNBASE_MENUBAR_TAB_FILTER='^round-trip-disabled$'` for the native enable control. The archive rollback replaces `deferBlur: isInMenubar` with `deferBlur: false` in `dist/native/menu/trigger/MenuTrigger.native.js`. Full packet and archive receipts are in `~/Library/Caches/rnbase-ui/menubar-stock-tab-3d398b15/`.

| Archive                       | SHA-256                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| React on `3d398b15`           | `0416bc80f74a67bb5efaece92c4ab8b342511163b13cbb151e29e6b02783874f` |
| Repaired React                | `4437a40a4af0d720d6986bb6d2d25917499094ee9a234f4aa744e116e9a47e49` |
| Immediate-blur rollback React | `ba249f680058cc09413e2ea5afd0baa02f63b39d916e6879149499181750f8ae` |
| Utils throughout              | `0d2dcfe513722ede54d998128718601fa2b31ad4f61a43187484d5b76b524da0` |
