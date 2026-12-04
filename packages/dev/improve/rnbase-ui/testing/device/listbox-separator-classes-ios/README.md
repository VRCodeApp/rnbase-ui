# ListboxSeparator class names on iPhone

Select, Combobox and Autocomplete all export the package's ListboxSeparator. On the iPhone 17e simulator with iOS 27.2, each public Separator passed both class tokens to a custom View. The fixture applied a width for the component token and a height for the render-element token. Changing orientation made the class-name callback drop the width token while preserving the render token and its height. The default host and an explicit stock View with the same class names retained the supplied base style. [Device fixture](App.jsx.template) · [Exact native mappings](../../native-conformance/api.jsx)

| Rendered separator                     | Horizontal (pt) | Vertical (pt) |
| -------------------------------------- | --------------: | ------------: |
| Default host, literal class            |          18 × 8 |        18 × 8 |
| Stock View, both tokens                |          18 × 8 |        18 × 8 |
| Custom View, both literal tokens       |         64 × 16 |       64 × 16 |
| Custom View, callback and render token |         48 × 16 |       18 × 16 |
| Custom View, component token only      |          64 × 8 |        64 × 8 |
| Custom View, render token only         |         18 × 16 |       18 × 16 |

The 36 Fabric measurements matched every blue pixel in the two screenshots. Styling in the custom View comes from the fixture's explicit token-to-style mapping. Browser class-list membership and stylesheet application remain browser assertions. [Horizontal capture](horizontal.png) · [Vertical capture](vertical.png) · [Package identity and measurements](measurements.json)

To replay, stage the React and utils archives from `fec3058a` with this fixture as the fourth argument to the shared staging script. Start Stim in that workspace and open its Metro port in the retained Fabric app using agent-device. Press `id=measure`, capture the screen, press `id=rotate`, and measure and capture again. Fabric logs the window coordinates under `SEPARATOR_CLASS`. The source map matched the fixture, all three public Separator implementations, the private ListboxSeparator and 329 native library modules in total. The simulator returned to Shutdown with the retained product and app preferences restored. Run `python3 verify.py` with Pillow in this directory to check both captures. [Staging script](../select-ios-page-scroll/stage.py)
