# PreviewCard and Tooltip hover timing on Android

All ten shared declarations pass under their exact titles for the packed public PreviewCard and Tooltip. The source is Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601` and both roots invoke the same [pinned popup helper](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/test/popupConformanceTests.tsx#L293-L413). The runner verifies one result per helper line and family.

| Helper line | Assertion in both families                                                                                                                                                               |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 294         | Hover enters a closed trigger. Calling `actionsRef.close()` at 50 ms keeps the popup absent and emits no change through 200 ms.                                                          |
| 314         | Native Back closes the default-open popup with reason `escape-key` and retains the same host. Hover followed by `close()` keeps that host closed and emits no new change through 200 ms. |
| 346         | After the same Native Back sequence, the retained host is closed at 99 ms and opens at 100 ms with one hover request from its trigger.                                                   |
| 376         | At 50 ms Android sends leave to the trigger and enter to the separately hit outside view. The popup stays absent and emits no change through 200 ms.                                     |
| 396         | With continuous hover and no close action, the popup is absent at 99 ms and opens at 100 ms with one hover request from its trigger.                                                     |

Two controls per family check that reentering during a retained hover exit immediately reopens the same host, and that moving from the first trigger to the second at 50 ms lets only the second trigger open the popup at its own deadline.

The exchange recorded 22 samples with RN 0.88.1 in a mounted API 35 Activity. The Android root sits at a nonzero window origin. Explicit fixture bounds drive stock View hit-testing, and Fabric exposes the corresponding root-relative `measure()` and window-relative `measureInWindow()` geometry. `ReactRootView`, `TouchTargetHelper` and `JSPointerDispatcher` produce mouse event payloads, which Jest delivers to the current public package's committed Fabric hosts. Jest advances the application timers. The Android fixture supplies the cursor coordinates missing from Robolectric and substitutes JNI event maps and transport. BackHandler is invoked in the renderer to seed the retained state. The inventory keeps all ten rows partial for the literal browser mouse, Escape and DOM assertions, installed Android and iOS delivery, and paint. [Fabric tests](../shared-popup-hover-delay.native.test.tsx) · [Android recording](popup-hover-delay-events.json) · [Stock Android fixture](src/test/java/MountedHoverTest.java)

## Reproduce the comparison

Build the two package tarballs with `vp run pack:rn`. Use JDK 17, Gradle 9.4.1 and the [Android JVM dependencies](README.md).

```sh
node packages/dev/improve/rnbase-ui/testing/native-conformance/__run-navigation-hover-hit.cjs \
  --popup-delay "$react_tarball" "$utils_tarball" \
  "$ANDROID_HOME/platforms/android-35/android.jar" "$dependency_jars" "$instrumented_sdk_dir"
```

The command prints archive hashes and results under the source titles. Set `RNBASE_POPUP_HOVER_RECORDING` to regenerate the recording from a passing exchange, then format it with `vp fmt`. The ordinary native suite replays that recording.

The same mounted exchange rejected these changes to a temporary copy of the React tarball. The Utils tarball and Android inputs were identical.

| Packed mutation                                                                                  | Failing helper lines in each family | Failing controls in each family                                      |
| ------------------------------------------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------- |
| Remove the `droppedClose` timer subscription in the native hover hook                            | 294 and 314                         |                                                                      |
| Remove the timer clear from the native pointer-leave handler                                     | 376                                 | A new trigger owns the popup after the first trigger's delay expires |
| Add 1 ms to the native hover open timer                                                          | 346 and 396                         | Both                                                                 |
| Reopen immediately during any retained exit by removing the hover reason guard from each trigger | 314 and 346                         |                                                                      |
