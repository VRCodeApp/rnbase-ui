# Select scroll arrows on stock Android scrollers

The packed public Select reached every target in the five cases at line 192, snapped an exact 0.4-point offset to zero with one write at line 294, and scrolled the popup's own `ReactScrollView` at line 315. The generated renderer retains the literal CSS geometry for all five table cases. Two of those initial offsets and one row start round to different coordinates in the Android viewport. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/scroll-arrow/SelectScrollArrow.test.tsx#L192) · [Exact case titles, archive hashes and measurements](select-arrow-geometry-observations.json)

## Mounted results

The pinned tests set the scroller dimensions and row offsets explicitly, collapse both arrows, and deliver one nonzero mouse move to the arrow before advancing the timer by 40 ms. The exchange opens the public Select in a nonmodal PortalHost so its popup shares the Activity window. It supplies the pinned row and viewport frames with absolute arrow overlays that take up no scroll space. A Robolectric API 35 Activity mounts the projected ReactFabric hosts with stock React Native 0.88.1 managers. It dispatches `ACTION_HOVER_MOVE` from a mouse through its native window, reads each stock `ReactScrollView` offset in pixels, applies the emitted non-animated `scrollTo` command through the manager, and returns the resulting `topScroll` to the public Select. It checks the window bounds of every option and intersects them with the measured Android viewport clip. The receipt includes the options nearest the edges. Installed Fabric transport and on-device drawing are outside this exchange. [Packed renderer](../select-arrow-geometry-window.native.test.tsx) · [Android Activity](src/test/java/com/rnbaseui/keyboard/SelectArrowGeometryTest.java)

The window viewport is 200 points wide and starts at `(40, 75)` or `(40, 75.2)` after pixel rounding at 2.5×. Each target row below received one arrow pointer move and no command by 39 ms. At 40 ms it received one command on the active scroller. Offset pixels are the stock view's `getScrollY` readings before and after the command.

| Pinned case                                   | Content / viewport in points | Density | Original → mounted initial offset in points | Mounted offset in pixels | Target in points |
| --------------------------------------------- | ---------------------------: | ------: | ------------------------------------------: | -----------------------: | ---------------: |
| 192 · down to fractional bottom cap           |                   100.5 / 60 |      2× |                                 19.5 → 19.5 |                  39 → 81 |             40.5 |
| 192 · down past a fractionally visible bottom |                    598 / 440 |      3× |                   71.81818389892578 → 215/3 |                215 → 312 |              104 |
| 192 · down through trailing content           |                    600 / 200 |      1× |                                   390 → 390 |                390 → 400 |              400 |
| 192 · up past a fractionally visible top      |                    598 / 440 |      3× |                   72.18181610107422 → 217/3 |                 217 → 96 |               32 |
| 192 · up through leading content              |                    600 / 200 |      1× |                                   100 → 100 |                  100 → 0 |                0 |
| 294 · exact top snap and stop                 |                    400 / 200 |    2.5× |                                   0.4 → 0.4 |                    1 → 0 |                0 |
| 315 · popup without `Select.List`             |                    400 / 200 |      1× |                                       0 → 0 |                   0 → 40 |               40 |

In the downward tolerance case, the viewport ends at content coordinate `511⅔`. The row from `480` to `512` has `31⅔` points visible, and the row from `512` to `544` begins outside the viewport. In the upward case, the row at `71.5` in the original starts at `71⅔` on the mounted view and extends `⅔` of a point above the viewport. In the trailing-content case, 10 points of the last item are visible before the tick and zero afterward. In the leading-content case, the first option begins at the lower viewport edge before the tick, so no option is visible. [Window rectangles and full command arguments](select-arrow-geometry-observations.json)

At line 294, the upstream test delivers its event directly to the retained arrow even though the offset normalizes to the edge. The mounted equivalent uses the public `render` prop to keep an absolute hit area for that delivery and preserves the supplied pointer handlers. The stock manager receives `[0, 0, false]` once at 40 ms. The pointer stays in the hit area and there are zero more writes through the next 400 ms. With the default retained arrow, Android hides the hit area inside the top tolerance. The same hover coordinate reaches no arrow, yields zero writes, and leaves the stock offset at one pixel through 440 ms.

## Baselines and controls

- The previous Android Activity applied `[0, 40, false]` to its stock 400-by-200 scroller and read back 40. The matched public List in this exchange issues the same command and lands at 40. Removing the List with all other geometry and timing held fixed leaves a single stock scroller and sends the same command to the Popup. Removing the fallback to the Popup in the packed runtime leaves the matched List passing. The popup-only row still receives the real mouse move, issues no command and stays at pixel zero. [Previous Android receipt](../android-drawer-text-selection/select-mouse-events.json) · [Current receipts](select-arrow-geometry-observations.json)
- Increasing the fractional cap case's content height from 100.5 to 102.5 keeps the row geometry fixed. The command changes from 40.5 to the next row boundary at 40, below the new cap of 42.5. This distinguishes the arrow's requested cap from clipping by the stock scroller.
- Moving the downward starting point to 69.5 points realizes 209 pixels at 3×. The next row bottom is now `2⅓` points past the visible edge, and the command stops at 72. Moving the upward start to 75 puts the previous row `3⅓` points above the edge, and the command stops at `71⅔`. These controls leave the content and row bounds unchanged.
- The previous iPhone 17e run used iOS 27.2 Fabric at 3× with the same packed arrow module. Its 60-point viewport and measured `60.66666793823242`-point content reduced both the literal 0.4 and 0.2 offsets to one pixel. A one-point range distinguished two and one pixels. The exit fixture had 100-point content, a 60-point viewport and an observed 40-point offset. That iPhone run establishes the rounding and end-of-range observations. The exact geometry, hover and 40-plus-400 ms write checks above come from the mounted Android exchange. [iPhone receipt](../../device/select/scroll-arrows-observations-ios.json)

## Replay

Stage the matching React and Utils tarballs under the [packed resolver layout](../README.md#native-useclick-phases), and supply the API 35 jar, React Android dependencies, and instrumented SDK described in the [Android harness](README.md). Start the two halves from the repository root and use an empty exchange directory.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/native-conformance"
export SELECT_PACKAGE_STAGE="$packed"
export SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui"
export SELECT_PACKAGE_RESOLUTION="$exchange/resolution.ndjson"
export RNBASE_SELECT_ARROW_GEOMETRY_EXCHANGE="$exchange"
(
  cd "$fixture"
  node "$(node -p 'require.resolve("jest/bin/jest")')" --config jest.config.cjs \
    --resolver "$fixture/select-aligned-packed-resolver.cjs" --runInBand \
    --testPathPattern='select-arrow-geometry-window\.native\.test\.tsx$'
) &
renderer_pid=$!
gradle --offline --no-daemon -p "$fixture/android-focus-scope" test \
  --tests '*SelectArrowGeometryTest' -PselectArrowGeometryExchange="$exchange" \
  -PrnbaseTarball="$react_tarball" -PandroidJar="$android_sdk/platforms/android-35/android.jar" \
  -PdependencyJars="$dependency_jars" -ProbolectricSdk="$instrumented_sdk_dir"
wait "$renderer_pid"
```

The fallback control repacks only `dist/native/select/utils/useNativeSelectScroll.native.js`, returning `mounted?.list` from the scroller lookup. Stage that archive and use `RNBASE_SELECT_ARROW_GEOMETRY_FILTER='matched-list|stock-popup'` with a fresh exchange. The live run passed 12 scenarios. The generated pinned suite and captured Android mouse transport passed 31 packed tests. The measurements found no Select defect in the seven pinned cases.
