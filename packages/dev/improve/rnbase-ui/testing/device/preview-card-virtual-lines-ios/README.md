# PreviewCard virtual text fragments on iOS

A two-line stock Text supplied its actual line rectangles to the public PreviewCard.Positioner on an iPhone 17e simulator running iOS 27.2. The popup opened below the text with end alignment. The baseline placed its left edge at 274 points in all three modes. The repaired package placed it at 35.67 points for the wrapped text, aligned with the end of the word “Short”. With only one fragment or none, the popup returned to 274. Measurements and screenshot pixels agree within one point. [Recorded geometry and package hashes](measurements.json)

| Rectangles supplied by the virtual anchor | Baseline left edge | Repaired left edge |
| ----------------------------------------- | -----------------: | -----------------: |
| Both measured text lines                  |             274 pt |           35.67 pt |
| First line only                           |             274 pt |             274 pt |
| Empty list                                |             274 pt |             274 pt |

The baseline used `ccf99088` and the repair used `53d9c265`. The Metro source map matched the fixture and both packed libraries in each run. The two taps advanced the fixture through the modes. Each app process reported that React Native's W3C pointer dispatch was disabled, and the control received touch events. These captures verify the no-hover placement. The packed renderer separately verifies that hovering at (100, 5) selects the first fragment of the matching trigger, that a different trigger ignores the sample, and that a custom label in an offset React root uses window coordinates. OS mouse hover and the browser middleware reset remain open. [Renderer tests](../../native-conformance/preview-card-inline-rect.native.test.tsx)

Run `python3 verify.py` with Pillow to check the six saved images and measurements. To repeat the device run, use the shared staging script with a dependency tree, a directory containing the two package archives, a new app directory and this fixture as its fourth argument. Start Stim in the staged app, open the retained Fabric app on that Metro port with agent-device, and press `id=advance` twice. The fixture logs each set of line rectangles, selected anchor and popup frame with the prefix `INLINE_IOS`. The purple popup identifies its bounds in the screenshots. [Fixture](App.jsx.template) · [Staging script](../select-ios-page-scroll/stage.py)
