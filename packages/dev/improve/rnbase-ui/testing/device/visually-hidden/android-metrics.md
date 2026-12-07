# Visually hidden controls on Android Fabric

Two Utils declarations at Base UI `ecd391a1` now have direct Android measurements of every upstream assertion. On an API 36 emulator running RN 0.88.1 and Hermes, all eight width cases at line 13 returned `scrollWidth === clientWidth`, and the hidden text at line 55 returned `getBoundingClientRect().bottom === 0`. The captured refs were connected stock `RN:ScrollView`, `RN:TextInput` and `RN:Paragraph` hosts. The two focus cases at line 40 remain partial. [Pinned tests](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/utils/src/visuallyHidden.test.tsx) · [Matched measurements](android/matched.json)

Both hiding styles ran with all four combinations of LTR and RTL scroller and content direction. The content had a measured 20-point translation. Each scroller reported 100 for both widths, and scrolling to the end left its offset at zero. A 160-point control in the same fixture reported a scroll width of 160, a client width of 100 and a final offset of 59.81 points.

The width control archive put only the pinned editor into normal flow at 160 points wide. All four pinned layouts overflowed. The raw width comparison detected both LTR cases. In RTL, Android still reported equal widths even though the content measured 160 points and the end offset was 59.81. The verifier therefore checks both measured content bounds and the end offset in every direction. The edge control archive moved the hidden text's top from −1 to 7 points. Its measured bottom changed from exactly 0 to exactly 8. Each control replaced only `dist/native/visuallyHidden.js` among the 478 Utils archive files. [Width control](android/wide-control.json) · [Edge control](android/edge-control.json)

## Focus and scrolling

The fixture scrolled a stock vertical ScrollView to 1,500 points, then called `focus()` on its editor. At density 2.625 the host returned an initial offset of 1,500.19. While each editor remained mounted, the capture read its Android View focus flag and matched its native tag to the Fabric ref.

| Editor                                       | Default ScrollView after focus | With `scrollsChildToFocus={false}` | Android focus          |
| -------------------------------------------- | -----------------------------: | ---------------------------------: | ---------------------- |
| One-point `visuallyHidden` editor            |                              0 |                           1,500.19 | Received in both cases |
| Zero-size `visuallyHiddenInputPinned` editor |                       1,500.19 |                           1,500.19 | Absent in both cases   |
| Visible 40-point editor                      |                          1,880 |                           1,500.19 | Received in both cases |

The zero-size editor's JS `isFocused()` returned true, its `onFocus` count was zero, and its Android View lacked focus. The earlier installed iPhone run observed focus events with a stationary viewport for both hidden styles. [iPhone measurements](README.md) · [Android JVM comparison](../../native-conformance/android-focus-scope/visually-hidden-window.md)

## Reproduce

The public Utils archive had SHA-256 `dd13d67ab5a567d51174c87cdd9f6a238084fa0dc0976153c13276befa6467c3`. The capture verified the loaded fixture and the native utility against the Metro source map and the staged archive. Each JSON file records the source commit, archive and module hashes, template hash and installed APK hash.

Use a compatible installed emulator shell and a fresh consumer stage for each archive. The width control sets `position: 'relative'` and `width: 160` only in `visuallyHiddenInputPinned`. The edge control changes only the `top: -1` member of `visuallyHidden` to `top: 7`.

```sh
device="$PWD/packages/dev/improve/rnbase-ui/testing/device"
bash "$device/upstream-e2e/stage.sh" "$run/app" "$seed" "$archives" "$source_commit"
cp "$device/visually-hidden/FabricMetrics.jsx.template" "$run/app/App.jsx"
(cd "$run/app" && stim start --wait 45 --json > "$run/metro.json")
python3 -B "$device/visually-hidden/capture-metrics.py" --app "$run/app" \
  --metro "$run/metro.json" --output "$run/matched.json" --serial "$serial" \
  --session "$session" --app-id com.rnbaseui.hoveraudit
(cd "$run/app" && stim stop --json)
```

Run `node --test packages/dev/improve/rnbase-ui/testing/native-conformance/visually-hidden-metrics.node-test.cjs` from the repository root to verify all captures and their upstream title mappings. Set `RNBASE_HIDDEN_METRICS` to a directory containing fresh `matched.json`, `wide-control.json` and `edge-control.json` to verify a new run.
