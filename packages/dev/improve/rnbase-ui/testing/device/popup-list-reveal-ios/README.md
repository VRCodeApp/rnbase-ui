# Revealing the selected popup item on iPhone

The shared Base UI test opens Select and Combobox with item 8 selected, then checks that the whole row is visible and highlighted. The iPhone 17e simulator ran the packed native components from `605dd039` on iOS 27.2. Each popup opened from a finger tap on its stock trigger or editor. The list had the original twelve 30-point rows and a 100-point viewport. [Original test](../../../../../../../repos/com/github/mui/base-ui/packages/react/test/popupListConformanceTests.tsx#L587) · [Fixture](App.jsx.template)

| Starting selection | Trials per component | Scroll offset | Row bounds in the viewport | Painted result                                                      |
| ------------------ | -------------------: | ------------: | -------------------------- | ------------------------------------------------------------------- |
| Item 8             |                    2 |        170 pt | 70–100 pt                  | The entire row showed the highlight. The preceding row stayed gray. |
| Item 0             |                    2 |          0 pt | 0–30 pt                    | The first row showed the highlight. The following row stayed gray.  |

The driver compares the row and viewport in window coordinates, reads the offset from the native scroll event, and checks pixels near both edges and in the middle of the row. A second pack forced the shared item-reveal scroll command to request offset zero. In all four item 8 trials, the component still reported the correct highlight while the selected row stayed 240 points below the top of the viewport. All four item 0 controls stayed visible. The source map matched 316 native modules against the production archives, and the retained simulator returned to Shutdown with its original app and preference hashes. [Measurements and package identities](observations.json) · [Select screenshot](step-0.png) · [Combobox screenshot](step-1.png)

To verify the saved measurements and screenshots, run the following in this directory with Python and Pillow.

```sh
python3 replay.py .
```

For live capture, stage `App.jsx.template` with the two packed archives and the shared staging script. Open the retained Fabric app against the resulting Stim workspace. Starting at “Next sample” with the first Select closed, run the driver with the active session and a fresh output directory. [Staging script](../select-ios-page-scroll/stage.py)

```sh
python3 replay.py "$output" --metro "$metro_json" --session "$session" --udid "$udid"
```

Browser mouse delivery, browser DOM measurements and Android device behavior remain open for these two declarations.
