# Native visually hidden styles on iPhone

The installed Android replay reads the original geometry APIs directly and compares JavaScript focus with the Android View focus flag. [Android Fabric measurements](android-metrics.md)

The pinned utility suite at Base UI `ecd391a1` has eleven parameter rows. On an iPhone 17e simulator running iOS 27.2 and RN 0.88.1 Fabric, the same fixture measured the public utilities from `c009baa2` and `1d3b048c`. The capture checked the loaded Metro source map against the staged fixture and the native module in each utility archive.

| Upstream case                       | Preceding package                                                                                                                           | Repaired package                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| No horizontal overflow, line 13     | All eight 100-point viewports reported 100-point content and an end offset of zero.                                                         | All eight matched. The 160-point control scrolled 60 points.                                                                    |
| Scroll offset after focus, line 40  | Focusing the 1-point editor moved the vertical offset from 1,500 to 1,840. The zero-size pinned editor stayed at 1,500.                     | Both editors delivered a focus event and stayed at 1,500. A visible 40-point editor scrolled to 1,880.                          |
| Bottom edge of hidden text, line 55 | The bottom was 512 points below the window origin. In a second container, hidden text consumed one point of space after a 26-point sibling. | The bottom measured zero at the window edge and at the top of the second container. The following sibling moved back one point. |

The eight width cases use both hiding styles and all four scroller and content direction combinations. Each contains a translated native View and a stock TextInput. The tests exercise UIKit scrolling, native editor focus and Fabric layout. Browser fixed containing blocks, HTML focus, paint, assistive speech and Android layout remain separate.

## Reproduce

From the repository root, the following stages a clean copy of the retained app and extracts the React and utils archives produced by the source under test. Use the same fixture for both packages.

```sh
fixtures=packages/dev/improve/rnbase-ui/testing/device
bash "$fixtures/range-indicators/stage.sh" "$app" "$seed" "$archives" "$source_commit"
cp "$fixtures/visually-hidden/App.jsx.template" "$app/App.jsx"
(cd "$app" && STIM_METRO_CACHE="$out/cache" stim start --reset-cache --wait 45 --json > "$out/metro.json")
python3 -B "$fixtures/visually-hidden/capture.py" --output "$out/capture" \
  --app "$app" --metro "$out/metro.json" --udid "$simulator_udid" --bundle-id "$bundle_id" --shutdown
(cd "$app" && stim stop)
```

The capture records the emitted offsets, measured host rectangles, focus events and package identity. To compare fresh captures, pass their directories as `--baseline` and `--candidate`. With no arguments, the verifier checks the tracked measurements and the fixture fingerprint.

```sh
python3 -B packages/dev/improve/rnbase-ui/testing/device/visually-hidden/verify.py
```
