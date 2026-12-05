# Preview Card safe polygon on Android

All 12 expanded reference cases passed using the unchanged `safePolygon.test.ts` and its Vitest fake clock at Base UI `ecd391a1e65ed44f4dc837ae8d5ddba03fb08601`. The packed Android replay expands the same six declarations. The catalog retains the ordinary renderer mappings and links the mounted results separately. [Pinned reference](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/utils/popups/interactions/safePolygon.test.ts#L138) · [Exact titles, statuses and measured routes](safe-polygon-window-observations.json)

| Line | Mounted result                                                                                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 138  | Leaving the trigger keeps the card open through 50 ms when its direct child is open. The next move hits the child's portaled popup.                                                                                                                    |
| 166  | The same sequence keeps the card open with a contextless node between the parent and the open child. The next move hits the child's portaled popup.                                                                                                    |
| 195  | With the child kept mounted and hidden, the card stays open at 39 ms and closes once at 40 ms. The 80 ms native watchdog separates the pinned intent timer from native fallback.                                                                       |
| 223  | Top, bottom, left and right all hit the gap and keep the card open. Each move lands on the measured popup at 39 ms and the card remains open after landing. Android's last in-trigger sample for bottom and right is one pixel inside the pinned edge. |
| 252  | All four opposite points hit outside. Each emits one close before any clock advance.                                                                                                                                                                   |
| 281  | A mouse lands at the pinned popup point, returns to the trigger and crosses the gap again. The card survives the earlier deadlines and closes at the new deadline, 65 ms.                                                                              |

The exact `28b7254e` packs passed 11 of the 12 expanded variants. For line 195, the last trigger move arrived at root coordinate `(152, 150)`. The next move hit the outside host at `(153, 149)`, and the stock dispatcher reported the trigger's leave at those same outside coordinates without a `relatedTarget`. Using that coordinate to start the polygon closed the card immediately. The Preview Card adapter now starts from the previous sample when it belongs to the same trigger, pointer ID and tool type, and the measured trigger still contains it. All 12 variants pass after the change. The stationary trough control stays open at 79 ms and closes at the 80 ms watchdog deadline. The four departure cases, direct and contextless child ownership, renderer veto and pointer filtering, and a newly armed watchdog after re-entry preserve their expected outcomes.

The original reset case creates two handlers from one factory and sets the first handler's landing flag with a DOM target. Its second move lands in the trough, where the function returns before reading that flag. The native sequence verifies a fresh corridor after a real trigger re-entry and checks the old and new deadlines. It has no DOM target or shared factory between departures.

The test projects committed public Fabric hosts using RN 0.88.1 Yoga and mounts stock `ReactViewGroup` instances in a Robolectric API 35 Activity. The root has a nonzero window offset. Actual Android host bounds supply `measure()` and `measureInWindow()` separately, and Android hit testing chooses the target for a mouse-source `ACTION_HOVER_MOVE` with pointer ID 0 and no buttons. The harness enables the stock pointer dispatcher, records its payloads and forwards the emitted targets to ReactFabric using an exchange in place of JNI. The clock advances by test-controlled increments. Installed Fabric transport, hardware input and wall-clock timing, iOS pointer delivery, and browser DOM routing remain unmeasured.

The same rebuilt React and Utils archives passed 63 neighboring packed renderer cases, 14 mounted Preview Card and Tooltip delay and ownership cases, and the three Tooltip opacity cases. Existing ownership, delay, opacity and device receipts are preserved.

## Reproduce

Stage matched React and Utils archives under `$packed/node_modules/@rnbase-ui`, and set `$exchange` to a fresh absolute directory. Use JDK 17, Gradle 9.4.1 and the API 35 jars. [Android JVM dependencies](../android-focus-scope/README.md) · [Packed resolver](../README.md#native-useclick-phases)

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
peer_root="$PWD/npm/@rnbase-ui"
rn_package=$(cd "$fixture" && node -p 'require.resolve("react-native/package.json")')
yoga_source="$(dirname "$rn_package")/ReactCommon/yoga"
find "$yoga_source/yoga" -name '*.cpp' -print0 |
  xargs -0 c++ -std=c++20 -O2 -I "$yoga_source" \
    "$fixture/android-focus-scope/navigation-menu-yoga.cpp" -o "$exchange/yoga"

gradle --offline --no-daemon -p "$fixture/android-drawer-text-selection" test \
  --project-cache-dir "$exchange/cache" -PbuildDirectory="$exchange/build" \
  -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir" \
  -PmountedHoverExchange="$exchange" > "$exchange/gradle.log" 2>&1 &
jvm_pid=$!
jest_status=0
(
  cd "$fixture"
  RNBASE_SAFE_POLYGON_EXCHANGE="$exchange" RNBASE_SAFE_POLYGON_YOGA="$exchange/yoga" \
    SELECT_PACKAGE_STAGE="$packed" SELECT_PEER_ROOT="$peer_root" \
    SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson" \
    node __run.cjs --testPathPattern='safe-polygon-window\.native\.test\.tsx$' \
      --resolver "$fixture/select-aligned-packed-resolver.cjs" \
      --json --outputFile "$exchange/jest.json"
) || jest_status=$?
wait "$jvm_pid" && test "$jest_status" -eq 0
```
