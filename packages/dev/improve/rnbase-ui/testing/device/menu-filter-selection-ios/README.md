# Searchable Menu selection on iOS

On an iPhone 17e simulator running iOS 27.2, the stock searchable Menu opened with its filter editor focused. The baseline grouped the editor and result labels into one accessibility element. The repaired package exposed both editors and each visible result individually. The selected trait followed the highlight while the filter held focus. [Matched accessibility snapshots and package hashes](receipt.json)

| Interaction              | Focused editor | Selected result in the repaired app | Banana’s checkbox value |
| ------------------------ | -------------- | ----------------------------------- | ----------------------- |
| Open the Menu            | Filter actions | Apple                               | checked                 |
| Tap Filter actions       | Filter actions | Apple                               | checked                 |
| Tap Other editor         | Other editor   | None                                | checked                 |
| Tap Filter actions again | Filter actions | Apple                               | checked                 |
| Type `Ban`               | Filter actions | Banana                              | checked                 |
| Tap Other editor again   | Other editor   | None                                | checked                 |

Both builds used the same fixture and reported the same editor bounds, focus transitions and three query changes. A separate stock View with the selected trait appeared as selected in all twelve snapshots. The replay compared the source map from the running Fabric app with the extracted package files. Both runs used the same retained executable, and its hashes and preferences matched their initial values after shutdown. [Fixture](App.jsx.template) · [Source-map verification](../select-ios-page-scroll/verify-identity.py)

Eight pinned Base UI tests have native counterparts for highlight, blur and refocus, editor replacement and removal, hover reopening, links and nested submenus. Two additional iOS checks exercise independent checked and selected traits and an explicit caller choice to group the popup. The simulator exercised real taps and typing. Hardware arrows, mouse delivery, and VoiceOver speech remain open. [Packed renderer tests](../../native-conformance/menu-filter-ios-selection.native.test.tsx)

Run `python3 replay.py` in this directory to verify the recorded result. To repeat the device trial, stage the fixture with each build’s package archives and the same standalone consumer dependencies, start Stim, and launch the app in an iOS agent-device session. Run `python3 /path/to/replay.py --session SESSION --build candidate` from the staged app directory, using its Stim agent-device state directory. Use `--build baseline` for the original package. The script taps each editor at its measured center, types the query, and verifies the raw accessibility tree and stock editor focus at each checkpoint. [Consumer staging script](../select-ios-page-scroll/stage.py)
