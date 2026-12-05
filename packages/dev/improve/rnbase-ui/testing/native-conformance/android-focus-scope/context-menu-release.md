# ContextMenu secondary releases in a mounted Android window

The pinned tests cover an outside release at 499 ms, an outside release at 501 ms and a 501 ms release after the trigger unmounts. Line 207 expects one open callback and a visible menu after unmount. The backlog's summary reverses that expectation. [Pinned tests at lines 98 and 128](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/trigger/ContextMenuTrigger.test.tsx#L98-L152) · [Pinned test at line 207](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/context-menu/trigger/ContextMenuTrigger.test.tsx#L207-L241)

The opt-in suite registers those three exact titles. It also releases at exactly 500 ms over the same outside coordinates and at 501 ms over a measured item. Each secondary contact starts on the mounted trigger. Android hit testing selects the modal backdrop at the center of the neutral outside View. On the late backdrop release, the baseline treated the backdrop as menu content because the portal owns both surfaces. The fix identifies releases on a backdrop before the portal applies its ownership check. The 501 ms item release keeps the menu open without invoking the item. [Exact titles, archive hashes and event receipts](context-menu-release-observations.json)

| Release                                            | Baseline               | Repaired                  |
| -------------------------------------------------- | ---------------------- | ------------------------- |
| Backdrop at 499 ms, line 98                        | Open                   | Open                      |
| Backdrop at 501 ms, line 128                       | Open                   | Closed with `cancel-open` |
| Backdrop at 501 ms after trigger removal, line 207 | Open                   | Open                      |
| Backdrop at 500 ms, timing control                 | Open                   | Closed with `cancel-open` |
| Item at 501 ms, target control                     | Open, zero item clicks | Open, zero item clicks    |

The packed React and Utils archives provide `ContextMenu` and `PortalHost` in the React Native 0.88.1 JS Fabric renderer. The API 35 Robolectric Activity mounts committed hosts using the stock View manager. Its `ViewRootImpl` dispatches `SOURCE_MOUSE` MotionEvents with one `downTime` across down, move and up. The stock React Native pointer dispatcher computes the hit targets and payloads. The exchange supplies layout frames, bridges events to JS and advances the JS clock by the corresponding elapsed time. The three coverage entries retain browser document-listener semantics and installed hardware delivery as open scope. [JVM transport](src/test/java/com/rnbaseui/keyboard/ContextMenuReleaseTest.java) · [Packed public fixture](../context-menu-release-window.native.test.tsx)

## Reproduce

Stage matching archives of React and Utils using the packed resolver. Run the two commands concurrently with a fresh exchange directory and the Android focus harness's JDK 17 and local dependencies. [Packed resolver setup](../README.md#native-useclick-phases) · [Android JVM dependencies](README.md)

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
gradle --offline -p "$fixture/android-focus-scope" test \
  --tests '*ContextMenuReleaseTest' -PcontextMenuReleaseExchange="$exchange" \
  -PrnbaseTarball="$packed/rnbase-ui-react-0.1.0.tgz" \
  -PandroidJar="$androidJar" -PdependencyJars="$dependencyJars" -ProbolectricSdk="$robolectricSdk"
```

```sh
fixture="$checkout/packages/dev/improve/rnbase-ui/testing/native-conformance"
SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$checkout/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" RNBASE_CONTEXT_MENU_RELEASE_EXCHANGE="$exchange" \
  node "$fixture/node_modules/jest/bin/jest.js" --runInBand \
  --config "$fixture/jest.config.cjs" --resolver "$fixture/select-aligned-packed-resolver.cjs" \
  --testPathPattern='context-menu-release-window[.]native[.]test'
```
