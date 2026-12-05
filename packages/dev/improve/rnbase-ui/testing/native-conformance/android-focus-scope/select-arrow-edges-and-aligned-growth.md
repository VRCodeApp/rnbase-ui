# Select popup arrow edges and keyboard growth

The baseline packed Select marked both arrows available while its stock popup scroller sat at offset 100. The upper arrow's window bounds started at `y=-25` and the lower arrow's at `y=363`, outside the viewport from `75` to `275`. Neither received the mouse hover. The explicit List control received hover and scrolled its own viewport. The repair uses the popup's measured scroll offset and remaining scroll range to position direct arrow children of its stock scrolling content. It places the arrows at `y=75` and `y=263` throughout the hover, until the arrow for the reached edge hides. [Pinned scroll cases](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/scroll-arrow/SelectScrollArrow.test.tsx#L327) · [Measured bounds and package receipts](select-arrow-edges-and-aligned-growth-observations.json)

## Mouse hover and edge arrival

The API 35 Activity mounted stock React Native 0.88.1 `ReactScrollView` hosts at 160 dpi. The 400-point content, 200-point viewport and 100-point start match line 327. Both arrows had visible 12-point hit areas at the viewport edges. One mouse move reached the indicated arrow. The native manager received no command by 39 ms and one at 40 ms. The exact upstream assertions check visibility after this first tick. The mounted replay continued to the edge at 80 ms and then left the mouse in place for 400 ms. It used the public arrow's default vertical placement and replayed the reported native scroll events. [Packed scenarios](../select-arrow-geometry-window.native.test.tsx) · [Window harness](src/test/java/com/rnbaseui/keyboard/SelectArrowGeometryTest.java)

| Pinned case or control                         | Command owner | Native offsets       | Writes after reaching edge      |
| ---------------------------------------------- | ------------- | -------------------- | ------------------------------- |
| 327 · upwards, empty popup                     | Popup         | `100 → 33 → 0`       | 0                               |
| 327 · downwards, empty popup                   | Popup         | `100 → 167 → 200`    | 0                               |
| 345 · starts at bottom                         | Popup         | `200 → 200`          | 0, and the down arrow is hidden |
| Starts at bottom with a public render hit area | Popup         | `200 → 200`          | 0 despite an accepted hover     |
| Ten ordinary Views at the row positions        | Popup         | `100 → 167` at 40 ms |                                 |
| The same ten rows registered as Select items   | Popup         | `100 → 120` at 40 ms |                                 |
| Empty viewport under an explicit List          | List          | `100 → 167 → 200`    | 0, and outer Popup stays at 0   |

The fallback commands at the first tick were `33.33333333333333` and `166.66666666666669` points. The stock view returned 33 and 167 pixels. The second tick wrote the edge once, and the edge hid the targeted arrow. The two line 345 variants distinguish a hidden host from an actionable host that is already at its limit. The earlier seven pinned cases at `c1c4d9ef` and their five controls all passed the same mounted replay on the repaired archive. [Earlier mounted cases](select-arrow-geometry.md)

## Keyboard growth

Line 7358 opens through ArrowDown at selected Item 1, then presses Down another eight times to Item 9 and another sixteen times to Item 25. The native fixture uses a 400-by-720 surface, a 30-point trigger 160 points from the bottom, thirty 30-point options and a 400-point popup cap. The Activity dispatches all 25 matching press and release pairs through Android's `ViewRootImpl`, with the shipped packed hardware scope delivering each press. Each highlighted option also holds actual native focus. The renderer applies positioner geometry to the mounted hosts and uses their measured bounds for the layout and reveal logic. The stock popup applies all reveal commands and reports its real offset. [Pinned SelectRoot test](https://github.com/mui/base-ui/blob/ecd391a1e65ed44f4dc837ae8d5ddba03fb08601/packages/react/src/select/root/SelectRoot.test.tsx#L7358) · [Packed fixture](../select-aligned-growth-window.native.test.tsx) · [Window harness](src/test/java/com/rnbaseui/keyboard/SelectAlignedGrowthTest.java)

| Focused and highlighted item | Popup top | Stock viewport height | Stock offset | Full visible row                          |
| ---------------------------- | --------: | --------------------: | -----------: | ----------------------------------------- |
| Item 1                       |       500 |                   220 |            0 | `530–560`                                 |
| Item 9                       |       420 |                   300 |            0 | `690–720`, with Item 0 also fully visible |
| Item 25                      |       320 |                   400 |          380 | `690–720`                                 |

The 220-point cap control holds the height at 220 and scrolls to offsets 80 and 560 at Items 9 and 25. Both items stay fully visible, and Item 0 has scrolled out by Item 9. The baseline and repaired archives both pass these keyboard scenes. The retained iPhone run similarly measured heights 220, 300 and 400 with final offset 380 after its fixture relay. Its HID sent Down to the editor but did not reach Select. Installed-device hardware delivery and iOS item focus remain open. [iPhone observations](../../device/select/observations-partials-ios.json)

## Replay

Use the pinned archive staging and two-process commands from the [earlier geometry replay](select-arrow-geometry.md#replay). Start each exchange in a fresh directory. For the keyboard run, select `select-aligned-growth-window\.native\.test\.tsx$` in Jest and `--tests '*SelectAlignedGrowthTest'` in Gradle. The older React archive fails the two mid-popup hover scenes and both registered-row comparisons. The repaired archive passed all 19 arrow scenarios and both keyboard trials.
